import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess } from '@/lib/ocRoles'
import { generateApplicationPdf, applicationPdfFilename, type ApplicationPdfData } from '@/lib/applicationPdf'

/**
 * Η αίτηση εγγραφής σε PDF — το κουμπί «Εξαγωγή PDF» της οθόνης της αίτησης.
 *
 * Ίδια πύλη με την οθόνη: μόνο μέλη του ΔΣ. Ό,τι μπορεί να δει κανείς εκεί
 * μπορεί και να το κατεβάσει· τίποτα παραπάνω. Η ψήφος κάθε έδρας ΔΕΝ μπαίνει
 * στο PDF (δες lib/applicationPdf.ts).
 *
 * maxDuration: η διαδρομή περιμένει το Strapi (κρύα εκκίνηση έως ~30s), τη
 * φωτογραφία από το CDN και τη σύνθεση του PDF (~2s μετρημένα). 60s είναι
 * προθεσμία για απάντηση, όχι μέτρηση επίδοσης: κοστίζει μόνο όταν κάτι
 * πράγματι κολλάει.
 */
export const maxDuration = 60

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

  const { id } = await params
  const safeId = decodeURIComponent(id).replace(/[^a-z0-9]/gi, '')
  if (!safeId || !STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ error: 'Μη έγκυρο αίτημα' }, { status: 400 })
  }

  let a: ApplicationPdfData
  try {
    const res = await fetch(
      `${STRAPI_URL}/api/membership-applications/${safeId}?populate=Photo`,
      { headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` }, cache: 'no-store' }
    )
    // Ένα 404 είναι «δεν υπάρχει»· οτιδήποτε άλλο είναι «δεν κοίταξα» και δεν
    // επιτρέπεται να διαβαστεί το ίδιο.
    if (res.status === 404) return NextResponse.json({ error: 'Η αίτηση δεν βρέθηκε' }, { status: 404 })
    if (!res.ok) throw new Error(`Strapi HTTP ${res.status}`)
    const json = await res.json()
    if (!json?.data) return NextResponse.json({ error: 'Η αίτηση δεν βρέθηκε' }, { status: 404 })
    a = json.data as ApplicationPdfData
  } catch (err) {
    console.error('application pdf: strapi fetch failed', err)
    return NextResponse.json({ error: 'Αποτυχία ανάγνωσης της αίτησης' }, { status: 502 })
  }

  try {
    const pdf = await generateApplicationPdf(a)
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${applicationPdfFilename(a)}"`,
        // Προσωπικά δεδομένα: ούτε ο browser ούτε το CDN τα κρατούν.
        'Cache-Control': 'private, no-store, max-age=0, must-revalidate',
      },
    })
  } catch (err) {
    console.error('application pdf: generation failed', err)
    return NextResponse.json({ error: 'Αποτυχία δημιουργίας PDF' }, { status: 500 })
  }
}
