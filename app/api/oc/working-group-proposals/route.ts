import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess, type OcSeat } from '@/lib/ocRoles'
import { effectiveSeat, OC_SEAT_MODE_COOKIE } from '@/lib/ocSeatMode'
import { canArchive, statusPatch, PROPOSAL_STATUSES, type ProposalStatus } from '@/lib/workingGroupProposals'
import { strapiFetch } from '@/lib/strapiFetch'
import {
  groupPayloadFromProposal, uniqueSlug, nextSortOrder, blockingReason, composeDescription,
} from '@/lib/workingGroupCreation'
import { groupApprovedEmail, groupRejectedEmail } from '@/lib/workingGroupEmails'
import { sendOcEmailOrWarn, COMMUNITY_FROM, IT_EMAIL, ADMIN_EMAIL } from '@/lib/ocEmails'
import { PUBLIC_SITE_URL } from '@/lib/siteUrl'
import { groupManageUrl } from '@/lib/workingGroupManage'

/**
 * ΠΡΟΤΑΣΕΙΣ ΝΕΩΝ ΟΜΑΔΩΝ ΕΡΓΑΣΙΑΣ — ανάγνωση για όλο το ΔΣ, απόφαση από
 * Συντονισμό, Κοινότητα και IT.
 *
 * Γιατί ΟΧΙ μόνο IT (όπως στα αιτήματα ιστοτόπου): εκεί η κατάσταση είναι
 * τεχνική εκκρεμότητα· εδώ είναι ΚΡΙΣΗ για το αν γεννιέται ομάδα του
 * δικτύου. Το IT μένει μέσα ως δίχτυ ασφαλείας, όχι ως κριτής.
 *
 * ΤΟ ΓΡΑΜΜΑ ΣΤΟΝ ΠΡΟΤΕΙΝΟΝΤΑ, ΑΝΑΘΕΩΡΗΜΕΝΟ 3/12/2026. Ως τότε εδώ έγραφε
 * ότι δεν στέλνεται ΚΑΝΕΝΑ αυτόματο γράμμα, γιατί η κρίση θέλει ανθρώπινα
 * λόγια. Τα λόγια γράφτηκαν (lib/workingGroupEmails) και η απόφαση χωρίστηκε:
 *
 *   ΕΓΚΡΙΣΗ  → φεύγει ΜΟΝΗ ΤΗΣ. Τη στιγμή της έγκρισης η ομάδα είναι ήδη
 *              ορατή σε όλο το δίκτυο· ο συντονιστής δεν γίνεται να είναι ο
 *              τελευταίος που το μαθαίνει.
 *   ΑΠΟΡΡΙΨΗ → ΜΟΝΟ με κουμπί, ώστε να προηγηθεί ένα τηλέφωνο.
 */

const DECIDING_SEATS: OcSeat[] = ['coordinator', 'community', 'it']

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

async function strapi(path: string, method: string = 'GET', data?: any) {
  const res = await strapiFetch(`${STRAPI_URL}/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${STRAPI_API_TOKEN}`,
      ...(data !== undefined && { 'Content-Type': 'application/json' }),
    },
    ...(data !== undefined && { body: JSON.stringify({ data }) }),
    cache: 'no-store',
  })
  let json: any = null
  try { json = await res.json() } catch { /* 204 */ }
  return { ok: res.ok, status: res.status, json }
}

async function authorize(needWrite: boolean) {
  const store = await cookies()
  const token = store.get('session')?.value
  const decoded = token ? verifyToken(token) : null
  if (!decoded || decoded.type !== 'session') {
    return { error: NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 }) }
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) return { error: NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 }) }
  const seatCookie = store.get('oc-last-seat')?.value as OcSeat | undefined
  const activeSeat = effectiveSeat(
    access.seats as OcSeat[], seatCookie, store.get(OC_SEAT_MODE_COOKIE)?.value)
  if (needWrite && (!activeSeat || !DECIDING_SEATS.includes(activeSeat))) {
    return {
      error: NextResponse.json(
        { error: 'Την πρόταση κρίνουν Συντονισμός, Κοινότητα ή IT' }, { status: 403 }),
    }
  }
  return { memberId: decoded.memberId, activeSeat }
}

