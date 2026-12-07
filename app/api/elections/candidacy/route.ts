import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { strapiFetch } from '@/lib/strapiFetch'
import { BODIES, MOTIVATION_MAX, isCandidacyOpen, type ElectionBody } from '@/lib/elections'

/**
 * ΥΠΟΨΗΦΙΟΤΗΤΕΣ ΓΙΑ ΤΙΣ ΕΚΛΟΓΕΣ 27.
 *
 * GET  — ο κατάλογος των ενεργών υποψηφιοτήτων + η δική σου γραμμή.
 * POST — δηλώνεις, αποσύρεις ή λες «Όχι φέτος».
 *
 * ΤΟ EMAIL ΔΕΝ ΒΓΑΙΝΕΙ ΠΟΤΕ ΑΠΟ ΕΔΩ. Τα μέλη βλέπουν ποιος είναι υποψήφιος
 * και τι έγραψε — όχι πώς να του στείλουν γράμμα. Τα πεδία του μέλους
 * απαριθμούνται ΡΗΤΑ (fields[]) αντί για populate=*, ώστε μια μελλοντική
 * προσθήκη πεδίου στο Μητρώο να μη διαρρεύσει σιωπηλά.
 *
 * ΜΙΑ ΓΡΑΜΜΗ ΑΝΑ ΜΕΛΟΣ: η στάση σου είναι μία, είτε «υποψήφιος» είτε
 * «απέσυρα» είτε «όχι φέτος». Δεύτερη δήλωση ΕΝΗΜΕΡΩΝΕΙ την υπάρχουσα.
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

const strapi = (path: string, init: RequestInit = {}) =>
  strapiFetch(`${STRAPI_URL}/api${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${STRAPI_API_TOKEN}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
    cache: 'no-store',
  })

const VALID_BODIES = new Set(BODIES.map(b => b.key))

async function requireMember() {
  const store = await cookies()
  const session = store.get('session')
  const decoded = session ? verifyToken(session.value) : null
  if (!decoded || decoded.type !== 'session') return null
  return decoded
}

/** Τα ΜΟΝΑ πεδία του μέλους που φεύγουν προς τη σελίδα. */
const MEMBER_FIELDS =
  'populate[Member][fields][0]=Name&populate[Member][fields][1]=Slug'
  + '&populate[Member][fields][2]=documentId&populate[Member][populate][Image][fields][0]=url'
  + '&populate[Member][populate][Image][fields][1]=formats'

export async function GET() {
  const me = await requireMember()
  if (!me) return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })

  const r = await strapi(
    `/election-candidacies?filters[Status][$eq]=active&${MEMBER_FIELDS}`
    + '&sort=DeclaredAt:asc&pagination[pageSize]=200'
  )
  if (!r.ok) {
    return NextResponse.json(
      { error: 'Οι υποψηφιότητες δεν είναι διαθέσιμες αυτή τη στιγμή.' },
      { status: 502 },
    )
  }
  const j = await r.json()
  const rows: any[] = j?.data ?? []

  /* Η ΔΙΚΗ ΣΟΥ γραμμή ζητείται ΧΩΡΙΣΤΑ και χωρίς φίλτρο Status: αν έχεις
     αποσύρει ή πεις «Όχι φέτος», δεν είσαι στον κατάλογο — αλλά πρέπει να
     το βλέπεις εσύ, αλλιώς η οθόνη σου προτείνει να δηλώσεις ξανά. */
  const mineRes = await strapi(
    `/election-candidacies?filters[Member][documentId][$eq]=${me.memberId}&pagination[pageSize]=1`
  )
  const mine = mineRes.ok ? (await mineRes.json())?.data?.[0] ?? null : null

  return NextResponse.json({
    open: isCandidacyOpen(),
    candidates: rows.map(c => ({
      documentId: c.documentId,
      body: Array.isArray(c.Body) ? c.Body : [],
      motivation: c.Motivation ?? '',
      declaredAt: c.DeclaredAt ?? null,
      member: c.Member ? {
        name: c.Member.Name ?? '',
        slug: c.Member.Slug ?? null,
        image: c.Member.Image?.formats?.small?.url ?? c.Member.Image?.url ?? null,
      } : null,
      isMe: c.Member?.documentId === me.memberId,
    })),
    mine: mine ? {
      documentId: mine.documentId,
      status: mine.Status,
      body: Array.isArray(mine.Body) ? mine.Body : [],
      motivation: mine.Motivation ?? '',
    } : null,
  })
}

