/**
 * Μετονομασία των παραστατικών της Alpha Bank σε έναν φάκελο του Drive.
 *
 * ΜΟΡΦΗ (από το ήδη μετονομασμένο δείγμα, όχι από υπόθεση):
 *   Alpha bank_<αριθμός ΕΑ>_<Μ.Αρ.Κ.>_<ΗΗ-ΜΜ-ΕΕΕΕ>_<συνολικό ποσό>.pdf
 *   π.χ. Alpha bank_1006829349_400015955742367_06-11-2026_7,00.pdf
 *
 *   ΗΜΕΡΑ-ΜΗΝΑΣ, ΔΥΟ ΨΗΦΙΑ, ΚΑΙ ΤΑ ΔΥΟ ΥΠΟΧΡΕΩΤΙΚΑ. Δεν είναι γούστο:
 *   το `lib/invoiceFilename.ts` διαβάζει το πρώτο πεδίο ως ΗΜΕΡΑ, και το
 *   OC χτίζει πάνω του τις εγγραφές ΕΞΟΔΑ. Με ΜΗΝΑ-ΗΜΕΡΑ, όσα έχουν ημέρα
 *   ≤12 δίνουν ΛΑΘΟΣ μήνα ΣΙΩΠΗΛΑ κι όσα έχουν ≥13 απορρίπτονται.
 *   (Συνέβη 6/12/2026 σε 28 αρχεία.) Χωρίς γέμισμα, ο φάκελος ταξινομεί
 *   αλφαβητικά το 10-11 πριν από το 6-11.
 *
 * Το Μ.Αρ.Κ. και το ποσό ΔΕΝ υπάρχουν στο όνομα· διαβάζονται από το PDF με
 * pdftotext. Ο αριθμός ΕΑ και η ημερομηνία υπάρχουν, αλλά τα παίρνουμε
 * ΚΑΙ ΤΑ ΔΥΟ από το περιεχόμενο: το όνομα είναι ό,τι θέλουμε να αλλάξουμε,
 * και δεν χτίζεται σωστό όνομα πάνω σε παλιό που μπορεί να είναι λάθος.
 *
 * ΧΩΡΙΣ --write ΔΕΝ γράφει τίποτα: τυπώνει παλιό → νέο και σταματά.
 *
 * Τρέξιμο:
 *   npx tsx scripts/rename-alpha-bank.ts <folderId>            (δοκιμή)
 *   npx tsx scripts/rename-alpha-bank.ts <folderId> --write    (εκτέλεση)
 */
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { writeFileSync, unlinkSync } from 'fs'
import { execFileSync } from 'child_process'
import { tmpdir } from 'os'
import { join } from 'path'
import { getAccessToken, SCOPES, serviceAccount } from '../lib/googleAuth'

const FOLDER = process.argv[2]
const WRITE = process.argv.includes('--write')

if (!FOLDER) {
  console.error('χρήση: npx tsx scripts/rename-alpha-bank.ts <folderId> [--write]')
  process.exit(1)
}

/** Τα παραστατικά της τράπεζας, όπως κατεβαίνουν: ΑΦΜ_ΑΦΜ_ημερομηνία_ΕΑ_αριθμός */
const RAW = /^EL\d+_EL\d+_\d{4}-\d{2}-\d{2}_ΕΑ_\d+\.pdf$/i

interface F { id: string; name: string }

async function listFiles(token: string): Promise<F[]> {
  const out: F[] = []
  let pageToken: string | undefined
  do {
    const u = new URL('https://www.googleapis.com/drive/v3/files')
    u.searchParams.set('q', `'${FOLDER}' in parents and trashed = false`)
    u.searchParams.set('fields', 'nextPageToken,files(id,name)')
    u.searchParams.set('pageSize', '200')
    u.searchParams.set('supportsAllDrives', 'true')
    u.searchParams.set('includeItemsFromAllDrives', 'true')
    if (pageToken) u.searchParams.set('pageToken', pageToken)
    const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } })
    if (!r.ok) throw new Error(`λίστα HTTP ${r.status}: ${(await r.text()).slice(0, 200)}`)
    const p = await r.json() as { files: F[]; nextPageToken?: string }
    out.push(...p.files); pageToken = p.nextPageToken
  } while (pageToken)
  return out
}

