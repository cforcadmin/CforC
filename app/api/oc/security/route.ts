import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import tls from 'node:tls'
import { verifyToken } from '@/lib/auth'
import { resolveOcAccess, type OcSeat } from '@/lib/ocRoles'
import { effectiveSeat, OC_SEAT_MODE_COOKIE } from '@/lib/ocSeatMode'
import {
  guard, checkSecretsPresent, judgeDeployment, judgeCertificate, judgeStrapi,
  judgeUnarchived, worstOf, summariseGroup, judgeCronJob, judgeApplicationsNeedingHand,
  DEFAULT_CHECK_TIMEOUT_MS,
  type HealthCheck, type SubCheck, type VercelDeployment,
} from '@/lib/ocHealth'
import { getAccessToken, SCOPES, googleConfigured } from '@/lib/googleAuth'
// Τα id έρχονται από τις ΙΔΙΕΣ τις βιβλιοθήκες που τα χρησιμοποιούν. Όσο τα
// ξαναγράφαμε εδώ, ο έλεγχος μπορούσε να κοιτάζει άλλο αρχείο από τη λειτουργία
// — και ακριβώς αυτό έγινε με την Ημερήσια διάταξη (29/9/2026).
import { CRON_JOBS, fetchRunLog, fetchLoggingSince, latestPerJob } from '@/lib/ocRunLog'
import { strapiAll } from '@/lib/strapiPaged'
import { overdueMs, lastDueAt } from '@/lib/cronSchedule'
import { CONTRACTS_SHEET_ID } from '@/lib/contractsSheet'
import { LIBRARY_SHEET_ID } from '@/lib/librarySheet'
import { LIBRARY_FOLDER_ID } from '@/lib/googleDrive'
import { AGENDA_DOC_ID } from '@/lib/googleDocs'
import { PUBLIC_SITE_HOST } from '@/lib/siteUrl'
import { strapiFetch } from '@/lib/strapiFetch'

export const maxDuration = 60

/**
 * Ασφάλεια++ → Ζωτικά. ΜΟΝΟ για τη θέση IT.
 *
 * Όλοι οι έλεγχοι τρέχουν ΠΑΡΑΛΛΗΛΑ και κανένας δεν ρίχνει τους άλλους: η
 * οθόνη πρέπει να λέει την αλήθεια ακριβώς τότε που κάτι έχει χαλάσει.
 *
 * Καμία τιμή μυστικού δεν βγαίνει από αυτή τη διαδρομή.
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
const SITE_HOST = PUBLIC_SITE_HOST

async function authorizeIt() {
  const cookieStore = await cookies()
  const sessionCookie = cookieStore.get('session')
  const decoded = sessionCookie ? verifyToken(sessionCookie.value) : null
  if (!decoded || decoded.type !== 'session') {
    return NextResponse.json({ error: 'Απαιτείται σύνδεση' }, { status: 401 })
  }
  const access = await resolveOcAccess(decoded.memberId)
  if (!access.isBoard) return NextResponse.json({ error: 'Δεν επιτρέπεται' }, { status: 403 })
  const seatCookie = cookieStore.get('oc-last-seat')?.value as OcSeat | undefined
  const activeSeat: OcSeat | null =
    effectiveSeat(access.seats as OcSeat[], seatCookie, cookieStore.get(OC_SEAT_MODE_COOKIE)?.value)
  // Η ενότητα είναι IT-only και στην οθόνη· εδώ ο έλεγχος γίνεται ΞΑΝΑ
  if (activeSeat !== 'it') return NextResponse.json({ error: 'Μόνο το IT' }, { status: 403 })
  return null
}

/** Ημέρες ως τη λήξη του πιστοποιητικού, με χειραψία TLS */
function certDaysLeft(host: string): Promise<number | null> {
  return new Promise(resolve => {
    const socket = tls.connect({ host, port: 443, servername: host }, () => {
      const cert = socket.getPeerCertificate()
      socket.end()
      if (!cert?.valid_to) return resolve(null)
      const t = Date.parse(cert.valid_to)
      resolve(Number.isFinite(t) ? Math.round((t - Date.now()) / 86400000) : null)
    })
    // Ίδια λογική με το DEFAULT_CHECK_TIMEOUT_MS: αργή χειραψία δεν σημαίνει
    // χαλασμένο πιστοποιητικό, και η αναμονή κοστίζει μόνο όταν κάτι κρέμεται.
    socket.setTimeout(15000, () => { socket.destroy(); resolve(null) })
    socket.on('error', () => resolve(null))
  })
}