const FIELDS =
  'fields[0]=Title&fields[1]=Theme&fields[2]=Goal&fields[3]=MoreInfo'
  + '&fields[4]=ContactPerson&fields[5]=ProposerName&fields[6]=ProposerEmail'
  + '&fields[7]=Phone&fields[8]=Facebook&fields[9]=Links&fields[10]=MemberAm'
  + '&fields[11]=Status&fields[12]=Notes&fields[13]=Archived&fields[14]=ArchivedAt'
  + '&fields[15]=DecidedAt&fields[16]=NotifiedAt&fields[17]=SubmittedAt'
  + '&fields[18]=DecisionNotifiedAt'
  + '&populate[CreatedGroup][fields][0]=Name&populate[CreatedGroup][fields][1]=Slug'

/**
 * Η ΔΗΜΙΟΥΡΓΙΑ ΤΗΣ ΟΜΑΔΑΣ — ΕΝΑ ΚΛΙΚ, ΤΡΙΑ ΣΥΣΤΗΜΑΤΑ, ΧΩΡΙΣΤΗ ΑΝΑΦΟΡΑ.
 *
 * Η σειρά είναι σκόπιμη: πρώτα γεννιέται η ομάδα (αυτό θέλει ο χρήστης),
 * μετά συνδέεται με την πρόταση. Αν πέσει το δεύτερο, η ομάδα ΥΠΑΡΧΕΙ και
 * το λέμε ρητά με το όνομά της — αλλιώς το επόμενο κλικ φτιάχνει δεύτερη.
 *
 * ΜΑΡΤΥΡΑΣ ΠΡΙΝ ΤΗ ΓΡΑΦΗ: αν υπάρχει ήδη ομάδα με το ίδιο όνομα, δεν
 * δημιουργείται άλλη — συνδέεται η υπάρχουσα. Έτσι μια μισοτελειωμένη
 * προηγούμενη προσπάθεια επισκευάζεται με το ίδιο κουμπί.
 */
async function createGroupFromProposal(documentId: string, row: any) {
  const already = row?.CreatedGroup?.documentId || null
  const blocked = blockingReason(row, !!already)
  if (blocked) return { ok: false as const, status: 409, error: blocked }

  // ΟΛΕΣ οι ομάδες, και οι αδημοσίευτες: το status=draft δίνει κάθε έγγραφο,
  // άρα η διεύθυνση δεν συγκρούεται με ομάδα που απλώς δεν φαίνεται.
  const list = await strapi(
    '/working-groups?pagination[limit]=200&status=draft'
    + '&fields[0]=Name&fields[1]=Slug&fields[2]=SortOrder')
  if (!list.ok) {
    return { ok: false as const, status: 502,
      error: `Δεν μπόρεσα να διαβάσω τις υπάρχουσες ομάδες (HTTP ${list.status}) — τίποτα δεν δημιουργήθηκε` }
  }
  const groups: any[] = list.json?.data || []

  const title = String(row.Title || '').trim()
  const twin = groups.find(g => String(g.Name || '').trim() === title)
  if (twin) {
    const linked = await strapi(`/working-group-proposals/${documentId}`, 'PUT',
      { CreatedGroup: { connect: [twin.documentId] } })
    return { ok: true as const, groupDocId: twin.documentId, slug: twin.Slug,
      name: twin.Name, reused: true, proposalLinked: linked.ok, coordinatorSet: null }
  }

  // Ο συντονιστής είναι ΤΟ ΜΕΛΟΣ ΠΟΥ ΠΡΟΤΕΙΝΕ. Δύο τρόποι ταυτοποίησης,
  // γιατί ο ΑΜ μπορεί να λείπει από παλιά πρόταση· το email είναι το εφεδρικό.
  let coordinatorDocId: string | null = null
  const am = Number(row.MemberAm)
  if (Number.isFinite(am) && am > 0) {
    const r = await strapi(`/members?filters[AM][$eq]=${am}&fields[0]=AM&pagination[limit]=1`)
    coordinatorDocId = r.json?.data?.[0]?.documentId || null
  }
  if (!coordinatorDocId && row.ProposerEmail) {
    const r = await strapi(
      `/members?filters[Email][$eqi]=${encodeURIComponent(String(row.ProposerEmail))}`
      + '&fields[0]=Email&pagination[limit]=1')
    coordinatorDocId = r.json?.data?.[0]?.documentId || null
  }

  const payload = groupPayloadFromProposal(row, {
    slug: uniqueSlug(title, groups.map(g => g.Slug)),
    coordinatorDocId,
    sortOrder: nextSortOrder(groups),
    publishedAt: new Date().toISOString(),
  })

  const created = await strapi('/working-groups', 'POST', payload)
  if (!created.ok) {
    return { ok: false as const, status: created.status,
      error: created.status === 403
        ? 'Το διακριτικό του site δεν έχει δικαίωμα create στις «Ομάδες Εργασίας» — Strapi Cloud → Settings → API Tokens'
        : `Η δημιουργία της ομάδας απέτυχε (HTTP ${created.status}) — τίποτα δεν δημιουργήθηκε` }
  }
  const groupDocId = created.json?.data?.documentId || ''

  const linked = await strapi(`/working-group-proposals/${documentId}`, 'PUT',
    { CreatedGroup: { connect: [groupDocId] } })

  return {
    ok: true as const,
    groupDocId,
    slug: created.json?.data?.Slug || payload.Slug,
    name: payload.Name,
    reused: false,
    proposalLinked: linked.ok,
    coordinatorSet: !!coordinatorDocId,
  }
}

