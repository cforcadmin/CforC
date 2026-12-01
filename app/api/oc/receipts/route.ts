import { NextRequest, NextResponse } from 'next/server'

// PDF + email θέλουν χρόνο — όχι το Vercel default των 10s.
//
// 300s και όχι 60: η διαδρομή κάνει ΔΥΟ κλήσεις σε Apps Script (Μητρώο και
// ΕΣΟΔΑ) και καθεμιά, σε κρύα εκκίνηση, αργεί 40–60 δευτερόλεπτα και μπορεί
// να χρειαστεί δεύτερη προσπάθεια — μετρημένο 25/9/2026: 43,8s και 57,7s για
// μία μόνο εγγραφή. Με 60s όριο, η πρώτη πραγματική πληρωμή της ημέρας θα
// τερματιζόταν στη μέση: απόδειξη εκδομένη, φύλλα μισοενημερωμένα.
export const maxDuration = 300
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess, getSeatHolder, type OcSeat } from '@/lib/ocRoles'
import { effectiveSeat, isActingAsOtherSeat, RECEIPT_WEARING_REFUSAL, OC_SEAT_MODE_COOKIE } from '@/lib/ocSeatMode'
import { nextReceiptNumber, createReceipt, markReceiptSent, syncReceiptToSheet, type ReceiptType } from '@/lib/receipts'
import { recordSubscriptionYearInSheet, sheetsConfigured } from '@/lib/googleSheets'
import { athensToday } from '@/lib/receipts'
import { formatAmountForName } from '@/lib/invoiceFilename'
import { generateReceiptPdf, EXTRAORDINARY_KIND_LABEL } from '@/lib/receiptPdf'
import { sendOcEmail, manualReceiptEmailHtml, FINANCE_FROM, FINANCE_EMAIL, RECEIPT_CC } from '@/lib/ocEmails'
import { upsertAlias } from '@/lib/payerAliases'
import { strapiFetch } from '@/lib/strapiFetch'

/**
 * Χειροκίνητη έκδοση αποδείξεων από τον/τη Financer (OC → Οικονομικά).
 *
 *  GET  — κατάσταση σειράς (επόμενος αριθμός ή unseeded) + πρόσφατες
 *  POST — action 'seed'  : αρχικοποίηση σειράς με τον τελευταίο χειρόγραφο
 *                          αριθμό (μόνο σε ΚΕΝΗ συλλογή, χωρίς email/PDF)
 *         action 'issue' : νέα απόδειξη με τον επόμενο αριθμό — PDF, email
 *                          στο μέλος (προαιρετικά), ενημέρωση Payments για
 *                          συνδρομές. SheetSynced:false μέχρι τη Φάση Γ.
 *
 * Προβολή: όλο το ΔΣ. Έκδοση/seed: ΜΟΝΟ ενεργός ρόλος Financer.
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

const TYPE_LABELS: Record<ReceiptType, string> = {
  registration: 'Εγγραφή + Ετήσια συνδρομή',
  subscription: 'Ετήσια συνδρομή',
  extraordinary: 'Έκτακτη εισφορά',
  donation: 'Δωρεά',
  grant: 'Χορηγία',
  other: 'Είσπραξη',
}

async function strapi(path: string, method: string = 'GET', data?: any) {
  const res = await strapiFetch(`${STRAPI_URL}/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${STRAPI_API_TOKEN}`,
    },
    ...(data !== undefined && { body: JSON.stringify({ data }) }),
    cache: 'no-store',
  })
  let json: any = null
  try { json = await res.json() } catch { /* non-JSON */ }
  return { ok: res.ok, status: res.status, json }
}

