/**
 * Απαρίθμηση των αρχείων ενός φακέλου του Drive, ΜΕΣΩ του λογαριασμού
 * υπηρεσίας — μόνο ανάγνωση.
 *
 * Δείχνει και το `canRename` κάθε αρχείου, γιατί η άδεια δεν είναι δεδομένη:
 * ο connector του Claude π.χ. επιστρέφει `canEdit: false` ΑΚΟΜΗ ΚΑΙ σε αρχεία
 * που ανήκουν στον ίδιο τον χρήστη. Το να φανεί η στήλη ΠΡΙΝ γραφτεί script
 * μετονομασίας γλιτώνει είκοσι «refused».
 *
 * Το κλειδί δεν το αγγίζουμε: περνά από το lib/googleAuth.ts.
 *
 * Τρέξιμο:  npx tsx scripts/drive-list-folder.ts <folderId>
 */
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { getAccessToken, SCOPES, serviceAccount } from '../lib/googleAuth'

const FOLDER = process.argv[2]
if (!FOLDER) {
  console.error('χρήση: npx tsx scripts/drive-list-folder.ts <folderId>')
  process.exit(1)
}

interface DriveFile {
  id: string
  name: string
  mimeType: string
  size?: string
  capabilities?: { canRename?: boolean; canEdit?: boolean }
}

async function main() {
  const sa = serviceAccount()
  console.log('λογαριασμός υπηρεσίας:', sa ? sa.client_email : 'ΔΕΝ ΕΧΕΙ ΡΥΘΜΙΣΤΕΙ')
  if (!sa) process.exit(1)

  const token = await getAccessToken(SCOPES.driveWrite)
  if (!token) { console.error('δεν εκδόθηκε token'); process.exit(1) }

  const files: DriveFile[] = []
  let pageToken: string | undefined
  do {
    const url = new URL('https://www.googleapis.com/drive/v3/files')
    url.searchParams.set('q', `'${FOLDER}' in parents and trashed = false`)
    url.searchParams.set('fields', 'nextPageToken,files(id,name,mimeType,size,capabilities(canRename,canEdit))')
    url.searchParams.set('pageSize', '200')
    url.searchParams.set('orderBy', 'name')
    url.searchParams.set('supportsAllDrives', 'true')
    url.searchParams.set('includeItemsFromAllDrives', 'true')
    if (pageToken) url.searchParams.set('pageToken', pageToken)

    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) {
      console.error(`HTTP ${res.status}:`, (await res.text()).slice(0, 400))
      process.exit(1)
    }
    const page = await res.json() as { files: DriveFile[]; nextPageToken?: string }
    files.push(...page.files)
    pageToken = page.nextPageToken
  } while (pageToken)

  /* Για αλυσίδες: ωμά δεδομένα αντί για όμορφο πίνακα. */
  if (process.argv.includes('--json')) { console.log(JSON.stringify(files)); return }

  console.log(`αρχεία: ${files.length}\n`)
  files.forEach((f, i) => {
    const kb = f.size ? ` ${(Number(f.size) / 1024).toFixed(0)}KB` : ''
    const can = f.capabilities?.canRename ? '' : '  ← ΔΕΝ ΜΕΤΟΝΟΜΑΖΕΤΑΙ'
    console.log(`${String(i + 1).padStart(2)}. ${f.name}${kb}${can}`)
  })

  const blocked = files.filter(f => !f.capabilities?.canRename).length
  console.log(`\nμετονομάσιμα: ${files.length - blocked}/${files.length}`)
}

main().catch(e => { console.error(e); process.exit(1) })