/**
 * Υπο-έλεγχος που δεν ρίχνει ποτέ τους αδελφούς του — ΚΑΙ ΔΕΝ ΤΟΥΣ ΚΡΕΜΑΕΙ.
 *
 * Το `Promise.all` περιμένει ΟΛΟΥΣ: χωρίς δικό του όριο χρόνου, ένας υπο-έλεγχος
 * που κολλάει σβήνει ολόκληρη τη γραμμή και οι άλλοι έξι εμφανίζονται «Άγνωστο»
 * ενώ είναι μια χαρά. Έτσι ακριβώς έγινε στις 29/9/2026.
 */
async function sub(
  key: string, label: string, fn: () => Promise<Omit<SubCheck, 'key' | 'label'>>,
  timeoutMs = DEFAULT_CHECK_TIMEOUT_MS,
): Promise<SubCheck> {
  try {
    const cutoff = new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error(`δεν απάντησε σε ${Math.round(timeoutMs / 1000)}s`)), timeoutMs))
    return { key, label, ...(await Promise.race([fn(), cutoff])) }
  } catch (err) {
    return { key, label, state: 'unknown', detail: err instanceof Error ? err.message : 'σφάλμα' }
  }
}

/**
 * Κλήση Apps Script — με ΔΕΥΤΕΡΗ προσπάθεια, γιατί η ψυχρή εκκίνηση είναι ο
 * κανόνας και όχι η εξαίρεση.
 *
 * Μετρημένο στις 29/9/2026, τρεις συνεχόμενες κλήσεις στο ίδιο script:
 * 33,8s → HTTP 404 με σελίδα HTML της Google · 7,1s → σωστή απάντηση · 1,4s.
 * Δηλαδή η πρώτη κλήση μετά από αδράνεια ΑΠΟΤΥΓΧΑΝΕΙ μεν, αλλά ζεσταίνει το
 * script· η δεύτερη λέει την αλήθεια. Ένα σκέτο 404 στην πρώτη κλήση ΔΕΝ είναι
 * βλάβη — και αν το αναφέραμε ως βλάβη, η οθόνη θα έλεγε ψέματα κάθε πρωί.
 */
async function appsScript(url: string, body: unknown) {
  const once = async (ms: number) => {
    const r = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), redirect: 'follow', cache: 'no-store',
      signal: AbortSignal.timeout(ms),
    })
    const text = await r.text()
    let json: any = null
    try { json = JSON.parse(text) } catch { /* σελίδα σφάλματος της Google */ }
    return { status: r.status, json, text }
  }
  try {
    const first = await once(14000)
    if (first.json) return { ...first, cold: false }
  } catch { /* η πρώτη κλήση μέτρησε μόνο ως ζέσταμα */ }
  return { ...(await once(20000)), cold: true }
}

/**
 * Apps Script που δεν έδωσε JSON ούτε στη ΔΕΥΤΕΡΗ κλήση.
 *
 * Η Google σερβίρει σελίδα HTML με 404 και όταν το deployment έχει σβηστεί και
 * όταν απλώς δεν πρόλαβε να ξεκινήσει. Δεν μπορούμε να τα ξεχωρίσουμε από έξω,
 * οπότε το λέμε όπως είναι αντί να διαλέξουμε την τρομακτική εκδοχή.
 */
function googleColdFailure(status: number, text: string): Omit<SubCheck, 'key' | 'label'> {
  const html = /<html/i.test(text)
  if (status === 404 && html) {
    return {
      state: 'down',
      detail: 'δεν απάντησε ούτε στη δεύτερη κλήση (404 από τη Google)',
      action: 'Αν επιμένει: Apps Script → Deploy → Manage deployments, σύγκρινε τη διεύθυνση με τη μεταβλητή στο Vercel',
    }
  }
  return { state: 'down', detail: `HTTP ${status}${html ? ' (σελίδα HTML, όχι JSON)' : `: ${text.slice(0, 60)}`}` }
}

