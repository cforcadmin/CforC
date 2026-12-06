/**
 * ΛΕΞΕΙΣ-ΚΛΕΙΔΙΑ ΒΙΟΓΡΑΦΙΚΩΝ — ΕΞΑΓΩΓΗ ΚΑΙ ΕΓΓΡΑΦΗ.
 *
 *   node --env-file=.env.local scripts/match-keywords.js export            # βγάζει τα βιογραφικά
 *   node --env-file=.env.local scripts/match-keywords.js export --batch 2  # επόμενη παρτίδα
 *   node --env-file=.env.local scripts/match-keywords.js export --all      # και όσα έχουν ήδη λέξεις
 *   node --env-file=.env.local scripts/match-keywords.js import <αρχείο.json>          # ΔΟΚΙΜΗ
 *   node --env-file=.env.local scripts/match-keywords.js import <αρχείο.json> --write  # γράφει
 *
 * ΤΟ ΜΟΝΤΕΛΟ ΔΕΝ ΚΑΛΕΙΤΑΙ ΑΠΟ ΕΔΩ, ΚΑΙ ΑΥΤΟ ΕΙΝΑΙ ΕΠΙΛΟΓΗ. Η εξαγωγή των
 * λέξεων γίνεται στη συνεδρία του Claude Code: ο Γιώργος ανοίγει τη
 * συνεδρία μια φορά τον μήνα και ζητά το πέρασμα. Έτσι δεν υπάρχει
 * `ANTHROPIC_API_KEY` στο `.env.local`, δεν υπάρχει κλειδί να διαρρεύσει ή
 * να λήξει, δεν υπάρχει χρέωση που τρέχει χωρίς να την κοιτάζει κανείς —
 * και τα βιογραφικά περνούν από ανθρώπινο μάτι πριν γραφτεί οτιδήποτε.
 *
 * Η ΕΞΑΓΩΓΗ ΚΟΥΒΑΛΑΕΙ ΤΟΥΣ ΚΑΝΟΝΕΣ ΤΗΣ. Τυπώνονται μαζί με τα δεδομένα,
 * ώστε η επόμενη συνεδρία — που δεν θυμάται τίποτα από σήμερα — να βγάλει
 * λέξεις με τα ΙΔΙΑ κριτήρια αντί να τα αυτοσχεδιάσει.
 *
 * ΤΙ ΦΕΥΓΕΙ ΑΠΟ ΕΔΩ: όνομα, documentId και βιογραφικό — τίποτε άλλο. Δες
 * το `pickBio` και το `exportRow`: κανένα email, τηλέφωνο, ΑΦΜ ή IBAN.
 */

const MODE = process.argv[2]
const ARGS = process.argv.slice(3)
const has = flag => ARGS.includes(flag)
const valueOf = (flag, fallback) => {
  const i = ARGS.indexOf(flag)
  return i > -1 ? ARGS[i + 1] : fallback
}

const STRAPI = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const TOKEN = process.env.STRAPI_API_TOKEN || process.env.NEXT_PUBLIC_STRAPI_API_TOKEN

for (const [name, value] of [['STRAPI_URL', STRAPI], ['STRAPI_API_TOKEN', TOKEN]]) {
  if (!value) { console.error(`✗ Λείπει το ${name} από το .env.local.`); process.exit(1) }
}

/** Πόσα μέλη ανά παρτίδα — όσα διαβάζονται άνετα σε μία ματιά */
const BATCH_SIZE = 25
/** Κάτω από αυτό, το βιογραφικό δεν έχει να δώσει τίποτα */
const MIN_BIO = 120
/** Το πεδίο είναι λίστα με κόμματα: περισσότερες λέξεις = θόρυβος */
const MAX_KEYWORDS = 5

