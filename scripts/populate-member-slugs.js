/**
 * Script to populate Slug field for all existing members
 *
 * Usage: node scripts/populate-member-slugs.js
 */

require('dotenv').config({ path: '.env.local' })

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN || process.env.NEXT_PUBLIC_STRAPI_API_TOKEN

if (!STRAPI_URL || !STRAPI_API_TOKEN) {
  console.error('❌ Error: Missing STRAPI_URL or STRAPI_API_TOKEN')
  process.exit(1)
}

/**
 * Greek to Latin transliteration map
 */
const greekToLatinMap = {
  'α': 'a', 'ά': 'a', 'Α': 'A', 'Ά': 'A',
  /* β → v, ΟΧΙ b. Μετρημένο στα ζωντανά δεδομένα (7/12/2026): και τα 4
     μέλη με όνομα από Β έχουν slug με «v» (vivian-doympa, vasia-valkanioti,
     violetta-tsitsiliani…), ΚΑΝΕΝΑ με «b». Ο χάρτης αντιφάσκει με κάθε
     υπάρχουσα εγγραφή: η «Βαλεντίνα Σωκράτους» θα γινόταν
     «baledina-sokratous» — λάθος γραμμένο όνομα σε δημόσια διεύθυνση. */
  'β': 'v', 'Β': 'V',
  'γ': 'g', 'Γ': 'G',
  'δ': 'd', 'Δ': 'D',
  'ε': 'e', 'έ': 'e', 'Ε': 'E', 'Έ': 'E',
  'ζ': 'z', 'Ζ': 'Z',
  'η': 'i', 'ή': 'i', 'Η': 'I', 'Ή': 'I',
  'θ': 'th', 'Θ': 'TH',
  'ι': 'i', 'ί': 'i', 'ϊ': 'i', 'ΐ': 'i', 'Ι': 'I', 'Ί': 'I', 'Ϊ': 'I',
  'κ': 'k', 'Κ': 'K',
  'λ': 'l', 'Λ': 'L',
  'μ': 'm', 'Μ': 'M',
  'ν': 'n', 'Ν': 'N',
  'ξ': 'ks', 'Ξ': 'KS',
  'ο': 'o', 'ό': 'o', 'Ο': 'O', 'Ό': 'O',
  'π': 'p', 'Π': 'P',
  'ρ': 'r', 'Ρ': 'R',
  'σ': 's', 'ς': 's', 'Σ': 'S',
  'τ': 't', 'Τ': 'T',
  'υ': 'y', 'ύ': 'y', 'ϋ': 'y', 'ΰ': 'y', 'Υ': 'Y', 'Ύ': 'Y', 'Ϋ': 'Y',
  'φ': 'f', 'Φ': 'F',
  'χ': 'ch', 'Χ': 'CH',
  'ψ': 'ps', 'Ψ': 'PS',
  'ω': 'o', 'ώ': 'o', 'Ω': 'O', 'Ώ': 'O',
  'αι': 'ai', 'ει': 'ei', 'οι': 'oi', 'ου': 'ou',
  'αυ': 'av', 'ευ': 'ev', 'ηυ': 'iv',
  /* ντ → nt, ΟΧΙ d: 8 υπάρχοντα slug γράφουν «nt» (giannis-harhantis,
     eyaggelia-pelentridoy, marina-geronti…) και μόνο 1 γράφει «d» —
     το «giolada-markopoylou», που είναι το ίδιο σφάλμα. Με «d» η
     «Βίκυ Τριανταφυλλούδη» γινόταν «triadafylloydi». */
  'μπ': 'b', 'ντ': 'nt', 'γκ': 'g', 'γγ': 'ng',
  'τσ': 'ts', 'τζ': 'tz'
}

