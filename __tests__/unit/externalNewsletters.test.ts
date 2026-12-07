/**
 * Τεύχη άλλων δικτύων — τα δύο σημεία που δαγκώνουν σιωπηλά.
 *
 * 1. Ο ΔΕΙΚΤΗΣ ΠΑΡΑΛΗΠΤΗ ΦΕΥΓΕΙ ΑΠΟ ΤΟΝ ΣΥΝΔΕΣΜΟ. Το γράμμα που προωθείται
 *    κουβαλά το `?e=…` του ανθρώπου που το έλαβε. Αποθηκευμένο ως έχει, κάθε
 *    μέλος που το ανοίγει μετριέται στο ξένο δίκτυο ως ΕΚΕΙΝΟΣ.
 * 2. Ο ΕΛΕΓΧΟΣ ΤΟΥ ΔΙΚΤΥΟΥ ΕΙΝΑΙ ΚΛΕΙΣΤΗ ΛΙΣΤΑ. Ένα κενό ή άγνωστο δίκτυο δεν
 *    ανήκει σε καμία καρτέλα: θα υπήρχε στη βάση και δεν θα φαινόταν πουθενά.
 */

const {
  cleanNewsletterUrl,
  validateExternalNewsletter,
  isNetworkId,
  NETWORKS,
  EXTERNAL_NEWSLETTER_WRITER_SEATS,
} = require('@/lib/externalNewsletters')

describe('cleanNewsletterUrl', () => {
  it('κόβει τον δείκτη παραλήπτη του προωθημένου γράμματος', () => {
    expect(cleanNewsletterUrl('https://mailchi.mp/encc/the-encc-newsletter-july-6753550?e=13fb8f74f5'))
      .toBe('https://mailchi.mp/encc/the-encc-newsletter-july-6753550')
  })

  it('κόβει ΟΛΟ το query, όχι μόνο το e=', () => {
    expect(cleanNewsletterUrl('https://example.org/issue?utm_source=mail&e=abc&id=9'))
      .toBe('https://example.org/issue')
  })

  it('κόβει και το fragment', () => {
    expect(cleanNewsletterUrl('https://example.org/issue#section-3'))
      .toBe('https://example.org/issue')
  })

  it('αφήνει άθικτο έναν καθαρό σύνδεσμο', () => {
    const clean = 'https://mailchi.mp/encc/the-encc-newsletter-july-6753550'
    expect(cleanNewsletterUrl(clean)).toBe(clean)
  })

  it('δεν σκάει σε σκουπίδια', () => {
    expect(cleanNewsletterUrl('')).toBe('')
    expect(cleanNewsletterUrl('όχι διεύθυνση')).toBe('όχι διεύθυνση')
  })
})

describe('isNetworkId', () => {
  it('δέχεται μόνο τα πέντε δίκτυα', () => {
    NETWORKS.forEach((n: { id: string }) => expect(isNetworkId(n.id)).toBe(true))
  })

  it('απορρίπτει το κενό, το άγνωστο και το δικό μας', () => {
    expect(isNetworkId('')).toBe(false)
    expect(isNetworkId(null)).toBe(false)
    expect(isNetworkId(undefined)).toBe(false)
    // Το CforC ΔΕΝ είναι τιμή αυτής της συλλογής: ζει στα `newsletters`
    expect(isNetworkId('cforc')).toBe(false)
  })
})

