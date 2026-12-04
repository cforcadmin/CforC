import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess, type OcSeat } from '@/lib/ocRoles'
import { effectiveSeat, OC_SEAT_MODE_COOKIE } from '@/lib/ocSeatMode'
import { cleanNewsletterUrl, validateExternalNewsletter,
  EXTERNAL_NEWSLETTER_WRITER_SEATS } from '@/lib/externalNewsletters'
import { strapiFetch } from '@/lib/strapiFetch'

export const maxDuration = 60

/**
 * Τεύχη ΑΛΛΩΝ δικτύων — καταχώρηση από την Επικοινωνία του OC.
 *
 * Σκέτοι σύνδεσμοι σε δημόσια τεύχη τρίτων· καμία επαφή με τη συλλογή
 * `newsletter`, που είναι το αρχείο ΜΑΣ. Ο λόγος του διαχωρισμού ζει στο
 * lib/externalNewsletters, όχι εδώ: εκεί τον βρίσκει όποιος σκεφτεί να τα
 * ενώσει «για να μην έχουμε δύο πίνακες».
 */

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

async function authorizeWrite() {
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
  if (!activeSeat || !EXTERNAL_NEWSLETTER_WRITER_SEATS.includes(activeSeat)) {
    return { error: NextResponse.json(
      { error: 'Μόνο η Επικοινωνία, τα Media, η Κοινότητα, το Admin και το IT καταχωρούν τεύχη άλλων δικτύων' },
      { status: 403 }) }
  }
  return { memberId: decoded.memberId, activeSeat }
}

async function requireBoard() {
  const store = await cookies()
  const token = store.get('session')?.value
  const decoded = token ? verifyToken(token) : null
  if (!decoded || decoded.type !== 'session') {
    return { error: NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 }) }
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) return { error: NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 }) }
  return { ok: true as const }
}

export async function GET() {
  const gate = await requireBoard()
  if ('error' in gate) return gate.error
  const r = await strapi('/external-newsletters?populate=Image&sort=Date:desc&pagination[limit]=200')
  /**
   * Απάντηση που ΔΕΝ είναι λίστα σημαίνει «δεν διάβασα», όχι «άδειο».
   * Η συλλογή μπορεί να μην έχει ανέβει ακόμη στο Strapi Cloud — αυτό είναι
   * 404, και πρέπει να φαίνεται ως σφάλμα ρύθμισης, όχι ως κενή οθόνη.
   */
  if (!r.ok || !Array.isArray(r.json?.data)) {
    return NextResponse.json(
      { error: r.status === 404
        ? 'Η συλλογή external-newsletter δεν υπάρχει ακόμη στο Strapi'
        : 'Δεν ήταν δυνατή η ανάγνωση', status: r.status },
      { status: 502 })
  }
  return NextResponse.json({ items: r.json.data })
}

export async function POST(request: NextRequest) {
  const gate = await authorizeWrite()
  if ('error' in gate) return gate.error

  let body: any
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }

  const draft = {
    Network: body?.Network,
    Title: String(body?.Title || '').trim(),
    Date: String(body?.Date || '').trim(),
    Url: body?.Url,
  }
  const check = validateExternalNewsletter(draft)
  if (!check.ok) return NextResponse.json({ error: check.errors.join(' · ') }, { status: 400 })

  const imageId = Number(body?.ImageId)

  /**
   * ΤΟ `publishedAt` ΜΠΑΙΝΕΙ ΡΗΤΑ. Η συλλογή έχει draftAndPublish και η
   * ανάγνωση ζητά μόνο δημοσιευμένα: χωρίς αυτό το τεύχος θα υπήρχε στη βάση
   * και ΔΕΝ θα φαινόταν πουθενά — ακριβώς το σύμπτωμα που ήρθαμε να λύσουμε.
   */
  const created = await strapi('/external-newsletters', 'POST', {
    Network: draft.Network,
    Title: draft.Title,
    Date: draft.Date,
    Url: cleanNewsletterUrl(String(draft.Url || '')),
    publishedAt: new Date().toISOString(),
    ...(Number.isFinite(imageId) && imageId > 0 ? { Image: imageId } : {}),
  })

  if (!created.ok) {
    console.error('external-newsletters: create failed', created.status, created.json)
    return NextResponse.json(
      { error: created.status === 403
        ? 'Το διακριτικό του Strapi δεν έχει δικαίωμα create στα external-newsletters'
        : 'Αποτυχία καταχώρησης', status: created.status },
      { status: 502 })
  }
  return NextResponse.json({ ok: true, item: created.json?.data })
}

