import { titleCaseLive, titleCaseFinal, caretAfterTransform } from '@/lib/textCase'
import { canonicalCity, canonicalCityList, isKnownCity } from '@/lib/cityNames'

/**
 * ΟΜΟΓΕΝΟΠΟΙΗΣΗ ΣΤΟΙΧΕΙΩΝ ΜΕΛΩΝ (7/12/2026).
 *
 * Όλες οι περιπτώσεις που ακολουθούν βγήκαν από ΠΡΑΓΜΑΤΙΚΕΣ τιμές της
 * βάσης, όχι από φαντασία: 1 μέλος στα 120 και 56 αιτήσεις στις 107 είχαν
 * ονόματα με κεφαλαία.
 */

describe('titleCaseLive — ο κανόνας του πληκτρολογίου', () => {
  it('ΤΟ ΖΗΤΟΥΜΕΝΟ: γράφεις «ΓΙ», βλέπεις «Γι»', () => {
    expect(titleCaseLive('Γ')).toBe('Γ')
    expect(titleCaseLive('ΓΙ')).toBe('Γι')
    expect(titleCaseLive('ΓΙΩΡΓΟΣ')).toBe('Γιωργος')
  })

  it('τα πεζά παίρνουν κεφαλαίο αρχικό και ΚΡΑΤΟΥΝ τον τόνο', () => {
    /* Αυτή είναι η ασφαλής κατεύθυνση: ο τόνος υπάρχει ήδη στην είσοδο. */
    expect(titleCaseLive('γιώργος')).toBe('Γιώργος')
    expect(titleCaseLive('χριστίνα δηλάρη')).toBe('Χριστίνα Δηλάρη')
  })

  it('ΟΣΟ ΓΡΑΦΕΙΣ, το «ς» ΔΕΝ εμφανίζεται στη μέση της λέξης', () => {
    /* Μετρημένο στον browser: το «τσούμπρη» γινόταν «Τςούμπρη», επειδή τη
       στιγμή που έχεις γράψει «τσ» η λέξη ΤΕΛΕΙΩΝΕΙ σε σ. */
    expect(titleCaseLive('τσούμπρη')).toBe('Τσούμπρη')
    expect(titleCaseLive('ΤΣΟΥΜΠΡΗ')).toBe('Τσουμπρη')
    expect(titleCaseLive('Σαςα')).toBe('Σασα')
  })

  it('αυτοδιορθώνεται καθώς προχωρά η λέξη', () => {
    /* Κάθε ενδιάμεσο βήμα του «ΣΑΣΑ» — το «ς» του τρίτου βήματος φεύγει
       μόλις πατηθεί το επόμενο γράμμα. */
    expect(titleCaseLive('ΣΑΣ')).toBe('Σας')
    expect(titleCaseLive('Σας' + 'Α')).toBe('Σασα')
  })

  it('Η ΠΑΥΛΑ ΕΙΝΑΙ ΟΡΙΟ ΛΕΞΗΣ — το πρώτο σφάλμα της υλοποίησης', () => {
    /* Χωρίς την παύλα στα όρια: «Σοφία-ελένη». Υπάρχει πραγματικό μέλος
       «Σοφία-Ελένη Ζουλούμη». */
    expect(titleCaseLive('ΣΟΦΙΑ-ΕΛΕΝΗ')).toBe('Σοφια-Ελενη')
    expect(titleCaseLive('σοφία-ελένη')).toBe('Σοφία-Ελένη')
    expect(titleCaseLive('ΜΑΡΙΑ-ΛΟΥΙΖΑ')).toBe('Μαρια-Λουιζα')
  })

  it('η παρένθεση είναι όριο λέξης', () => {
    expect(titleCaseLive('τσούμπρη τζέννυ (ιωάννα)')).toBe('Τσούμπρη Τζέννυ (Ιωάννα)')
  })

  it('λατινικά ονόματα: ίδιος κανόνας, κανένα θέμα τόνου', () => {
    expect(titleCaseLive('DIONYSIS ANEMOGIANNIS')).toBe('Dionysis Anemogiannis')
    expect(titleCaseLive('ILIANA ZIOGA')).toBe('Iliana Zioga')
  })

  it('ΔΕΝ βάζει τόνο που δεν υπάρχει — ο γνωστός περιορισμός', () => {
    /* Τεκμηριώνεται ρητά ώστε κανείς να μη νομίσει ότι το καλύπτει. */
    expect(titleCaseLive('ΧΡΙΣΤΙΝΑ ΔΗΛΑΡΗ')).toBe('Χριστινα Δηλαρη')
    expect(titleCaseLive('ΧΡΙΣΤΙΝΑ ΔΗΛΑΡΗ')).not.toBe('Χριστίνα Δηλάρη')
  })

  it('κενό και μεμονωμένα γράμματα δεν σπάνε', () => {
    expect(titleCaseLive('')).toBe('')
    expect(titleCaseLive(' ')).toBe(' ')
    expect(titleCaseLive('Γιώργης Α Καλομοίρης')).toBe('Γιώργης Α Καλομοίρης')
  })

  it('είναι σταθερή: δεύτερη εφαρμογή δεν αλλάζει τίποτα', () => {
    for (const v of ['ΓΙΩΡΓΟΣ', 'σοφία-ελένη', 'Dionysis Anemogiannis', 'Τζέννυ (Ιωάννα)']) {
      expect(titleCaseLive(titleCaseLive(v))).toBe(titleCaseLive(v))
    }
  })
})