describe('validateExternalNewsletter', () => {
  const good = {
    Network: 'encc',
    Title: 'The ENCC Newsletter — July',
    Date: '2026-07-14',
    Url: 'https://mailchi.mp/encc/the-encc-newsletter-july-6753550?e=13fb8f74f5',
  }

  it('περνά ένα σωστό τεύχος, ακόμη κι αν ο σύνδεσμος ήρθε με δείκτη', () => {
    expect(validateExternalNewsletter(good)).toEqual({ ok: true, errors: [] })
  })

  it('κόβει τα κενά πεδία ΟΝΟΜΑΣΤΙΚΑ', () => {
    const r = validateExternalNewsletter({ Network: '', Title: '', Date: '', Url: '' })
    expect(r.ok).toBe(false)
    expect(r.errors).toEqual(expect.arrayContaining([
      'Δεν έχει επιλεγεί δίκτυο',
      'Λείπει ο τίτλος',
      'Λείπει ή είναι άκυρη η ημερομηνία',
      'Λείπει ο σύνδεσμος',
    ]))
  })

  it('απαιτεί https — ό,τι μπαίνει εδώ το ανοίγει άλλος άνθρωπος', () => {
    const r = validateExternalNewsletter({ ...good, Url: 'http://mailchi.mp/encc/issue' })
    expect(r.ok).toBe(false)
    expect(r.errors).toContain('Ο σύνδεσμος πρέπει να είναι https')
  })

  it('απορρίπτει σύνδεσμο προς τοπικό μηχάνημα', () => {
    const r = validateExternalNewsletter({ ...good, Url: 'https://localhost:3000/issue' })
    expect(r.ok).toBe(false)
    expect(r.errors).toContain('Ο σύνδεσμος δείχνει σε τοπικό μηχάνημα')
  })

  it('απορρίπτει ημερομηνία σε λάθος μορφή', () => {
    expect(validateExternalNewsletter({ ...good, Date: '14/07/2026' }).ok).toBe(false)
  })
})

/**
 * Ο ΔΡΟΜΟΣ ΤΟΥ CLIENT ΠΕΡΝΑ ΑΠΟ ΛΙΣΤΑ ΕΠΙΤΡΕΠΟΜΕΝΩΝ.
 *
 * 4/12/2026: η συλλογή ανέβηκε, το διακριτικό είχε δικαιώματα, η εγγραφή
 * υπήρχε — και η καρτέλα ήταν άδεια, επειδή το `/api/strapi` απαντούσε 403
 * σε ό,τι δεν είναι στη λίστα. Καμία άλλη δοκιμή δεν το έπιανε.
 */
describe('proxy allowlist', () => {
  const fs = require('fs')
  const path = require('path')
  const src = fs.readFileSync(
    path.join(process.cwd(), 'app/api/strapi/[...path]/route.ts'), 'utf8')

  it('επιτρέπει τα external-newsletters στον client', () => {
    expect(src).toContain("'external-newsletters',")
  })

  /**
   * Η ΔΗΛΩΣΗ ΔΙΑΒΑΖΕΤΑΙ ΟΛΟΚΛΗΡΗ, ΟΧΙ ΜΙΑ ΓΡΑΜΜΗ.
   *
   * Διάβαζε τη γραμμή που περιέχει το «MEMBER_ONLY_COLLECTIONS = » και
   * έσπασε τη μέρα που το σύνολο απέκτησε τρίτο μέλος και γράφτηκε σε
   * πολλές γραμμές (7/12/2026, Εκλογές 27). Η λίστα ήταν ΣΩΣΤΗ — το τεστ
   * κοίταζε λάθος. Μια αποτυχία που δείχνει πρόβλημα εκεί που δεν υπάρχει
   * κοστίζει όσο και μια που δεν χτυπά καθόλου.
   */
  const block = (name: string) => {
    const i = src.indexOf(name + ' = ')
    expect(i).toBeGreaterThan(-1)
    return src.slice(i, src.indexOf('])', i) + 2)
  }
  const memberOnlyBlock = () => block('MEMBER_ONLY_COLLECTIONS')

  it('τα κρατά ΜΟΝΟ για τα μέλη', () => {
    expect(memberOnlyBlock()).toContain('external-newsletters')
  })

  it('ΚΑΙ οι υποψηφιότητες των εκλογών είναι μόνο για μέλη', () => {
    /* Ο κατάλογος υποψηφίων δεν είναι δημόσιος: ονόματα και σκεπτικά
       μελών. Στη λίστα επιτρεπομένων ΚΑΙ στη λίστα «μόνο μέλη» — η πρώτη
       χωρίς τη δεύτερη τον ανοίγει σε όλο το διαδίκτυο. */
    expect(src).toContain("'election-candidacies',")
    expect(memberOnlyBlock()).toContain('election-candidacies')
  })

  it('ΤΑ ΜΗΝΥΜΑΤΑ ΔΕΝ ΠΕΡΝΑΝΕ ΚΑΘΟΛΟΥ από το generic proxy', () => {
    /* Σκόπιμη παράλειψη, όχι ξεχασμένη: ένα generic proxy θα έδινε ΟΛΑ τα
       μηνύματα — μαζί με το AuthorSealed — σε όποιον ζητούσε τη διαδρομή.
       Διαβάζονται μόνο από δικές τους διαδρομές που φιλτράρουν ανά
       παραλήπτη.

       Ο έλεγχος κοιτά ΤΗ ΛΙΣΤΑ και όχι ολόκληρο το αρχείο: η πρώτη γραφή
       ήταν `expect(src).not.toContain(...)` και χτύπησε στο ΣΧΟΛΙΟ που
       εξηγεί γιατί λείπει — ένα τεστ που απαγορεύει να μιλήσεις για κάτι
       αντί να απαγορεύει να το κάνεις. */
    expect(block('ALLOWED_COLLECTIONS')).not.toContain('election-nudges')
    expect(memberOnlyBlock()).not.toContain('election-nudges')
  })
})

