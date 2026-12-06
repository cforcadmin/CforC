/** Κατεβάζει ΕΝΑ αρχείο του Drive μέσω του λογαριασμού υπηρεσίας.
 *  npx tsx scripts/drive-fetch.ts <folderId> <κομμάτι ονόματος> <προορισμός> */
import * as dotenv from 'dotenv'
dotenv.config({ path: '.env.local' })
import { writeFileSync } from 'fs'
import { getAccessToken, SCOPES } from '../lib/googleAuth'

const [folder, needle, dest] = process.argv.slice(2)
;(async () => {
  const token = await getAccessToken(SCOPES.driveWrite)
  if (!token) { console.error('χωρίς token'); process.exit(1) }
  /* ΤΟ ΦΙΛΤΡΟ ΓΙΝΕΤΑΙ ΕΔΩ, ΟΧΙ ΣΤΟ DRIVE. Το `name contains` του Drive
     ταιριάζει ΑΡΧΕΣ ΛΕΞΕΩΝ, όχι οποιαδήποτε υποσυμβολοσειρά: ένα κομμάτι
     που κάθεται μετά από `_` δεν βρίσκεται ΠΟΤΕ, και η απάντηση είναι ένα
     κανονικότατο «καμία εγγραφή» — αποτυχία που μοιάζει με αποτέλεσμα. */
  const u = new URL('https://www.googleapis.com/drive/v3/files')
  u.searchParams.set('q', `'${folder}' in parents and trashed = false`)
  u.searchParams.set('fields', 'files(id,name)')
  u.searchParams.set('pageSize', '200')
  /* Ο φάκελος ζει σε SHARED DRIVE. Χωρίς αυτά τα δύο το Drive απαντά
     «0 αρχεία» — όχι σφάλμα, κενή λίστα: αποτυχία που διαβάζεται ως
     «ο φάκελος είναι άδειος». */
  u.searchParams.set('supportsAllDrives', 'true')
  u.searchParams.set('includeItemsFromAllDrives', 'true')
  const list = await (await fetch(u, { headers: { Authorization: `Bearer ${token}` } })).json() as any
  const hits = (list.files || []).filter((x: any) => x.name.includes(needle))
  if (!hits.length) { console.error(`δεν ταιριάζει κανένα από τα ${list.files?.length || 0}`); process.exit(1) }
  const f = hits[0]
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&supportsAllDrives=true`,
    { headers: { Authorization: `Bearer ${token}` } })
  writeFileSync(dest, Buffer.from(await r.arrayBuffer()))
  console.log('κατέβηκε:', f.name, '→', dest)
})()
