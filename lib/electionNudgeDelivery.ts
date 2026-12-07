/**
 * Η ΠΑΡΑΔΟΣΗ ΤΩΝ ΜΗΝΥΜΑΤΩΝ — ΜΙΑ ΦΟΡΑ ΤΗΝ ΗΜΕΡΑ, ΟΣΑ ΩΡΙΜΑΣΑΝ.
 *
 * Το μήνυμα γράφεται τώρα και φτάνει σε 3 ως 18 ώρες (βλ. lib/elections).
 * Εδώ γίνεται το «φτάνει»: στέλνεται το γράμμα και σφραγίζεται το DeliveredAt.
 *
 * ΤΙ ΔΕΝ ΚΑΝΕΙ: δεν αγγίζει τη σελίδα. Το μέλος βλέπει το μήνυμα στο προφίλ
 * του μόλις περάσει η ώρα παράδοσης — ακόμη κι αν το email δεν έφυγε ποτέ.
 * Η παράδοση και η ειδοποίηση είναι ΔΥΟ πράγματα, και το δεύτερο μπορεί να
 * αποτύχει χωρίς να χαθεί το πρώτο.
 *
 * ΜΕΛΟΣ ΧΩΡΙΣ ΔΙΕΥΘΥΝΣΗ: ΔΕΝ σφραγίζεται ως παραδομένο. Θα ήταν ψέμα — και
 * ένα ψέμα που κρύβει ακριβώς την περίπτωση που θέλουμε να δούμε. Γράφεται
 * στο ημερολόγιο και το μήνυμα παραμένει ορατό στο προφίλ του.
 *
 * ΓΙΑΤΙ ΟΡΙΟ ΑΝΑ ΕΚΤΕΛΕΣΗ: για να μην κρεμάσει η συνάρτηση αν το Resend
 * αργεί. Είναι 100 — όσο και το ανώτατο pageSize του Strapi — και όχι 40:
 * με ΜΙΑ εκτέλεση την ημέρα, ό,τι περισσεύει περιμένει ΟΛΟΚΛΗΡΗ μέρα. Με
 * 120 μέλη και ένα μήνυμα ανά ζεύγος, τα 100 καλύπτουν κάθε ρεαλιστική
 * ημέρα, και ο αριθμός που μένει μπαίνει στην αναφορά αντί να σιωπά.
 */
import { strapiFetch } from '@/lib/strapiFetch'
import { sendOcEmailResult } from '@/lib/ocEmails'
import { nudgeArrivedEmail } from '@/lib/electionEmails'

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

/** Πόσα γράμματα το πολύ σε μία εκτέλεση. */
export const DELIVERY_BATCH = 100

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

export interface DeliveryResult {
  sent: number
  failed: number
  noAddress: number
  remaining: number
}

export async function deliverDueNudges(now: Date = new Date()): Promise<DeliveryResult> {
  const stamp = now.toISOString()
  const res = await strapi(
    `/election-nudges?filters[DeliverAfter][$lte]=${encodeURIComponent(stamp)}`
    /* Αρνητικός έλεγχος: οι γραμμές που δεν παραδόθηκαν ΠΟΤΕ δεν έχουν καν
       τιμή στο πεδίο — ένα «$ne» θα τις πετούσε όλες. */
    + '&filters[DeliveredAt][$null]=true'
    + '&populate[Recipient][fields][0]=Name&populate[Recipient][fields][1]=Email'
    + `&sort=DeliverAfter:asc&pagination[pageSize]=${DELIVERY_BATCH}`,
  )
  if (!res.ok) throw new Error(`election-nudges ${res.status}`)
  const j = await res.json()
  const rows: any[] = j?.data ?? []
  const total: number = j?.meta?.pagination?.total ?? rows.length

  let sent = 0
  let failed = 0
  let noAddress = 0

  for (const row of rows) {
    const to = String(row?.Recipient?.Email || '').trim()
    const name = String(row?.Recipient?.Name || '')
    if (!to) {
      noAddress++
      console.error(`[EMAIL-FAIL] election-nudge ${row.documentId}: το μέλος «${name}» δεν έχει διεύθυνση`)
      continue
    }
    const letter = nudgeArrivedEmail({ memberName: name, message: row.Message ?? '', nudgeId: row.documentId, today: now })
    const r = await sendOcEmailResult(to, letter.subject, letter.html)
    if (!r.ok) {
      failed++
      console.error(`[EMAIL-FAIL] election-nudge ${row.documentId}: ${r.error || 'άγνωστη αιτία'}`)
      continue
    }
    /* Η σφραγίδα μπαίνει ΜΟΝΟ μετά από επιτυχημένη αποστολή. Αν αποτύχει το
       PUT, το γράμμα θα ξανασταλεί την επόμενη ώρα: διπλό email είναι
       ενοχλητικό, σιωπηλά χαμένο μήνυμα είναι χειρότερο. */
    const upd = await strapi(`/election-nudges/${row.documentId}`, {
      method: 'PUT',
      body: JSON.stringify({ data: { DeliveredAt: new Date().toISOString() } }),
    })
    if (!upd.ok) {
      console.error(`[elections] το DeliveredAt δεν γράφτηκε για ${row.documentId}: ${upd.status}`)
    }
    sent++
  }

  return { sent, failed, noAddress, remaining: Math.max(0, total - rows.length) }
}
