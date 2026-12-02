import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess, type OcSeat } from '@/lib/ocRoles'
import { effectiveSeat, OC_SEAT_MODE_COOKIE } from '@/lib/ocSeatMode'
import { pendingClaims, pendingTotal, daysSince } from '@/lib/expenseClaimReminders'
import { paidAmountOf, buildClaimPdfName } from '@/lib/expenseClaims'
import { financeWebApp } from '@/lib/financeWebApp'
import { currentMonthAthens } from '@/lib/ocMonths'
import { getSeatHolder } from '@/lib/ocRoles'
import { sendOcEmail, expenseClaimPaidEmailHtml, expenseClaimDueEmailHtml, expenseClaimDueCorrectedEmailHtml, expenseClaimDueUrl, CFORC_IBAN, FINANCE_FROM, FINANCE_EMAIL, ADMIN_EMAIL } from '@/lib/ocEmails'
import { generateExpenseClaimDueToken } from '@/lib/auth'
import { reArchiveExpenseClaim } from '@/lib/expenseClaimReArchive'
import { createReceipt, syncReceiptToSheet, athensToday } from '@/lib/receipts'
import { generateReceiptPdf, EXTRAORDINARY_KIND_LABEL } from '@/lib/receiptPdf'
import { formatAmountForName } from '@/lib/invoiceFilename'
import { manualReceiptEmailHtml } from '@/lib/ocEmails'
import { strapiFetch } from '@/lib/strapiFetch'

export const maxDuration = 60

