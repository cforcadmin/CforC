import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { checkCsrf } from '@/lib/csrf'
import { resolveOcAccess } from '@/lib/ocRoles'
import { strapiFetch } from '@/lib/strapiFetch'
import { eventRegisterLimiter, getRateLimitErrorMessage } from '@/lib/rateLimiter'
import { canManageGroup } from '@/lib/workingGroupManage'

/**
 * Η ΕΙΚΟΝΑ ΤΗΣ ΟΜΑΔΑΣ — ΑΝΕΒΑΣΜΑ ΚΑΙ ΣΥΝΔΕΣΗ ΣΕ ΜΙΑ ΚΛΗΣΗ.
 *
 * Ξεχωριστή διαδρομή από τα υπόλοιπα στοιχεία, για τον ίδιο λόγο που είναι
 * ξεχωριστή και στην πρόταση δράσης: τα στοιχεία ταξιδεύουν ως JSON, και μια
 * εικόνα σε base64 μέσα τους σημαίνει ότι μια αργή σύνδεση χάνει ΟΛΗ τη φόρμα
 * επειδή κόπηκε το ανέβασμα (app/api/events/proposal-image).
 *
 * Ανεβάζει ΚΑΙ συνδέει: ένα ανέβασμα που πέτυχε χωρίς σύνδεση αφήνει αρχείο
 * στη βιβλιοθήκη που δεν χρησιμοποιεί κανείς και δεν μπορεί να σβήσει το
 * διακριτικό.
 */

export const maxDuration = 60

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED = new Set(['image/jpeg', 'image/png', 'image/webp'])

export async function POST(request: NextRequest) {
  if (!STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ error: 'Σφάλμα διαμόρφωσης' }, { status: 500 })
  }
  const csrfError = checkCsrf(request)
  if (csrfError) return NextResponse.json({ error: csrfError }, { status: 403 })

  const store = await cookies()
  const token = store.get('session')?.value
  const decoded = token ? verifyToken(token) : null
  if (!decoded || decoded.type !== 'session') {
    return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const rate = eventRegisterLimiter.check(ip)
  if (!rate.allowed) {
    return NextResponse.json({ error: getRateLimitErrorMessage(rate.resetTime) }, { status: 429 })
  }

  let form: FormData
  try { form = await request.formData() } catch {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }
  const slug = String(form.get('slug') || '')
  const file = form.get('file')
  if (!slug) return NextResponse.json({ error: 'Λείπει η ομάδα' }, { status: 400 })
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Δεν στάλθηκε αρχείο' }, { status: 400 })
  }
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json({ error: 'Δεκτές μόνο εικόνες JPG, PNG ή WebP' }, { status: 415 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({
      error: `Η εικόνα είναι ${(file.size / 1048576).toFixed(1).replace('.', ',')} MB — το όριο είναι 5 MB.`,
    }, { status: 413 })
  }

  const auth = { Authorization: `Bearer ${STRAPI_API_TOKEN}` }
  const found = await strapiFetch(
    `${STRAPI_URL}/api/working-groups?filters[Slug][$eq]=${encodeURIComponent(slug)}`
    + '&pagination[limit]=1&fields[0]=Slug&populate[Coordinator][fields][0]=documentId',
    { headers: auth, cache: 'no-store' })
  const group = found.ok ? (await found.json())?.data?.[0] : null
  if (!group) return NextResponse.json({ error: 'Η ομάδα δεν βρέθηκε' }, { status: 404 })

  const access = await resolveOcAccess(decoded.memberId)
  if (!canManageGroup({
    viewerDocId: decoded.memberId,
    coordinatorDocId: group?.Coordinator?.documentId || null,
    isIt: access.seats.includes('it'),
  })) {
    return NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 })
  }

  const fd = new FormData()
  fd.append('files', file, file.name)
  const up = await strapiFetch(`${STRAPI_URL}/api/upload`, { method: 'POST', headers: auth, body: fd })
  if (!up.ok) {
    console.error('working-group image: upload failed', up.status, (await up.text()).slice(0, 300))
    return NextResponse.json({ error: `Η εικόνα δεν ανέβηκε (HTTP ${up.status})` }, { status: 502 })
  }
  const saved = (await up.json().catch(() => null))?.[0]
  if (!saved?.id) return NextResponse.json({ error: 'Η εικόνα δεν ανέβηκε' }, { status: 502 })

  const link = await strapiFetch(`${STRAPI_URL}/api/working-groups/${group.documentId}`, {
    method: 'PUT',
    headers: { ...auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: { Image: saved.id } }),
    cache: 'no-store',
  })
  if (!link.ok) {
    /* Το αρχείο ανέβηκε και ΔΕΝ συνδέθηκε. Λέγεται ρητά: η επόμενη
       προσπάθεια είναι ακίνδυνη, αλλά μένει ένα αρχείο στη βιβλιοθήκη. */
    return NextResponse.json({
      error: `Η εικόνα ανέβηκε αλλά ΔΕΝ συνδέθηκε με την ομάδα (HTTP ${link.status}) — δοκίμασε ξανά`,
    }, { status: 502 })
  }

  return NextResponse.json({ ok: true, url: String(saved.url || ''), name: file.name })
}
