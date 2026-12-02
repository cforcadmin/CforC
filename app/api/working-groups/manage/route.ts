import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { checkCsrf } from '@/lib/csrf'
import { resolveOcAccess } from '@/lib/ocRoles'
import { strapiFetch } from '@/lib/strapiFetch'
import { sendOcEmailOrWarn, COMMUNITY_FROM } from '@/lib/ocEmails'
import { PUBLIC_SITE_URL } from '@/lib/siteUrl'
import {
  canManageGroup, detailsPatch, canDecideRequest, MANAGE_BUTTON_FOR_COORDINATORS,
} from '@/lib/workingGroupManage'
import {
  joinAcceptedEmail, joinRejectedEmail, addedToGroupEmail, removedFromGroupEmail,
} from '@/lib/workingGroupEmails'

/**
 * Η ΔΙΑΧΕΙΡΙΣΗ ΜΙΑΣ ΟΜΑΔΑΣ ΕΡΓΑΣΙΑΣ — ΕΞΩ ΑΠΟ ΤΟ OC.
 *
 * Ο συντονιστής είναι απλό μέλος (ο Στέλιος Βούλγαρης συντονίζει τη
 * Συνηγορία και δεν είναι στο ΔΣ), άρα η είσοδος ΔΕΝ περνά από έδρα. Το
 * `resolveOcAccess` καλείται μόνο για να ΠΡΟΣΘΕΣΕΙ το it@.
 *
 * ΚΑΘΕ ενέργεια ξανακρίνει την πρόσβαση από την ίδια την ομάδα. Η σελίδα
 * είναι ευγένεια προς τον χρήστη· το φράγμα είναι εδώ.
 */

export const maxDuration = 60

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

const GROUP_FIELDS =
  'fields[0]=Name&fields[1]=EngName&fields[2]=Description&fields[3]=EngDescription'
  + '&fields[4]=MaterialUrl&fields[5]=ImageAltText&fields[6]=Slug'
  + '&populate[Coordinator][fields][0]=Name&populate[Coordinator][fields][1]=documentId'
  + '&populate[Members][fields][0]=Name&populate[Members][fields][1]=AM'
  + '&populate[Members][fields][2]=Email&populate[Image][fields][0]=url'

/** Το μέλος που κοιτάζει, και αν κρατά την έδρα IT. */
async function viewer() {
  const store = await cookies()
  const token = store.get('session')?.value
  const decoded = token ? verifyToken(token) : null
  if (!decoded || decoded.type !== 'session') return null
  const access = await resolveOcAccess(decoded.memberId)
  return { docId: decoded.memberId, isIt: access.seats.includes('it') }
}

async function groupBySlug(slug: string) {
  const r = await strapi(
    `/working-groups?filters[Slug][$eq]=${encodeURIComponent(slug)}&pagination[limit]=1&${GROUP_FIELDS}`)
  return r.ok ? (r.json?.data?.[0] || null) : null
}

