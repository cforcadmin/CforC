import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { strapiFetch } from '@/lib/strapiFetch'
import { NUDGE_MAX, REPLY_MAX, isCandidacyOpen } from '@/lib/elections'
import { sealAuthor, authorFingerprint, deliverAfter, sealReady, SealNotConfigured } from '@/lib/electionSeal'

/**
 * «ΘΑ ΗΘΕΛΑ ΝΑ ΣΕ ΔΩ ΣΤΟ ΔΣ» — ΜΗΝΥΜΑΤΑ ΜΕΤΑΞΥ ΜΕΛΩΝ, ΑΝΩΝΥΜΑ.
 *
 * GET  — τι σου έγραψαν (Β), σε ποιους έγραψες και τι σου απάντησαν (ΣΤ),
 *        και ο κατάλογος μελών για να προτείνεις (Ε).
 * POST — send | read | reply | seen.
 *
 * ΤΡΕΙΣ ΚΑΝΟΝΕΣ ΠΟΥ ΖΟΥΝ ΕΔΩ ΚΑΙ ΠΟΥΘΕΝΑ ΑΛΛΟΥ:
 *
 *  1. ΤΟ ΟΝΟΜΑ ΤΟΥ ΣΥΝΤΑΚΤΗ ΔΕΝ ΓΡΑΦΕΤΑΙ ΠΟΤΕ ΚΑΘΑΡΟ. Αν λείπει το κλειδί,
 *     η αποστολή ΑΠΟΡΡΙΠΤΕΤΑΙ — δεν αποθηκεύεται «προσωρινά» με το όνομα.
 *     Μια ανωνυμία που υποχωρεί σε σφάλμα ρύθμισης δεν είναι ανωνυμία.
 *
 *  2. ΕΝΑ ΜΗΝΥΜΑ ΑΝΑ ΠΑΡΑΛΗΠΤΗ. Ο έλεγχος γίνεται με το ψευδώνυμο του
 *     συντάκτη, άρα ο server ξέρει «αυτός έχει γράψει εδώ» χωρίς να ξέρει
 *     ποιος είναι.
 *
 *  3. ΤΟ «ΟΧΙ ΦΕΤΟΣ» ΔΕΝ ΑΝΑΚΟΙΝΩΝΕΤΑΙ. Όποιος το έχει πει δεν εμφανίζεται
 *     στον κατάλογο — χωρίς αιτία, όπως δεν εμφανίζεσαι κι εσύ ο ίδιος. Αν
 *     κάποιος στείλει το αναγνωριστικό με το χέρι, η απόρριψη είναι
 *     γενική: «δεν μπορείς να στείλεις σε αυτό το μέλος».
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

async function requireMember() {
  const store = await cookies()
  const session = store.get('session')
  const decoded = session ? verifyToken(session.value) : null
  if (!decoded || decoded.type !== 'session') return null
  return decoded
}

/** Τα ΜΟΝΑ πεδία μέλους που φεύγουν προς τη σελίδα — το email πουθενά. */
const MEMBER_PICK =
  'fields[0]=Name&fields[1]=Slug&fields[2]=HideProfile'
  + '&populate[Image][fields][0]=url&populate[Image][fields][1]=formats'

const thumb = (img: any): string | null =>
  img?.formats?.thumbnail?.url ?? img?.formats?.small?.url ?? img?.url ?? null

/**
 * Ο κατάλογος των μελών, όλος.
 *
 * Το Strapi κλείνει το pageSize στα 100 — με 120 μέλη, μια σκέτη κλήση
 * «pageSize=1000» θα γύριζε 100 και θα έλειπαν 20 άνθρωποι ΣΙΩΠΗΛΑ.
 */
async function allMembers(): Promise<any[]> {
  const out: any[] = []
  for (let page = 1; page <= 5; page++) {
    const r = await strapi(`/members?${MEMBER_PICK}&sort=Name:asc&pagination[page]=${page}&pagination[pageSize]=100`)
    if (!r.ok) throw new Error(`members ${r.status}`)
    const j = await r.json()
    out.push(...(j?.data ?? []))
    const pc = j?.meta?.pagination?.pageCount ?? 1
    if (page >= pc) break
  }
  return out
}