/**
 * ΔΙΟΡΘΩΣΗ ΚΑΤΑΧΩΡΗΜΕΝΟΥ ΤΕΥΧΟΥΣ.
 *
 * ΧΩΡΙΣ `publishedAt` — ΕΠΙΤΗΔΕΣ, και το αντίθετο από το create. Μετρημένο
 * στο ζωντανό Strapi 4/12/2026: το PUT ενημερώνει ΤΗ ΔΗΜΟΣΙΕΥΜΕΝΗ εκδοχή,
 * οπότε μια νέα σφραγίδα δημοσίευσης δεν προσθέτει τίποτα. Αν δεν το είχα
 * μετρήσει, η εναλλακτική — ενημέρωση που πάει στο πρόχειρο — θα έδειχνε
 * «αποθηκεύτηκε» και η οθόνη του μέλους θα κρατούσε τα παλιά.
 *
 * Η εικόνα ΔΕΝ αγγίζεται όταν δεν σταλεί καινούργια: ένα σκέτο `undefined`
 * θα τη διέγραφε σιωπηλά σε κάθε διόρθωση τίτλου.
 */
export async function PUT(request: NextRequest) {
  const gate = await authorizeWrite()
  if ('error' in gate) return gate.error

  let body: any
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }

  const docId = String(body?.documentId || '').replace(/[^a-z0-9]/gi, '')
  if (!docId) return NextResponse.json({ error: 'Λείπει η εγγραφή' }, { status: 400 })

  const draft = {
    Network: body?.Network,
    Title: String(body?.Title || '').trim(),
    Date: String(body?.Date || '').trim(),
    Url: body?.Url,
  }
  const check = validateExternalNewsletter(draft)
  if (!check.ok) return NextResponse.json({ error: check.errors.join(' · ') }, { status: 400 })

  const imageId = Number(body?.ImageId)

  const updated = await strapi(`/external-newsletters/${docId}`, 'PUT', {
    Network: draft.Network,
    Title: draft.Title,
    Date: draft.Date,
    Url: cleanNewsletterUrl(String(draft.Url || '')),
    ...(Number.isFinite(imageId) && imageId > 0 ? { Image: imageId } : {}),
  })

  if (!updated.ok) {
    console.error('external-newsletters: update failed', updated.status, updated.json)
    return NextResponse.json(
      { error: updated.status === 403
        ? 'Το διακριτικό του Strapi δεν έχει δικαίωμα update στα external-newsletters'
        : 'Αποτυχία ενημέρωσης', status: updated.status },
      { status: 502 })
  }
  return NextResponse.json({ ok: true, item: updated.json?.data })
}

export async function DELETE(request: NextRequest) {
  const gate = await authorizeWrite()
  if ('error' in gate) return gate.error

  const docId = String(new URL(request.url).searchParams.get('documentId') || '')
    .replace(/[^a-z0-9]/gi, '')
  if (!docId) return NextResponse.json({ error: 'Λείπει η εγγραφή' }, { status: 400 })

  const del = await strapi(`/external-newsletters/${docId}`, 'DELETE')
  if (!del.ok) {
    console.error('external-newsletters: delete failed', del.status, del.json)
    return NextResponse.json(
      { error: del.status === 403
        ? 'Το διακριτικό του Strapi δεν έχει δικαίωμα delete στα external-newsletters'
        : 'Αποτυχία διαγραφής', status: del.status },
      { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