async function authorize(needFinancer: boolean) {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get('session')
  const decoded = sessionCookie ? verifyToken(sessionCookie.value) : null
  if (!decoded || decoded.type !== 'session') {
    return { error: NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 }) }
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) {
    return { error: NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 }) }
  }
  if (needFinancer) {
    const seatCookie = cookieStore.get('oc-last-seat')?.value as OcSeat | undefined
    const activeSeat: OcSeat | null =
      effectiveSeat(access.seats as OcSeat[], seatCookie, cookieStore.get(OC_SEAT_MODE_COOKIE)?.value)
    if (activeSeat !== 'financer') {
      return { error: NextResponse.json({ error: 'Μόνο ο/η Financer μπορεί να εκδώσει αποδείξεις' }, { status: 403 }) }
    }
    // Η ΜΙΑ εξαίρεση του «ενεργώ ως»: ο αριθμός απόδειξης δεν παίρνεται πίσω.
    if (isActingAsOtherSeat(access.seats as OcSeat[], seatCookie, cookieStore.get(OC_SEAT_MODE_COOKIE)?.value)) {
      return { error: NextResponse.json({ error: RECEIPT_WEARING_REFUSAL }, { status: 403 }) }
    }
  }
  return { memberId: decoded.memberId }
}

/**
 * Μέλη που είναι ΕΤΑΙΡΕΙΑ στο μητρώο, αλλά πήραν απόδειξη σε φυσικό πρόσωπο.
 *
 * ΓΙΑΤΙ ΕΚ ΤΩΝ ΥΣΤΕΡΩΝ και όχι προειδοποίηση πριν την έκδοση: έτσι ακριβώς
 * συνέβη στην ΑΠ. ΕΙΣ. 381. Η αίτηση έλεγε «Φυσικό πρόσωπο», η απόδειξη
 * εκδόθηκε σωστά ΓΙ' ΑΥΤΟ ΠΟΥ ΖΗΤΗΘΗΚΕ, και τα εταιρικά στοιχεία μπήκαν στο
 * μητρώο ΑΡΓΟΤΕΡΑ. Τη στιγμή του κουμπιού δεν υπήρχε τίποτα να δει κανείς —
 * η ασυμφωνία γεννήθηκε μετά. Άρα ο έλεγχος πρέπει να ξανακοιτάζει.
 *
 * Σιωπηλή σε κάθε αποτυχία: είναι βοήθημα, δεν δικαιούται να ρίξει την οθόνη
 * των Οικονομικών.
 */