export async function GET(request: NextRequest) {
  if (!STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ error: 'Σφάλμα διαμόρφωσης' }, { status: 500 })
  }
  const me = await viewer()
  if (!me) return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })

  const slug = request.nextUrl.searchParams.get('slug')

  /* ΧΩΡΙΣ slug: ΜΟΝΟ οι διευθύνσεις που επιτρέπονται. Η λίστα των ομάδων
     έρχεται στον browser από τον γενικό proxy ανάγνωσης — που δεν ξέρει
     ποιος κοιτάζει, και δεν πρέπει να μάθει. Εδώ αποφασίζει ο server. */
  if (!slug) {
    /* ΟΡΑΤΟΤΗΤΑ, ΟΧΙ ΠΡΟΣΒΑΣΗ: όσο το κουμπί δεν έχει ανακοινωθεί, το
       βλέπει μόνο το it@. Ο συντονιστής που ανοίγει τον σύνδεσμο του
       γράμματός του μπαίνει κανονικά — η σελίδα και κάθε ενέργειά της
       κρίνονται χωριστά, παρακάτω. */
    if (!MANAGE_BUTTON_FOR_COORDINATORS && !me.isIt) {
      return NextResponse.json({ manageable: [], isIt: false })
    }
    const r = await strapi(
      '/working-groups?pagination[limit]=200&fields[0]=Slug'
      + '&populate[Coordinator][fields][0]=documentId')
    if (!r.ok) return NextResponse.json({ manageable: [] })
    const manageable = (r.json?.data || [])
      .filter((g: any) => canManageGroup({
        viewerDocId: me.docId,
        coordinatorDocId: g?.Coordinator?.documentId || null,
        isIt: me.isIt,
      }))
      .map((g: any) => g.Slug)
      .filter(Boolean)
    return NextResponse.json({ manageable, isIt: me.isIt })
  }

  const group = await groupBySlug(slug)
  if (!group) return NextResponse.json({ error: 'Η ομάδα δεν βρέθηκε' }, { status: 404 })

  const mayManage = canManageGroup({
    viewerDocId: me.docId,
    coordinatorDocId: group?.Coordinator?.documentId || null,
    isIt: me.isIt,
  })
  if (!mayManage) return NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 })

  const reqs = await strapi(
    `/working-group-join-requests?filters[Group][documentId][$eq]=${encodeURIComponent(group.documentId)}`
    + '&sort=createdAt:desc&pagination[limit]=200'
    + '&fields[0]=Status&fields[1]=Message&fields[2]=RequestedAt&fields[3]=DecidedAt'
    + '&populate[Member][fields][0]=Name&populate[Member][fields][1]=AM'
    + '&populate[DecidedBy][fields][0]=Name')

  return NextResponse.json({
    group: {
      documentId: group.documentId,
      Name: group.Name, EngName: group.EngName,
      Description: group.Description, EngDescription: group.EngDescription,
      MaterialUrl: group.MaterialUrl, ImageAltText: group.ImageAltText,
      Slug: group.Slug,
      imageUrl: group.Image?.url || null,
      coordinatorName: group.Coordinator?.Name || null,
    },
    members: (group.Members || []).map((m: any) => ({
      documentId: m.documentId, Name: m.Name, AM: m.AM ?? null,
    })),
    requests: reqs.ok ? (reqs.json?.data || []) : [],
    /* Τα αιτήματα μπορεί να μην διαβάζονται (δικαίωμα, deploy) — η σελίδα
       ανοίγει και το λέει, αντί να δείξει «κανένα αίτημα» που είναι ψέμα. */
    requestsUnavailable: !reqs.ok,
    isIt: me.isIt,
    amCoordinator: group?.Coordinator?.documentId === me.docId,
  })
}

/** Το email ενός μέλους δεν ταξιδεύει στον browser — διαβάζεται εδώ. */
async function memberContact(docId: string) {
  const r = await strapi(`/members/${docId}?fields[0]=Name&fields[1]=Email`)
  const m = r.json?.data
  return m ? { name: String(m.Name || ''), email: String(m.Email || '') } : null
}

