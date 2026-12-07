import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { checkCsrf } from '@/lib/csrf'
import { strapiFetch } from '@/lib/strapiFetch'

/**
 * «Το έκανα!» στην πρόσκληση του Bosch Alumni Network: γράφει BAN = Ναι
 * στο μητρώο, για το ΙΔΙΟ το μέλος που είναι συνδεδεμένο.
 *
 * Χωριστή διαδρομή, και όχι νέο πεδίο στο /api/members/update: εκείνη η
 * διαδρομή έχει λίστα επιτρεπόμενων πεδίων (ονόματα, έργα, εικόνες) και
 * στέλνει email καταγραφής αλλαγών σε κάθε κλήση. Το BAN είναι πεδίο
 * ΜΗΤΡΩΟΥ — ευαίσθητο, κομμένο από κάθε δημόσια σελίδα — και δεν έχει
 * λόγο να μπει σε λίστα που αφορά το δημόσιο προφίλ.
 *
 * Το μέλος μπορεί να γράψει ΜΟΝΟ «Ναι» και ΜΟΝΟ στον εαυτό του: το id
 * βγαίνει από το cookie της συνόδου, ποτέ από το σώμα του αιτήματος.
 */

const STRAPI_URL = process.env.STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

export async function POST(request: NextRequest) {
  try {
    const csrfError = checkCsrf(request)
    if (csrfError) return NextResponse.json({ error: csrfError }, { status: 403 })

    const sessionToken = request.cookies.get('session')?.value
    if (!sessionToken) {
      return NextResponse.json({ error: 'Μη εξουσιοδοτημένος χρήστης' }, { status: 401 })
    }

    const payload = verifyToken(sessionToken)
    if (!payload || payload.type !== 'session') {
      return NextResponse.json({ error: 'Μη έγκυρη σύνοδος' }, { status: 401 })
    }

    if (!STRAPI_URL || !STRAPI_API_TOKEN) {
      console.error('[BAN] Λείπει STRAPI_URL ή STRAPI_API_TOKEN')
      return NextResponse.json({ error: 'Σφάλμα ρύθμισης διακομιστή' }, { status: 500 })
    }

    /* Η συλλογή `members` έχει δικό της controller που περιμένει ΑΡΙΘΜΗΤΙΚΟ
       id στο PUT· με documentId απαντά γενικό 500 (CLAUDE.md, παγίδα 1b).
       Άρα πρώτα βρίσκουμε τη γραμμή και μετά γράφουμε με το `id` της. */
    const lookup = await strapiFetch(
      `${STRAPI_URL}/api/members?filters[documentId][$eq]=${encodeURIComponent(payload.memberId)}&fields[0]=id&fields[1]=BAN`,
      { headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${STRAPI_API_TOKEN}` } }
    )
    if (!lookup.ok) {
      console.error('[BAN] Αναζήτηση μέλους HTTP', lookup.status)
      return NextResponse.json({ error: 'Δεν ήταν δυνατή η ενημέρωση' }, { status: 502 })
    }
    const found = await lookup.json()
    const member = found?.data?.[0]
    if (!member) {
      return NextResponse.json({ error: 'Το μέλος δεν βρέθηκε' }, { status: 404 })
    }

    /* Ήδη «Ναι»: επιτυχία χωρίς εγγραφή. Δεύτερο κλικ δεν είναι σφάλμα. */
    if (member.BAN === 'Ναι') {
      return NextResponse.json({ success: true, alreadySet: true })
    }

    const res = await strapiFetch(`${STRAPI_URL}/api/members/${member.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${STRAPI_API_TOKEN}` },
      body: JSON.stringify({ data: { BAN: 'Ναι' } }),
    })

    if (!res.ok) {
      const body = await res.text()
      console.error('[BAN] Εγγραφή HTTP', res.status, body.slice(0, 300))
      return NextResponse.json({ error: 'Δεν ήταν δυνατή η ενημέρωση' }, { status: 502 })
    }

    console.log('[BAN] Μέλος', member.id, '→ BAN = Ναι')
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[BAN] Σφάλμα:', error)
    return NextResponse.json({ error: 'Δεν ήταν δυνατή η ενημέρωση' }, { status: 500 })
  }
}