async function companyMismatches(): Promise<Array<{ name: string; numbers: number[] }>> {
  try {
    const m = await strapi(
      '/members?filters[CompanyName][$notNull]=true&filters[CompanyTaxId][$notNull]=true' +
      '&fields[0]=Name&fields[1]=CompanyName&fields[2]=CompanyTaxId&pagination[limit]=100'
    )
    const companies = (m.json?.data || []).filter(
      (x: any) => String(x.CompanyName || '').trim() && String(x.CompanyTaxId || '').trim()
    )
    if (companies.length === 0) return []
    const out: Array<{ name: string; numbers: number[] }> = []
    for (const c of companies) {
      const r = await strapi(
        `/receipts?filters[member][documentId][$eq]=${c.documentId}` +
        '&filters[CompanyName][$null]=true&fields[0]=Number&sort=Number:desc&pagination[limit]=20'
      )
      const numbers = (r.json?.data || []).map((x: any) => x.Number).filter((n: any) => Number.isInteger(n))
      if (numbers.length) out.push({ name: String(c.Name || '').trim() || '—', numbers })
    }
    return out
  } catch {
    return []
  }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(false)
  if ('error' in auth) return auth.error
  try {
    // ?all=1 → ολόκληρο το μητρώο αποδείξεων (cap 1000), αλλιώς οι 12 πρόσφατες
    const all = request.nextUrl.searchParams.get('all') === '1'
    const baseFields =
      '&fields[0]=Number&fields[1]=Type&fields[2]=Amount&fields[3]=MemberName' +
      '&fields[4]=IssueDate&fields[5]=PaymentDate&fields[6]=SheetSynced&fields[7]=SentAt' +
      '&fields[8]=PaymentMethod'
    const list = (fields: string) =>
      strapi(`/receipts?sort=Number:desc&pagination[limit]=${all ? 1000 : 12}${fields}`)
    // Το RegistrySynced ζητείται προαιρετικά: όσο δεν έχει βγει στο Strapi
    // Cloud, το query γυρίζει 400 «Invalid key» και η λίστα θα ερχόταν ΚΕΝΗ —
    // ένα νέο πεδίο δεν πρέπει να σβήνει το μητρώο αποδείξεων από την οθόνη.
    const [next, firstTry, mismatches] = await Promise.all([
      nextReceiptNumber(),
      list(baseFields + '&fields[9]=RegistrySynced'),
      companyMismatches(),
    ])
    const recentRes = firstTry.ok ? firstTry : await list(baseFields)
    const recent = (recentRes.json?.data || []).map((r: any) => ({
      number: r.Number,
      type: r.Type,
      typeLabel: TYPE_LABELS[r.Type as ReceiptType] || r.Type,
      amount: r.Amount,
      memberName: r.MemberName,
      issueDate: r.IssueDate,
      paymentDate: r.PaymentDate,
      sheetSynced: !!r.SheetSynced,
      registrySynced: r.RegistrySynced === null || r.RegistrySynced === undefined ? null : !!r.RegistrySynced,
      sentAt: r.SentAt || null,
      paymentMethod: r.PaymentMethod || null,
    }))
    return NextResponse.json({
      seeded: next !== null,
      nextNumber: next,
      recent,
      total: recentRes.json?.meta?.pagination?.total ?? recent.length,
      companyMismatches: mismatches,
    })
  } catch (err) {
    console.error('oc/receipts GET failed:', err)
    return NextResponse.json({ error: 'Αποτυχία φόρτωσης σειράς' }, { status: 502 })
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(true)
  if ('error' in auth) return auth.error

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }

  const action = ['seed', 'issue', 'mark-sent'].includes(body?.action) ? body.action as string : null
  if (!action) return NextResponse.json({ error: 'Μη έγκυρη ενέργεια' }, { status: 400 })

  try {
    if (action === 'mark-sent') {
      // Σήμανση/διόρθωση ημερομηνίας αποστολής — προαιρετική ημερομηνία
      // (π.χ. απόδειξη που δόθηκε στο χέρι σε άλλη μέρα), default σήμερα
      const number = Number(body?.number)
      if (!Number.isInteger(number)) return NextResponse.json({ error: 'Μη έγκυρος αριθμός' }, { status: 400 })
      const dateStr = String(body?.date || '')
      let when: Date | undefined
      if (dateStr) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
          return NextResponse.json({ error: 'Μη έγκυρη ημερομηνία' }, { status: 400 })
        }
        when = new Date(`${dateStr}T12:00:00.000Z`)
      }
      const r = await strapi(`/receipts?filters[Number][$eq]=${number}&fields[0]=Number&fields[1]=SentAt&pagination[limit]=1`)
      const hit = r.json?.data?.[0]
      if (!hit) return NextResponse.json({ error: `Η ΑΠ. ΕΙΣ. ${number} δεν βρέθηκε` }, { status: 404 })
      const ok = await markReceiptSent(hit.documentId, when)
      if (!ok) return NextResponse.json({ error: 'Αποτυχία σήμανσης' }, { status: 502 })
      return NextResponse.json({ ok: true, action: 'mark-sent', number })
    }

    if (action === 'seed') {
      const number = Number(body?.number)
      if (!Number.isInteger(number) || number < 1) {
        return NextResponse.json({ error: 'Δώσε έγκυρο αριθμό τελευταίας χειρόγραφης απόδειξης' }, { status: 400 })
      }
      const existing = await nextReceiptNumber()
      if (existing !== null) {
        return NextResponse.json({ error: `Η σειρά έχει ήδη αρχικοποιηθεί (επόμενος: ${existing})` }, { status: 409 })
      }
      const receipt = await createReceipt({
        type: 'other',
        amount: Number(body?.amount) > 0 ? Number(body.amount) : 0,
        memberName: String(body?.memberName || '').trim() || null,
        notes: 'Seed σειράς — τελευταία χειρόγραφη απόδειξη πριν από την αυτόματη αρίθμηση. Εκδόθηκε εκτός συστήματος.',
        createdBy: `financer:${auth.memberId}`,
      }, number)
      return NextResponse.json({ ok: true, action: 'seed', number: receipt.number })
    }

    // ---- issue ----
    const type = (Object.keys(TYPE_LABELS) as ReceiptType[]).includes(body?.type) ? body.type as ReceiptType : null
    const amount = Number(body?.amount)
    const year = Number.isInteger(Number(body?.year)) ? Number(body.year) : new Date().getFullYear()
    const memberDocId = String(body?.memberDocId || '').replace(/[^a-z0-9]/gi, '') || null
    let memberName = String(body?.memberName || '').trim()
    let email = String(body?.email || '').trim()
    const sendEmail = body?.sendEmail !== false
    const paymentMethod = body?.paymentMethod === 'cash' ? 'cash' as const : 'bank' as const
    const paymentDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body?.paymentDate || '')) ? String(body.paymentDate) : undefined

    if (!type || !(amount > 0)) {
      return NextResponse.json({ error: 'Λείπει τύπος ή ποσό' }, { status: 400 })
    }
    if (!memberDocId && !memberName) {
      return NextResponse.json({ error: 'Δώσε μέλος ή ονοματεπώνυμο' }, { status: 400 })
    }

    // Dedup: μία απόδειξη ανά τραπεζική συναλλαγή — επικόλληση μήνα με
    // επικάλυψη δεν πρέπει να ξαναεκδώσει ό,τι έχει ήδη εκδοθεί
    const transactionId = String(body?.transactionId || '').trim() || null
    if (transactionId) {
      const dup = await strapi(`/receipts?filters[TransactionId][$eq]=${encodeURIComponent(transactionId)}&fields[0]=Number&pagination[limit]=1`)
      const hit = dup.json?.data?.[0]
      if (hit) {
        return NextResponse.json(
          { error: `Υπάρχει ήδη απόδειξη (ΑΠ. ΕΙΣ. ${hit.Number}) για αυτή τη συναλλαγή`, number: hit.Number },
          { status: 409 }
        )
      }
    }

    // Μέλος: ΑΜ/email για την απόδειξη + ενημέρωση Payments για συνδρομές.
    // ΠΡΟΣΟΧΗ: το custom member controller δέχεται ΜΟΝΟ αριθμητικό id στο PUT.
    let memberAm: number | string = ''
    let registrySynced = false
    let registryError = ''
    if (memberDocId) {
      const m = await strapi(`/members/${memberDocId}?fields[0]=Name&fields[1]=Email&fields[2]=AM&fields[3]=Payments`)
      const member = m.json?.data
      if (!member) return NextResponse.json({ error: 'Το μέλος δεν βρέθηκε' }, { status: 404 })
      memberName = memberName || String(member.Name || '')
      email = email || String(member.Email || '')
      memberAm = typeof member.AM === 'number' ? member.AM : ''
      if (type === 'subscription' || type === 'registration') {
        const payments: Record<string, number> = {}
        if (member.Payments && typeof member.Payments === 'object') {
          for (const [k, v] of Object.entries(member.Payments)) {
            if (v === 0 || v === 1) payments[k] = v as number
          }
        }
        payments[String(year)] = 1
        // Η έκδοση κλείνει και τυχόν ανοιχτή δήλωση πληρωμής (renewal claim)
        const upd = await strapi(`/members/${member.id}`, 'PUT', { Payments: payments, RenewalClaimedAt: null })
        if (!upd.ok) console.error('oc/receipts: Payments update failed', upd.status)

        // Μητρώο (Επισκόπηση → Συνδρομές). Best-effort: η απόδειξη ΔΕΝ
        // μπλοκάρεται από το φύλλο — το Strapi είναι η πηγή αλήθειας — αλλά η
        // αστοχία επιστρέφεται στην απάντηση ώστε να μη μείνει αόρατη, όπως
        // έμενε μέχρι τώρα που δεν υπήρχε καν κλήση.
        if (memberAm !== '' && sheetsConfigured()) {
          try {
            await recordSubscriptionYearInSheet(memberAm, year)
            registrySynced = true
          } catch (e) {
            console.error('oc/receipts: registry sync failed', (e as Error).message)
            registryError = (e as Error).message
          }
        }
      }
    }

    const isSubscriptionLike = type === 'subscription' || type === 'registration'

    // Σημασιολογικό φρένο: ΜΙΑ απόδειξη συνδρομής/εγγραφής ανά μέλος+έτος.
    // Έλεγχος και με σχέση μέλους ΚΑΙ με όνομα (οι εισαγμένες από το ΕΣΟΔΑ
    // δεν έχουν member relation — μόνο MemberName).
    if (isSubscriptionLike) {
      const typeFilter = 'filters[Type][$in][0]=subscription&filters[Type][$in][1]=registration' +
        `&filters[SubscriptionYear][$eq]=${year}&fields[0]=Number&fields[1]=Type&pagination[limit]=1`
      let dupHit: any = null
      if (memberDocId) {
        const d = await strapi(`/receipts?filters[member][documentId][$eq]=${memberDocId}&${typeFilter}`)
        dupHit = d.json?.data?.[0] || null
      }
      if (!dupHit && memberName) {
        const d = await strapi(`/receipts?filters[MemberName][$eqi]=${encodeURIComponent(memberName)}&${typeFilter}`)
        dupHit = d.json?.data?.[0] || null
      }
      if (dupHit) {
        return NextResponse.json(
          { error: `Υπάρχει ήδη απόδειξη ${dupHit.Type === 'registration' ? 'εγγραφής+συνδρομής' : 'συνδρομής'} ${year} για αυτό το μέλος — ΑΠ. ΕΙΣ. ${dupHit.Number}. Δεν εκδίδεται δεύτερη για το ίδιο έτος.`, number: dupHit.Number },
          { status: 409 }
        )
      }
    }

    const registrationFee = type === 'registration' ? (Number(body?.registrationFee) > 0 ? Number(body.registrationFee) : 10) : 0
    const subscriptionFee = type === 'registration'
      ? Math.max(0, amount - registrationFee)
      : type === 'subscription' ? amount : 0
    const customLabel = !isSubscriptionLike
      ? (String(body?.customLabel || '').trim() || TYPE_LABELS[type])
      : null

    const receipt = await createReceipt({
      type,
      amount,
      registrationFee: registrationFee || undefined,
      subscriptionFee: subscriptionFee || undefined,
      subscriptionYear: isSubscriptionLike ? year : undefined,
      paymentDate,
      payerName: String(body?.payerName || '').trim() || null,
      memberName: memberName || null,
      memberDocId,
      transactionId,
      paymentMethod,
      companyName: String(body?.companyName || '').trim() || null,
      companyAddress: String(body?.companyAddress || '').trim() || null,
      companyTaxId: String(body?.companyTaxId || '').trim() || null,
      notes: String(body?.notes || '').trim() || null,
      createdBy: `financer:${auth.memberId}`,
      // Αποθηκεύεται ώστε η αστοχία να φαίνεται και ΜΕΤΑ το reload — το μήνυμα
      // της στιγμής χάνεται, η στήλη μένει.
      registrySynced: isSubscriptionLike && memberAm !== '' ? registrySynced : null,
    })

    // PDF ΠΑΝΤΑ (και χωρίς email — χρειάζεται για την αρχειοθέτηση Drive),
    // email υπό όρους — όλα awaited (serverless: το fire-and-forget πεθαίνει)
    let emailSent = false
    let issuePdfBase64: string | null = null
    {
      const finSigner = await getSeatHolder('financer')
      const pdf = await generateReceiptPdf({
        name: memberName,
        email,
        am: memberAm,
        year,
        receiptNumber: receipt.number,
        registrationFee,
        subscriptionFee: isSubscriptionLike ? subscriptionFee : amount,
        date: new Date(),
        city: null,
        paymentMethod: paymentMethod === 'cash' ? 'Μετρητά' : 'Τραπεζική κατάθεση',
        financerName: finSigner?.name || null,
        customItemLabel: customLabel,
        kindLabel: type === 'extraordinary' ? EXTRAORDINARY_KIND_LABEL : undefined,
        periodLabel: isSubscriptionLike ? undefined : '—',
        companyName: String(body?.companyName || '').trim() || null,
        companyAddress: String(body?.companyAddress || '').trim() || null,
        companyTaxId: String(body?.companyTaxId || '').trim() || null,
      })
      const pdfBase64 = Buffer.from(pdf).toString('base64')
      if (sendEmail && email) {
        const detail = isSubscriptionLike ? `${TYPE_LABELS[type]} ${year}` : (customLabel || TYPE_LABELS[type])
        const firstName = memberName.split(' ')[0] || 'μέλος'
        const tpl = manualReceiptEmailHtml(firstName, detail, finSigner?.engName || finSigner?.name || 'Culture for Change — Finance')
        emailSent = await sendOcEmail(email, tpl.subject, tpl.html, {
          from: FINANCE_FROM,
          replyTo: FINANCE_EMAIL,
          cc: RECEIPT_CC,
          attachments: [{ filename: `apodeixi-eispraxis-${receipt.number}.pdf`, content: pdfBase64 }],
        })
      }
      issuePdfBase64 = pdfBase64
    }

    // Η απόδειξη έφτασε στον παραλήπτη — κράτα την ημερομηνία αποστολής
    if (emailSent) {
      try { await markReceiptSent(receipt.documentId) } catch (err) {
        console.error('oc/receipts: markReceiptSent failed (non-fatal):', err)
      }
    }

    // Φάση Γ: γραμμή στο ΕΣΟΔΑ sheet (best-effort, awaited)
    let sheetSynced = false
    try {
      sheetSynced = await syncReceiptToSheet(receipt.documentId, {
        number: receipt.number,
        type,
        amount,
        registrationFee: registrationFee || null,
        subscriptionYear: isSubscriptionLike ? year : null,
        paymentDate: paymentDate || null,
        issueDate: athensToday(),
        memberName: memberName || null,
        payerName: String(body?.payerName || '').trim() || null,
        method: paymentMethod,
        emailSent,
        sentAt: emailSent ? new Date().toISOString() : null,
        typeLabel: TYPE_LABELS[type],
        pdfBase64: issuePdfBase64,
        pdfName: `${memberName || 'χωρίς όνομα'}_ΑΠ. ΕΙΣ. ${receipt.number}_${athensToday().split('-').reverse().join('-')}_${formatAmountForName(amount)}.pdf`,
      })
    } catch (err) {
      console.error('oc/receipts: sheet sync failed (non-fatal):', err)
    }

    // Learned alias: η επιβεβαίωση του Financer διδάσκει τον matcher
    const payerNameStr = String(body?.payerName || '').trim()
    if (payerNameStr && (memberDocId || memberName)) {
      try {
        await upsertAlias(payerNameStr, memberDocId, memberName || null)
      } catch (err) {
        console.error('oc/receipts: alias upsert failed (non-fatal):', err)
      }
    }

    return NextResponse.json({ ok: true, action: 'issue', number: receipt.number, emailSent, sheetSynced, registrySynced, ...(registryError && { registryError }), to: sendEmail ? email || null : null })
  } catch (err: any) {
    console.error('oc/receipts POST failed:', err)
    const msg = String(err?.message || '')
    if (msg.includes('not seeded')) {
      return NextResponse.json({ error: 'Η σειρά δεν έχει αρχικοποιηθεί — καταχώρησε πρώτα τον τελευταίο χειρόγραφο αριθμό' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Αποτυχία έκδοσης απόδειξης' }, { status: 502 })
  }
}