/**
 * ΤΟ ΓΡΑΜΜΑ ΠΡΟΣ ΤΟΝ ΠΡΟΤΕΙΝΟΝΤΑ — ΜΙΑ ΦΟΡΑ, ΜΙΑ ΔΙΑΔΡΟΜΗ.
 *
 * Η ΕΓΚΡΙΣΗ φεύγει ΜΟΝΗ ΤΗΣ: τη στιγμή που εγκρίνεται, η ομάδα είναι ήδη
 * ορατή σε όλο το δίκτυο με το κείμενο της αίτησης — ο συντονιστής δεν
 * γίνεται να είναι ο τελευταίος που το μαθαίνει.
 *
 * Η ΑΠΟΡΡΙΨΗ ΔΕΝ φεύγει ποτέ μόνη της: θέλει κάποιον να διαλέξει τη στιγμή
 * και, όπως ζητήθηκε (3/12/2026), να προηγηθεί ένα τηλέφωνο. Αυτόματο
 * γράμμα απόρριψης είναι ο τρόπος να χάσεις μέλος.
 *
 * ΤΟ DecisionNotifiedAt ΕΙΝΑΙ Η ΣΦΡΑΓΙΔΑ: γράφεται ΜΟΝΟ αν το γράμμα έφυγε,
 * και φράζει κάθε δεύτερη αποστολή — από το κουμπί ή από οπουδήποτε.
 */
async function notifyProposer(documentId: string, row: any) {
  /* ΟΧΙ το NotifiedAt: εκείνο είναι η ΠΑΡΑΛΑΒΗ της πρότασης, γραμμένη από
     το app/api/working-groups/propose κλάσματα μετά την υποβολή. Αν φύλαγε
     αυτό το γράμμα, καμία πρόταση δεν θα ειδοποιούνταν ποτέ για την κρίση
     της — γεννιούνται όλες «ειδοποιημένες» (3/12/2026). */
  if (row?.DecisionNotifiedAt) {
    return { ok: false as const, status: 409,
      error: `Το γράμμα της κρίσης έχει ήδη σταλεί (${row.DecisionNotifiedAt})` }
  }
  const status = row?.Status
  if (status !== 'approved' && status !== 'rejected') {
    return { ok: false as const, status: 409, error: 'Γράμμα στέλνεται μόνο για κριμένη πρόταση' }
  }
  const email = String(row?.ProposerEmail || '').trim()
  if (!email) return { ok: false as const, status: 409, error: 'Η πρόταση δεν έχει email προτείνοντα' }

  const name = String(row?.ProposerName || '')
  const groupName = String(row?.CreatedGroup?.Name || row?.Title || '')

  let tpl: { subject: string; html: string }
  if (status === 'approved') {
    const slug = row?.CreatedGroup?.Slug
    /* Χωρίς ομάδα δεν υπάρχει σελίδα διαχείρισης — και το γράμμα της
       έγκρισης είναι ΟΛΟ ένας σύνδεσμος προς αυτήν. */
    if (!slug) {
      return { ok: false as const, status: 409,
        error: 'Δεν υπάρχει ακόμη ομάδα — πάτα πρώτα «Δημιουργία ομάδας»' }
    }
    tpl = groupApprovedEmail({
      proposerName: name,
      groupName,
      manageUrl: groupManageUrl(PUBLIC_SITE_URL, String(slug)),
      description: composeDescription(row),
    })
  } else {
    tpl = groupRejectedEmail({
      proposerName: name,
      groupName,
      groupsUrl: `${PUBLIC_SITE_URL}/profile#working-groups`,
    })
  }

  /* ΚΟΙΝΟΠΟΙΗΣΗ σε it@ και hello@ (3/12/2026): η κρίση μιας πρότασης είναι
     απόφαση του δικτύου, όχι ιδιωτική αλληλογραφία — και όποιος δεχτεί
     απάντηση από τον προτείνοντα πρέπει να ξέρει τι διάβασε εκείνος. */
  const sent = await sendOcEmailOrWarn(
    `working-group-proposal ${status}`, email, tpl.subject, tpl.html,
    { from: COMMUNITY_FROM, cc: [IT_EMAIL, ADMIN_EMAIL] })
  if (!sent) {
    return { ok: false as const, status: 502,
      error: 'Το γράμμα ΔΕΝ στάλθηκε — τίποτα δεν σφραγίστηκε, ξαναδοκίμασε' }
  }

  const now = new Date().toISOString()
  const stamp = await strapi(`/working-group-proposals/${documentId}`, 'PUT', { DecisionNotifiedAt: now })
  return { ok: true as const, notifiedAt: now, to: email, stamped: stamp.ok }
}

