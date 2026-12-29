import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken, generatePaymentClaimToken } from '@/lib/auth'
import { resolveOcAccess, getBoardRoster, getSeatHolder, isVoter, voteWeight, SEAT_LABELS, type OcSeat } from '@/lib/ocRoles'
import { sendDecisionToSheet, sheetsConfigured } from '@/lib/googleSheets'
import { sendOcEmail, approvedEmailHtml, approvedLegacyEmailHtml, applicationRejectedEmailHtml, paymentClaimUrl, COMMUNITY_FROM, COMMUNITY_EMAIL, FINANCE_EMAIL, ADMIN_EMAIL, sendOcEmailOrWarn } from '@/lib/ocEmails'
import { OC_LAST_SEAT_COOKIE } from '@/components/oc/ocPrefs'
import { strapiFetch } from '@/lib/strapiFetch'

/**
 * OC voting on membership applications (simplified v1).
 *
 * - Το ΔΣ είναι ΠΕΝΤΕ θέσεις (VOTING_SEATS). Το Admin δεν είναι μέλος του
 *   ΔΣ — στηρίζει το ΔΣ — και δεν ψηφίζει· ούτε το IT.
 * - Votes are blind: the UI shows WHO (which roles) voted, never what.
 * - Η αίτηση κρίνεται όταν ψηφίσουν ΟΛΑ τα μέλη με δικαίωμα ψήφου. Η ψήφος
 *   της Προέδρου (Συντονισμός) μετράει διπλά, άρα σύνολο 6: η ισοπαλία 3–3
 *   είναι εφικτή και κρατά την αίτηση εκκρεμή.
 * - IT και Admin είναι το δίχτυ ασφαλείας, όχι στάδιο έγκρισης: η ψήφος
 *   τους αποφασίζει αμέσως (καθολική απόφαση), για όταν κάποιος δεν ψηφίζει
 *   ή όταν έχει δώσει προφορική συγκατάθεση.
 * - On decision the Sheet row is moved too (web app action "decide");
 *   a Sheet failure never blocks the decision — Strapi is the source of
 *   truth and the response flags sheetSynced for manual follow-up.
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

const OVERRIDE_SEATS: OcSeat[] = ['it', 'admin']

interface VoteRecord {
  seats: OcSeat[]
  vote: 'approve' | 'reject'
  at: string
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
  try {
    json = await res.json()
  } catch {
    // empty body
  }
  return { ok: res.ok, status: res.status, json }
}

export async function POST(request: NextRequest) {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get('session')
  const decoded = sessionCookie ? verifyToken(sessionCookie.value) : null
  if (!decoded || decoded.type !== 'session') {
    return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) {
    return NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 })
  }

  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }
  const applicationId = String(body?.applicationId || '').replace(/[^a-z0-9]/gi, '')
  const vote = body?.vote === 'approve' ? 'approve' : body?.vote === 'reject' ? 'reject' : null
  if (!applicationId || !vote) {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }

  // Ο ρόλος με τον οποίο ΕΝΕΡΓΕΙ τώρα (επιλογή στο OC, httpOnly cookie) —
  // όχι όλοι οι ρόλοι που κατέχει. Ένα μέλος με IT+Financer που ενεργεί ως
  // Financer ψηφίζει σαν Financer· το override ισχύει ΜΟΝΟ όταν ενεργεί
  // ρητά ως IT ή Admin.
  //
  // ΔΕΝ ΠΕΡΝΑ ΑΠΟ ΤΟ effectiveSeat — ΕΠΙΤΗΔΕΣ, και είναι η μόνη εξαίρεση.
  // Όλες οι άλλες διαδρομές τιμούν το «ενεργώ ως»: το IT μπορεί να εκδώσει
  // απόδειξη ή να στείλει γράμμα φορώντας άλλη έδρα, γιατί αυτά είναι ΕΡΓΑΣΙΕΣ
  // της έδρας. Η ψήφος δεν είναι εργασία, είναι ΚΡΙΣΗ ΠΡΟΣΩΠΟΥ — και μια
  // ψηφοφορία πέντε ψηφοφόρων με βαρύτητες δεν αντέχει να ψηφίσει ο ένας για
  // τον άλλο, ούτε «με καταγραφή». Οπότε εδώ μετράει μόνο έδρα που ΚΑΤΕΧΕΙ.
  const seatCookie = cookieStore.get(OC_LAST_SEAT_COOKIE)?.value as OcSeat | undefined
  const activeSeat: OcSeat | null =
    seatCookie && access.seats.includes(seatCookie) ? seatCookie
      : access.seats.length === 1 ? access.seats[0] : null
  const isOverride = activeSeat !== null && OVERRIDE_SEATS.includes(activeSeat)

  /**
   * ΚΑΘΟΛΙΚΗ ΑΠΟΦΑΣΗ ΜΟΝΟ ΜΕ ΡΗΤΗ ΕΠΙΒΕΒΑΙΩΣΗ.
   *
   * Το παράθυρο της οθόνης είναι η ερώτηση· αυτό εδώ είναι η εγγύηση. Χωρίς
   * `confirmOverride` — που το στέλνει ΜΟΝΟ το κουμπί «… για όλους» — η ψήφος
   * ως IT/Admin δεν γράφει τίποτα: ούτε παλιά καρτέλα, ούτε άλλη οθόνη, ούτε
   * διπλό κλικ φτάνουν στο γράμμα έγκρισης. Ελέγχεται ΠΡΙΝ διαβαστεί η αίτηση,
   * ώστε η άρνηση να μην αγγίζει καθόλου τα δεδομένα. (5/11/2026)
   */
  if (isOverride && body?.confirmOverride !== true) {
    return NextResponse.json({
      error: `Ως ${SEAT_LABELS[activeSeat!]} η ψήφος σου αποφασίζει για όλους — χρειάζεται ρητή επιβεβαίωση. Ανανέωσε τη σελίδα και δοκίμασε ξανά.`,
      needsOverrideConfirm: true,
    }, { status: 409 })
  }

  // populate=Photo: στο Strapi v5 τα media ΔΕΝ έρχονται χωρίς ρητό populate,
  // και η ύπαρξη φωτογραφίας είναι αυτή που ξεχωρίζει τις μεταφερμένες αιτήσεις
  const appRes = await strapi(`/membership-applications/${applicationId}?populate=Photo`)
  const app = appRes.json?.data
  if (!app) {
    return NextResponse.json({ error: 'Η αίτηση δεν βρέθηκε' }, { status: 404 })
  }
  if (app.ApplicationState !== 'submitted') {
    return NextResponse.json(
      { error: 'Η αίτηση έχει ήδη κριθεί', state: app.ApplicationState },
      { status: 409 }
    )
  }

  const votes: Record<string, VoteRecord> =
    app.Votes && typeof app.Votes === 'object' && !Array.isArray(app.Votes) ? { ...app.Votes } : {}
  votes[decoded.memberId] = {
    seats: activeSeat ? [activeSeat] : access.seats,
    vote,
    at: new Date().toISOString(),
  }

  let finalState: 'approved' | 'rejected' | null = null
  let decisionBy = ''

  if (isOverride) {
    // IT/Admin (ενεργός ρόλος): η ψήφος αντικαθιστά όλες τις ψήφους (v1)
    finalState = vote === 'approve' ? 'approved' : 'rejected'
    decisionBy = `OC — ${SEAT_LABELS[activeSeat!]} (καθολική απόφαση)`
  } else {
    const roster = await getBoardRoster()
    // ΜΟΝΟ όσοι έχουν δικαίωμα ψήφου: το Admin δεν κρατά την αίτηση όμηρο
    const voters = roster.filter(r => isVoter(r.seats))
    const allVoted = voters.length > 0 && voters.every(r => votes[r.memberDocumentId])
    if (allVoted) {
      // Η καταμέτρηση διατρέχει τους ΨΗΦΟΦΟΡΟΥΣ, όχι το αντικείμενο votes:
      // έτσι μια παλιά ψήφος από θέση που δεν ψηφίζει πια δεν μετράει, και
      // το βάρος βγαίνει από τις θέσεις του μέλους στο μητρώο.
      const tally = voters.reduce(
        (t, r) => { t[votes[r.memberDocumentId].vote] += voteWeight(r.seats); return t },
        { approve: 0, reject: 0 } as Record<'approve' | 'reject', number>
      )
      if (tally.approve > tally.reject) finalState = 'approved'
      else if (tally.reject > tally.approve) finalState = 'rejected'
      // Ισοψηφία: παραμένει submitted — IT/Admin λύνει
      decisionBy = finalState ? `OC — ψηφοφορία ΔΣ (${tally.approve}-${tally.reject})` : ''
    }
  }

  const update: Record<string, any> = { Votes: votes }
  if (finalState) {
    update.ApplicationState = finalState
    update.DecisionDate = new Date().toISOString()
    update.DecisionBy = decisionBy
  }
  const put = await strapi(`/membership-applications/${applicationId}`, 'PUT', update)
  if (!put.ok) {
    return NextResponse.json({ error: 'Αποτυχία καταχώρησης ψήφου' }, { status: 502 })
  }

  // Sheet: μεταφορά γραμμής (best-effort — δεν μπλοκάρει την απόφαση)
  let sheetSynced: boolean | null = null
  if (finalState && app.Email) {
    if (sheetsConfigured()) {
      try {
        await sendDecisionToSheet(String(app.Email).trim(), finalState)
        sheetSynced = true
      } catch (err) {
        console.error('vote: sheet decide failed:', err)
        sheetSynced = false
      }
    } else {
      sheetSynced = false
    }
  }

  // Έγκριση → email στον αιτούντα με ευχαριστίες + οδηγίες πληρωμής
  // (δομή — τα στοιχεία τράπεζας/ποσό οριστικοποιούνται στο lib/ocEmails)
  // Await — σε serverless το fire-and-forget email συχνά δεν προλαβαίνει να φύγει
  if (finalState === 'approved' && app.Email) {
    const claim = paymentClaimUrl(generatePaymentClaimToken(app.documentId))
    // Υπογραφή: ο/η τρέχων κάτοχος της θέσης Community — όχι hardcoded όνομα
    const signer = await getSeatHolder('community')
    const signerName = signer?.engName || signer?.name || 'Culture for Change — Community'
    // Αίτηση χωρίς φωτογραφία = μεταφερμένη από την παλιά φόρμα Google: το
    // email ζητά επιπλέον φωτογραφία προφίλ και στοιχεία τιμολόγησης
    const template = app.Photo ? approvedEmailHtml : approvedLegacyEmailHtml
    const tpl = template(String(app.FirstName || '').trim() || 'μέλος', claim, signerName)
    // Κοινοποίηση σε Οικονομικά, Admin και Κοινότητα: η έγκριση ανοίγει
    // εκκρεμότητα πληρωμής που την παρακολουθούν και οι τρεις — ισχύει και για
    // το κανονικό και για το «παλιάς φόρμας» πρότυπο.
    await sendOcEmailOrWarn('applications/vote: έγκριση αίτησης', String(app.Email).trim(), tpl.subject, tpl.html, {
      from: COMMUNITY_FROM, replyTo: COMMUNITY_EMAIL,
      cc: [FINANCE_EMAIL, ADMIN_EMAIL, COMMUNITY_EMAIL],
    })
  }

  // Απόρριψη → και αυτός ο άνθρωπος παίρνει απάντηση.
  //
  // Μέχρι τις 24/12/2026 δεν έπαιρνε ΤΙΠΟΤΑ: η κατάσταση άλλαζε στο Strapi, η
  // γραμμή μετακινιόταν στο Μητρώο και η συζήτηση τελείωνε στη σιωπή. Το είχαν
  // και οι Ομάδες Εργασίας σωστό (joinRejectedEmail) — έλειπε μόνο εδώ, και
  // φάνηκε μία φορά σε έναν χρόνο, γι' αυτό δεν το πρόσεξε κανείς.
  //
  // Κοινοποίηση: Οικονομικά, Admin και Community — ίδια με την έγκριση.
  // Η πρώτη γραφή άφηνε έξω τα Οικονομικά με το σκεπτικό ότι η απόρριψη δεν
  // ανοίγει οικονομική εκκρεμότητα· απόφαση Yoryos 29/12/2026: και οι τρεις
  // θέσεις βλέπουν κάθε απόφαση επί αιτήσεων, όχι μόνο όσες φέρνουν χρήμα.
  if (finalState === 'rejected' && app.Email) {
    const signer = await getSeatHolder('community')
    const signerName = signer?.engName || signer?.name || 'Culture for Change — Community'
    const tpl = applicationRejectedEmailHtml({
      firstName: String(app.FirstName || '').trim() || 'μέλος',
      // Η σφραγίδα παίρνει την ώρα ΤΟΥ ΓΕΓΟΝΟΤΟΣ: η απόφαση μόλις γράφτηκε
      // παραπάνω σε αυτό το ίδιο request, οπότε εδώ το «τώρα» είναι σωστό.
      decisionDate: (update.DecisionDate as string) || null,
      signerName,
    })
    await sendOcEmailOrWarn('applications/vote: απόρριψη αίτησης', String(app.Email).trim(), tpl.subject, tpl.html, {
      from: COMMUNITY_FROM, replyTo: COMMUNITY_EMAIL,
      cc: [FINANCE_EMAIL, ADMIN_EMAIL, COMMUNITY_EMAIL],
    })
  }

  // Ρόλοι που έχουν ψηφίσει (ποτέ ΤΙ ψήφισαν)
  const votedSeats = Array.from(
    new Set(Object.values(votes).flatMap(v => v.seats))
  ).map(s => SEAT_LABELS[s as OcSeat] || s)

  return NextResponse.json({
    ok: true,
    state: finalState || 'submitted',
    myVote: vote,
    votedSeats,
    ...(finalState && { sheetSynced }),
  })
}
