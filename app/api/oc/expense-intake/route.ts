import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess, type OcSeat } from '@/lib/ocRoles'
import { effectiveSeat, OC_SEAT_MODE_COOKIE } from '@/lib/ocSeatMode'
import { parseInvoiceFilename, type ParsedInvoiceName } from '@/lib/invoiceFilename'
import { getSupplierAliases, lookupAlias, upsertSupplierAlias, type ExpenseCategory } from '@/lib/supplierAliases'
import { buildApprovedFilename } from '@/lib/invoiceFilename'
import { parseKiniseis } from '@/lib/bankStatement'
import { isExpenseClaimSupplier } from '@/lib/expenseClaims'
import { manualEntryNote } from '@/lib/manualExpenseNote'
import { strapiFetch } from '@/lib/strapiFetch'
import { financeWebApp } from '@/lib/financeWebApp'

/**
 * ΕΞΟΔΑ — ανάλυση παραστατικών του μήνα (ΜΟΝΟ ανάγνωση, καμία εγγραφή).
 *
 * POST {month, kiniseis?} →
 *   1. λίστα αρχείων του φακέλου Drive του μήνα (web app)
 *   2. ντετερμινιστικό parse του ονόματος (ΜΑΡΚ/αριθμός/ημερομηνία/ποσό)
 *   3. συμπλήρωση επωνυμίας/ΑΦΜ/κατηγορίας από το μητρώο προμηθευτών
 *   4. αντιστοίχιση με τις ΧΡΕΩΣΕΙΣ της τράπεζας — κύριο κλειδί το ΠΟΣΟ
 *      (απόφαση Financer)· σε ισοπαλία, oldest-first
 *   5. σήμανση όσων υπάρχουν ήδη ως expense (idempotency)
 *
 * Financer-gated. Η εγγραφή γίνεται μετά, με έγκριση (βήμα 3).
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
const WEBAPP_URL = process.env.FINANCE_SHEET_WEBAPP_URL
const WEBAPP_SECRET = process.env.FINANCE_SHEET_WEBAPP_SECRET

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

const webApp = financeWebApp

/**
 * GET ?month=YYYY-MM — τα εγκεκριμένα ΑΝΕΞΟΦΛΗΤΑ παραστατικά παλαιότερων
 * μηνών. Εμφανίζονται πριν την επικόλληση, ώστε ο/η Financer να ξέρει τι να
 * ψάξει στις κινήσεις (η ίδια λίστα που η Ανάλυση ταιριάζει αυτόματα ως
 * «Εξοφλήσεις παλαιότερων»). Μόνο ανάγνωση — κάθε θέση του ΔΣ.
 */
export async function GET(request: NextRequest) {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get('session')
  const decoded = sessionCookie ? verifyToken(sessionCookie.value) : null
  if (!decoded || decoded.type !== 'session') {
    return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) return NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 })
  const month = request.nextUrl.searchParams.get('month') || ''
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'Μη έγκυρος μήνας' }, { status: 400 })
  }
  const res = await strapi(
    `/expenses?filters[State][$eq]=approved&filters[PaymentMethod][$eq]=unpaid&filters[Month][$lt]=${month}`
    + '&sort[0]=Month:asc&pagination[limit]=200'
    + '&fields[0]=Aa&fields[1]=Month&fields[2]=SupplierName&fields[3]=DocNumber&fields[4]=DocRef&fields[5]=IssueDate&fields[6]=PayableAmount&fields[7]=FileId',
  )
  if (!res.ok) return NextResponse.json({ error: 'Αποτυχία ανάγνωσης' }, { status: 502 })
  const unpaid = (res.json?.data || []).map((e: any) => ({
    documentId: e.documentId, aa: e.Aa || null, month: e.Month,
    supplierName: e.SupplierName || null, docNumber: e.DocNumber || e.DocRef || null,
    issueDate: e.IssueDate || null, amount: Number(e.PayableAmount) || 0, hasFile: !!e.FileId,
  }))
  return NextResponse.json({ unpaid })
}