/** Ανάγνωση με τον λογαριασμό υπηρεσίας — ΜΟΝΟ μεταδεδομένα, ποτέ περιεχόμενο */
async function googleGet(scope: string, url: string): Promise<Omit<SubCheck, 'key' | 'label'>> {
  if (!googleConfigured()) return { state: 'down', detail: 'λείπει ο λογαριασμός υπηρεσίας' }
  const token = await getAccessToken(scope)
  if (!token) return { state: 'down', detail: 'δεν εκδόθηκε token — έλεγξε τον λογαριασμό υπηρεσίας' }
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
  if (r.ok) return { state: 'ok', detail: 'προσβάσιμο' }
  if (r.status === 404) return { state: 'down', detail: 'δεν βρέθηκε — λάθος id ή δεν έχει διαμοιραστεί' }
  if (r.status === 403) return { state: 'down', detail: 'χωρίς δικαίωμα — μοιράσου το με τον λογαριασμό υπηρεσίας' }
  return { state: 'down', detail: `HTTP ${r.status}` }
}

/** Φύλλο Google: αρκεί ο τίτλος για να ξέρουμε ότι το βλέπουμε */
const sheetSub = (key: string, label: string, id: string) =>
  sub(key, label, () => googleGet(SCOPES.sheets,
    `https://sheets.googleapis.com/v4/spreadsheets/${id}?fields=properties.title`))