export async function GET() {
  const auth = await authorize(false)
  if ('error' in auth) return auth.error
  if (!STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ error: 'Σφάλμα διαμόρφωσης' }, { status: 500 })
  }
  const r = await strapi(`/working-group-proposals?sort=createdAt:desc&pagination[limit]=200&${FIELDS}`)
  if (!r.ok) {
    // Η συλλογή μπορεί να μην έχει βγει ακόμη στο Strapi Cloud — το κουτί
    // ανοίγει με εξήγηση αντί να ρίξει τη σελίδα.
    return NextResponse.json({ proposals: [], unavailable: true })
  }
  return NextResponse.json({
    proposals: r.json?.data || [],
    canManage: !!auth.activeSeat && DECIDING_SEATS.includes(auth.activeSeat),
  })
}

export async function PUT(request: NextRequest) {
  const auth = await authorize(true)
  if ('error' in auth) return auth.error
  if (!STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ error: 'Σφάλμα διαμόρφωσης' }, { status: 500 })
  }

  let body: any
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }
  const documentId = String(body?.documentId || '').replace(/[^a-z0-9]/gi, '')
  if (!documentId) return NextResponse.json({ error: 'Λείπει η πρόταση' }, { status: 400 })

  const current = await strapi(`/working-group-proposals/${documentId}?${FIELDS}`)
  if (!current.ok || !current.json?.data) {
    return NextResponse.json({ error: 'Η πρόταση δεν βρέθηκε' }, { status: 404 })
  }
  const row = current.json.data
  const patch: Record<string, any> = {}

  if (body.status !== undefined) {
    if (!PROPOSAL_STATUSES.includes(body.status)) {
      return NextResponse.json({ error: 'Άγνωστη κατάσταση' }, { status: 400 })
    }
    Object.assign(patch, statusPatch(body.status as ProposalStatus))
  }

  if (body.archived !== undefined) {
    const wanted = !!body.archived
    const statusAfter = patch.Status ?? row.Status
    if (wanted && !canArchive(statusAfter)) {
      return NextResponse.json(
        { error: 'Αρχειοθετείται μόνο πρόταση που κρίθηκε' }, { status: 409 })
    }
    patch.Archived = wanted
    patch.ArchivedAt = wanted ? new Date().toISOString() : null
  }

  if (body.notes !== undefined) patch.Notes = String(body.notes || '').trim() || null

  if (!Object.keys(patch).length) {
    return NextResponse.json({ error: 'Καμία αλλαγή' }, { status: 400 })
  }

  const put = await strapi(`/working-group-proposals/${documentId}`, 'PUT', patch)
  if (!put.ok) {
    return NextResponse.json({ error: 'Το Strapi απέρριψε την αλλαγή' }, { status: 502 })
  }

  /* Η ΕΓΚΡΙΣΗ ΓΕΝΝΑ ΤΗΝ ΟΜΑΔΑ — ΑΛΛΑ ΔΕΝ ΜΙΛΑ ΣΕ ΚΑΝΕΝΑΝ.
   *
   * Η αποτυχία της δημιουργίας ΔΕΝ ακυρώνει την έγκριση: η κρίση του ΔΣ
   * έγινε και γράφτηκε. Επιστρέφεται ΧΩΡΙΣΤΑ, ώστε η οθόνη να δείξει τι
   * λείπει και να ξαναπατηθεί μόνο το βήμα που έπεσε.
   *
   * Email στον προτείνοντα ΔΕΝ στέλνεται εδώ — ούτε για την κρίση (οδηγία
   * που ήδη περιγράφεται στην κεφαλίδα) ούτε για τη γέννηση της ομάδας
   * (2/12/2026: «she should get the email but ONLY after I test as it@»).
   */
  let group: any = null
  let groupSlug: string | null = row?.CreatedGroup?.Slug || null
  let groupName: string | null = row?.CreatedGroup?.Name || null
  if (patch.Status === 'approved' && !row?.CreatedGroup?.documentId) {
    const r = await createGroupFromProposal(documentId, { ...row, ...patch })
    group = r.ok
      ? { created: true, reused: r.reused, slug: r.slug, name: r.name,
          proposalLinked: r.proposalLinked, coordinatorSet: r.coordinatorSet }
      : { created: false, error: r.error }
    if (r.ok) { groupSlug = r.slug || null; groupName = r.name || null }
  }

  /* Η ΕΓΚΡΙΣΗ ΕΙΔΟΠΟΙΕΙ ΜΟΝΗ ΤΗΣ (3/12/2026). Η απόρριψη ΟΧΙ: φεύγει με
     κουμπί, ώστε να προηγηθεί ένα τηλέφωνο. Η αποτυχία της ειδοποίησης δεν
     ακυρώνει την έγκριση — επιστρέφεται χωριστά και το κουμπί μένει ως
     εφεδρεία, γιατί χωρίς DecisionNotifiedAt δεν σφραγίστηκε τίποτα. */
  let notified: any = null
  if (patch.Status === 'approved' && !row?.DecisionNotifiedAt && groupSlug) {
    const n = await notifyProposer(documentId, {
      ...row, ...patch,
      CreatedGroup: { Slug: groupSlug, Name: groupName || row?.Title },
    })
    notified = n.ok
      ? { sent: true, to: n.to, stamped: n.stamped }
      : { sent: false, error: n.error }
  }

  return NextResponse.json({ ok: true, proposal: put.json?.data || null, group, notified })
}