export async function POST(request: Request) {
  const me = await requireMember()
  if (!me) return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })

  const payload = await request.json().catch(() => null)
  const action = payload?.action

  if (!['declare', 'withdraw', 'decline'].includes(action)) {
    return NextResponse.json({ error: 'Άγνωστη ενέργεια.' }, { status: 400 })
  }

  /* Η ΠΡΟΘΕΣΜΙΑ ΕΛΕΓΧΕΤΑΙ ΣΤΟΝ SERVER. Το κουμπί κρύβεται στη σελίδα, αλλά
     μια κρυμμένη οθόνη δεν είναι κλειδωμένη πόρτα. Η απόσυρση ΕΠΙΤΡΕΠΕΤΑΙ
     και μετά την προθεσμία: κανείς δεν κρατιέται υποψήφιος παρά τη θέλησή
     του επειδή πέρασε μια ημερομηνία. */
  if (action === 'declare' && !isCandidacyOpen()) {
    return NextResponse.json(
      { error: 'Η προθεσμία υποβολής υποψηφιοτήτων έχει κλείσει.' },
      { status: 409 },
    )
  }

  let body: ElectionBody[] = []
  let motivation = ''
  if (action === 'declare') {
    body = Array.isArray(payload?.body)
      ? payload.body.filter((b: unknown): b is ElectionBody => typeof b === 'string' && VALID_BODIES.has(b as ElectionBody))
      : []
    motivation = typeof payload?.motivation === 'string' ? payload.motivation.trim() : ''
    if (body.length === 0) {
      return NextResponse.json({ error: 'Διάλεξε τουλάχιστον ένα όργανο.' }, { status: 400 })
    }
    if (motivation.length < 20) {
      return NextResponse.json({ error: 'Γράψε λίγα λόγια για το γιατί — τουλάχιστον 20 χαρακτήρες.' }, { status: 400 })
    }
    if (motivation.length > MOTIVATION_MAX) {
      return NextResponse.json({ error: `Το κείμενο ξεπερνά τους ${MOTIVATION_MAX} χαρακτήρες.` }, { status: 400 })
    }
  }

  const now = new Date().toISOString()
  const data: Record<string, unknown> =
    action === 'declare'
      ? { Member: me.memberId, Status: 'active', Body: body, Motivation: motivation, DeclaredAt: now, WithdrawnAt: null }
      : action === 'withdraw'
        ? { Member: me.memberId, Status: 'withdrawn', WithdrawnAt: now }
        : { Member: me.memberId, Status: 'declined', DeclinedAt: now }

  const existingRes = await strapi(
    `/election-candidacies?filters[Member][documentId][$eq]=${me.memberId}&pagination[pageSize]=1`
  )
  const existing = existingRes.ok ? (await existingRes.json())?.data?.[0] ?? null : null

  /* Οι υποψηφιότητες ΔΕΝ είναι μέλη: η συλλογή έχει τον κανονικό controller
     του Strapi, άρα το PUT θέλει documentId. Ο κανόνας του αριθμητικού id
     αφορά ΜΟΝΟ τη συλλογή members, που έχει δικό της controller. */
  const res = existing
    ? await strapi(`/election-candidacies/${existing.documentId}`, { method: 'PUT', body: JSON.stringify({ data }) })
    : await strapi('/election-candidacies', { method: 'POST', body: JSON.stringify({ data }) })

  if (!res.ok) {
    const detail = await res.text()
    console.error('[elections] αποτυχία αποθήκευσης', res.status, detail.slice(0, 300))
    return NextResponse.json(
      { error: 'Η υποψηφιότητα δεν αποθηκεύτηκε. Δοκίμασε ξανά — αν επιμείνει, γράψε μας στο it@cultureforchange.net.' },
      { status: 502 },
    )
  }

  return NextResponse.json({ ok: true, status: data.Status })
}