export async function GET() {
  const me = await requireMember()
  if (!me) return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })

  const ready = sealReady()
  const now = new Date().toISOString()

  try {
    /* ΤΟ ΕΙΣΕΡΧΟΜΕΝΟ: μόνο ό,τι έχει ΦΤΑΣΕΙ. Το DeliverAfter στο μέλλον
       σημαίνει «γράφτηκε, δεν έφτασε» — και δεν φαίνεται ούτε ως αριθμός,
       αλλιώς η ώρα εμφάνισης θα πρόδιδε τη στιγμή της γραφής. */
    const inboxRes = await strapi(
      `/election-nudges?filters[Recipient][documentId][$eq]=${me.memberId}`
      + `&filters[DeliverAfter][$lte]=${encodeURIComponent(now)}`
      + '&sort=DeliverAfter:desc&pagination[pageSize]=100',
    )
    if (!inboxRes.ok) throw new Error(`inbox ${inboxRes.status}`)
    const inbox = ((await inboxRes.json())?.data ?? []).map((n: any) => ({
      documentId: n.documentId,
      message: n.Message ?? '',
      readAt: n.ReadAt ?? null,
      reply: n.Reply ?? null,
      repliedAt: n.RepliedAt ?? null,
    }))

    /* ΤΑ ΔΙΚΑ ΣΟΥ: βρίσκονται με το ψευδώνυμο. Χωρίς ρυθμισμένο μυστικό
       δεν υπάρχει ψευδώνυμο — και τότε ο κατάλογος είναι κενός, όχι λάθος. */
    let sent: any[] = []
    if (ready.ok) {
      const fp = authorFingerprint(me.memberId)
      const sentRes = await strapi(
        `/election-nudges?filters[AuthorFingerprint][$eq]=${fp}`
        + '&populate[Recipient][fields][0]=Name&populate[Recipient][fields][1]=Slug'
        + '&sort=createdAt:desc&pagination[pageSize]=100',
      )
      if (!sentRes.ok) throw new Error(`sent ${sentRes.status}`)
      sent = ((await sentRes.json())?.data ?? []).map((n: any) => ({
        documentId: n.documentId,
        recipientId: n.Recipient?.documentId ?? null,
        recipientName: n.Recipient?.Name ?? 'μέλος',
        message: n.Message ?? '',
        delivered: !!n.DeliveredAt,
        reply: n.Reply ?? null,
        repliedAt: n.RepliedAt ?? null,
        replySeen: !!n.ReplyDeliveredAt,
      }))
    }

    /* ΠΟΙΟΥΣ ΜΠΟΡΕΙΣ ΝΑ ΠΡΟΤΕΙΝΕΙΣ: όλα τα μέλη εκτός από εσένα και όσους
       είπαν «Όχι φέτος». Σημειώνεται ποιος έχει ΗΔΗ δηλώσει — η πρόταση
       προς υποψήφιο δεν είναι λάθος, είναι ενθάρρυνση, αλλά καλό να το ξέρεις. */
    const [members, candRes] = await Promise.all([
      allMembers(),
      strapi('/election-candidacies?fields[0]=Status&populate[Member][fields][0]=Name&pagination[pageSize]=200'),
    ])
    if (!candRes.ok) throw new Error(`candidacies ${candRes.status}`)
    const cands: any[] = (await candRes.json())?.data ?? []
    const declined = new Set(cands.filter(c => c.Status === 'declined').map(c => c.Member?.documentId))
    const active = new Set(cands.filter(c => c.Status === 'active').map(c => c.Member?.documentId))
    const written = new Set(sent.map(s => s.recipientId))

    const people = members
      .filter(m => m.documentId !== me.memberId && !declined.has(m.documentId))
      .map(m => ({
        documentId: m.documentId,
        name: m.Name ?? '',
        /* Το μέλος που έχει κρύψει το προφίλ του μπορεί να προταθεί — είναι
           μέλος — αλλά η φωτογραφία του ΔΕΝ εμφανίζεται: την έχει κρύψει. */
        image: m.HideProfile ? null : thumb(m.Image),
        isCandidate: active.has(m.documentId),
        alreadyWritten: written.has(m.documentId),
      }))

    return NextResponse.json({ open: isCandidacyOpen(), ready: ready.ok, inbox, sent, people })
  } catch (err) {
    console.error('[elections/nudge] GET', err instanceof Error ? err.message : err)
    return NextResponse.json(
      { error: 'Τα μηνύματα δεν είναι διαθέσιμα αυτή τη στιγμή.' },
      { status: 502 },
    )
  }
}

