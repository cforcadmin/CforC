/**
 * Κατεβάζει τα αρχεία ενός φακέλου του Drive και γράφει το ΚΕΙΜΕΝΟ τους σε
 * ένα αρχείο, για να διαβαστούν όλα μαζί πριν αποφασιστεί οτιδήποτε.
 *
 * Υπάρχει επειδή η μετονομασία παραστατικών χρειάζεται πεδία που ζουν ΜΕΣΑ
 * στο PDF (Μ.Αρ.Κ., ποσό, αριθμός παραστατικού) και κάθε προμηθευτής τα
 * γράφει αλλιώς. Το να τα δει κανείς ΟΛΑ μαζί κοστίζει μία ανάγνωση· ένα
 * PDF τη φορά κοστίζει είκοσι, άρα δεν γίνεται ποτέ.
 *
 * Τα αρχεία που ΔΕΝ είναι PDF απλώς αναφέρονται — θέλουν μάτια.
 *
 * Τρέξιμο:
 *   npx tsx scripts/drive-dump-text.ts <folderId> <έξοδος.txt> [--skip "μοτίβο"]
 */
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { writeFileSync, unlinkSync, appendFileSync } from 'fs'
import { execFileSync } from 'child_process'
import { tmpdir } from 'os'
import { join } from 'path'
import { getAccessToken, SCOPES } from '../lib/googleAuth'

const FOLDER = process.argv[2]
const OUT = process.argv[3]
const skipIdx = process.argv.indexOf('--skip')
const SKIP = skipIdx > -1 ? new RegExp(process.argv[skipIdx + 1]) : null
const LINES = 70

if (!FOLDER || !OUT) {
  console.error('χρήση: npx tsx scripts/drive-dump-text.ts <folderId> <έξοδος.txt> [--skip "μοτίβο"]')
  process.exit(1)
}

interface F { id: string; name: string; mimeType: string }

async function main() {
  const token = await getAccessToken(SCOPES.driveWrite)
  if (!token) { console.error('δεν εκδόθηκε token'); process.exit(1) }

  const files: F[] = []
  let pageToken: string | undefined
  do {
    const u = new URL('https://www.googleapis.com/drive/v3/files')
    u.searchParams.set('q', `'${FOLDER}' in parents and trashed = false`)
    u.searchParams.set('fields', 'nextPageToken,files(id,name,mimeType)')
    u.searchParams.set('pageSize', '200')
    u.searchParams.set('supportsAllDrives', 'true')
    u.searchParams.set('includeItemsFromAllDrives', 'true')
    if (pageToken) u.searchParams.set('pageToken', pageToken)
    const r = await fetch(u, { headers: { Authorization: `Bearer ${token}` } })
    if (!r.ok) throw new Error(`λίστα HTTP ${r.status}`)
    const p = await r.json() as { files: F[]; nextPageToken?: string }
    files.push(...p.files); pageToken = p.nextPageToken
  } while (pageToken)

  const targets = files.filter(f => !(SKIP && SKIP.test(f.name)))
  writeFileSync(OUT, `${targets.length} αρχεία από ${files.length}\n`)

  for (const f of targets) {
    appendFileSync(OUT, `\n${'═'.repeat(78)}\n### ${f.name}\n   id=${f.id}\n`)
    if (f.mimeType === 'application/vnd.google-apps.folder') {
      appendFileSync(OUT, '   [ΦΑΚΕΛΟΣ]\n'); continue
    }
    if (f.mimeType !== 'application/pdf') {
      appendFileSync(OUT, `   [ΟΧΙ PDF: ${f.mimeType}] — θέλει μάτια\n`); continue
    }
    const tmp = join(tmpdir(), `cforc-dump-${f.id}.pdf`)
    try {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`,
        { headers: { Authorization: `Bearer ${token}` } })
      if (!r.ok) { appendFileSync(OUT, `   [κατέβασμα HTTP ${r.status}]\n`); continue }
      writeFileSync(tmp, Buffer.from(await r.arrayBuffer()))
      const text = execFileSync('pdftotext', ['-layout', tmp, '-'], { encoding: 'utf8', maxBuffer: 8e6 })
      const body = text.split('\n').map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).slice(0, LINES)
      appendFileSync(OUT, body.length ? body.join('\n') + '\n'
        : '   [ΚΕΝΟ ΚΕΙΜΕΝΟ — σαρωμένη εικόνα, θέλει μάτια]\n')
    } catch (e: any) {
      appendFileSync(OUT, `   [σφάλμα: ${e.message.slice(0, 120)}]\n`)
    } finally {
      try { unlinkSync(tmp) } catch {}
    }
    process.stdout.write('.')
  }
  process.stdout.write('\n')
  console.log('γράφτηκε:', OUT, `(${targets.length} αρχεία)`)
}

main().catch(e => { console.error(e); process.exit(1) })