function transliterate(text) {
  let result = text

  // Replace multi-character combinations first
  const multiChar = ['αι', 'ει', 'οι', 'ου', 'αυ', 'ευ', 'ηυ', 'μπ', 'ντ', 'γκ', 'γγ', 'τσ', 'τζ', 'θ', 'χ', 'ψ', 'ξ']
  multiChar.forEach(combo => {
    const regex = new RegExp(combo, 'gi')
    result = result.replace(regex, (match) => greekToLatinMap[match] || match)
  })

  // Replace single characters
  result = result.split('').map(char => greekToLatinMap[char] || char).join('')

  return result
}

function generateSlug(name) {
  let slug = transliterate(name)
  slug = slug.toLowerCase()
  slug = slug
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')

  return slug
}

/**
 * Slug που είναι μόνο αρχικά («b-t», «ml», «m-a-k») και όχι όνομα.
 *
 * Στις 7/12/2026 ήταν 15 μέλη, δύο από αυτά με ΟΡΑΤΟ προφίλ: η διεύθυνση
 * τους ήταν /members/b-t. Δεν τα παράγει κανένας κώδικας — γράφτηκαν στο
 * χέρι στο Strapi, γι' αυτό και το script τα προσπερνούσε ως «έχει ήδη slug».
 */
function isInitialsOnly(slug) {
  return !slug.split('-').some(part => part.length >= 3)
}

/**
 * Slug που ΔΕΝ περιέχει ολόκληρο το όνομα — λείπει το μικρό ή το επίθετο.
 *
 * Η μεταγραφή ελληνικών σε λατινικά ΔΙΑΤΗΡΕΙ ή ΜΕΓΑΛΩΝΕΙ το μήκος (θ→th,
 * χ→ch, ψ→ps), άρα slug αισθητά κοντύτερο σημαίνει ότι λείπει κομμάτι.
 *
 * ΤΟ ΟΡΙΟ ΕΙΝΑΙ 0,60 ΚΑΙ ΕΙΝΑΙ ΜΕΤΡΗΜΕΝΟ, όχι διαισθητικό. Στις 7/12/2026:
 *   char-ch           / Χαρίκλεια Χάρη                 46%  ← λείπει
 *   tsouris           / Ιωάννης Τσουρής                50%  ← λείπει
 *   Tsiliras          / Ανδρέας Τσιλίρας               53%  ← λείπει
 *   stella-tsiarvoyla / Στεργιανή (Στέλλα) Τσιαρβούλα  64%  ← ΣΩΣΤΟ
 * Το τελευταίο χρησιμοποιεί το «Στέλλα» αντί του «Στεργιανή» και ΔΕΝ πρέπει
 * να αλλάξει. Με όριο 0,70 θα το είχε πάρει μαζί.
 */
function slugMissesName(slug, name) {
  const letters = t => (t || '').replace(/[^\p{L}]/gu, '').length
  const n = letters(name)
  return n > 6 && letters(slug) < n * 0.60
}

const DRY_RUN = !process.argv.includes('--apply')
const FIX_INITIALS = process.argv.includes('--fix-initials')
const FIX_PARTIAL = process.argv.includes('--fix-partial')
/* Πεζογράφηση ΜΟΝΟ — δεν αναδημιουργεί. Πέντε slug είχαν κεφαλαίο αρχικό
   («Yoryos-styl», «Maro-lesioti»): οι διευθύνσεις είναι case-sensitive,
   αλλά η γραφή τους ήταν επιλογή και διατηρείται. */
const FIX_CASE = process.argv.includes('--fix-case')