describe('caretAfterTransform — ο δρομέας δεν πετάγεται στο τέλος', () => {
  it('ίδιο μήκος → ο δρομέας μένει ακριβώς εκεί', () => {
    expect(caretAfterTransform(3, 'ΓΙΩΡΓΟΣ', 'Γιωργος')).toBe(3)
    expect(caretAfterTransform(0, 'ΑΒ', 'Αβ')).toBe(0)
  })

  it('αν η τιμή μεγαλώσει, μετατοπίζεται ανάλογα', () => {
    /* Το γερμανικό «ß» γίνεται «SS»: μοναδική περίπτωση που αλλάζει μήκος. */
    expect(caretAfterTransform(1, 'ß', 'SS')).toBe(2)
  })

  it('δεν βγαίνει ποτέ εκτός ορίων', () => {
    expect(caretAfterTransform(99, 'ΑΒΓ', 'Αβγ')).toBe(3)
    expect(caretAfterTransform(0, 'ΑΒΓ', '')).toBe(0)
    expect(caretAfterTransform(null, 'Α', 'Α')).toBeNull()
  })
})

describe('canonicalCity — η ισχυρή εγγύηση για πόλεις και περιφέρειες', () => {
  it('ΕΠΑΝΑΦΕΡΕΙ ΤΟΝ ΤΟΝΟ, κάτι που ο κανόνας των κεφαλαίων δεν μπορεί', () => {
    /* Εδώ είναι η διαφορά: το titleCaseLive θα έδινε «Αθηνα». */
    expect(titleCaseLive('ΑΘΗΝΑ')).toBe('Αθηνα')
    expect(canonicalCity('ΑΘΗΝΑ')).toBe('Αθήνα')
  })

  it('όλες οι γραφές καταλήγουν στην ίδια τιμή', () => {
    for (const w of ['ΑΘΗΝΑ', 'Αθήνα', 'αθήνα', 'αθηνα', 'ΑΘΉΝΑ', '  ΑΘΗΝΑ  ']) {
      expect(canonicalCity(w)).toBe('Αθήνα')
    }
  })

  it('ΠΙΑΝΕΙ ΚΑΙ ΤΑ GREEKLISH — πραγματική τιμή της βάσης', () => {
    /* Το μέλος είχε Περιφέρεια «ATTIKH» με λατινικούς χαρακτήρες. */
    expect(canonicalCity('ATTIKH')).toBe('Αττική')
    expect(canonicalCity('Athens')).toBe('Αθήνα')
  })

  it('περιφέρειες εξομαλύνονται από τον ίδιο κατάλογο', () => {
    expect(canonicalCity('ΑΤΤΙΚΗ')).toBe('Αττική')
    expect(canonicalCity('ΚΕΝΤΡΙΚΗ ΜΑΚΕΔΟΝΙΑ')).toBe('Κεντρική Μακεδονία')
  })

  it('ΑΓΝΩΣΤΗ ΠΟΛΗ ΠΕΡΝΑΕΙ ΑΠΕΙΡΑΧΤΗ — καμία μαντεψιά', () => {
    expect(canonicalCity('Ατλαντίδα')).toBe('Ατλαντίδα')
    expect(canonicalCity('bla bla bla')).toBe('bla bla bla')
    expect(canonicalCity('')).toBe('')
    expect(isKnownCity('Ατλαντίδα')).toBe(false)
    expect(isKnownCity('ΑΘΗΝΑ')).toBe(true)
  })

  it('λίστα με κόμμα: κάθε πόλη χωριστά, οι κενές πέφτουν', () => {
    expect(canonicalCityList('ΑΘΗΝΑ, ΘΕΣΣΑΛΟΝΙΚΗ')).toBe('Αθήνα, Θεσσαλονίκη')
    expect(canonicalCityList('ΑΘΗΝΑ,  , -, ΠΑΤΡΑ')).toBe('Αθήνα, Πάτρα')
    expect(canonicalCityList(' ')).toBe('')
  })
})

describe('titleCaseFinal — η μορφή που αποθηκεύεται', () => {
  it('ΟΙ ΔΥΟ ΓΡΑΦΕΣ ΣΥΓΚΛΙΝΟΥΝ — αυτό είναι όλο το νόημα', () => {
    /* Χωρίς αυτό: «ΣΑΡΛΗΣ» → «Σαρλης» αλλά «σαρλησ» → «Σαρλησ».
       Δύο τιμές για το ίδιο όνομα, ακριβώς ό,τι εμποδίζουμε. */
    expect(titleCaseFinal('ΣΑΡΛΗΣ')).toBe('Σαρλης')
    expect(titleCaseFinal('σαρλησ')).toBe('Σαρλης')
    expect(titleCaseFinal('ΣΑΡΛΗΣ')).toBe(titleCaseFinal('σαρλησ'))
  })

  it('το τελικό σίγμα μπαίνει σε ΚΑΘΕ λέξη, όχι μόνο στην τελευταία', () => {
    expect(titleCaseFinal('γιωργοσ κορρεσ')).toBe('Γιωργος Κορρες')
  })

  it('δεν χαλάει λέξεις που δεν τελειώνουν σε σίγμα', () => {
    expect(titleCaseFinal('τσούμπρη τζέννυ (ιωάννα)')).toBe('Τσούμπρη Τζέννυ (Ιωάννα)')
    expect(titleCaseFinal('Σοφία-Ελένη')).toBe('Σοφία-Ελένη')
    expect(titleCaseFinal('Dionysis Anemogiannis')).toBe('Dionysis Anemogiannis')
  })

  it('είναι σταθερή', () => {
    for (const v of ['ΣΑΡΛΗΣ', 'σαρλησ', 'τσούμπρη τζέννυ (ιωάννα)', '']) {
      expect(titleCaseFinal(titleCaseFinal(v))).toBe(titleCaseFinal(v))
    }
  })
})