const RULES = `ΚΑΝΟΝΕΣ ΕΞΑΓΩΓΗΣ (ίδιοι κάθε μήνα — μην τους αυτοσχεδιάσεις):

Για κάθε μέλος, 3 έως 5 λέξεις-κλειδιά που περιγράφουν ΘΕΜΑΤΑ και ΚΟΙΝΑ με
τα οποία δουλεύει — πράγματα που θα έκαναν δύο ανθρώπους να συνεργαστούν.

  • Ουσιαστικά, πεζά, ελληνικά. Μία ή δύο λέξεις η καθεμία.
  • ΝΑΙ σε θέματα και πληθυσμούς: αρχεία, νεολαία, μετανάστευση, μνήμη,
    νησιά, φυλακές, ψηφιοποίηση, αναπηρία, γειτονιά, προφορική ιστορία.
  • ΟΧΙ σε ό,τι καλύπτει ήδη η ταξινομία των Πεδίων Πρακτικής: πολιτισμός,
    τέχνη, εκπαίδευση, παραγωγή, διαχείριση, έρευνα, επικοινωνία, θέατρο,
    μουσική, εικαστικά, αρχιτεκτονική, χορός, κινηματογράφος.
  • ΟΧΙ ονόματα προσώπων, φορέων, βραβείων, προγραμμάτων ή πόλεων.
  • Αν το βιογραφικό δεν λέει τίποτα συγκεκριμένο, άφησε κενή λίστα.

ΑΠΟΤΕΛΕΣΜΑ: ένα αρχείο JSON — πίνακας από { "documentId": "...", "keywords": "α, β, γ" }
Μετά:  node --env-file=.env.local scripts/match-keywords.js import <αρχείο> --write`

function pickBio(member) {
  const bio = member.Bio
  if (typeof bio === 'string') return bio.trim()
  if (!Array.isArray(bio)) return ''
  return bio.map(b => (b.children || []).map(c => c.text || '').join('')).join('\n').trim()
}

async function fetchMembers() {
  const out = []
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`${STRAPI}/api/members?pagination[page]=${page}&pagination[pageSize]=100`,
      { headers: { Authorization: `Bearer ${TOKEN}` } })
    if (!res.ok) throw new Error(`Strapi ${res.status} στη σελίδα ${page}: ${(await res.text()).slice(0, 200)}`)
    const json = await res.json()
    out.push(...(json.data || []))
    if (page >= (json.meta?.pagination?.pageCount || 1)) break
  }
  return out
}

/** Ό,τι φεύγει για ένα μέλος — η λίστα είναι ΟΛΗ η λίστα */
const exportRow = m => ({ documentId: m.documentId, name: m.Name, bio: pickBio(m) })

function candidates(all, includeFilled) {
  return all
    .filter(m => !m.HideProfile && pickBio(m).length >= MIN_BIO)
    .filter(m => includeFilled || !(m.MatchKeywords || '').trim())
}

async function runExport() {
  const all = await fetchMembers()
  const includeFilled = has('--all')
  const pool = candidates(all, includeFilled)
  const batch = Math.max(1, parseInt(valueOf('--batch', '1'), 10) || 1)
  const total = Math.ceil(pool.length / BATCH_SIZE) || 1
  const slice = pool.slice((batch - 1) * BATCH_SIZE, batch * BATCH_SIZE)

  console.log(`▣ ΕΞΑΓΩΓΗ — παρτίδα ${batch} από ${total}`)
  console.log(`μέλη συνολικά: ${all.length} · χωρίς λέξεις και με αρκετό βιογραφικό: ${pool.length}${includeFilled ? ' (--all)' : ''}`)
  console.log(`σε αυτή την παρτίδα: ${slice.length}\n`)
  if (!slice.length) { console.log('τίποτα να εξαχθεί.'); return }
  console.log(RULES)
  console.log('\n' + '─'.repeat(70) + '\n')
  for (const m of slice.map(exportRow)) {
    console.log(`### ${m.name}`)
    console.log(`documentId: ${m.documentId}`)
    console.log(m.bio.replace(/\n{2,}/g, '\n'))
    console.log()
  }
  if (batch < total) console.log(`── επόμενη: --batch ${batch + 1}`)
}

/** Ίδιοι κανόνες καθαρισμού με το πεδίο — ανεξάρτητα από το τι ήρθε */
function normalize(raw) {
  return String(raw || '')
    .split(/[,\n·;]/)
    .map(s => s.trim().toLocaleLowerCase('el'))
    .filter(s => s && s.length <= 30 && !s.includes(':'))
    .slice(0, MAX_KEYWORDS)
    .join(', ')
}