export async function POST(request: NextRequest) {
  if (!STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ error: 'Σφάλμα διαμόρφωσης' }, { status: 500 })
  }
  const csrfError = checkCsrf(request)
  if (csrfError) return NextResponse.json({ error: csrfError }, { status: 403 })

  const me = await viewer()
  if (!me) return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })

  let body: any
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }
  const slug = String(body?.slug || '')
  const action = String(body?.action || '')
  if (!slug) return NextResponse.json({ error: 'Λείπει η ομάδα' }, { status: 400 })

  const group = await groupBySlug(slug)
  if (!group) return NextResponse.json({ error: 'Η ομάδα δεν βρέθηκε' }, { status: 404 })
  if (!canManageGroup({
    viewerDocId: me.docId,
    coordinatorDocId: group?.Coordinator?.documentId || null,
    isIt: me.isIt,
  })) {
    return NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 })
  }

  const site = PUBLIC_SITE_URL
  const groupsUrl = `${site}/profile#working-groups`
  const letterFor = (kind: 'accepted' | 'rejected' | 'added' | 'removed', memberName: string) => {
    const o = { memberName, groupName: String(group.Name || ''), groupsUrl }
    return kind === 'accepted' ? joinAcceptedEmail(o)
      : kind === 'rejected' ? joinRejectedEmail(o)
        : kind === 'added' ? addedToGroupEmail(o)
          : removedFromGroupEmail(o)
  }

  // ─── ΣΤΟΙΧΕΙΑ ΤΗΣ ΟΜΑΔΑΣ ───────────────────────────────────────────────
  if (action === 'update-details') {
    const { patch, error } = detailsPatch(body)
    if (error) return NextResponse.json({ error }, { status: 400 })
    const put = await strapi(`/working-groups/${group.documentId}`, 'PUT', patch)
    if (!put.ok) {
      return NextResponse.json({
        error: put.status === 403
          ? 'Το διακριτικό του site δεν έχει δικαίωμα update στις «Ομάδες Εργασίας»'
          : `Η αποθήκευση απέτυχε (HTTP ${put.status})`,
      }, { status: put.status })
    }
    return NextResponse.json({ ok: true, fields: Object.keys(patch) })
  }

  // ─── ΑΠΟΔΟΧΗ / ΑΠΟΡΡΙΨΗ ΑΙΤΗΜΑΤΟΣ ─────────────────────────────────────
  if (action === 'accept' || action === 'reject') {
    const requestId = String(body?.requestId || '').replace(/[^a-z0-9]/gi, '')
    if (!requestId) return NextResponse.json({ error: 'Λείπει το αίτημα' }, { status: 400 })

    const cur = await strapi(
      `/working-group-join-requests/${requestId}?fields[0]=Status`
      + '&populate[Member][fields][0]=Name&populate[Group][fields][0]=Slug')
    const jr = cur.json?.data
    if (!cur.ok || !jr) return NextResponse.json({ error: 'Το αίτημα δεν βρέθηκε' }, { status: 404 })
    if (jr.Group?.Slug !== group.Slug) {
      return NextResponse.json({ error: 'Το αίτημα δεν ανήκει σε αυτή την ομάδα' }, { status: 409 })
    }
    if (!canDecideRequest(jr.Status)) {
      return NextResponse.json({ error: 'Το αίτημα έχει κριθεί ήδη' }, { status: 409 })
    }
    const memberDocId = jr.Member?.documentId
    if (!memberDocId) {
      return NextResponse.json({ error: 'Το αίτημα δεν δείχνει σε μέλος' }, { status: 409 })
    }

    /* ΣΕΙΡΑ: ΠΡΩΤΑ ΜΕΣΑ ΣΤΗΝ ΟΜΑΔΑ, ΜΕΤΑ Η ΣΦΡΑΓΙΔΑ.
     * Αν πέσει η σφραγίδα, το μέλος ΕΙΝΑΙ μέσα και το λέμε με το όνομά του —
     * αλλιώς το αίτημα δείχνει ανέπαφο και κάποιος το αποδέχεται δεύτερη φορά. */
    let joined: boolean | null = null
    if (action === 'accept') {
      const add = await strapi(`/working-groups/${group.documentId}`, 'PUT',
        { Members: { connect: [memberDocId] } })
      joined = add.ok
      if (!add.ok) {
        return NextResponse.json({
          error: `Το μέλος ΔΕΝ μπήκε στην ομάδα (HTTP ${add.status}) — το αίτημα μένει εκκρεμές`,
        }, { status: add.status })
      }
    }

    const stamp = await strapi(`/working-group-join-requests/${requestId}`, 'PUT', {
      Status: action === 'accept' ? 'accepted' : 'rejected',
      DecidedAt: new Date().toISOString(),
      DecidedBy: { connect: [me.docId] },
    })

    const contact = await memberContact(memberDocId)
    let emailSent: boolean | null = null
    if (contact?.email) {
      const tpl = letterFor(action === 'accept' ? 'accepted' : 'rejected', contact.name)
      emailSent = await sendOcEmailOrWarn(
        `working-group ${action}`, contact.email, tpl.subject, tpl.html, { from: COMMUNITY_FROM })
    }

    return NextResponse.json({
      ok: true, joined, stamped: stamp.ok, emailSent,
      memberName: contact?.name || null,
    })
  }

  // ─── ΠΡΟΣΘΗΚΗ / ΑΦΑΙΡΕΣΗ ΜΕΛΟΥΣ ──────────────────────────────────────
  if (action === 'add-member' || action === 'remove-member') {
    const memberDocId = String(body?.memberDocId || '').replace(/[^a-z0-9]/gi, '')
    if (!memberDocId) return NextResponse.json({ error: 'Λείπει το μέλος' }, { status: 400 })

    const rel = action === 'add-member'
      ? { Members: { connect: [memberDocId] } }
      : { Members: { disconnect: [memberDocId] } }
    const put = await strapi(`/working-groups/${group.documentId}`, 'PUT', rel)
    if (!put.ok) {
      return NextResponse.json({
        error: `Η αλλαγή στα μέλη απέτυχε (HTTP ${put.status})`,
      }, { status: put.status })
    }

    /* Και η ΑΦΑΙΡΕΣΗ στέλνει γράμμα — «with an email, transparency»
       (απόφαση 2/12/2026). Το μέλος το μαθαίνει από εμάς, όχι από τη λίστα. */
    const contact = await memberContact(memberDocId)
    let emailSent: boolean | null = null
    if (contact?.email) {
      const tpl = letterFor(action === 'add-member' ? 'added' : 'removed', contact.name)
      emailSent = await sendOcEmailOrWarn(
        `working-group ${action}`, contact.email, tpl.subject, tpl.html, { from: COMMUNITY_FROM })
    }
    return NextResponse.json({ ok: true, emailSent, memberName: contact?.name || null })
  }

  return NextResponse.json({ error: 'Μη έγκυρη ενέργεια' }, { status: 400 })
}
