/**
 * ΔΙΟΡΘΩΣΗ ΟΝΟΜΑΤΩΝ / ΠΟΛΕΩΝ ΠΟΥ ΓΡΑΦΤΗΚΑΝ ΜΕ ΚΕΦΑΛΑΙΑ (7/12/2026)
 *
 * Οι φόρμες πλέον εξομαλύνουν ό,τι γράφεται (lib/textCase.ts,
 * lib/cityNames.ts), αλλά οι ΗΔΗ αποθηκευμένες τιμές μένουν ως είναι.
 * Αυτό το script διορθώνει ΜΟΝΟ τις τιμές που έδωσε ρητά ο Γιώργος —
 * δεν μαντεύει τόνους, δεν «σαρώνει» τη βάση.
 *
 * ΓΙΑΤΙ ΧΕΙΡΟΚΙΝΗΤΗ ΛΙΣΤΑ: από το «ΧΡΙΣΤΙΝΑ ΔΗΛΑΡΗ» ο αυτόματος κανόνας
 * βγάζει «Χριστινα Δηλαρη» — ο τόνος δεν υπάρχει στην είσοδο για να
 * επανέλθει. Μόνο άνθρωπος ξέρει πού πέφτει.
 *
 * ΠΡΟΣΟΧΗ: η συλλογή `members` θέλει ΑΡΙΘΜΗΤΙΚΟ id στο PUT (δικός της
 * controller με entityService.update). Με documentId απαντά 500.
 *
 *   node scripts/fix-member-name-case.js            # δοκιμή, καμία εγγραφή
 *   node scripts/fix-member-name-case.js --apply    # γράφει
 */
require('dotenv').config({ path: '.env.local' })

const STRAPI_URL = process.env.STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
if (!STRAPI_URL || !STRAPI_API_TOKEN) {
  console.error('Λείπει STRAPI_URL ή STRAPI_API_TOKEN από το .env.local')
  process.exit(1)
}
const APPLY = process.argv.includes('--apply')

/** Ακριβείς αντικαταστάσεις, ανά πεδίο. Τίποτα άλλο δεν αγγίζεται. */
const FIXES = [
  { field: 'Name',     from: 'ΧΡΙΣΤΙΝΑ ΔΗΛΑΡΗ',                         to: 'Χριστίνα Δηλάρη' },
  { field: 'EngName',  from: 'DIONYSIS ANEMOGIANNIS',                   to: 'Dionysis Anemogiannis' },
  { field: 'Name',     from: 'Τσούμπρη Τζέννυ (Ιωάννα)/TIDAL FLOW ART', to: 'Τσούμπρη Τζέννυ (Ιωάννα)' },
  { field: 'EngName',  from: 'Jenny Tsoumpri/TIDAL FLOW ART',           to: 'Jenny Tsoumpri' },
  { field: 'City',     from: 'ΑΘΗΝΑ',                                   to: 'Αθήνα' },
  { field: 'Province', from: 'ATTIKH',                                  to: 'Αττική' },

  /* Τόνοι που έλειπαν — τους έδωσε ο Γιώργος στις 7/12/2026. Ο αυτόματος
     κανόνας ΔΕΝ μπορεί να τους βρει: ένα όνομα γραμμένο σωστά κατά τα άλλα
     δεν δίνει κανένα σημάδι ότι λείπει τόνος. Μόνο άνθρωπος το ξέρει. */
  { field: 'Name', from: 'Βαλεντινα Σωκράτους',          to: 'Βαλεντίνα Σωκράτους' },
  { field: 'Name', from: 'Σωτήρης Σταμπουλης',           to: 'Σωτήρης Σταμπούλης' },
  { field: 'Name', from: 'Βενιζέλος- Αλέξανδρος Μιχαηλ', to: 'Βενιζέλος- Αλέξανδρος Μιχαήλ' },

  /* Το κενό ήταν ΜΕΤΑ την παύλα αντί για πουθενά (7/12/2026). */
  { field: 'Name', from: 'Βενιζέλος- Αλέξανδρος Μιχαήλ', to: 'Βενιζέλος-Αλέξανδρος Μιχαήλ' },
]

async function fetchAll() {
  const out = []
  for (let page = 1; ; page++) {
    const url = `${STRAPI_URL}/api/members?pagination[page]=${page}&pagination[pageSize]=100`
    const res = await fetch(url, { headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` } })
    if (!res.ok) throw new Error(`GET members σελίδα ${page}: HTTP ${res.status}`)
    const json = await res.json()
    out.push(...json.data)
    const { page: cur, pageCount } = json.meta.pagination
    if (cur >= pageCount) break
  }
  return out
}

async function main() {
  const members = await fetchAll()
  console.log(`Μέλη: ${members.length}\n`)

  const todo = []
  for (const m of members) {
    const changes = {}
    for (const f of FIXES) {
      if (m[f.field] === f.from) changes[f.field] = f.to
    }
    if (Object.keys(changes).length) todo.push({ m, changes })
  }

  if (!todo.length) {
    console.log('Καμία τιμή προς διόρθωση — ή έχουν ήδη διορθωθεί.')
    return
  }

  for (const { m, changes } of todo) {
    console.log(`#${m.id}  ${m.Name}`)
    for (const [k, v] of Object.entries(changes)) {
      console.log(`    ${k}: ${JSON.stringify(m[k])} → ${JSON.stringify(v)}`)
    }
  }
  console.log(`\nΕγγραφές: ${todo.length}`)

  // Κάθε κανόνας που ΔΕΝ βρήκε τίποτα αναφέρεται ρητά: μια διόρθωση που
  // δεν εφαρμόστηκε δεν επιτρέπεται να μοιάζει με επιτυχία.
  for (const f of FIXES) {
    const hits = members.filter(m => m[f.field] === f.from).length
    if (!hits) console.log(`ΠΡΟΣΟΧΗ: δεν βρέθηκε ${f.field} = ${JSON.stringify(f.from)}`)
  }

  if (!APPLY) {
    console.log('\nΔοκιμή — καμία εγγραφή. Με --apply γράφει.')
    return
  }

  console.log('')
  let ok = 0, fail = 0
  for (const { m, changes } of todo) {
    // ΑΡΙΘΜΗΤΙΚΟ id, όχι documentId — βλ. σχόλιο στην κορυφή.
    const res = await fetch(`${STRAPI_URL}/api/members/${m.id}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${STRAPI_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ data: changes }),
    })
    if (res.ok) { ok++; console.log(`  OK   #${m.id}`) }
    else { fail++; console.log(`  ΣΦΑΛΜΑ #${m.id}: HTTP ${res.status} ${(await res.text()).slice(0, 160)}`) }
  }
  console.log(`\nΈγιναν ${ok}, απέτυχαν ${fail}`)
  if (fail) process.exit(1)
}

main().catch(e => { console.error('ΣΦΑΛΜΑ:', e.message); process.exit(1) })