async function runImport() {
  const file = ARGS.find(a => !a.startsWith('--'))
  if (!file) { console.error('✗ Λείπει το αρχείο: import <αρχείο.json>'); process.exit(1) }
  const DRY = !has('--write')
  const rows = JSON.parse(require('fs').readFileSync(file, 'utf8'))
  if (!Array.isArray(rows)) { console.error('✗ Το αρχείο πρέπει να είναι πίνακας JSON.'); process.exit(1) }

  console.log(DRY ? '▣ ΔΟΚΙΜΗ — τίποτα δεν γράφεται. Πρόσθεσε --write.' : '▣ ΕΓΓΡΑΦΗ στο Strapi.')
  const all = await fetchMembers()
  const byDoc = new Map(all.map(m => [m.documentId, m]))

  /* ΤΟ ΠΕΔΙΟ ΠΡΕΠΕΙ ΝΑ ΥΠΑΡΧΕΙ ΣΤΟ CLOUD, ΑΛΛΙΩΣ Η ΕΠΙΤΥΧΙΑ ΕΙΝΑΙ ΨΕΥΤΙΚΗ.
     Το Strapi δέχεται PUT με άγνωστο πεδίο, το πετάει και απαντά 200: το
     script θα τύπωνε «γράφτηκαν: 97» χωρίς να έχει αποθηκευτεί ΤΙΠΟΤΑ.
     Το σχήμα ζει σε ΑΛΛΟ repo (StrapiDBforCforC) — ένα push του site δεν το
     στέλνει. */
  if (!DRY && all.length && !('MatchKeywords' in all[0])) {
    console.error('\n✗ Το πεδίο MatchKeywords ΔΕΝ υπάρχει στο Strapi Cloud — καμία εγγραφή δεν έγινε.')
    console.error('  Κάνε push το repo StrapiDBforCforC και περίμενε να χτίσει το Cloud, μετά ξανατρέξε.')
    process.exit(1)
  }

  let ok = 0, skipped = 0, failed = 0
  const problems = []
  for (const row of rows) {
    const member = byDoc.get(row.documentId)
    /* ΑΓΝΩΣΤΟ documentId ΔΕΝ ΓΡΑΦΕΤΑΙ. Ένα λάθος αντιγραφής θα έγραφε τις
       λέξεις του ενός ανθρώπου στο προφίλ κάποιου άλλου — αθόρυβα. */
    if (!member) { failed++; problems.push(`άγνωστο documentId: ${row.documentId}`); continue }
    const keywords = normalize(row.keywords)
    if (!keywords) { skipped++; console.log(`— ${member.Name}: κενό, παραλείπεται`); continue }
    if (DRY) { ok++; console.log(`${member.Name} → ${keywords}`); continue }
    /* ΑΡΙΘΜΗΤΙΚΟ id, ΟΧΙ documentId — ΜΟΝΟ ΓΙΑ ΤΑ ΜΕΛΗ.
       Η συλλογή member έχει δικό της controller που καλεί
       entityService.update(..., ctx.params.id): δέχεται ΜΟΝΟ το αριθμητικό
       id. Με documentId απαντά γενικό 500 που μοιάζει με πεσμένο Strapi —
       και τα 97 μέλη απέτυχαν έτσι την πρώτη φορά. Είναι το ΑΝΤΙΘΕΤΟ του
       γενικού κανόνα της v5, που ισχύει σε κάθε ΑΛΛΗ συλλογή. */
    const res = await fetch(`${STRAPI}/api/members/${member.id}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ data: { MatchKeywords: keywords } }),
    })
    if (!res.ok) {
      failed++
      problems.push(`${member.Name}: Strapi ${res.status} — ${(await res.text()).slice(0, 160)}`)
      console.log(`✗ ${member.Name}`)
      continue
    }
    ok++
    console.log(`✓ ${member.Name} → ${keywords}`)
  }

  console.log('\n── ΣΥΝΟΨΗ')
  console.log(`${DRY ? 'θα γράφονταν' : 'γράφτηκαν'}: ${ok} · κενά: ${skipped} · αποτυχίες: ${failed}`)
  if (problems.length) {
    console.log('\nΠΡΟΒΛΗΜΑΤΑ:')
    problems.forEach(p => console.log('  ' + p))
  }
  /* Η αποτυχία δεν επιτρέπεται να μοιάζει με επιτυχία */
  if (failed) process.exitCode = 1
}

const main = {
  export: runExport,
  import: runImport,
}[MODE]

if (!main) {
  console.error('Χρήση:\n  scripts/match-keywords.js export [--batch N] [--all]\n  scripts/match-keywords.js import <αρχείο.json> [--write]')
  process.exit(1)
}
main().catch(err => { console.error('✗', err.message); process.exit(1) })