export async function POST(request: NextRequest) {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get('session')
  const decoded = sessionCookie ? verifyToken(sessionCookie.value) : null
  if (!decoded || decoded.type !== 'session') {
    return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) return NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 })
  const seatCookie = cookieStore.get('oc-last-seat')?.value as OcSeat | undefined
  const activeSeat: OcSeat | null =
    effectiveSeat(access.seats as OcSeat[], seatCookie, cookieStore.get(OC_SEAT_MODE_COOKIE)?.value)
  // Financer: όλη η ροή. IT: ΜΟΝΟ έγκριση χειροκίνητων γραμμών (χωρίς
  // αρχείο) — αφού ελέγξει τι έχει ήδη καταχωρηθεί και συνεννοηθεί με
  // τον/την Financer. Ο έλεγχος γίνεται εδώ, όχι μόνο στην οθόνη.
  if (activeSeat !== 'financer' && activeSeat !== 'it') {
    return NextResponse.json({ error: 'Μόνο ο/η Financer' }, { status: 403 })
  }
  if (!WEBAPP_URL || !WEBAPP_SECRET) {
    return NextResponse.json({ error: 'Δεν έχει ρυθμιστεί η σύνδεση με το ΕΣΟΔΑ-ΕΞΟΔΑ' }, { status: 500 })
  }

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }
  const month = String(body?.month || '')
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'Μη έγκυρος μήνας' }, { status: 400 })
  }

  /* Διόρθωση κατηγορίας σε ΕΓΚΕΚΡΙΜΕΝΟ έξοδο.

     Η μηνιαία εικόνα έλεγε «συμπλήρωσέ την στα Οικονομικά → Έξοδα», αλλά εκεί
     το πεδίο υπάρχει μόνο ΠΡΙΝ την έγκριση — μετά δεν υπήρχε πουθενά τρόπος
     (1/9/2026). Το αρχείο προς το λογιστήριο παράγεται από το Strapi, οπότε η
     διόρθωση εδώ φτάνει στον λογιστή· η στήλη του φύλλου ενημερώνεται χωριστά. */
  if (body?.action === 'setCategory') {
    const id = String(body?.id || '').replace(/[^a-z0-9]/gi, '')
    const category = String(body?.category || '').trim()
    const ALLOWED = ['Office Expenses', 'Services', 'Travel and Accommodation', 'Others']
    if (!id) return NextResponse.json({ error: 'Λείπει η εγγραφή' }, { status: 400 })
    if (category && !ALLOWED.includes(category)) {
      return NextResponse.json({ error: 'Άγνωστη κατηγορία' }, { status: 400 })
    }
    const r = await strapi(`/expenses/${id}`, 'PUT', { Category: category || null })
    if (!r.ok) {
      console.error('setCategory failed', r.status, id)
      return NextResponse.json({ error: 'Αποτυχία αποθήκευσης' }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  }

  /**
   * ΣΗΜΑΝΣΗ ΕΞΟΦΛΗΣΗΣ ΜΕ ΤΟ ΧΕΡΙ.
   *
   * Το PaymentMethod γραφόταν ΜΙΑ φορά, στην έγκριση, από τη χρέωση που
   * ταίριαξε εκείνη τη στιγμή. Όταν δεν ταίριαζε καμία — επειδή η χρέωση
   * δεν ήταν στην επικόλληση, ή επειδή δύο παραστατικά είχαν ΤΟ ΙΔΙΟ ποσό
   * και η μία χρέωση πήγε στο παλαιότερο (9.7 και 9.11 των 4,00 €) — η
   * γραμμή έμενε «ανεξόφλητη» για πάντα. Τίποτα δεν την ξανακοίταζε.
   *
   * Εδώ το λέει άνθρωπος. Γράφεται ΚΑΙ στο φύλλο, αλλιώς το λογιστήριο
   * συνεχίζει να βλέπει ανεξόφλητο.
   */
  if (body?.action === 'setPayment') {
    const id = String(body?.id || '').replace(/[^a-z0-9]/gi, '')
    const method = String(body?.paymentMethod || '').trim()
    const date = String(body?.paymentDate || '').trim()
    const ALLOWED = ['bank', 'cash', 'offset', 'unpaid']
    if (!id) return NextResponse.json({ error: 'Λείπει η εγγραφή' }, { status: 400 })
    if (!ALLOWED.includes(method)) {
      return NextResponse.json({ error: 'Άγνωστος τρόπος πληρωμής' }, { status: 400 })
    }
    // «Ανεξόφλητο» σημαίνει ότι δεν υπάρχει ημερομηνία — και αντίστροφα,
    // εξόφληση χωρίς ημερομηνία είναι η μισή πληροφορία που ξαναγεννά το ίδιο.
    if (method !== 'unpaid' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Χρειάζεται ημερομηνία πληρωμής' }, { status: 400 })
    }

    const cur = await strapi(`/expenses/${id}?fields[0]=DocNumber&fields[1]=DocRef&fields[2]=PayableAmount&fields[3]=Aa`)
    if (!cur.ok || !cur.json?.data) {
      return NextResponse.json({ error: 'Η δαπάνη δεν βρέθηκε' }, { status: 404 })
    }
    const row = cur.json.data
    const paymentDate = method === 'unpaid' ? null : date

    // Πρώτα το φύλλο: αν αποτύχει, η γραμμή μένει όπως ήταν και ο χρήστης
    // ξαναπροσπαθεί. Αντίστροφα θα έλεγε το Strapi «εξοφλήθηκε» και το
    // λογιστήριο θα έβλεπε άλλα.
    const sheet = await webApp('updateExpensePayment', {
      docRef: row.DocNumber || row.DocRef || row.Aa,
      amount: Number(row.PayableAmount) || 0,
      paymentDate,
      paymentMethod: method,
    })
    /**
     * «ΔΕΝ ΒΡΕΘΗΚΕ ΓΡΑΜΜΗ» ΔΕΝ ΕΙΝΑΙ ΑΠΟΤΥΧΙΑ — ΕΙΝΑΙ Η ΣΥΝΗΘΗΣ ΠΕΡΙΠΤΩΣΗ.
     *
     * Το updateExpensePayment ψάχνει γραμμή ΑΝΕΞΟΦΛΗΤΗ στο φύλλο. Μετρημένο
     * 7/10/2026 με μάρτυρα: η 8.9 Κληρόνομος, που ΕΙΧΕ εξοφληθεί από αυτό
     * ακριβώς το action στις 2/9, απαντά σήμερα «δεν βρέθηκε» όταν της
     * ξαναστείλεις τις ίδιες τιμές. Δηλαδή: μόλις η γραμμή αποκτήσει
     * πληρωμή, παύει να βρίσκεται.
     *
     * Άρα οι πέντε ανεξόφλητες του Σεπτεμβρίου είναι ΗΔΗ πληρωμένες στο
     * φύλλο — ανεξόφλητες μόνο στο Strapi, που είναι ό,τι βλέπει η οθόνη.
     * Το να σκάει εδώ η σήμανση σήμαινε ότι η ΜΟΝΗ βάση που είναι λάθος
     * είναι και η μόνη που δεν μπορούμε να διορθώσουμε.
     */
    const sheetMissing = /δεν βρέθηκε/i.test(String(sheet.error || ''))
    if (!sheet.ok && !sheetMissing) {
      console.error('setPayment: sheet update failed', sheet.error)
      return NextResponse.json(
        { error: `Το φύλλο ΕΞΟΔΑ δεν ενημερώθηκε: ${String(sheet.error || '').slice(0, 120)}` },
        { status: 502 })
    }

    const r = await strapi(`/expenses/${id}`, 'PUT', {
      PaymentMethod: method,
      PaymentDate: paymentDate,
    })
    if (!r.ok) {
      console.error('setPayment: strapi update failed', r.status, id)
      return NextResponse.json({ error: 'Το φύλλο ενημερώθηκε αλλά όχι η βάση — ενημέρωσε το IT' }, { status: 502 })
    }
    return NextResponse.json({ ok: true, aa: row.Aa || null, sheetUpdated: !sheetMissing })
  }

  if (body?.action === 'ackRecon') {
    const id = String(body?.id || '').replace(/[^a-z0-9]/gi, '')
    if (!id) return NextResponse.json({ error: 'Λείπει η εγγραφή' }, { status: 400 })
    const r = await strapi(`/expenses/${id}`, 'PUT', { ReconAcked: true })
    if (!r.ok) {
      const msg = String(r.json?.error?.message || '')
      if (/invalid key|ReconAcked/i.test(msg)) {
        return NextResponse.json({ error: 'Η σήμανση θα δουλέψει μόλις ανέβει το πεδίο στη βάση — ενημέρωσε το IT' }, { status: 409 })
      }
      return NextResponse.json({ error: 'Αποτυχία σήμανσης' }, { status: 502 })
    }
    return NextResponse.json({ ok: true })
  }

  if (body?.action === 'approve') {
    const items: any[] = Array.isArray(body?.items) ? body.items : []
    const settlements: any[] = Array.isArray(body?.settlements) ? body.settlements : []
    const manualCount = items.filter(it => String(it?.fileId || '').startsWith('manual-')).length
    // Το IT εγκρίνει ΜΟΝΟ χειροκίνητες γραμμές. Ο/η Ταμίας εγκρίνει τα δικά
    // του/της — και από 9/12/2026 ΚΑΙ τις χειροκίνητες: ένα παραστατικό που
    // δεν περνά από τη ροή (χωρίς αρχείο, όνομα αδιάβαστο) έστελνε τον/την
    // Ταμία στο it@ για μια γραμμή που ήξερε ο/η ίδιος/α. Η σήμανση στις
    // Σημειώσεις λέει ποιος την έκανε, άρα το ίχνος δεν χάνεται.
    if (activeSeat === 'it' && (manualCount !== items.length || settlements.length > 0)) {
      return NextResponse.json({ error: 'Το IT εγκρίνει μόνο χειροκίνητες καταχωρήσεις' }, { status: 403 })
    }
    return approveExpenses(month, body, decoded.memberId, activeSeat)
  }
  if (activeSeat !== 'financer') {
    return NextResponse.json({ error: 'Μόνο ο/η Financer' }, { status: 403 })
  }

  try {
    // 1) αρχεία του μήνα
    const listing = await webApp('listMonthInvoices', { month })
    if (!listing.ok) {
      return NextResponse.json({ error: listing.error || 'Αποτυχία ανάγνωσης φακέλου' }, { status: 502 })
    }
    const files: Array<{ id: string; name: string; url: string; size: number }> = listing.files || []

    // 2+3) parse + μητρώο προμηθευτών
    const aliases = await getSupplierAliases()

    // 5) ήδη καταχωρημένα (ανά όνομα αρχείου ή ΜΑΡΚ/αριθμό)
    const existingRes = await strapi(
      `/expenses?filters[Month][$eq]=${month}&filters[State][$eq]=approved&pagination[limit]=200` +
      '&fields[0]=Aa&fields[1]=FileName&fields[2]=Mark&fields[3]=DocNumber&fields[4]=State&fields[5]=PayableAmount&fields[6]=IssueDate'
    )
    const existing: any[] = existingRes.json?.data || []
    const existingByFile = new Map<string, any>()
    const existingByMark = new Map<string, any>()
    // (30/8) Και ανά αριθμό παραστατικού: οι backfilled γραμμές δεν έχουν
    // ούτε αρχείο ούτε ΜΑΡΚ (ξένοι προμηθευτές), κι έτσι ξαναγράφονταν
    const normDoc = (v: any) => String(v || '').toUpperCase().replace(/[^A-ZΑ-Ω0-9]/g, '')
    const digitsDoc = (v: any) => String(v || '').replace(/\D/g, '')
    const existingByDoc = new Map<string, any[]>()
    for (const e of existing) {
      if (e.FileName) existingByFile.set(e.FileName, e)
      if (e.Mark) existingByMark.set(e.Mark, e)
      for (const k of new Set([normDoc(e.DocNumber), digitsDoc(e.DocNumber)])) {
        if (k.length < 3) continue
        const arr = existingByDoc.get(k) || []
        arr.push(e)
        existingByDoc.set(k, arr)
      }
    }

    // 4) χρεώσεις τράπεζας (προαιρετικά)
    const kiniseisText = String(body?.kiniseis || '')
    let debits: Array<{ txnId: string; date: string; amount: number; reason: string; used?: boolean }> = []
    const warnings: string[] = []
    if (kiniseisText.trim()) {
      try {
        const parsed = parseKiniseis(kiniseisText)
        warnings.push(...parsed.warnings)
        debits = parsed.movements
          .filter(m => m.direction === 'debit')
          .map(d => ({ txnId: d.txnId, date: d.date, amount: d.amount, reason: d.reason }))
      } catch (err) {
        warnings.push('Δεν διαβάστηκαν οι κινήσεις — έλεγξε την επικόλληση')
      }
    }

    // αύξων αριθμός: συνέχεια από ό,τι υπάρχει ήδη στον μήνα
    const monthIdx = Number(month.split('-')[1])
    let nextSeq = 1
    for (const e of existing) {
      const m = /^\d+\.(\d+)$/.exec(String(e.Aa || ''))
      if (m) nextSeq = Math.max(nextSeq, Number(m[1]) + 1)
    }

    /**
     * ΟΙ ΑΙΤΙΟΛΟΓΗΣΕΙΣ ΤΩΝ ΕΞΟΔΟΛΟΓΙΩΝ — μία κλήση, όχι μία ανά γραμμή.
     *
     * Το μόνο νήμα ανάμεσα στη γραμμή εξόδου και στο εξοδολόγιο είναι ο
     * αριθμός μέσα στο όνομα του αρχείου (ΕΞ-2026-001). Όταν η πληρωμή
     * διέφερε από το ζητούμενο, ο λόγος τον οποίο έγραψε ο/η Financer ζει
     * στο PaymentNote — και μέχρι τώρα θα έπρεπε να ξαναγραφτεί με το χέρι
     * εδώ, ή να χαθεί.
     */
    const claimNotes = new Map<string, string>()
    const claimNums = Array.from(new Set(
      files
        .map(f => parseInvoiceFilename(f.name))
        .filter(x => isExpenseClaimSupplier(x.supplierHint) && x.docNumber)
        .map(x => String(x.docNumber)),
    ))
    if (claimNums.length) {
      const q = claimNums.map((n2, i) => `filters[ClaimNumber][$in][${i}]=${encodeURIComponent(n2)}`).join('&')
      const cr = await strapi(`/expense-claims?${q}&fields[0]=ClaimNumber&fields[1]=PaymentNote&pagination[limit]=200`)
      if (!cr.ok) {
        // Δεν σπάει η ανάλυση: η αιτιολόγηση είναι βοήθημα, όχι προϋπόθεση.
        console.error('expense-intake: claim notes lookup failed', cr.status)
      }
      for (const c of (cr.json?.data || [])) {
        const note = String(c.PaymentNote || '').trim()
        if (note) claimNotes.set(String(c.ClaimNumber), note)
      }
    }

    const rows = files.map((f) => {
      const parsed: ParsedInvoiceName = parseInvoiceFilename(f.name)
      const alias = parsed.supplierHint ? lookupAlias(parsed.supplierHint, aliases) : null
      let already = existingByFile.get(f.name) || (parsed.mark ? existingByMark.get(parsed.mark) : null)
      if (!already && parsed.docNumber) {
        const cands = existingByDoc.get(normDoc(parsed.docNumber)) || existingByDoc.get(digitsDoc(parsed.docNumber)) || []
        if (cands.length === 1) already = cands[0]
        else if (cands.length > 1) {
          // ίδιος αριθμός σε πολλές γραμμές (π.χ. μηνιαίο ενοίκιο «758»): προτίμησε
          // τη γραμμή χωρίς αρχείο που συμφωνεί σε ποσό, μετά σε ημερομηνία
          already = cands.find(c => !c.FileName && parsed.amount !== null && Math.abs(Number(c.PayableAmount) - (parsed.amount as number)) < 0.005)
            || cands.find(c => !c.FileName && parsed.issueDate && c.IssueDate === parsed.issueDate)
            || cands.find(c => !c.FileName)
            || cands[0]
        }
      }

      const docPrefix = alias?.docPrefix || '2.1'
      const docRef = [docPrefix, parsed.docNumber, parsed.mark].filter(Boolean).join('/')

      return {
        fileId: f.id,
        fileName: f.name,
        fileUrl: f.url,
        parsed: {
          mark: parsed.mark,
          docNumber: parsed.docNumber,
          issueDate: parsed.issueDate,
          amount: parsed.amount,
          grossAmount: parsed.grossAmount,
          withholding: parsed.withholding,
          supplierHint: parsed.supplierHint,
        },
        suggestion: {
          docRef,
          supplierName: alias?.supplierName || parsed.supplierHint || null,
          supplierTaxId: alias?.supplierTaxId || null,
          category: alias?.category || null,
          autoPaid: !!alias?.autoPaid,
          fromRegistry: !!alias,
          confirmations: alias?.confirmations || 0,
          claimNote: (parsed.docNumber && claimNotes.get(String(parsed.docNumber))) || null,
        },
        // hasFile=false → «σύνδεση»: το αρχείο δένεται στην υπάρχουσα γραμμή
        // αντί να δημιουργηθεί δεύτερη
        existing: already
          ? { documentId: already.documentId, aa: already.Aa, state: already.State, amount: already.PayableAmount, hasFile: !!already.FileName }
          : null,
      }
    })

    /* Η σειρά των γραμμών ΕΙΝΑΙ η σειρά του Α/Α: ο πελάτης αριθμεί όπως τις
       λαμβάνει. Το Drive τις επιστρέφει αλφαβητικά, οπότε το «Alpha bank…»
       της 31/8 έπαιρνε 8.7 και το «Zoom…» της 28/8 το 8.8 — αντίθετα από τη
       σύμβαση του φύλλου, όπου το Α/Α ακολουθεί την ημερομηνία έκδοσης
       (1/9/2026). Όσα δεν έχουν αναγνωρίσιμη ημερομηνία πάνε στο τέλος. */
    rows.sort((a, b) => {
      const da = a.parsed.issueDate || '9999-12-31'
      const db = b.parsed.issueDate || '9999-12-31'
      return da.localeCompare(db) || a.fileName.localeCompare(b.fileName, 'el')
    })

    /* Πέρασμα 3β: χρεώσεις που εξοφλούν παραστατικό προηγούμενου μήνα το
       οποίο ΕΧΕΙ ΗΔΗ καταχωρηθεί ως πληρωμένο, με ημερομηνία πληρωμής μέσα
       σε αυτόν τον μήνα.

       Χωρίς αυτό, η χρέωση έπεφτε στα «χωρίς παραστατικό»: το αρχείο ζει στον
       φάκελο του μήνα ΕΚΔΟΣΗΣ (σωστά) και το πέρασμα 3 κοιτά μόνο απλήρωτα.
       Συνέβαινε κάθε μήνα στο μηνιαίο τιμολόγιο που εκδίδεται στο τέλος του
       μήνα και πληρώνεται στις πρώτες μέρες του επόμενου (1/9/2026).

       Δεν κρύβεται: μένει ως ΕΝΗΜΕΡΩΣΗ ώστε να ελεγχθούν οι ημερομηνίες
       έκδοσης και πληρωμής — και κλείνει οριστικά με το ✕ (ReconAcked). */
    const settledRes = await strapi(
      `/expenses?filters[State][$eq]=approved&filters[Month][$lt]=${month}` +
      `&filters[PaymentMethod][$ne]=unpaid&filters[PaymentDate][$gte]=${month}-01&filters[PaymentDate][$lte]=${month}-31` +
      '&pagination[limit]=200&sort=PaymentDate:asc'
      // Επίτηδες ΧΩΡΙΣ λίστα fields: το ReconAcked μπορεί να μην έχει φτάσει
      // ακόμη στο Strapi Cloud, και ένα άγνωστο κλειδί ρίχνει ΟΛΟ το ερώτημα
      // με 400 «Invalid key» — η ενημέρωση θα χανόταν σιωπηλά (1/9/2026).
    )
    const settledEarlier: Array<{
      documentId: string; aa: string; month: string; supplierName: string | null
      docRef: string | null; amount: number; issueDate: string | null; paymentDate: string | null
      txnId: string | null; reason: string | null; hasFile: boolean
    }> = []
    for (const e of settledRes.json?.data || []) {
      const amt = Number(e.PayableAmount) || 0
      if (!(amt > 0)) continue
      const hit = debits.find(d => !d.used && Math.abs(d.amount - amt) < 0.005)
      if (hit) hit.used = true      // η χρέωση εξηγείται — δεν είναι «χωρίς παραστατικό»
      if (e.ReconAcked) continue    // έχει ήδη ελεγχθεί από άνθρωπο
      settledEarlier.push({
        documentId: e.documentId, aa: e.Aa, month: e.Month, supplierName: e.SupplierName || null,
        docRef: e.DocNumber || e.DocRef || null, amount: amt,
        issueDate: e.IssueDate || null, paymentDate: e.PaymentDate || null,
        txnId: hit?.txnId || null, reason: hit?.reason || null, hasFile: !!e.FileName,
      })
    }

    // ── Αντιστοίχιση με χρεώσεις ──
    /* ΚΑΝΟΝΑΣ ΠΟΥ ΔΕΝ ΣΠΑΕΙ ΠΟΤΕ: μια χρέωση δεν μπορεί να πληρώνει
       παραστατικό που δεν είχε ακόμη εκδοθεί. Χωρίς αυτό, ένα νέο τιμολόγιο
       ίδιου ποσού «κληρονομούσε» την πληρωμή του προηγούμενου (1/9/2026: το
       8.9 της 29/8 πήρε την πληρωμή 10/8 που ανήκε στο 7.9 του Ιουλίου). */
    const payable = (d: { date: string }, issueDate: string | null) =>
      !issueDate || String(d.date).slice(0, 10) >= String(issueDate).slice(0, 10)

    // Πέρασμα 1: ΠΟΣΟ (απόφαση Financer), oldest-first σε ισοπαλίες
    const matched: Record<string, { txnId: string; date: string; amount: number; reason: string; via: 'amount' | 'supplier' }> = {}
    const rowsWithAmount = rows
      .filter(r => !r.existing && r.parsed.amount !== null)
      .sort((a, b) => String(a.parsed.issueDate || '').localeCompare(String(b.parsed.issueDate || '')))
    for (const r of rowsWithAmount) {
      const hit = debits.find(d => !d.used && payable(d, r.parsed.issueDate)
        && Math.abs(d.amount - (r.parsed.amount as number)) < 0.005)
      if (hit) {
        hit.used = true
        matched[r.fileId] = { txnId: hit.txnId, date: hit.date, amount: hit.amount, reason: hit.reason, via: 'amount' }
      }
    }

    /* Πέρασμα 1β: ΕΝΑ ΤΙΜΟΛΟΓΙΟ ↔ ΠΟΛΛΕΣ ΧΡΕΩΣΕΙΣ.

       Η Alpha σταμάτησε να εκδίδει τιμολόγιο ανά μεταφορά: βγάζει ένα στο
       τέλος του μήνα, ενώ οι χρεώσεις μένουν ξεχωριστές στις κινήσεις. Το
       ποσό δεν ταιριάζει με καμία μεμονωμένη χρέωση, οπότε η οθόνη ανέφερε
       ΔΥΟ φορές το ίδιο πράγμα: «χρεώσεις χωρίς παραστατικό 14,00» και
       «παραστατικό χωρίς πληρωμή 14,00», χωρίς να τα συνδέει (1/9/2026).

       Εδώ γίνεται ΠΡΟΤΑΣΗ, όχι σιωπηλή αντιστοίχιση: το τελευταίο βήμα το
       κάνει άνθρωπος. Δύο πηγές:
         rule → ο προμηθευτής έχει σημανθεί «ενιαίο μηνιαίο τιμολόγιο»
         auto → χωρίς καμία ρύθμιση: χρεώσεις με ΤΗΝ ΙΔΙΑ αιτιολογία που
                αθροίζουν ακριβώς στο ποσό του τιμολογίου */
    const reasonKey = (t: string) => String(t || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLocaleUpperCase('el').replace(/[^A-ZΑ-Ω0-9]/g, '')

    interface Pairing {
      fileId: string
      fileName: string
      invoiceAmount: number | null
      supplierName: string | null
      source: 'rule' | 'auto'
      pattern: string | null
      charges: Array<{ txnId: string; date: string; amount: number; reason: string }>
      chargesTotal: number
      difference: number | null
      exact: boolean
    }
    const pairings: Pairing[] = []
    const reservedTxn = new Set<string>()
    const reservedFile = new Set<string>()

    const makePairing = (r: typeof rows[number], hits: typeof debits, source: 'rule' | 'auto', pattern: string | null, supplierName: string | null) => {
      const total = Math.round(hits.reduce((a, d) => a + d.amount, 0) * 100) / 100
      const inv = r.parsed.amount
      const exact = inv !== null && Math.abs(total - inv) < 0.005
      pairings.push({
        fileId: r.fileId, fileName: r.fileName, invoiceAmount: inv, supplierName, source, pattern,
        charges: hits.map(h => ({ txnId: h.txnId, date: h.date, amount: h.amount, reason: h.reason })),
        chargesTotal: total, difference: inv === null ? null : Math.round((total - inv) * 100) / 100, exact,
      })
      // Δεσμεύονται ώστε να μη διπλοεμφανίζονται ως «πρόβλημα» παρακάτω
      reservedFile.add(r.fileId)
      for (const h of hits) reservedTxn.add(h.txnId)
    }

    for (const r of rows) {
      if (r.existing || matched[r.fileId] || reservedFile.has(r.fileId)) continue
      const hint = r.parsed.supplierHint || r.suggestion.supplierName || ''
      const al = hint ? lookupAlias(hint, aliases) : null

      // (α) Ρυθμισμένος προμηθευτής: μοτίβο στην αιτιολογία
      if (al?.monthlyConsolidated) {
        const pattern = String(al.chargePattern || al.supplierName || '').trim()
        if (pattern) {
          const rx = new RegExp(pattern.split(/\s+/).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*'), 'i')
          const hits = debits.filter(d => !d.used && !reservedTxn.has(d.txnId)
            && payable(d, r.parsed.issueDate) && rx.test(d.reason))
          if (hits.length) { makePairing(r, hits, 'rule', pattern, al.supplierName); continue }
        }
      }

      // (β) Χωρίς ρύθμιση: χρεώσεις με την ΙΔΙΑ αιτιολογία που αθροίζουν ακριβώς
      if (r.parsed.amount === null) continue
      const groups = new Map<string, typeof debits>()
      for (const d of debits) {
        if (d.used || reservedTxn.has(d.txnId) || !payable(d, r.parsed.issueDate)) continue
        const k = reasonKey(d.reason)
        if (!k) continue
        if (!groups.has(k)) groups.set(k, [])
        groups.get(k)!.push(d)
      }
      for (const [, g] of groups) {
        if (g.length < 2) continue     // μία χρέωση την πιάνει ήδη το πέρασμα 1
        const total = Math.round(g.reduce((a, d) => a + d.amount, 0) * 100) / 100
        if (Math.abs(total - (r.parsed.amount as number)) < 0.005) {
          makePairing(r, g, 'auto', g[0].reason, al?.supplierName || r.parsed.supplierHint || null)
          break
        }
      }
    }

    // Πέρασμα 2: ΟΝΟΜΑ ΠΡΟΜΗΘΕΥΤΗ στην αιτιολογία, για όσα δεν έχουν ποσό
    // στο όνομα αρχείου («SΤRΑΡΙ», «ΖΟΟΜ.CΟΜ», «ΤΠΥ 110 ΚΛΗΡΟΝ…»).
    // Μοναδικό ταίριασμα μόνο — αν δύο χρεώσεις ταιριάζουν, αφήνεται στον
    // Financer αντί να μαντέψουμε.
    const norm = (t: string) => t
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLocaleUpperCase('el').replace(/[^A-ZΑ-Ω0-9]/g, '')
    for (const r of rows) {
      if (r.existing || matched[r.fileId]) continue
      const hint = norm(r.suggestion.supplierName || r.parsed.supplierHint || '')
      if (hint.length < 4) continue
      const cands = debits.filter(d => {
        if (d.used || !payable(d, r.parsed.issueDate)) return false
        const reason = norm(d.reason || '')
        return reason.includes(hint.slice(0, 8)) || hint.includes(reason.slice(0, 8))
      })
      if (cands.length === 1) {
        cands[0].used = true
        matched[r.fileId] = {
          txnId: cands[0].txnId, date: cands[0].date,
          amount: cands[0].amount, reason: cands[0].reason, via: 'supplier',
        }
      }
    }

    // Πέρασμα 3: ΕΞΟΦΛΗΣΕΙΣ ΠΑΛΑΙΟΤΕΡΩΝ παραστατικών — εγκεκριμένα έξοδα
    // οποιουδήποτε μήνα που είχαν μείνει απλήρωτα και πληρώνονται τώρα.
    const carriedRes = await strapi(
      '/expenses?filters[State][$eq]=approved&filters[PaymentMethod][$eq]=unpaid' +
      '&pagination[limit]=200&sort=IssueDate:asc' +
      '&fields[0]=Aa&fields[1]=Month&fields[2]=DocRef&fields[3]=SupplierName' +
      '&fields[4]=PayableAmount&fields[5]=IssueDate'
    )
    const carriedOver: Array<{
      documentId: string; aa: string; month: string; docRef: string | null
      supplierName: string | null; amount: number; issueDate: string | null
      txnId: string; paymentDate: string; reason: string
    }> = []
    for (const e of carriedRes.json?.data || []) {
      const amt = Number(e.PayableAmount) || 0
      if (!(amt > 0)) continue
      const hit = debits.find(d => !d.used && Math.abs(d.amount - amt) < 0.005)
      if (!hit) continue
      hit.used = true
      carriedOver.push({
        documentId: e.documentId, aa: e.Aa, month: e.Month, docRef: e.DocRef || null,
        supplierName: e.SupplierName || null, amount: amt, issueDate: e.IssueDate || null,
        txnId: hit.txnId, paymentDate: hit.date, reason: hit.reason,
      })
    }

    // Ασυμφωνία ποσού: όνομα αρχείου vs τράπεζα (εκεί πιάνονται τα λάθη
    // τύπου «Zoom 14,99 αντί 15,99»)
    const mismatches: Array<{ fileId: string; fileName: string; fromName: number; fromBank: number }> = []
    for (const r of rows) {
      const bank = matched[r.fileId]
      if (bank && r.parsed.amount !== null && Math.abs(bank.amount - r.parsed.amount) >= 0.005) {
        mismatches.push({
          fileId: r.fileId, fileName: r.fileName,
          fromName: r.parsed.amount, fromBank: bank.amount,
        })
      }
    }

    const leftoverDebits = debits.filter(d => !d.used && !reservedTxn.has(d.txnId))
    const unpaidInvoices = rows.filter(r => !r.existing && !matched[r.fileId] && !reservedFile.has(r.fileId))

    /* Πανομοιότυπες χρεώσεις σε μία γραμμή: «4 × 3,50 € · ΕΞΟΔΑ INSTANT
       TRANSF» αντί για τέσσερις ίδιες σειρές που κρύβουν το νόημα. */
    const groupedLeftovers = Object.values(
      leftoverDebits.reduce((acc: Record<string, { reason: string; amount: number; count: number; total: number; dates: string[]; txnIds: string[] }>, d) => {
        const k = `${reasonKey(d.reason)}|${d.amount}`
        if (!acc[k]) acc[k] = { reason: d.reason, amount: d.amount, count: 0, total: 0, dates: [], txnIds: [] }
        acc[k].count += 1
        acc[k].total = Math.round((acc[k].total + d.amount) * 100) / 100
        acc[k].dates.push(d.date)
        acc[k].txnIds.push(d.txnId)
        return acc
      }, {}),
    )

    return NextResponse.json({
      month,
      rows,
      matched,
      mismatches,
      carriedOver,
      pairings,
      reconciliation: {
        settledEarlier,
        groupedLeftovers,
        debitsWithoutInvoice: leftoverDebits.map(d => ({
          txnId: d.txnId, date: d.date, amount: d.amount, reason: d.reason,
        })),
        debitsWithoutInvoiceTotal: Math.round(leftoverDebits.reduce((s, d) => s + d.amount, 0) * 100) / 100,
        invoicesWithoutPayment: unpaidInvoices.map(r => ({
          fileName: r.fileName, amount: r.parsed.amount, issueDate: r.parsed.issueDate,
        })),
      },
      nextSeq,
      unmatchedDebits: debits.filter(d => !d.used).map(d => ({
        txnId: d.txnId, date: d.date, amount: d.amount, reason: d.reason,
      })),
      warnings,
      folderMissing: !!listing.folderMissing,
      folderUrl: listing.folderUrl || null,
      stats: {
        files: rows.length,
        alreadyRecorded: rows.filter(r => r.existing).length,
        fromRegistry: rows.filter(r => r.suggestion.fromRegistry).length,
        withDate: rows.filter(r => r.parsed.issueDate).length,
        bankMatched: Object.keys(matched).length,
      },
    })
  } catch (err) {
    console.error('expense-intake analyze failed:', err)
    return NextResponse.json({ error: 'Αποτυχία ανάλυσης' }, { status: 502 })
  }
}

/**
 * Έγκριση: για κάθε εγκεκριμένη γραμμή — Strapi expense → γραμμή ΕΞΟΔΑ
 * (η οποία επιστρέφει το Α/Α) → μετονομασία αρχείου στο Drive →
 * εκμάθηση προμηθευτή. Best-effort ανά γραμμή: μια αποτυχία δεν ρίχνει
 * τις υπόλοιπες, επιστρέφεται αναλυτικό αποτέλεσμα.
 */
async function approveExpenses(month: string, body: any, memberId: string, seat: OcSeat) {
  const items: any[] = Array.isArray(body?.items) ? body.items : []
  const settlements: any[] = Array.isArray(body?.settlements) ? body.settlements : []
  if (items.length === 0 && settlements.length === 0) {
    return NextResponse.json({ error: 'Καμία γραμμή προς έγκριση' }, { status: 400 })
  }

  // Εξοφλήσεις παλαιότερων παραστατικών: ενημέρωση υπάρχουσας γραμμής
  const settled: Array<{ documentId: string; ok: boolean; aa?: string; error?: string }> = []
  for (const st of settlements) {
    try {
      const upd = await webApp('updateExpensePayment', {
        docRef: st.docRef,
        amount: Number(st.amount),
        paymentDate: st.paymentDate,
        paymentMethod: st.paymentMethod || 'bank',
      })
      if (!upd.ok) throw new Error(upd.error || 'Αποτυχία ενημέρωσης γραμμής')
      const r = await strapi(`/expenses/${st.documentId}`, 'PUT', {
        PaymentMethod: st.paymentMethod || 'bank',
        PaymentDate: st.paymentDate,
        TransactionId: st.txnId || null,
      })
      if (!r.ok) console.error('settle: strapi update failed', r.status)
      settled.push({ documentId: st.documentId, ok: true, aa: upd.aa })
    } catch (err: any) {
      settled.push({ documentId: st.documentId, ok: false, error: err?.message || 'Αποτυχία' })
    }
  }

  const results: Array<{ fileId: string; ok: boolean; aa?: string; newName?: string; error?: string }> = []

  for (const it of items) {
    const fileId = String(it?.fileId || '')
    // Χειροκίνητη γραμμή (χωρίς αρχείο, από το «Προσθήκη» του intake):
    // ίδια ροή, αλλά χωρίς αρχείο και ΜΕ σήμανση στις Σημειώσεις — βάση και
    // ΕΞΟΔΑ — που ονομάζει την έδρα που την καταχώρησε (IT ή Ταμίας)
    const isManual = fileId.startsWith('manual-')
    const notes = isManual
      ? `${manualEntryNote(seat)}${it.notes ? ` — ${it.notes}` : ''}`
      : (it.notes || null)
    try {
      // Σύνδεση αρχείου με ΥΠΑΡΧΟΥΣΑ γραμμή (χωρίς αρχείο, π.χ. backfill):
      // μετονομασία με τα δεδομένα της γραμμής + FileId/FileName — τίποτα
      // άλλο δεν γράφεται (ούτε ΕΞΟΔΑ, ούτε νέα εγγραφή)
      if (it?.linkTo) {
        const ex = (await strapi(`/expenses/${it.linkTo}?fields[0]=Aa&fields[1]=SupplierName&fields[2]=DocNumber&fields[3]=Mark&fields[4]=IssueDate&fields[5]=PayableAmount&fields[6]=Withholding`)).json?.data
        if (!ex?.Aa || !ex?.IssueDate) throw new Error('Η υπάρχουσα γραμμή δεν βρέθηκε')
        const parsedName = parseInvoiceFilename(String(it.fileName || ''))
        const pay = Number(ex.PayableAmount) || 0
        const wh = Number(ex.Withholding) || 0
        const linkedName = buildApprovedFilename({
          aa: ex.Aa, subject: ex.SupplierName || null, docNumber: ex.DocNumber || null, mark: ex.Mark || null,
          date: String(ex.IssueDate), amount: pay, grossAmount: wh > 0 ? Math.round((pay + wh) * 100) / 100 : null, ext: parsedName.ext,
        })
        if (fileId) {
          const ren = await webApp('renameFile', { fileId, newName: linkedName })
          if (!ren.ok) console.error('expense link: rename failed', ren.error)
        }
        const upd = await strapi(`/expenses/${it.linkTo}`, 'PUT', { FileId: fileId || null, FileName: linkedName })
        if (!upd.ok) throw new Error('Αποτυχία σύνδεσης με την υπάρχουσα γραμμή')
        results.push({ fileId, ok: true, aa: ex.Aa, newName: linkedName })
        continue
      }
      if (!it?.issueDate) throw new Error('Λείπει ημερομηνία έκδοσης — μετονόμασε το αρχείο και ξανατρέξε την ανάλυση')
      /* Το 0 και το αρνητικό ΕΙΝΑΙ ποσά (εξοδολόγιο που έκλεισε στα μηδενικά ή
         άφησε χρέος στο μέλος). Ο έλεγχος είναι «υπάρχει αριθμός;». */
      const payable = Number(it?.payable)
      if (String(it?.payable ?? '').trim() === '' || !Number.isFinite(payable)) {
        throw new Error('Λείπει ποσό')
      }

      // 1) γραμμή στο ΕΞΟΔΑ — δίνει το επίσημο Α/Α
      /* Ο ίδιος κανόνας και στην εγγραφή: ό,τι κι αν έστειλε η οθόνη, πληρωμή
         πριν από την έκδοση δεν καταχωρείται ποτέ. */
      if (it.paymentDate && it.issueDate && String(it.paymentDate) < String(it.issueDate)) {
        results.push({ fileId: it.fileId, ok: false, error: `Η ημερομηνία πληρωμής (${it.paymentDate}) είναι πριν από την έκδοση (${it.issueDate})` })
        continue
      }

      const sheetRes = await webApp('appendExpense', {
        month,
        category: it.category || null,
        issueDate: it.issueDate,
        docRef: it.docRef || null,
        supplierName: it.supplierName || null,
        supplierTaxId: it.supplierTaxId || null,
        amount: payable,
        withholding: Number(it.withholding) || 0,
        paymentMethod: it.paymentMethod || 'unpaid',
        paymentDate: it.paymentDate || null,
        notes,
      })
      if (!sheetRes.ok) throw new Error(sheetRes.error || 'Αποτυχία εγγραφής στο ΕΞΟΔΑ')
      const aa: string = sheetRes.aa

      // 2) μετονομασία αρχείου: {Α/Α}_{όνομα που έδωσες}_{ΗΗ-ΜΜ-ΕΕΕΕ}
      let newName: string | undefined
      if (fileId && it.fileName && !isManual) {
        const parsed = parseInvoiceFilename(String(it.fileName))
        newName = buildApprovedFilename({
          aa,
          subject: it.supplierName || parsed.supplierHint || null,
          docNumber: it.docNumber || parsed.docNumber || null,
          mark: it.mark || parsed.mark || null,
          date: String(it.issueDate),
          amount: payable,
          // κρατήσεις → το όνομα κρατά και το σύνολο: «σύνολο→πληρωτέο»
          grossAmount: Number(it.withholding) > 0 ? Math.round((payable + Number(it.withholding)) * 100) / 100 : null,
          ext: parsed.ext,
        })
        const ren = await webApp('renameFile', { fileId, newName })
        if (!ren.ok) console.error('expense approve: rename failed', ren.error)
      }

      // 3) εγγραφή στο Strapi
      const created = await strapi('/expenses', 'POST', {
        Month: month,
        Aa: aa,
        IssueDate: it.issueDate,
        DocRef: it.docRef || null,
        DocNumber: it.docNumber || null,
        Mark: it.mark || null,
        SupplierName: it.supplierName || null,
        SupplierTaxId: it.supplierTaxId || null,
        Category: it.category || null,
        NetAmount: it.netAmount ? Number(it.netAmount) : null,
        VatAmount: it.vatAmount ? Number(it.vatAmount) : null,
        // `|| null` έριχνε ΚΑΙ το αρνητικό μαζί με το μηδέν (`-28.8 || null`
        // δίνει -28.8, αλλά `Number('') || null` δίνει null — η παγίδα είναι
        // το NaN): κρατάμε κάθε πεπερασμένο μη-μηδενικό, ώστε η υπερπληρωμή
        // εξοδολογίου να μη χάνει το ζητούμενο ποσό.
        Withholding: Number.isFinite(Number(it.withholding)) && Number(it.withholding) !== 0
          ? Number(it.withholding) : null,
        PayableAmount: payable,
        PaymentMethod: it.paymentMethod || 'unpaid',
        PaymentDate: it.paymentDate || null,
        TransactionId: it.txnId || null,
        Notes: notes,
        FileName: isManual ? null : (newName || it.fileName || null),
        FileId: isManual ? null : (fileId || null),
        State: 'approved',
        SheetSynced: true,
        ApprovedAt: new Date().toISOString(),
        ApprovedBy: `${seat}:${memberId}`,
      })
      if (!created.ok) console.error('expense approve: strapi create failed', created.status)

      // 4) εκμάθηση προμηθευτή — η επόμενη φορά έρχεται συμπληρωμένη
      if (it.supplierHint && it.supplierName) {
        await upsertSupplierAlias({
          hint: String(it.supplierHint),
          supplierName: String(it.supplierName),
          supplierTaxId: it.supplierTaxId || null,
          category: (it.category as ExpenseCategory) || null,
          autoPaid: !!it.autoPaid,
        })
      }

      results.push({ fileId, ok: true, aa, newName })
    } catch (err: any) {
      results.push({ fileId, ok: false, error: err?.message || 'Αποτυχία' })
    }
  }

  return NextResponse.json({
    ok: results.every(r => r.ok) && settled.every(s => s.ok),
    results,
    settled,
    approved: results.filter(r => r.ok).length,
    failed: results.filter(r => !r.ok).length,
  })
}
