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
import { sendOcEmail, expenseClaimPaidEmailHtml, FINANCE_FROM, FINANCE_EMAIL, ADMIN_EMAIL } from '@/lib/ocEmails'
import { reArchiveExpenseClaim } from '@/lib/expenseClaimReArchive'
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

  const res = await strapi('/expense-claims?pagination[limit]=200&sort=SubmittedAt:desc')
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
  if (!id || (action !== 'paid' && action !== 'archive')) {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }

  /**
   * Επανάληψη αρχειοθέτησης.
   *
   * Η αρχειοθέτηση στην υποβολή είναι best-effort και αποτυγχάνει σιωπηλά. Εδώ
   * ξαναχτίζεται το PDF και ξανακατεβαίνουν τα συνημμένα από τη Βιβλιοθήκη —
   * τίποτα δεν ζητείται ξανά από το μέλος.
   */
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
  if (rawAmount !== undefined && rawAmount !== null && String(rawAmount).trim() !== '') {
    const n = Number(String(rawAmount).replace(',', '.'))
    // ΤΟ ΜΗΔΕΝ ΕΠΙΤΡΕΠΕΤΑΙ: εξοδολόγιο που κλείνει χωρίς να φύγουν χρήματα
    // (η προκαταβολή κάλυπτε τα πάντα, ή δεν αναγνωρίστηκε κανένα έξοδο).
    // Χωρίς αυτό ο/η Financer δεν είχε τρόπο να το κλείσει — έμενε ανοιχτό
    // και οι υπενθυμίσεις συνέχιζαν. Αρνητικό εξακολουθεί να μη σημαίνει τίποτα.
    if (!Number.isFinite(n) || n < 0) {
      return NextResponse.json({ error: 'Μη έγκυρο ποσό πληρωμής' }, { status: 400 })
    }
    paidAmount = Math.round(n * 100) / 100
    if (paidAmount > payable && body?.allowOver !== true) {
      return NextResponse.json({ error: `Το ποσό ξεπερνά το εξοδολόγιο (${payable.toFixed(2).replace('.', ',')} €) και δεν επιβεβαιώθηκε` }, { status: 400 })
    }
  }
  const isPartial = paidAmount < payable
  const isOver = paidAmount > payable
  const note = String(body?.note || '').trim().slice(0, 1000) || null

  // ── Με ΜΗΔΕΝ, η αιτιολόγηση είναι ΥΠΟΧΡΕΩΤΙΚΗ.
  //    Το γράμμα του μηδενός δεν συγκρίνει ποσά· λέει «έκλεισε χωρίς
  //    κατάθεση» και από κάτω βάζει τον λόγο. Χωρίς λόγο, το μέλος παίρνει
  //    γράμμα που ανακοινώνει ότι δεν πληρώνεται και σωπαίνει στο «γιατί» —
  //    η χειρότερη εκδοχή και των δύο. Ο έλεγχος μένει ΚΑΙ εδώ, όχι μόνο
  //    στην οθόνη: το φράγμα που ζει μόνο στον browser δεν είναι φράγμα.
  if (paidAmount === 0 && !note) {
    return NextResponse.json({
      error: 'Με ποσό 0 η αιτιολόγηση είναι υποχρεωτική — είναι η μόνη εξήγηση που λαμβάνει το μέλος',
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
  })
  if (!r.ok) {
    console.error('oc/expense-claims: mark paid failed', r.status, JSON.stringify(r.json?.error || null))
    const detail = String(r.json?.error?.message || '')
    return NextResponse.json({
      error: (isPartial || isOver) && /PaidAmount/i.test(detail)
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
  } catch (e) {
    console.error('oc/expense-claims: paid email failed', e)
  }

  return NextResponse.json({
    ok: true, claimNumber: claim.ClaimNumber, emailSent, paidAmount,
    partial: isPartial, over: isOver, renamedTo, renameWarning,
  })
}