/**
 * Εξοδολόγια στο OC.
 *
 *   GET                        → όσα περιμένουν πληρωμή (+ τα 20 τελευταία πληρωμένα)
 *   POST {id, action:'paid', amount?, note?, allowOver?}
 *                               → σημειώνεται η πληρωμή, σταματούν οι υπενθυμίσεις·
 *                                 amount ≠ Payable = γράφεται το PaidAmount·
 *                                 amount > Payable θέλει allowOver: true
 *                                 και το email λέει το πραγματικό ποσό + τον λόγο
 *   POST {id, action:'archive'} → ξανα-ανεβάζει στο Drive ό,τι δεν έφτασε
 *
 * Βλέπουν Financer, Διαχείριση και IT· σημειώνει πληρωμή ΜΟΝΟ ο/η Financer —
 * αυτός/ή κάνει την κατάθεση, αυτός/ή το βεβαιώνει.
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
const VIEW_SEATS: OcSeat[] = ['financer', 'admin', 'it']

/** Ποσό σε ευρώ, ελληνική μορφή — μία φορά, όχι μία ανά διαδρομή */
const eurFmt = (n: number) => `${n.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

async function strapi(path: string, method: string = 'GET', data?: any) {
  const res = await strapiFetch(`${STRAPI_URL}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${STRAPI_API_TOKEN}` },
    ...(data !== undefined && { body: JSON.stringify({ data }) }),
    cache: 'no-store',
  })
  let json: any = null
  try { json = await res.json() } catch { /* 204 */ }
  return { ok: res.ok, status: res.status, json }
}

async function authorize() {
  const store = await cookies()
  const token = store.get('session')?.value
  const decoded = token ? verifyToken(token) : null
  if (!decoded || decoded.type !== 'session') {
    return { error: NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 }) }
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) return { error: NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 }) }
  const seatCookie = store.get('oc-last-seat')?.value as OcSeat | undefined
  const activeSeat: OcSeat | null =
    effectiveSeat(access.seats as OcSeat[], seatCookie, store.get(OC_SEAT_MODE_COOKIE)?.value)
  if (!activeSeat || !VIEW_SEATS.includes(activeSeat)) {
    return { error: NextResponse.json({ error: 'Τα εξοδολόγια ανήκουν σε Οικονομικά, Διαχείριση και IT' }, { status: 403 }) }
  }
  return { memberId: decoded.memberId, activeSeat }
}

export async function GET(req: NextRequest) {
  const auth = await authorize()
  if ('error' in auth) return auth.error

  // Το DueReceipt είναι media: θέλει populate, ΟΧΙ fields[] — με fields[]
  // η Strapi γυρίζει 400 (μετρημένο). Χωρίς αυτό ο/η Financer καλείται να
  // επιβεβαιώσει είσπραξη χωρίς να δει το αποδεικτικό που ανέβηκε.
  const res = await strapi('/expense-claims?pagination[limit]=200&sort=SubmittedAt:desc&populate[DueReceipt]=true')
  if (!res.ok) return NextResponse.json({ error: 'Αποτυχία φόρτωσης' }, { status: 502 })
  const all = (res.json?.data || []).map((c: any) => ({ ...c, Payable: Number(c.Payable) || 0 }))
  const now = new Date()

  const pending = pendingClaims(all).map((c: any) => ({
    id: c.documentId,
    claimNumber: c.ClaimNumber,
    memberName: c.MemberName,
    memberEmail: c.MemberEmail,
    payable: c.Payable,
    submittedAt: c.SubmittedAt,
    waitingDays: daysSince(c.SubmittedAt, now),
    eventLabel: c.EventName ? `${c.EventType} — ${c.EventName}` : c.EventType,
    accountHolder: c.AccountHolder,
    bankName: c.BankName,
    iban: c.Iban,
    folderUrl: c.FolderUrl,
    pdfUrl: c.PdfUrl,
    remindersSent: c.ReminderLog?.count || 0,
  }))

  // Πληρωμένα ΤΟΥ ΜΗΝΑ: αυτά είναι που θα βρει ο/η Financer στις χρεώσεις
  // της τράπεζας όταν κλείσει τον μήνα. Ο μήνας μετριέται σε ώρα Ελλάδας —
  // το Vercel τρέχει σε UTC και η 1η του μήνα θα έπεφτε λάθος.
  //
  // Ο μήνας είναι ΠΛΕΟΝ επιλέξιμος. Χωρίς αυτό, τον Ιανουάριο δεν υπήρχε
  // κανένας τρόπος να δει κανείς τι πληρώθηκε τον Δεκέμβριο — και η μερική
  // ή υπερβάλλουσα πληρωμή φαίνεται ΜΟΝΟ εδώ, πουθενά αλλού.
  const thisMonth = currentMonthAthens(now)
  const asked = String(new URL(req.url).searchParams.get('month') || '').trim()
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : thisMonth
  const athensMonthOf = (iso: string) => {
    const t = Date.parse(iso)
    if (!Number.isFinite(t)) return ''
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit',
    }).format(new Date(t)).slice(0, 7)
  }

  // Ο προηγούμενος μήνας, για όταν ο τρέχων είναι άδειος: κάτι να δει ο/η
  // Financer αντί για λευκή οθόνη — και συχνά εκεί είναι η δουλειά που
  // μόλις έκλεισε.
  const [y, mo] = month.split('-').map(Number)
  const prev = new Date(Date.UTC(y, mo - 2, 15))
  const lastMonth = `${prev.getUTCFullYear()}-${String(prev.getUTCMonth() + 1).padStart(2, '0')}`

  // Τι κατατέθηκε: κοινό με τη σελίδα του μέλους — βλ. paidAmountOf
  const paidOf = paidAmountOf
  const brief = (c: any) => ({
    id: c.documentId, claimNumber: c.ClaimNumber, memberName: c.MemberName,
    payable: Number(c.Payable) || 0, submittedAt: c.SubmittedAt, paidAt: c.PaidAt || null,
    paidAmount: c.State === 'paid' ? paidOf(c) : null,
    state: c.State, pdfUrl: c.PdfUrl || null, folderUrl: c.FolderUrl || null,
  })
  const submittedIn = (m: string) => all
    .filter((c: any) => c.SubmittedAt && athensMonthOf(c.SubmittedAt) === m)
    .sort((a: any, b: any) => String(b.SubmittedAt).localeCompare(String(a.SubmittedAt)))
    .map(brief)

  const paidThisMonth = all
    .filter((c: any) => c.State === 'paid' && c.PaidAt && athensMonthOf(c.PaidAt) === month)
    .sort((a: any, b: any) => String(b.PaidAt).localeCompare(String(a.PaidAt)))
    .map((c: any) => ({
      id: c.documentId, claimNumber: c.ClaimNumber, memberName: c.MemberName,
      payable: c.Payable, paidAmount: paidOf(c), paymentNote: c.PaymentNote || null,
      paidAt: c.PaidAt, paidBy: c.PaidBy,
      // Η οφειλή και η πορεία της: χωρίς αυτά η οθόνη δεν ξέρει ΑΝ μπορεί
      // να διορθώσει — μόλις το μέλος καταθέσει, η διόρθωση θέλει άνθρωπο.
      due: c.DueFromMember != null ? Number(c.DueFromMember) : null,
      dueClaimedAt: c.DueClaimedAt || null,
      dueSettledAt: c.DueSettledAt || null,
      dueReceiptUrl: c.DueReceipt?.url || null,
      pdfUrl: c.PdfUrl, folderUrl: c.FolderUrl,
    }))

  return NextResponse.json({
    pending,
    thisMonthSubmitted: submittedIn(month),
    lastMonth,
    lastMonthSubmitted: submittedIn(lastMonth),
    isCurrentMonth: month === thisMonth,
    paidThisMonth,
    paidThisMonthTotal: Math.round(paidThisMonth.reduce((s: number, c: any) => s + (Number(c.paidAmount) || 0), 0) * 100) / 100,
    month,
    total: pendingTotal(all),
    canPay: auth.activeSeat === 'financer',
    seat: auth.activeSeat,
  })
}

export async function POST(request: NextRequest) {
  const auth = await authorize()
  if ('error' in auth) return auth.error
  if (auth.activeSeat !== 'financer') {
    return NextResponse.json({ error: 'Μόνο ο/η Financer' }, { status: 403 })
  }
  const body = await request.json().catch(() => null)
  const id = String(body?.id || '').replace(/[^a-z0-9]/gi, '')
  const action = String(body?.action || '')
  if (!id || (action !== 'paid' && action !== 'archive' && action !== 'correct-due' && action !== 'settle-due')) {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }

  /**
   * Επανάληψη αρχειοθέτησης.
   *
   * Η αρχειοθέτηση στην υποβολή είναι best-effort και αποτυγχάνει σιωπηλά. Εδώ
   * ξαναχτίζεται το PDF και ξανακατεβαίνουν τα συνημμένα από τη Βιβλιοθήκη —
   * τίποτα δεν ζητείται ξανά από το μέλος.
   */
  /**
   * ΕΙΣΠΡΑΞΗ ΟΦΕΙΛΗΣ — το μέλος κατέθεσε ό,τι όφειλε.
   *
   * Κλείνει τον κύκλο της αντίστροφης εκκαθάρισης: το εξοδολόγιο στα 0 έχει
   * ήδη μηδενίσει το ΕΞΟΔΟ του μήνα· η επιστροφή είναι ΕΣΟΔΟ και χρειάζεται
   * δικό της παραστατικό, στον δικό του φάκελο, για να ταιριάξει με την
   * πίστωση της τράπεζας. Το κλειδί του matcher είναι το ΠΟΣΟ, και το ποσό
   * μπαίνει στο όνομα του αρχείου από τη `syncReceiptToSheet`.
   *
   * ΔΕΝ απαιτεί `DueClaimedAt`: η τράπεζα είναι η αλήθεια, όχι η δήλωση του
   * μέλους. Ο/η Financer μπορεί να δει την πίστωση και να την κλείσει χωρίς
   * να έχει ανεβάσει κανείς αποδεικτικό.
   *
   * Η σειρά είναι σκόπιμη: απόδειξη → PDF → DueSettledAt → ΕΣΟΔΑ → email.
   * Αν πέσει το γράψιμο του DueSettledAt, η απόδειξη ΥΠΑΡΧΕΙ ήδη και το
   * λέμε με τον αριθμό της — δεν αφήνουμε την οφειλή να φαίνεται ανοιχτή
   * χωρίς να ξέρει κανείς ότι εκδόθηκε παραστατικό.
   */
  if (action === 'settle-due') {
    const cur = await strapi(`/expense-claims/${id}?populate[linkedMember][fields][0]=AM&populate[linkedMember][fields][1]=documentId`)
    const c = cur.json?.data
    if (!c) return NextResponse.json({ error: 'Το εξοδολόγιο δεν βρέθηκε' }, { status: 404 })

    const due = Math.round((Number(c.DueFromMember) || 0) * 100) / 100
    if (due <= 0) {
      return NextResponse.json({ error: 'Αυτό το εξοδολόγιο δεν έχει οφειλή προς είσπραξη' }, { status: 409 })
    }
    if (c.DueSettledAt) {
      // Ήδη κλεισμένη: δεν είναι σφάλμα, και ΔΕΝ εκδίδεται δεύτερη απόδειξη
      return NextResponse.json({ ok: true, alreadySettled: true, settledAt: c.DueSettledAt })
    }

    const claimNumber = String(c.ClaimNumber || '')
    const memberName = String(c.MemberName || '').trim()
    const memberEmail = String(c.MemberEmail || '').trim()
    // Η ημερομηνία ΚΑΤΑΘΕΣΗΣ ορίζει τον μήνα του ΕΣΟΔΑ (απόφαση λογιστηρίου),
    // όχι η μέρα που το πατάει ο/η Financer. Default: σήμερα.
    const paymentDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.paymentDate || ''))
      ? String(body.paymentDate)
      : athensToday()
    // «Έκτακτη εισφορά» στην ΑΙΤΙΟΛΟΓΙΑ (απόφαση 2/12/2026) και
    // «Απόδειξη έκτακτης συνδρομής» στο Είδος: δύο διαφορετικές λέξεις,
    // επίτηδες — το ΕΙΔΟΣ του παραστατικού δεν είναι η ΑΙΤΙΑ της είσπραξης.
    const itemLabel = `Έκτακτη εισφορά — επιστροφή από εξοδολόγιο ${claimNumber}`

    let receiptNumber: number | null = null
    let receiptDocId = ''
    let pdfBase64: string | null = null
    try {
      const financer = await getSeatHolder('financer')
      const created = await createReceipt({
        type: 'extraordinary',
        amount: due,
        paymentDate,
        issueDate: athensToday(),
        memberName: memberName || null,
        memberDocId: c.linkedMember?.documentId || undefined,
        paymentMethod: 'bank',
        notes: `Επιστροφή από εξοδολόγιο ${claimNumber}`,
        createdBy: `financer:${auth.memberId}`,
      })
      receiptNumber = created.number
      receiptDocId = created.documentId || ''
      const pdf = await generateReceiptPdf({
        name: memberName,
        email: memberEmail,
        // Το λογιστήριο μιλά με ΑΜ — αν το εξοδολόγιο είναι δεμένο με μέλος,
        // μπαίνει στο παραστατικό· αλλιώς η γραμμή λείπει, δεν γράφει «—».
        am: typeof c.linkedMember?.AM === 'number' ? c.linkedMember.AM : '',
        year: Number(paymentDate.slice(0, 4)),
        receiptNumber: created.number,
        registrationFee: 0,
        subscriptionFee: due,
        date: new Date(),
        paymentMethod: 'Τραπεζική κατάθεση',
        financerName: financer?.name || null,
        customItemLabel: itemLabel,
        kindLabel: EXTRAORDINARY_KIND_LABEL,
        periodLabel: '—',
      })
      pdfBase64 = Buffer.from(pdf).toString('base64')
    } catch (e) {
      console.error('oc/expense-claims: settle-due receipt failed', e)
      return NextResponse.json({
        error: `Η απόδειξη δεν εκδόθηκε: ${e instanceof Error ? e.message : 'άγνωστο σφάλμα'}`,
      }, { status: 502 })
    }

    const settledAt = new Date().toISOString()
    const upd = await strapi(`/expense-claims/${id}`, 'PUT', { DueSettledAt: settledAt })
    if (!upd.ok) {
      console.error('oc/expense-claims: settle-due stored receipt but claim write failed', upd.status)
      return NextResponse.json({
        error: `Εκδόθηκε η ΑΠ. ΕΙΣ. ${receiptNumber} αλλά το εξοδολόγιο ${claimNumber} ΔΕΝ σημειώθηκε ως εξοφλημένο. Μην ξαναπατήσεις το κουμπί — θα βγει δεύτερη απόδειξη.`,
        receiptNumber,
      }, { status: 502 })
    }

    // ΕΣΟΔΑ + αρχειοθέτηση του PDF στον φάκελο του μήνα (best-effort, awaited)
    let sheetSynced = false
    try {
      sheetSynced = await syncReceiptToSheet(receiptDocId, {
        number: receiptNumber as number,
        type: 'extraordinary',
        amount: due,
        paymentDate,
        issueDate: athensToday(),
        memberName: memberName || null,
        method: 'bank',
        typeLabel: 'Έκτακτη εισφορά',
        pdfBase64,
        pdfName: `${memberName || 'χωρίς όνομα'}_ΑΠ. ΕΙΣ. ${receiptNumber}_${athensToday().split('-').reverse().join('-')}_${formatAmountForName(due)}.pdf`,
      })
    } catch (e) {
      console.error('oc/expense-claims: settle-due sheet sync failed (non-fatal)', e)
    }

    let emailSent: boolean | null = null
    if (memberEmail) {
      try {
        const financer = await getSeatHolder('financer')
        const tpl = manualReceiptEmailHtml(
          memberName.split(/\s+/)[0] || 'μέλος',
          itemLabel,
          financer?.engName || financer?.name || 'Culture for Change — Finance',
        )
        emailSent = await sendOcEmail(memberEmail, tpl.subject, tpl.html, {
          from: FINANCE_FROM,
          replyTo: FINANCE_EMAIL,
          cc: [FINANCE_EMAIL],
          attachments: [{ filename: `apodeixi-eispraxis-${receiptNumber}.pdf`, content: pdfBase64 as string }],
        })
        if (!emailSent) console.error('oc/expense-claims: settle-due receipt email not sent', claimNumber)
      } catch (e) {
        console.error('oc/expense-claims: settle-due receipt email failed', e)
        emailSent = false
      }
    }

    return NextResponse.json({
      ok: true, claimNumber, due, receiptNumber, settledAt, sheetSynced, emailSent,
    })
  }

  /**
   * ΔΙΟΡΘΩΣΗ ΕΚΚΑΘΑΡΙΣΗΣ — το ποσό που οφείλει το μέλος ήταν λάθος.
   *
   * Η εκκαθάριση ήταν ΜΟΝΟΔΡΟΜΗ: μόλις το εξοδολόγιο γινόταν `paid`, η
   * διαδρομή απαντούσε «alreadyPaid» και δεν άγγιζε τίποτα. Ένα λάθος ποσό
   * σήμαινε χειροκίνητη επέμβαση στη βάση — δηλαδή εμένα, με script.
   *
   * ΜΟΝΟ πριν πληρώσει το μέλος. Από τη στιγμή που έχει καταθέσει και
   * ανεβάσει αποδεικτικό, η αλλαγή του ποσού αφορά χρήματα που ήδη
   * κινήθηκαν — δεν είναι διόρθωση πληκτρολόγησης, θέλει συνεννόηση.
   */
  if (action === 'correct-due') {
    const cur = await strapi(`/expense-claims/${id}`)
    const c = cur.json?.data
    if (!c) return NextResponse.json({ error: 'Το εξοδολόγιο δεν βρέθηκε' }, { status: 404 })

    const existing = Number(c.DueFromMember) || 0
    if (existing <= 0) {
      return NextResponse.json({ error: 'Αυτό το εξοδολόγιο δεν έχει οφειλή προς διόρθωση' }, { status: 409 })
    }
    if (c.DueSettledAt) {
      return NextResponse.json({ error: 'Η οφειλή έχει ήδη εισπραχθεί — η διόρθωση θέλει συνεννόηση, όχι κουμπί' }, { status: 409 })
    }
    if (c.DueClaimedAt) {
      return NextResponse.json({
        error: 'Το μέλος έχει ήδη δηλώσει ότι κατέθεσε — μίλα μαζί του πριν αλλάξει το ποσό',
      }, { status: 409 })
    }

    const n = Number(String(body?.amount ?? '').replace(',', '.'))
    if (!Number.isFinite(n) || n < 0) {
      return NextResponse.json({ error: 'Μη έγκυρο ποσό' }, { status: 400 })
    }
    const corrected = Math.round(n * 100) / 100
    // Η αιτιολόγηση ΑΝΤΙΚΑΘΙΣΤΑ την παλιά: εκείνη εξηγούσε λάθος ποσό και,
    // αν έμενε, το γράμμα θα έλεγε νέο νούμερο με παλιό σκεπτικό.
    const reason = String(body?.note || '').trim().slice(0, 1000)
    if (!reason) {
      return NextResponse.json({
        error: 'Η αιτιολόγηση είναι υποχρεωτική — αντικαθιστά την προηγούμενη, που εξηγούσε λάθος ποσό',
      }, { status: 400 })
    }
    if (Math.abs(corrected - existing) < 0.005) {
      return NextResponse.json({ error: 'Το ποσό είναι ίδιο με το προηγούμενο' }, { status: 400 })
    }

    const upd = await strapi(`/expense-claims/${id}`, 'PUT', {
      DueFromMember: corrected > 0 ? corrected : null,
      PaymentNote: reason,
    })
    if (!upd.ok) {
      console.error('oc/expense-claims: correct-due failed', upd.status)
      return NextResponse.json({ error: 'Αποτυχία ενημέρωσης' }, { status: 502 })
    }

    // Το email είναι ΕΠΙΛΟΓΗ, όχι αυτοματισμός: υπάρχουν περιπτώσεις που ο/η
    // Financer έχει ήδη μιλήσει με το μέλος και ένα δεύτερο γράμμα μπερδεύει.
    // Η οθόνη λέει ρητά ποια από τις δύο διαδρομές επιλέχθηκε.
    let emailSent: boolean | null = null
    if (body?.notify === true) {
      try {
        const financer = await getSeatHolder('financer')
        const tpl = expenseClaimDueCorrectedEmailHtml({
          firstName: String(c.MemberName || '').trim().split(/\s+/)[0] || 'μέλος',
          claimNumber: String(c.ClaimNumber || ''),
          previousDue: eurFmt(existing),
          due: corrected > 0 ? eurFmt(corrected) : null,
          reason,
          iban: CFORC_IBAN,
          link: expenseClaimDueUrl(generateExpenseClaimDueToken(String(c.documentId || id))),
          financerName: financer?.name || 'την Ομάδα Οικονομικών',
        })
        emailSent = await sendOcEmail(String(c.MemberEmail || '').trim(), tpl.subject, tpl.html, {
          from: FINANCE_FROM, replyTo: FINANCE_EMAIL, cc: [FINANCE_EMAIL],
        })
        if (!emailSent) console.error('oc/expense-claims: correction email not sent', c.ClaimNumber)
      } catch (e) {
        console.error('oc/expense-claims: correction email failed', e)
        emailSent = false
      }
    }

    return NextResponse.json({
      ok: true, claimNumber: c.ClaimNumber, previousDue: existing, due: corrected, emailSent,
    })
  }

  if (action === 'archive') {
    const cur = await strapi(`/expense-claims/${id}?populate=Attachments`)
    const c = cur.json?.data
    if (!c) return NextResponse.json({ error: 'Το εξοδολόγιο δεν βρέθηκε' }, { status: 404 })
    if (c.FolderUrl) {
      return NextResponse.json({ ok: true, alreadyArchived: true, folderUrl: c.FolderUrl })
    }
    const r = await reArchiveExpenseClaim(c)
    if (!r.ok) {
      console.error('oc/expense-claims: re-archive failed', r.error)
      return NextResponse.json({ error: `Η αρχειοθέτηση απέτυχε: ${r.error || 'άγνωστο σφάλμα'}` }, { status: 502 })
    }
    const saved = await strapi(`/expense-claims/${id}`, 'PUT', {
      PdfUrl: r.pdfUrl || null, PdfFileId: r.pdfId || null, FolderUrl: r.folderUrl || null,
    })
    if (!saved.ok) {
      // Το Drive έχει πια τα αρχεία· χάθηκε μόνο ο σύνδεσμος. Δεν ξανα-ανεβάζουμε.
      console.error('oc/expense-claims: re-archive saved to Drive but Strapi write failed', saved.status)
      return NextResponse.json({ error: 'Ανέβηκαν στο Drive αλλά δεν αποθηκεύτηκε ο σύνδεσμος' }, { status: 502 })
    }
    return NextResponse.json({
      ok: true, folderUrl: r.folderUrl || null, pdfUrl: r.pdfUrl || null,
      missingAttachments: r.missingAttachments || 0,
    })
  }

  const current = await strapi(`/expense-claims/${id}`)
  const claim = current.json?.data
  if (!claim) return NextResponse.json({ error: 'Το εξοδολόγιο δεν βρέθηκε' }, { status: 404 })
  if (claim.State === 'paid') {
    return NextResponse.json({ ok: true, alreadyPaid: true, claimNumber: claim.ClaimNumber })
  }

  // ── Ποσό που κατατέθηκε. Χωρίς `amount` = ολόκληρο. Λιγότερο = μερική
  //    πληρωμή: μένει ΚΑΙ το Payable (τι ζήτησε) ΚΑΙ το PaidAmount (τι πήρε).
  //
  //    ΠΕΡΙΣΣΟΤΕΡΟ γίνεται — σπάνια, αλλά γίνεται (τραπεζικά έξοδα που
  //    επιβαρύνουν τον δικαιούχο, συμπλήρωμα προηγούμενης μερικής). Η
  //    κλειδαριά ΔΕΝ φεύγει: χρειάζεται ρητό `allowOver`, που το στέλνει
  //    ΜΟΝΟ το παράθυρο επιβεβαίωσης της οθόνης. Έτσι ένα λάθος
  //    πληκτρολόγησης — ή οποιοσδήποτε άλλος καλών — δεν στέλνει από μόνο
  //    του email που υπόσχεται παραπάνω χρήματα.
  const payable = Math.round((Number(claim.Payable) || 0) * 100) / 100
  const rawAmount = body?.amount
  let paidAmount = payable
  /** Πόσα οφείλει ΤΟ ΜΕΛΟΣ σ' εμάς — θετικός αριθμός, 0 όταν δεν οφείλει */
  let dueFromMember = 0
  if (rawAmount !== undefined && rawAmount !== null && String(rawAmount).trim() !== '') {
    const n = Number(String(rawAmount).replace(',', '.'))
    // ΤΟ ΜΗΔΕΝ ΕΠΙΤΡΕΠΕΤΑΙ: εξοδολόγιο που κλείνει χωρίς να φύγουν χρήματα.
    //
    // ΚΑΙ ΤΟ ΑΡΝΗΤΙΚΟ: η εκκαθάριση μπορεί να γυρίσει ανάποδα — το μέλος
    // οφείλει στο σωματείο αντί να πληρωθεί (συμψηφισμός που δεν φαίνεται
    // στο σύστημα). Τότε ΔΕΝ είναι έξοδο με μείον: αρνητικό έξοδο δεν
    // υπάρχει. Τα έξοδα κλείνουν στο ΜΗΔΕΝ και γεννιέται ΑΠΑΙΤΗΣΗ, που
    // γίνεται ΕΣΟΔΟ όταν εισπραχθεί.
    if (!Number.isFinite(n)) {
      return NextResponse.json({ error: 'Μη έγκυρο ποσό πληρωμής' }, { status: 400 })
    }
    const rounded = Math.round(n * 100) / 100
    if (rounded < 0 && body?.allowDue !== true) {
      return NextResponse.json({
        error: 'Η χρέωση του μέλους δεν επιβεβαιώθηκε',
      }, { status: 400 })
    }
    // Το αρνητικό δεν αποθηκεύεται ΠΟΤΕ ως πληρωμή: χωρίζεται σε «πληρώθηκε
    // 0» + «οφείλει |n|», ώστε καμία άθροιση εξόδων να μη δει μείον.
    dueFromMember = rounded < 0 ? Math.round(Math.abs(rounded) * 100) / 100 : 0
    paidAmount = rounded < 0 ? 0 : rounded
    if (paidAmount > payable && body?.allowOver !== true) {
      return NextResponse.json({ error: `Το ποσό ξεπερνά το εξοδολόγιο (${payable.toFixed(2).replace('.', ',')} €) και δεν επιβεβαιώθηκε` }, { status: 400 })
    }
  }
  const isPartial = paidAmount < payable
  const isOver = paidAmount > payable
  const isDue = dueFromMember > 0
  const note = String(body?.note || '').trim().slice(0, 1000) || null

  // ── Με ΜΗΔΕΝ, η αιτιολόγηση είναι ΥΠΟΧΡΕΩΤΙΚΗ.
  //    Το γράμμα του μηδενός δεν συγκρίνει ποσά· λέει «έκλεισε χωρίς
  //    κατάθεση» και από κάτω βάζει τον λόγο. Χωρίς λόγο, το μέλος παίρνει
  //    γράμμα που ανακοινώνει ότι δεν πληρώνεται και σωπαίνει στο «γιατί» —
  //    η χειρότερη εκδοχή και των δύο. Ο έλεγχος μένει ΚΑΙ εδώ, όχι μόνο
  //    στην οθόνη: το φράγμα που ζει μόνο στον browser δεν είναι φράγμα.
  if (paidAmount === 0 && !note) {
    return NextResponse.json({
      error: isDue
        ? 'Όταν το μέλος χρεώνεται, η αιτιολόγηση είναι υποχρεωτική — είναι η μόνη εξήγηση που θα λάβει'
        : 'Με ποσό 0 η αιτιολόγηση είναι υποχρεωτική — είναι η μόνη εξήγηση που λαμβάνει το μέλος',
    }, { status: 400 })
  }

  const who = await strapi(`/members/${auth.memberId}?fields[0]=Name`)
  const r = await strapi(`/expense-claims/${id}`, 'PUT', {
    State: 'paid',
    PaidAt: new Date().toISOString(),
    PaidBy: String(who.json?.data?.Name || '').trim() || 'Financer',
    PaymentNote: note,
    // Το πεδίο γράφεται σε ΚΑΘΕ απόκλιση από το Payable — λιγότερο Ή
    // περισσότερο. Αν γραφόταν μόνο στη μερική, η υπερπληρωμή θα
    // αποθηκευόταν χωρίς ποσό και το `paidOf` θα γύριζε πίσω στο Payable:
    // ο λογαριασμός του μήνα θα έλεγε λιγότερα από όσα έφυγαν στ' αλήθεια.
    // Αν το Strapi δεν έχει ακόμη το πεδίο, η ολική πληρωμή συνεχίζει να
    // δουλεύει και η αποκλίνουσα αποτυγχάνει ΦΩΝΑΧΤΑ, αντί να σημειωθεί
    // «πληρωμένο» χωρίς το ποσό.
    ...((isPartial || isOver) && { PaidAmount: paidAmount }),
    // Η απαίτηση ζει στο ίδιο εξοδολόγιο: μία εγγραφή για «πώς έκλεισε»,
    // όχι δεύτερο αντικείμενο που θα ξεσυγχρονιστεί.
    ...(isDue && { DueFromMember: dueFromMember }),
  })
  if (!r.ok) {
    console.error('oc/expense-claims: mark paid failed', r.status, JSON.stringify(r.json?.error || null))
    const detail = String(r.json?.error?.message || '')
    return NextResponse.json({
      error: isDue && /DueFromMember/i.test(detail)
        ? 'Το Strapi δεν δέχεται ακόμη το πεδίο DueFromMember — η χρέωση του μέλους ΔΕΝ καταχωρήθηκε (πρόσθεσέ το στο Content-Type Builder)'
        : (isPartial || isOver) && /PaidAmount/i.test(detail)
          ? `Το Strapi δεν δέχεται ακόμη το πεδίο PaidAmount — η ${isOver ? 'υπερπληρωμή' : 'μερική πληρωμή'} ΔΕΝ καταχωρήθηκε`
          : 'Αποτυχία ενημέρωσης',
    }, { status: 502 })
  }

  // ── ΤΟ ΟΝΟΜΑ ΣΤΟ DRIVE ΑΚΟΛΟΥΘΕΙ ΤΗΝ ΠΛΗΡΩΜΗ.
  //
  //    Τα έξοδα του μήνα χτίζονται από τα ΟΝΟΜΑΤΑ των αρχείων του φακέλου,
  //    και το ταίριασμα με τις χρεώσεις της τράπεζας έχει «κύριο κλειδί το
  //    ΠΟΣΟ». Όσο το όνομα έγραφε το ζητούμενο, μια μερική ή υπερβάλλουσα
  //    πληρωμή είτε δεν ταίριαζε ποτέ είτε κολλούσε σε ΑΛΛΗ χρέωση.
  //
  //    Best-effort, ΜΕ ΑΝΑΦΟΡΑ: η πληρωμή έχει ήδη σημειωθεί και δεν
  //    ξεγράφεται επειδή δεν απάντησε το Drive — αλλά η αποτυχία ΔΕΝ
  //    επιτρέπεται να μοιάζει με επιτυχία, γιατί τότε ο μήνας δεν θα έκλεινε
  //    και κανείς δεν θα ήξερε γιατί.
  let renamedTo: string | null = null
  let renameWarning: string | null = null
  if (isPartial || isOver) {
    const fileId = String(claim.PdfFileId || '').trim()
    if (!fileId) {
      renameWarning = 'Το εξοδολόγιο δεν έχει αρχειοθετηθεί στο Drive — το όνομα του αρχείου ΔΕΝ ενημερώθηκε με το πραγματικό ποσό'
    } else {
      const newName = buildClaimPdfName({
        memberName: String(claim.MemberName || ''),
        claimNumber: String(claim.ClaimNumber || ''),
        submittedDate: String(claim.SubmittedAt || '').slice(0, 10),
        total: Number(claim.Total) || 0,
        payable,
        paidAmount,
      })
      const ren = await financeWebApp('renameFile', { fileId, newName })
      if (ren.ok) {
        // Δεν αποθηκεύεται το νέο όνομα στο Strapi: δεν υπάρχει τέτοιο πεδίο,
        // και δεν χρειάζεται — το intake διαβάζει τα ΟΝΟΜΑΤΑ από το Drive.
        renamedTo = newName
      } else {
        console.error('oc/expense-claims: rename failed', ren.error)
        renameWarning = `Το αρχείο στο Drive ΔΕΝ μετονομάστηκε (${ren.error || 'άγνωστο σφάλμα'}) — τα έξοδα του μήνα θα δουν ${payable.toFixed(2).replace('.', ',')} € αντί για ${paidAmount.toFixed(2).replace('.', ',')} €`
      }
    }
  }

  // ── Ειδοποίηση στο μέλος: τι να περιμένει και πότε να ανησυχήσει.
  //    Best-effort — η πληρωμή έχει ήδη σημειωθεί και δεν ξεγράφεται
  //    επειδή έπεσε ο πάροχος email.
  let emailSent = false
  let dueEmailDone = false
  try {
    const financer = await getSeatHolder('financer')
    // Το τηλέφωνο μπαίνει μόνο αν υπάρχει στο μητρώο — δεν εφευρίσκουμε
    let financerPhone: string | null = null
    if (financer?.email) {
      const f = await strapi(`/members?filters[Email][$eqi]=${encodeURIComponent(financer.email)}&pagination[limit]=1`)
      financerPhone = String(f.json?.data?.[0]?.Phone || '').trim() || null
    }
    const iban = String(claim.Iban || '')
    const eur = (n: number) => `${n.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`
    /**
     * ΟΦΕΙΛΗ: άλλο γράμμα, όχι παραλλαγή του «η πληρωμή σου στάλθηκε».
     * Εκεί το μέλος περιμένει χρήματα· εδώ καλείται να τα στείλει. Ο
     * σύνδεσμος είναι υπογεγραμμένος και φέρνει ΜΟΝΟ αυτό το εξοδολόγιο.
     */
    if (isDue) {
      const due = expenseClaimDueEmailHtml({
        firstName: String(claim.MemberName || '').trim().split(/\s+/)[0] || 'μέλος',
        claimNumber: claim.ClaimNumber,
        due: eur(dueFromMember),
        claimed: eur(payable),
        reason: note as string,   // υποχρεωτικό παραπάνω όταν paidAmount === 0
        iban: CFORC_IBAN,
        link: expenseClaimDueUrl(generateExpenseClaimDueToken(String(claim.documentId || id))),
        financerName: financer?.name || 'την Ομάδα Οικονομικών',
        financerPhone,
      })
      emailSent = await sendOcEmail(String(claim.MemberEmail || '').trim(), due.subject, due.html, {
        from: FINANCE_FROM,
        replyTo: FINANCE_EMAIL,
        cc: [FINANCE_EMAIL, ADMIN_EMAIL],
      })
      if (!emailSent) console.error('oc/expense-claims: due email not sent', claim.ClaimNumber)
      dueEmailDone = true
    } else {

    const tpl = expenseClaimPaidEmailHtml({
      firstName: String(claim.MemberName || '').trim().split(/\s+/)[0] || 'μέλος',
      claimNumber: claim.ClaimNumber,
      payable: eur(paidAmount),
      claimed: isPartial || isOver ? eur(payable) : null,
      overpaid: isOver,
      // Μηδέν = έκλεισε χωρίς κατάθεση. Το γράμμα αλλάζει μεσαία ενότητα:
      // δεν στέλνει κανέναν να περιμένει χρήματα που δεν ξεκίνησαν ποτέ.
      noPayment: paidAmount === 0,
      differenceNote: isPartial || isOver ? note : null,
      accountHolder: claim.AccountHolder || claim.MemberName,
      bankName: claim.BankName || null,
      ibanTail: iban.slice(-4) || '—',
      financerName: financer?.name || 'την Ομάδα Οικονομικών',
      financerPhone,
    })
    emailSent = await sendOcEmail(String(claim.MemberEmail || '').trim(), tpl.subject, tpl.html, {
      from: FINANCE_FROM,
      replyTo: FINANCE_EMAIL,
      cc: [FINANCE_EMAIL, ADMIN_EMAIL],
    })
    if (!emailSent) console.error('oc/expense-claims: paid email not sent', claim.ClaimNumber)
    }
  } catch (e) {
    console.error('oc/expense-claims: member email failed', e)
  }

  // Η οφειλή ΔΕΝ αναφέρεται ως μερική πληρωμή: το μέλος δεν πήρε 0 από 40,
  // χρωστά. Αν το γράμμα έσκασε, το λέμε — είναι ο μόνος τρόπος να μάθει.
  if (isDue) {
    return NextResponse.json({
      ok: true, claimNumber: claim.ClaimNumber, emailSent, paidAmount: 0,
      partial: false, over: false, due: dueFromMember,
      dueEmailDone, renamedTo, renameWarning,
    })
  }

  return NextResponse.json({
    ok: true, claimNumber: claim.ClaimNumber, emailSent, paidAmount,
    partial: isPartial, over: isOver, due: null, renamedTo, renameWarning,
  })
}