async function populateSlugs() {
  try {
    console.log('📥 Fetching all members...')

    /* ΤΟ pagination[limit]=1000 ΔΕΝ ΔΟΥΛΕΥΕΙ — το Strapi κόβει στα 100 ανά
       σελίδα. Στις 7/12/2026 υπήρχαν 120 μέλη: τα 20 τελευταία δεν τα έβλεπε
       καν αυτό το script, και η σύνοψη έλεγε «Total: 100» σαν να ήταν όλα. */
    const members = []
    for (let page = 1; ; page++) {
      const response = await fetch(
        `${STRAPI_URL}/api/members?pagination[page]=${page}&pagination[pageSize]=100`,
        { headers: { 'Authorization': `Bearer ${STRAPI_API_TOKEN}` } }
      )
      if (!response.ok) {
        throw new Error(`Failed to fetch members (page ${page}): ${response.statusText}`)
      }
      const data = await response.json()
      members.push(...data.data)
      if (data.meta.pagination.page >= data.meta.pagination.pageCount) break
    }

    console.log(`✅ Found ${members.length} members\n`)

    let updated = 0
    let skipped = 0
    let failed = 0

    for (const member of members) {
      const name = member.Name
      const currentSlug = member.Slug

      const needsRegen = currentSlug && (
        (FIX_INITIALS && isInitialsOnly(currentSlug)) ||
        (FIX_PARTIAL && slugMissesName(currentSlug, name))
      )
      const needsLower = currentSlug && FIX_CASE && currentSlug !== currentSlug.toLowerCase()

      if (needsLower && !needsRegen) {
        const lowered = currentSlug.toLowerCase()
        if (DRY_RUN) {
          console.log(`   ${JSON.stringify(currentSlug)} → ${JSON.stringify(lowered)}   (${name})  [πεζογράφηση]`)
          updated++
          continue
        }
        const res = await fetch(`${STRAPI_URL}/api/members/${member.id}`, {
          method: 'PUT',
          headers: { 'Authorization': `Bearer ${STRAPI_API_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: { Slug: lowered } }),
        })
        if (res.ok) { console.log(`✅ Lowered "${name}" → ${lowered}`); updated++ }
        else { console.error(`❌ "${name}": HTTP ${res.status} ${(await res.text()).slice(0, 160)}`); failed++ }
        continue
      }

      if (currentSlug && !needsRegen) {
        console.log(`⏭️  Skipping "${name}" - already has slug: ${currentSlug}`)
        skipped++
        continue
      }

      const newSlug = generateSlug(name)
      if (!newSlug) {
        console.log(`⚠️  Skipping "${name}" - το όνομα δεν δίνει slug`)
        skipped++
        continue
      }
      if (newSlug === currentSlug) {
        skipped++
        continue
      }

      if (DRY_RUN) {
        console.log(`   ${JSON.stringify(currentSlug)} → ${JSON.stringify(newSlug)}   (${name})`)
        updated++
        continue
      }

      try {
        /* ΑΡΙΘΜΗΤΙΚΟ id, ΟΧΙ documentId. Η συλλογή `members` έχει δικό της
           controller με entityService.update(..., ctx.params.id): με
           documentId απαντά γενικό 500 που μοιάζει με πεσμένο Strapi.
           Γραμμένο στο CLAUDE.md και στο patterns.md — αυτό το script το
           αγνοούσε, άρα ΚΑΘΕ ενημέρωση που θα επιχειρούσε θα απέτυχε. */
        const updateResponse = await fetch(`${STRAPI_URL}/api/members/${member.id}`, {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${STRAPI_API_TOKEN}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            data: {
              Slug: newSlug
            }
          })
        })

        if (!updateResponse.ok) {
          throw new Error(`HTTP ${updateResponse.status}: ${(await updateResponse.text()).slice(0, 160)}`)
        }

        console.log(`✅ Updated "${name}" → ${newSlug}`)
        updated++
      } catch (error) {
        console.error(`❌ Failed to update "${name}":`, error.message)
        failed++
      }
    }

    console.log('\n📊 Summary:')
    if (DRY_RUN) console.log('   (ΔΟΚΙΜΗ — καμία εγγραφή· με --apply γράφει)')
    console.log(`   Updated: ${updated}`)
    console.log(`   Skipped: ${skipped}`)
    console.log(`   Failed: ${failed}`)
    console.log(`   Total: ${members.length}`)

  } catch (error) {
    console.error('❌ Error:', error)
    process.exit(1)
  }
}

populateSlugs()