/**
 * ΤΟ ΙΔΙΟ ΒΗΜΑ, ΞΕΧΩΡΙΣΤΑ — για πρόταση που εγκρίθηκε ΠΡΙΝ υπάρξει αυτός ο
 * κώδικας (η «Ομάδα Βιωσιμότητας», 2/12/2026), και ως επανάληψη όταν η
 * αυτόματη προσπάθεια πέσει. Χωρίς αυτό, μια μισοτελειωμένη έγκριση
 * επισκευάζεται μόνο με το χέρι μέσα στο Strapi.
 */
export async function POST(request: NextRequest) {
  const auth = await authorize(true)
  if ('error' in auth) return auth.error
  if (!STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ error: 'Σφάλμα διαμόρφωσης' }, { status: 500 })
  }

  let body: any
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }
  const action = String(body?.action || '')
  if (action !== 'create-group' && action !== 'notify-proposer') {
    return NextResponse.json({ error: 'Μη έγκυρη ενέργεια' }, { status: 400 })
  }
  const documentId = String(body?.documentId || '').replace(/[^a-z0-9]/gi, '')
  if (!documentId) return NextResponse.json({ error: 'Λείπει η πρόταση' }, { status: 400 })

  const current = await strapi(`/working-group-proposals/${documentId}?${FIELDS}`)
  if (!current.ok || !current.json?.data) {
    return NextResponse.json({ error: 'Η πρόταση δεν βρέθηκε' }, { status: 404 })
  }

  if (action === 'notify-proposer') {
    const n = await notifyProposer(documentId, current.json.data)
    if (!n.ok) return NextResponse.json({ error: n.error }, { status: n.status })
    return NextResponse.json({ ok: true, notifiedAt: n.notifiedAt, to: n.to, stamped: n.stamped })
  }

  const r = await createGroupFromProposal(documentId, current.json.data)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
  return NextResponse.json({
    ok: true, slug: r.slug, name: r.name, reused: r.reused,
    proposalLinked: r.proposalLinked, coordinatorSet: r.coordinatorSet,
  })
}