export async function POST(request: Request) {
  const me = await requireMember()
  if (!me) return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })

  const payload = await request.json().catch(() => null)
  const action = payload?.action
  if (!['send', 'read', 'reply', 'seen'].includes(action)) {
    return NextResponse.json({ error: 'Άγνωστη ενέργεια.' }, { status: 400 })
  }

  /* ───────────────────────────── ΑΠΟΣΤΟΛΗ ───────────────────────────── */
  if (action === 'send') {
    if (!isCandidacyOpen()) {
      return NextResponse.json({ error: 'Η περίοδος των υποψηφιοτήτων έχει κλείσει.' }, { status: 409 })
    }
    const ready = sealReady()
    if (!ready.ok) {
      console.error('[elections/nudge] λείπουν ρυθμίσεις:', ready.missing.join(', '))
      return NextResponse.json(
        { error: 'Η ανώνυμη αποστολή δεν είναι ακόμη ενεργή. Γράψε μας στο it@cultureforchange.net.' },
        { status: 503 },
      )
    }

    const recipientId = typeof payload?.recipientId === 'string' ? payload.recipientId : ''
    const message = typeof payload?.message === 'string' ? payload.message.trim() : ''
    if (!recipientId || recipientId === me.memberId) {
      return NextResponse.json({ error: 'Διάλεξε ένα μέλος.' }, { status: 400 })
    }
    if (message.length < 10) {
      return NextResponse.json({ error: 'Γράψε λίγα λόγια — τουλάχιστον 10 χαρακτήρες.' }, { status: 400 })
    }
    if (message.length > NUDGE_MAX) {
      return NextResponse.json({ error: `Το μήνυμα ξεπερνά τους ${NUDGE_MAX} χαρακτήρες.` }, { status: 400 })
    }

    /* Ο παραλήπτης υπάρχει, και δεν έχει πει «Όχι φέτος». Η απόρριψη είναι
       γενική και στις δύο περιπτώσεις: δεν λέμε ΓΙΑΤΙ. */
    const [recRes, declRes] = await Promise.all([
      strapi(`/members?filters[documentId][$eq]=${recipientId}&fields[0]=Name&pagination[pageSize]=1`),
      strapi(`/election-candidacies?filters[Member][documentId][$eq]=${recipientId}&fields[0]=Status&pagination[pageSize]=1`),
    ])
    const recipient = recRes.ok ? (await recRes.json())?.data?.[0] ?? null : null
    const stance = declRes.ok ? (await declRes.json())?.data?.[0]?.Status ?? null : null
    if (!recipient || stance === 'declined') {
      return NextResponse.json({ error: 'Δεν μπορείς να στείλεις μήνυμα σε αυτό το μέλος.' }, { status: 403 })
    }

    let fp: string
    let sealed: string
    try {
      fp = authorFingerprint(me.memberId)
      sealed = sealAuthor(me.memberId)
    } catch (err) {
      /* ΠΟΤΕ δεν γράφεται γραμμή με ξεσφράγιστο συντάκτη. */
      console.error('[elections/nudge] σφράγισμα απέτυχε:', err instanceof SealNotConfigured ? err.message : err)
      return NextResponse.json(
        { error: 'Η ανώνυμη αποστολή δεν είναι ακόμη ενεργή. Γράψε μας στο it@cultureforchange.net.' },
        { status: 503 },
      )
    }

    const dupRes = await strapi(
      `/election-nudges?filters[AuthorFingerprint][$eq]=${fp}`
      + `&filters[Recipient][documentId][$eq]=${recipientId}&pagination[pageSize]=1`,
    )
    if (dupRes.ok && ((await dupRes.json())?.meta?.pagination?.total ?? 0) > 0) {
      return NextResponse.json(
        { error: 'Έχεις γράψει ήδη σε αυτό το μέλος — ένα μήνυμα το άτομο.' },
        { status: 409 },
      )
    }

    const res = await strapi('/election-nudges', {
      method: 'POST',
      body: JSON.stringify({
        data: {
          Recipient: recipientId,
          Message: message,
          AuthorSealed: sealed,
          AuthorFingerprint: fp,
          DeliverAfter: deliverAfter().toISOString(),
        },
      }),
    })
    if (!res.ok) {
      const detail = await res.text()
      console.error('[elections/nudge] αποτυχία αποθήκευσης', res.status, detail.slice(0, 300))
      return NextResponse.json(
        { error: 'Το μήνυμα δεν αποθηκεύτηκε. Δοκίμασε ξανά — αν επιμείνει, γράψε μας στο it@cultureforchange.net.' },
        { status: 502 },
      )
    }
    return NextResponse.json({ ok: true })
  }

  /* ─────────────────── ΔΙΑΒΑΣΤΗΚΕ · ΑΠΑΝΤΗΣΗ · ΕΙΔΑ ─────────────────── */
  const id = typeof payload?.id === 'string' ? payload.id : ''
  if (!id) return NextResponse.json({ error: 'Λείπει το μήνυμα.' }, { status: 400 })

  const rowRes = await strapi(
    `/election-nudges/${id}?populate[Recipient][fields][0]=Name`,
  )
  if (!rowRes.ok) return NextResponse.json({ error: 'Το μήνυμα δεν βρέθηκε.' }, { status: 404 })
  const row = (await rowRes.json())?.data ?? null
  if (!row) return NextResponse.json({ error: 'Το μήνυμα δεν βρέθηκε.' }, { status: 404 })

  const iAmRecipient = row.Recipient?.documentId === me.memberId
  const now = new Date().toISOString()

  if (action === 'read' || action === 'reply') {
    /* Ο ΠΑΡΑΛΗΠΤΗΣ ΚΑΙ ΜΟΝΟ. Και μόνο ΑΦΟΥ φτάσει: διαφορετικά ένα
       «διαβάστηκε» σε μήνυμα που δεν έχει φτάσει θα έλεγε στον συντάκτη
       ότι το είδε κάποιος που δεν το έχει λάβει. */
    if (!iAmRecipient) return NextResponse.json({ error: 'Δεν είναι δικό σου μήνυμα.' }, { status: 403 })
    if (row.DeliverAfter && new Date(row.DeliverAfter) > new Date()) {
      return NextResponse.json({ error: 'Το μήνυμα δεν έχει φτάσει.' }, { status: 403 })
    }
  }

  let data: Record<string, unknown>
  if (action === 'read') {
    if (row.ReadAt) return NextResponse.json({ ok: true })
    data = { ReadAt: now }
  } else if (action === 'reply') {
    const text = typeof payload?.text === 'string' ? payload.text.trim() : ''
    if (row.Reply) return NextResponse.json({ error: 'Έχεις απαντήσει ήδη σε αυτό το μήνυμα.' }, { status: 409 })
    if (text.length < 2) return NextResponse.json({ error: 'Γράψε την απάντησή σου.' }, { status: 400 })
    if (text.length > REPLY_MAX) {
      return NextResponse.json({ error: `Η απάντηση ξεπερνά τους ${REPLY_MAX} χαρακτήρες.` }, { status: 400 })
    }
    data = { Reply: text, RepliedAt: now, ReadAt: row.ReadAt || now }
  } else {
    /* «ΕΙΔΑ ΤΗΝ ΑΠΑΝΤΗΣΗ» — το πατά ο ΣΥΝΤΑΚΤΗΣ, και ταυτίζεται με το
       ψευδώνυμο. Το πεδίο λέγεται ReplyDeliveredAt και σημαίνει ΑΚΡΙΒΩΣ
       αυτό: πότε έφτασε η απάντηση στα μάτια του — δεν φεύγει email για
       απάντηση, γιατί η διεύθυνση του συντάκτη είναι σφραγισμένη και
       κανείς στο σύστημα δεν την ξέρει. Το σήμα στο hero είναι ο δρόμος. */
    let fp: string
    try {
      fp = authorFingerprint(me.memberId)
    } catch {
      return NextResponse.json({ error: 'Δεν είναι διαθέσιμο αυτή τη στιγμή.' }, { status: 503 })
    }
    if (row.AuthorFingerprint !== fp) {
      return NextResponse.json({ error: 'Δεν είναι δικό σου μήνυμα.' }, { status: 403 })
    }
    if (!row.Reply) return NextResponse.json({ error: 'Δεν υπάρχει απάντηση.' }, { status: 409 })
    if (row.ReplyDeliveredAt) return NextResponse.json({ ok: true })
    data = { ReplyDeliveredAt: now }
  }

  const res = await strapi(`/election-nudges/${id}`, { method: 'PUT', body: JSON.stringify({ data }) })
  if (!res.ok) {
    const detail = await res.text()
    console.error('[elections/nudge] αποτυχία ενημέρωσης', action, res.status, detail.slice(0, 300))
    return NextResponse.json({ error: 'Δεν αποθηκεύτηκε. Δοκίμασε ξανά.' }, { status: 502 })
  }
  return NextResponse.json({ ok: true })
}
