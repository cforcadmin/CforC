import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess } from '@/lib/ocRoles'
import { canWearSeats } from '@/lib/ocSeatMode'
import { seatContextOf } from '@/lib/ocSeatServer'
import { fetchOcOverview } from '@/lib/ocOverview'
import { fetchStrapiAll } from '@/lib/strapi'
import { byNewestUndatedLast } from '@/lib/ocApplications'
import OcShell from '@/components/oc/OcShell'
import {
  OC_LANDING_COOKIE, OC_HERO_COMPACT_COOKIE, OC_LAST_SEAT_COOKIE,
  OC_TABLE_COLS_COOKIE, OC_TABLE_DENSITY_COOKIE, OC_TABLE_COLUMNS,
} from '@/components/oc/ocPrefs'

export const metadata: Metadata = {
  title: 'Operational Center | Culture for Change',
  robots: { index: false, follow: false },
}

// Hard server-side gate. Regular members must NEVER reach the OC:
// no session, invalid session, or a session whose member does not hold a
// seat on the current Coordination Team → silent redirect to the homepage.
// The UI buttons elsewhere are cosmetic; this check is the actual barrier.
export default async function OcPage({ searchParams }: { searchParams: Promise<{ open?: string }> }) {
  const { open } = await searchParams
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get('session')
  if (!sessionCookie) redirect('/')

  const decoded = verifyToken(sessionCookie.value)
  if (!decoded || decoded.type !== 'session') redirect('/')

  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) redirect('/')

  // Server-stored preferences (httpOnly cookies — survive content blockers)
  const landingPref = cookieStore.get(OC_LANDING_COOKIE)?.value || null
  const lastSeatRaw = cookieStore.get(OC_LAST_SEAT_COOKIE)?.value || null
  const initialHeroCompact = cookieStore.get(OC_HERO_COMPACT_COOKIE)?.value === '1'
  const initialSeat = lastSeatRaw && access.seats.includes(lastSeatRaw as any) ? lastSeatRaw : null

  // Applications for Επισκόπηση (pending) and Μέλη → Έγκριση/Απόρριψη Μελών (all states)
  let applications: Array<{ id: string; name: string; state: string; submittedAt: string | null }> = []
  try {
    /**
     * ΟΛΕΣ οι αιτήσεις, όχι οι πρώτες 100.
     *
     * Το `pagination[limit]` το ΚΟΒΕΙ το Strapi στο 100 ό,τι κι αν ζητήσεις
     * (μετρημένο 4/12/2026 με 200 και 500 — γύρισαν 100). Με 107 αιτήσεις,
     * επτά δεν έφταναν ποτέ στην οθόνη και ο μετρητής έγραφε «100» σαν να
     * ήταν το σύνολο. Ο `fetchStrapiAll` σελιδοποιεί — είναι ο κανόνας του
     * έργου εδώ και καιρό, απλώς δεν τον χρησιμοποιούσε αυτή η διαδρομή.
     */
    const json = await fetchStrapiAll(
      '/membership-applications?fields[0]=FirstName&fields[1]=LastName&fields[2]=ApplicationState&fields[3]=SubmittedAt&sort=SubmittedAt:desc',
      { next: { revalidate: 0 } } as any
    )
    applications = (json?.data || []).map((a: any) => ({
      id: a.documentId,
      name: `${a.FirstName || ''} ${a.LastName || ''}`.trim(),
      state: a.ApplicationState || 'submitted',
      submittedAt: a.SubmittedAt || null,
    }))
    /** Η σειρά φτιάχνεται εδώ: η SQL βάζει τα NULL ΠΡΩΤΑ. Δες lib/ocApplications. */
    applications.sort(byNewestUndatedLast)
  } catch {
    // OC still renders without application data
  }

  // Φόρμες αποχώρησης (exit surveys) — εμφανίζονται στην ενότητα Μέλη
  let exitSurveys: any[] = []
  try {
    const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
    const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
    if (STRAPI_URL && STRAPI_API_TOKEN) {
      const res = await fetch(
        `${STRAPI_URL}/api/exit-surveys?sort=SubmittedAt:desc&pagination[limit]=50`,
        { headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` }, cache: 'no-store' }
      )
      if (res.ok) exitSurveys = (await res.json())?.data || []
    }
  } catch {
    // OC still renders without survey data
  }

  // Επισκόπηση: μητρώο/οικονομικά (κρυφά πεδία), feed, newsletter. Τα δεδομένα
  // αυτά σερβίρονται ΜΟΝΟ εδώ, πίσω από το board gate — ποτέ μέσω του public proxy.
  const overview = await fetchOcOverview()

  // Ποια έδρα «φοράει» η συνεδρία, και με ποια κατάσταση
  const seatCtx = await seatContextOf(decoded.memberId)

  // Μητρώο μελών table view prefs (per-browser, httpOnly cookies)
  const validCols = new Set(OC_TABLE_COLUMNS.map(c => c.key))
  const colsRaw = cookieStore.get(OC_TABLE_COLS_COOKIE)?.value
  const tableCols = colsRaw !== undefined
    ? colsRaw.split(',').map(s => s.trim()).filter(k => validCols.has(k))
    : undefined
  const densityRaw = cookieStore.get(OC_TABLE_DENSITY_COOKIE)?.value
  const tableDensity = densityRaw === 'compact' || densityRaw === 'comfortable' ? densityRaw : undefined

  return (
    <OcShell
      seats={access.seats}
      initialSeat={seatCtx.activeSeat || initialSeat}
      /* Η φορεμένη έδρα και η κατάσταση — η οθόνη ζωγραφίζει σαν εκείνη,
         ο server ΟΧΙ: τα δικαιώματα μένουν του πραγματικού ανθρώπου. */
      wearingSeat={seatCtx.wearing}
      seatMode={seatCtx.mode}
      canWear={canWearSeats(access.seats as any)}
      initialHeroCompact={initialHeroCompact}
      initialLandingPref={landingPref || 'ask'}
      applications={applications}
      overview={overview}
      tableCols={tableCols}
      tableDensity={tableDensity}
      exitSurveys={exitSurveys}
      initialOpenRenewals={open === 'renewals'}
    />
  )
}