/**
 * ΠΟΙΟΣ ΓΡΑΦΕΙ. Το σύνολο κρίνεται σε τρεις διαδρομές (POST, PUT, DELETE)
 * και σε δύο οθόνες (Μέλη, Επικοινωνία): μία πηγή, ένα τεστ.
 */
describe('writer seats', () => {
  it('η Κοινότητα καταχωρεί — το γραφείο της είναι τα Μέλη', () => {
    expect(EXTERNAL_NEWSLETTER_WRITER_SEATS).toContain('community')
  })

  it('είναι ΑΚΡΙΒΩΣ αυτές οι έδρες', () => {
    expect([...EXTERNAL_NEWSLETTER_WRITER_SEATS].sort())
      .toEqual(['admin', 'comms', 'community', 'it', 'media'])
  })

  it('δεν γράφουν ταμίας, συντονισμός, outreach', () => {
    for (const seat of ['financer', 'coordinator', 'outreach']) {
      expect(EXTERNAL_NEWSLETTER_WRITER_SEATS).not.toContain(seat)
    }
  })
})

/**
 * Η ΔΙΟΡΘΩΣΗ ΔΕΝ ΞΑΝΑΔΗΜΟΣΙΕΥΕΙ. Μετρημένο στο ζωντανό Strapi 4/12/26:
 * το PUT ενημερώνει τη ΔΗΜΟΣΙΕΥΜΕΝΗ εκδοχή. Αν κάποιος προσθέσει
 * `publishedAt` στο update «για συνέπεια με το create», αλλάζει σιωπηλά
 * την ημερομηνία δημοσίευσης κάθε παλιού τεύχους που διορθώνεται.
 */
describe('update route', () => {
  const fs = require('fs')
  const path = require('path')
  const src = fs.readFileSync(
    path.join(process.cwd(), 'app/api/oc/external-newsletters/route.ts'), 'utf8')

  it('υπάρχει PUT', () => {
    expect(src).toContain('export async function PUT')
  })

  it('το create βάζει publishedAt, το update ΟΧΙ', () => {
    const put = src.slice(src.indexOf('export async function PUT'),
                          src.indexOf('export async function DELETE'))
    const post = src.slice(src.indexOf('export async function POST'),
                           src.indexOf('export async function PUT'))
    expect(post).toContain('publishedAt')
    expect(put).not.toContain('publishedAt')
  })
})
