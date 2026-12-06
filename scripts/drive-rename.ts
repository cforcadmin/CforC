/**
 * Μετονομασία αρχείων του Drive από ΡΗΤΟ κατάλογο αντιστοιχίσεων.
 *
 * Δεν μαντεύει τίποτα την ώρα της εγγραφής: διαβάζει ένα JSON με ζεύγη
 * { id, to } και γράφει ακριβώς αυτά. Κάθε όνομα έχει ήδη εγκριθεί με το
 * μάτι — γι' αυτό το κλειδί είναι το ID και ΟΧΙ το όνομα.
 *
 * ΓΙΑΤΙ ID: τα ελληνικά με τόνους υπάρχουν σε δύο μορφές Unicode (σύνθετη
 * και αποσυντεθειμένη). Δύο συμβολοσειρές που ΦΑΙΝΟΝΤΑΙ ίδιες δεν ταιριάζουν,
 * και η αστοχία διαβάζεται ως «δεν υπάρχει τέτοιο αρχείο».
 *
 * ΑΣΦΑΛΕΙΕΣ, με τη σειρά που τρέχουν:
 *  1. Κάθε id πρέπει να υπάρχει στον φάκελο — αλλιώς σταματά ΠΡΙΝ γράψει.
 *  2. Κανένα νέο όνομα δεν επιτρέπεται να συγκρούεται με άλλο της λίστας
 *     ούτε με αρχείο που ΜΕΝΕΙ ως έχει.
 *  3. Χωρίς --write δεν γράφεται τίποτα.
 *  4. Μετά την εγγραφή ξαναδιαβάζει τον φάκελο και επαληθεύει.
 *
 * Τρέξιμο:
 *   npx tsx scripts/drive-rename.ts <folderId> <manifest.json>
 *   npx tsx scripts/drive-rename.ts <folderId> <manifest.json> --write
 */
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { readFileSync } from 'fs'
import { getAccessToken, SCOPES, serviceAccount } from '../lib/googleAuth'

const FOLDER = process.argv[2]
const MANIFEST = process.argv[3]
const WRITE = process.argv.includes('--write')

if (!FOLDER || !MANIFEST) {
  console.error('χρήση: npx tsx scripts/drive-rename.ts <folderId> <manifest.json> [--write]')
  process.exit(1)
}

interface Entry { id: string; to: string; note?: string }
interface F { id: string; name: string }

async function listFolder(token: string): Promise<F[]> {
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

/** Σύγκριση ονομάτων σε ΕΝΙΑΙΑ μορφή Unicode — αλλιώς «Ρόδα» ≠ «Ρόδα». */
const norm = (s: string) => s.normalize('NFC')

async function main() {
  const sa = serviceAccount()
  if (!sa) { console.error('δεν έχει ρυθμιστεί GOOGLE_SERVICE_ACCOUNT_JSON'); process.exit(1) }
  const entries: Entry[] = JSON.parse(readFileSync(MANIFEST, 'utf8'))

  console.log('λογαριασμός:', sa.client_email)
  console.log('κατάλογος  :', MANIFEST, `(${entries.length} εγγραφές)`)
  console.log(WRITE ? '*** ΕΓΓΡΑΦΗ ***' : 'δοκιμή — δεν γράφεται τίποτα', '\n')

  const token = await getAccessToken(SCOPES.driveWrite)
  if (!token) { console.error('δεν εκδόθηκε token'); process.exit(1) }

  const files = await listFolder(token)
  const byId = new Map(files.map(f => [f.id, f]))

  /* 1 · υπάρχουν όλα; */
  const missing = entries.filter(e => !byId.has(e.id))
  if (missing.length) {
    console.error('ΣΤΑΜΑΤΩ — δεν βρέθηκαν στον φάκελο:')
    missing.forEach(e => console.error('   ' + e.id + '  → ' + e.to))
    process.exit(1)
  }

  /* 2 · συγκρούσεις ονομάτων, ΚΑΙ μεταξύ τους ΚΑΙ με όσα μένουν ως έχουν */
  const touched = new Set(entries.map(e => e.id))
  const after = new Map<string, string[]>()
  for (const f of files) {
    const name = norm(touched.has(f.id) ? entries.find(e => e.id === f.id)!.to : f.name)
    after.set(name, [...(after.get(name) || []), f.id])
  }
  const clashes = [...after.entries()].filter(([, ids]) => ids.length > 1)
  if (clashes.length) {
    console.error('ΣΤΑΜΑΤΩ — δύο αρχεία θα κατέληγαν με το ΙΔΙΟ όνομα:')
    clashes.forEach(([n, ids]) => console.error(`   «${n}»  ← ${ids.join(', ')}`))
    process.exit(1)
  }

  /* 3 · η δουλειά */
  let done = 0, failed = 0, same = 0
  for (const e of entries) {
    const f = byId.get(e.id)!
    if (norm(f.name) === norm(e.to)) { console.log(`= ${f.name}  (ήδη σωστό)`); same++; continue }
    console.log(`  ${f.name}\n→ ${e.to}${e.note ? '\n    ⚠ ' + e.note : ''}`)
    if (!WRITE) continue
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${e.id}?supportsAllDrives=true`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: e.to }),
    })
    if (!r.ok) { console.log(`    ✗ ΑΠΕΤΥΧΕ HTTP ${r.status}: ${(await r.text()).slice(0, 160)}`); failed++; continue }
    console.log('    ✓'); done++
  }

  console.log(`\nεγγραφές ${entries.length} · ${WRITE ? `μετονομάστηκαν ${done}` : 'δοκιμή'} · ήδη σωστά ${same} · αποτυχίες ${failed}`)

  /* 4 · επαλήθευση από το ΙΔΙΟ το Drive, όχι από την έξοδο παραπάνω */
  if (WRITE) {
    const again = new Map((await listFolder(token)).map(f => [f.id, norm(f.name)]))
    const wrong = entries.filter(e => again.get(e.id) !== norm(e.to))
    console.log(wrong.length
      ? 'ΕΠΑΛΗΘΕΥΣΗ ΑΠΕΤΥΧΕ σε:\n  ' + wrong.map(e => e.to).join('\n  ')
      : `επαλήθευση από το Drive: ${entries.length}/${entries.length} σωστά`)
  }
}

main().catch(e => { console.error(e); process.exit(1) })