async function readPdf(token: string, f: F) {
  const tmp = join(tmpdir(), `cforc-${f.id}.pdf`)
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } })
  if (!r.ok) throw new Error(`κατέβασμα HTTP ${r.status}`)
  writeFileSync(tmp, Buffer.from(await r.arrayBuffer()))
  const text = execFileSync('pdftotext', ['-layout', tmp, '-'], { encoding: 'utf8', maxBuffer: 8e6 })
  unlinkSync(tmp)

  const inv = text.match(/ΕΑ-(\d+)/)
  const mark = text.match(/Μ\.Αρ\.Κ\.\s*(\d+)/)
  const total = text.match(/Συνολικό Ποσό\/Total Amount\s+([\d.,]+)/)
  const date = text.match(/(\d{2})\/(\d{2})\/(\d{4})/)
  /* ΚΑΘΕ πεδίο ελέγχεται ΧΩΡΙΣΤΑ και το αρχείο παραλείπεται ολόκληρο αν
     λείπει έστω ένα: ένα όνομα με «undefined» μέσα είναι χειρότερο από
     ένα αρχείο που έμεινε ως είχε. */
  const missing = [['ΕΑ', inv], ['Μ.Αρ.Κ.', mark], ['ποσό', total], ['ημερομηνία', date]]
    .filter(([, m]) => !m).map(([n]) => n as string)
  if (missing.length) return { error: 'δεν βρέθηκε: ' + missing.join(', ') }

  const [, dd, mm, yyyy] = date!
  /* ΔΥΟ ΨΗΦΙΑ ΠΑΝΤΑ: χωρίς γέμισμα ο φάκελος βάζει το 11-10 πριν το 11-6,
     γιατί η ταξινόμηση είναι αλφαβητική, όχι χρονολογική. */
  const d = String(Number(dd)).padStart(2, '0'), m = String(Number(mm)).padStart(2, '0')
  return {
    newName: `Alpha bank_${inv![1]}_${mark![1]}_${d}-${m}-${yyyy}_${total![1]}.pdf`,
  }
}

async function main() {
  const sa = serviceAccount()
  if (!sa) { console.error('δεν έχει ρυθμιστεί GOOGLE_SERVICE_ACCOUNT_JSON'); process.exit(1) }
  console.log('λογαριασμός:', sa.client_email)
  console.log(WRITE ? '*** ΕΓΓΡΑΦΗ ***' : 'δοκιμή — δεν γράφεται τίποτα', '\n')

  const token = await getAccessToken(SCOPES.driveWrite)
  if (!token) { console.error('δεν εκδόθηκε token'); process.exit(1) }

  const targets = (await listFiles(token)).filter(f => RAW.test(f.name))
  if (!targets.length) { console.log('κανένα αρχείο δεν ταιριάζει στο μοτίβο'); return }

  let done = 0, failed = 0
  for (const f of targets) {
    const res = await readPdf(token, f)
    if ('error' in res) { console.log(`✗ ${f.name}\n    ${res.error}`); failed++; continue }
    console.log(`  ${f.name}\n→ ${res.newName}`)
    if (!WRITE) continue
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?supportsAllDrives=true`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: res.newName }),
    })
    if (!r.ok) { console.log(`    ✗ ΑΠΕΤΥΧΕ HTTP ${r.status}: ${(await r.text()).slice(0, 160)}`); failed++; continue }
    console.log('    ✓ μετονομάστηκε'); done++
  }
  console.log(`\nσύνολο: ${targets.length} · ${WRITE ? `μετονομάστηκαν ${done}` : 'δοκιμή'} · αποτυχίες ${failed}`)
}

main().catch(e => { console.error(e); process.exit(1) })