export async function GET() {
  const denied = await authorizeIt()
  if (denied) return denied

  /**
   * Δύο έλεγχοι αφορούν ΜΟΝΟ την παραγωγή και δεν έχουν νόημα στο localhost:
   * το Deployment (τα VERCEL_* υπάρχουν μόνο στη Vercel) και το Πιστοποιητικό
   * (το localhost δεν έχει κανένα). Τοπικά τους ΠΑΡΑΛΕΙΠΟΥΜΕ αντί να τους
   * δείχνουμε «Άγνωστο»: μια οθόνη που γκρινιάζει κάθε μέρα για κάτι που δεν
   * είναι πρόβλημα, παύει να διαβάζεται όταν εμφανιστεί το αληθινό πρόβλημα.
   */
  const onVercel = !!process.env.VERCEL

  const checks = await Promise.all([
    // ── Strapi: η μόνη βάση. Αν πέσει, δεν λειτουργεί τίποτα.
    guard('strapi', 'Strapi', async () => {
      const t0 = Date.now()
      const r = await strapiFetch(`${STRAPI_URL}/api/oc-campaigns?pagination[limit]=1&fields[0]=Subject`, {
        headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` }, cache: 'no-store',
      })
      return judgeStrapi(r.ok, Date.now() - t0)
    }),

    // ── Το τελευταίο deployment παραγωγής (μόνο στην παραγωγή)
    ...(onVercel ? [guard('deploy', 'Deployment', async () => {
      const token = process.env.VERCEL_API_TOKEN
      const projectId = process.env.VERCEL_PROJECT_ID
      if (!token || !projectId) {
        return {
          state: 'unknown' as const,
          detail: 'λείπει το VERCEL_API_TOKEN ή το VERCEL_PROJECT_ID',
          action: 'Vercel → Account Settings → Tokens, και Project → Settings → Project ID',
        }
      }
      const teamQs = process.env.VERCEL_TEAM_ID ? `&teamId=${process.env.VERCEL_TEAM_ID}` : ''
      const r = await fetch(
        `https://api.vercel.com/v6/deployments?projectId=${encodeURIComponent(projectId)}&target=production&limit=1${teamQs}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      if (!r.ok) return { state: 'unknown' as const, detail: `Vercel API ${r.status}` }
      const j = await r.json()
      const d = j?.deployments?.[0]
      const latest: VercelDeployment | null = d ? {
        state: String(d.state || d.readyState || ''),
        sha: d.meta?.githubCommitSha,
        createdAt: d.created || d.createdAt,
        target: d.target,
      } : null
      return judgeDeployment(latest)
    })] : []),

    // ── Google: ΟΛΑ τα αρχεία και οι υπηρεσίες, σε ΜΙΑ γραμμή που ανοίγει.
    //    Επτά χωριστές γραμμές θα έπνιγαν τα υπόλοιπα· και ένα σπασμένο
    //    Μητρώο είναι εξίσου σοβαρό με ένα σπασμένο ΕΣΟΔΑ-ΕΞΟΔΑ.
    guard('google', 'Google — αρχεία & υπηρεσίες', async () => {
      const items = await Promise.all([
        // ΕΣΟΔΑ-ΕΞΟΔΑ: έχει ΑΛΗΘΙΝΟ έλεγχο μόνο για ανάγνωση
        sub('finance', 'ΕΣΟΔΑ-ΕΞΟΔΑ (Apps Script)', async () => {
          const url = process.env.FINANCE_SHEET_WEBAPP_URL
          const secret = process.env.FINANCE_SHEET_WEBAPP_SECRET
          if (!url || !secret) return { state: 'down' as const, detail: 'δεν έχει ρυθμιστεί' }
          const { status, json, text, cold } = await appsScript(url,
            { secret, action: 'checkYearStructure', year: new Date().getFullYear() })
          if (json?.ok) {
            return { state: 'ok' as const, detail: cold ? 'απαντά, μυστικό δεκτό (ψυχρή εκκίνηση)' : 'απαντά, μυστικό δεκτό' }
          }
          if (json?.error && /unauthorized/i.test(String(json.error))) {
            return { state: 'down' as const, detail: 'απορρίπτει το μυστικό' }
          }
          if (!json) return googleColdFailure(status, text)
          return { state: 'down' as const, detail: String(json.error || 'απάντησε χωρίς ok') }
        }, 40000),

        /**
         * CforC Μητρώο: το Apps Script εκθέτει ΜΟΝΟ ενέργειες ΕΓΓΡΑΦΗΣ
         * (appendApplicant, removeMember, recordPayment). Καμία δεν επιτρέπεται
         * ως δοκιμή — άρα στέλνουμε ΑΚΥΡΟ μυστικό και άγνωστη ενέργεια. Το
         * script ελέγχει πρώτα το μυστικό και γυρίζει {"ok":false,
         * "error":"unauthorized"} χωρίς να γράψει τίποτα (επαληθευμένο
         * 29/9/2026). Αυτό λέει ΔΥΟ πράγματα με μία κλήση: ότι η διεύθυνση ζει
         * (η πιο συχνή βλάβη: νέο deployment, νέα διεύθυνση, παλιά μεταβλητή)
         * ΚΑΙ ότι η φύλαξη του μυστικού δουλεύει.
         */
        sub('registry', 'CforC Μητρώο (Apps Script)', async () => {
          const url = process.env.SHEET_WEBAPP_URL
          if (!url) return { state: 'down' as const, detail: 'δεν έχει ρυθμιστεί' }
          const { status, json, text, cold } = await appsScript(url,
            { secret: 'oc-healthcheck-invalid', action: '__healthcheck__' })
          if (json && /unauthorized/i.test(String(json.error || ''))) {
            return { state: 'ok' as const, detail: cold ? 'απαντά και φυλάει το μυστικό (ψυχρή εκκίνηση)' : 'απαντά και φυλάει το μυστικό' }
          }
          if (json?.ok === true) {
            return {
              state: 'down' as const,
              detail: 'ΔΕΧΤΗΚΕ άκυρο μυστικό',
              action: 'Άνοιξε το Apps Script του Μητρώου — ο έλεγχος του μυστικού δεν εφαρμόζεται',
            }
          }
          if (json) return { state: 'ok' as const, detail: 'απαντά' }
          return googleColdFailure(status, text)
        }, 40000),

        sheetSub('contracts', 'Μητρώο Συμβάσεων', CONTRACTS_SHEET_ID),
        sheetSub('librarySheet', 'Βιβλιοθήκη — Λίστα περιεχομένων', LIBRARY_SHEET_ID),

        sub('libraryFolder', 'Βιβλιοθήκη — φάκελος Drive', () =>
          googleGet(SCOPES.drive,
            `https://www.googleapis.com/drive/v3/files/${LIBRARY_FOLDER_ID}?fields=name&supportsAllDrives=true`)),

        /**
         * Το API των Docs σερβίρει ΟΛΟΚΛΗΡΟ το έγγραφο ακόμη και με
         * `fields=title`, και αυτό έχει δεκάδες συνεδριάσεις: μετρήθηκε 9-14s
         * (29/9/2026). Με το προεπιλεγμένο όριο των 10s έβγαινε «Άγνωστο» στην
         * παραγωγή ενώ το έγγραφο ήταν μια χαρά. Δεν αλλάζουμε σε Drive API —
         * θα ελέγχαμε άλλη διαδρομή από αυτήν που τρέχει η λειτουργία.
         */
        sub('agendaDoc', 'Ημερήσια διάταξη (Doc)', async () => {
          const t0 = Date.now()
          const r = await googleGet(SCOPES.documents,
            `https://docs.googleapis.com/v1/documents/${AGENDA_DOC_ID}?fields=title`)
          const ms = Date.now() - t0
          // Η αργοπορία δεν είναι βλάβη, είναι όμως ο λόγος που αργεί η οθόνη
          // της Ημερήσιας διάταξης — αξίζει να φαίνεται αντί να κρύβεται.
          return r.state === 'ok' && ms > 8000
            ? { state: 'ok' as const, detail: `προσβάσιμο, αλλά αργά (${(ms / 1000).toFixed(1)}s)` }
            : r
        }),

        sub('calendar', 'Ημερολόγιο', async () => {
          const id = process.env.GOOGLE_CALENDAR_ID
          if (!id) return { state: 'unknown' as const, detail: 'δεν έχει οριστεί GOOGLE_CALENDAR_ID' }
          return googleGet(SCOPES.calendar,
            `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(id)}`)
        }),
      ])
      return summariseGroup(items)
      // 45s: τα δύο Apps Script έχουν από 40s το καθένα ΚΑΙ τρέχουν παράλληλα,
      // άρα η γραμμή δεν περιμένει ποτέ 80. Κάτω από το maxDuration των 60.
    }, 45000),

    /**
     * ── Προγραμματισμένες εργασίες.
     *
     * Η πιο σιωπηλή βλάβη που έχουμε: η Vercel δεν δίνει ιστορικό cron από
     * API, και μια εκτέλεση που ΔΕΝ έγινε δεν αφήνει ούτε log. Υπενθυμίσεις
     * συνδρομών που σταμάτησαν να φεύγουν δεν θα τις έπαιρνε κανείς είδηση.
     * Εδώ διαβάζουμε το δικό μας ημερολόγιο και το συγκρίνουμε με τις
     * ΑΛΗΘΙΝΕΣ εκφράσεις του vercel.json.
     */
    guard('cron', 'Προγραμματισμένες εργασίες', async () => {
      const [rows, loggingSince] = await Promise.all([fetchRunLog(7), fetchLoggingSince()])
      const latest = latestPerJob(rows)
      const now = new Date()
      const items = CRON_JOBS.map(j => {
        const last = latest.get(j.path) || null
        const overdue = overdueMs(j.schedule, last ? new Date(last.StartedAt) : null, now)
        const dueAt = lastDueAt(j.schedule, now)
        return {
          key: j.path,
          label: j.label,
          ...judgeCronJob(j.label, last, overdue, now, { dueAt, loggingSince }),
        }
      })
      return summariseGroup(items)
    }),

    /**
     * ── Αιτήσεις που θέλουν ανθρώπινο χέρι. ΜΟΝΟ ανάγνωση.
     *
     * Αντικαθιστά αυτόματη διαγραφή που ΔΕΝ θα γίνει: ρητή απόφαση ότι οι
     * απορριφθείσες σβήνονται με το χέρι. Ο κώδικας δείχνει, δεν σβήνει.
     */
    guard('applications', 'Αιτήσεις εγγραφής', async () => {
      /* ΣΕΛΙΔΟΠΟΙΗΜΕΝΑ. Ο έλεγχος διάβαζε 100 από τις 107 αιτήσεις (μετρημένο
         9/12/2026). Δεν σιωπούσε — το έγραφε στην ετυμηγορία — αλλά «ελέγχθηκαν
         100 από 107» σε έναν έλεγχο ΥΓΕΙΑΣ είναι μισή απάντηση σε ερώτημα που
         κοστίζει δύο σελίδες να απαντηθεί ολόκληρο. Το σκέλος παρακάτω μένει:
         πιάνει πια το όριο ασφαλείας του strapiAll, όχι το σιωπηλό 100. */
      const r = await strapiAll<{ ApplicationState?: string; DecisionDate?: string }>(
        '/membership-applications?fields[0]=ApplicationState&fields[1]=DecisionDate')
      if (!r.ok) return { state: 'unknown' as const, detail: `Strapi ${r.status ?? '—'}` }
      const rows = r.data
      const total = r.total
      const days = (iso?: string) =>
        iso ? Math.floor((Date.now() - Date.parse(iso)) / 86400000) : null
      const decided = (x: { ApplicationState?: string }) =>
        x.ApplicationState === 'approved' || x.ApplicationState === 'rejected'
      const overdueRejected = rows.filter(
        x => x.ApplicationState === 'rejected' && (days(x.DecisionDate) ?? -1) > 30).length
      const missingDate = rows.filter(x => decided(x) && !x.DecisionDate).length
      const out = judgeApplicationsNeedingHand(overdueRejected, missingDate)
      return total > rows.length
        ? { ...out, detail: `${out.detail} · ελέγχθηκαν ${rows.length} από ${total}` }
        : out
    }),

    // ── Resend: από εδώ φεύγει κάθε συναλλακτικό email
    guard('resend', 'Resend', async () => {
      const key = process.env.RESEND_API_KEY
      if (!key) return { state: 'down' as const, detail: 'λείπει το κλειδί' }
      const r = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${key}` }, cache: 'no-store',
      })
      if (r.status === 401) {
        return { state: 'down' as const, detail: 'το κλειδί απορρίπτεται (401)', action: 'Φτιάξε νέο κλειδί στο Resend και ενημέρωσε το Vercel' }
      }
      if (!r.ok) return { state: 'unknown' as const, detail: `Resend API ${r.status}` }
      const j = await r.json()
      const domains: any[] = j?.data || []
      const ours = domains.find(d => String(d.name || '').includes('cultureforchange'))
      if (!ours) return { state: 'down' as const, detail: 'ο τομέας μας δεν είναι καταχωρημένος' }
      return ours.status === 'verified'
        ? { state: 'ok' as const, detail: `${ours.name} επαληθευμένος` }
        : { state: 'down' as const, detail: `${ours.name}: ${ours.status}` }
    }),

    // ── Sender: οι λίστες του newsletter
    guard('sender', 'Sender', async () => {
      const key = process.env.SENDER_API_KEY
      if (!key) return { state: 'unknown' as const, detail: 'λείπει το κλειδί' }
      const r = await fetch('https://api.sender.net/v2/groups', {
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, cache: 'no-store',
      })
      if (!r.ok) return { state: 'down' as const, detail: `Sender API ${r.status}` }
      const j = await r.json()
      const groups: any[] = j?.data || []
      return { state: 'ok' as const, detail: `${groups.length} ${groups.length === 1 ? 'λίστα' : 'λίστες'}` }
    }),

    // ── Πιστοποιητικό του ιστότοπου (μόνο στην παραγωγή)
    ...(onVercel
      ? [guard('tls', 'Πιστοποιητικό', async () => judgeCertificate(await certDaysLeft(SITE_HOST)))]
      : []),

    // ── Εξοδολόγια που δεν έφτασαν ποτέ στο Drive (σιωπηλή αποτυχία, 28/9/2026)
    guard('claims', 'Αρχειοθέτηση εξοδολογίων', async () => {
      const r = await strapiFetch(`${STRAPI_URL}/api/expense-claims?pagination[limit]=100&fields[0]=FolderUrl&fields[1]=ClaimNumber`,
        { headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` }, cache: 'no-store' })
      if (!r.ok) return { state: 'unknown' as const, detail: `Strapi ${r.status}` }
      const rows: any[] = (await r.json())?.data || []
      return judgeUnarchived(rows.filter(c => !String(c.FolderUrl || '').trim()).length)
    }),
  ])

  // Η παρουσία μυστικών δεν χρειάζεται δίκτυο
  const all: HealthCheck[] = [...checks, checkSecretsPresent(process.env)]

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    overall: worstOf(all),
    checks: all,
    notes: onVercel ? [] : [
      'Τοπικό περιβάλλον: το Deployment και το Πιστοποιητικό αφορούν μόνο την παραγωγή και δεν ελέγχονται εδώ.',
    ],
  })
}
