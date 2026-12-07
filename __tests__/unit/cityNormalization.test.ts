import { aggregateMembersByLocation, canonicalCity, type MapMember } from '@/lib/mapUtils'
import { CITY_TO_PROVINCE } from '@/lib/greekCities'

/**
 * Η «Πόλη» είναι ΕΛΕΥΘΕΡΟ ΚΕΙΜΕΝΟ που γράφει το ίδιο το μέλος, ενώ οι
 * κατάλογοι έχουν μία μορφή: «Αθήνα». Στις 7/12/2026 ένα μέλος είχε γράψει
 * «ΑΘΗΝΑ» και ο χάρτης το έδειχνε ως «χωρίς καταχωρημένη πόλη» — ενώ η πόλη
 * ΥΠΗΡΧΕ, και φαινόταν κανονικά στο Strapi.
 *
 * Η παγίδα δεν είναι τα πεζά-κεφαλαία αλλά ο ΤΟΝΟΣ: τα ελληνικά κεφαλαία
 * γράφονται χωρίς τόνο, οπότε «ΑΘΗΝΑ».toLowerCase() δίνει «αθηνα» και ΔΕΝ
 * ισούται με «αθήνα». Μισή εξομάλυνση = σφάλμα που μοιάζει διορθωμένο.
 */

const member = (over: Partial<MapMember>): MapMember => ({
  id: 1, documentId: 'd1', Name: 'Δοκιμή', Slug: 'dokimi', ...over,
} as MapMember)

describe('εξομάλυνση ονόματος πόλης', () => {
  it('ΤΟ ΠΡΑΓΜΑΤΙΚΟ ΣΦΑΛΜΑ: «ΑΘΗΝΑ» κεφαλαία τοποθετείται στον χάρτη', () => {
    const out = aggregateMembersByLocation([
      member({ id: 1, Name: 'ΜΕ ΚΕΦΑΛΑΙΑ', City: 'ΑΘΗΝΑ' }),
    ])
    expect(out.membersWithoutCity).toHaveLength(0)
    expect(out.provinceMap['Αττική'].count).toBe(1)
  })

  it('ΔΕΝ δημιουργείται δεύτερη κουκκίδα «ΑΘΗΝΑ» δίπλα στην «Αθήνα»', () => {
    /* Αν η ομαδοποίηση κρατούσε το ακατέργαστο κείμενο, ο χάρτης θα έδειχνε
       δύο Αθήνες με χωρισμένα τα μέλη — διόρθωση που γεννά χειρότερο σφάλμα. */
    const out = aggregateMembersByLocation([
      member({ id: 1, Name: 'Α', City: 'ΑΘΗΝΑ' }),
      member({ id: 2, Name: 'Β', City: 'Αθήνα' }),
      member({ id: 3, Name: 'Γ', City: 'αθηνα' }),
    ])
    const cities = Object.keys(out.provinceMap['Αττική'].cities)
    expect(cities).toEqual(['Αθήνα'])
    expect(out.provinceMap['Αττική'].cities['Αθήνα']).toHaveLength(3)
    expect(out.provinceMap['Αττική'].count).toBe(3)
  })

  it('κενό ή «-» παραμένει «χωρίς πόλη» — η εξομάλυνση δεν εφευρίσκει πόλεις', () => {
    const out = aggregateMembersByLocation([
      member({ id: 1, Name: 'Κενό', City: '' }),
      member({ id: 2, Name: 'Παύλα', City: '-' }),
      member({ id: 3, Name: 'Απόν' }),
      member({ id: 4, Name: 'Άγνωστη', City: 'Ατλαντίδα' }),
    ])
    expect(out.membersWithoutCity.map(m => m.Name).sort())
      .toEqual(['Άγνωστη', 'Απόν', 'Κενό', 'Παύλα'])
  })

  it('το κρυμμένο προφίλ δεν μπαίνει ούτε στον χάρτη ούτε στη λίστα των χωρίς πόλη', () => {
    const out = aggregateMembersByLocation([
      member({ id: 1, Name: 'Κρυφό', City: 'ΑΘΗΝΑ', HideProfile: true }),
    ])
    expect(out.membersWithoutCity).toHaveLength(0)
    expect(out.provinceMap['Αττική'].count).toBe(0)
  })

  it('πολλαπλές πόλεις με χωριστικό κόμμα εξομαλύνονται η καθεμία', () => {
    const out = aggregateMembersByLocation([
      member({ id: 1, Name: 'Διπλή', City: 'ΑΘΗΝΑ, ΘΕΣΣΑΛΟΝΙΚΗ' }),
    ])
    expect(out.membersWithoutCity).toHaveLength(0)
    expect(out.provinceMap['Αττική'].count).toBe(1)
    expect(out.provinceMap['Κεντρική Μακεδονία'].count).toBe(1)
  })
})

describe('canonicalCity', () => {
  it('όλες οι γραφές δείχνουν στο ίδιο κλειδί του καταλόγου', () => {
    for (const written of ['ΑΘΗΝΑ', 'Αθήνα', 'αθήνα', 'αθηνα', '  ΑΘΗΝΑ  ']) {
      expect(canonicalCity(written)).toBe('Αθήνα')
    }
  })

  it('ΟΙ ΔΥΟ ΜΟΡΦΕΣ ΚΕΦΑΛΑΙΩΝ ΔΙΑΦΕΡΟΥΝ — και οι δύο πρέπει να ταιριάζουν', () => {
    /* Μετρημένο, όχι υποτιθέμενο (7/12/2026):
         'Αθήνα'.toUpperCase()          → 'ΑΘΉΝΑ'   κρατά τον τόνο
         'Αθήνα'.toLocaleUpperCase('el') → 'ΑΘΗΝΑ'  τον αφαιρεί (σωστά ελληνικά)
       Ο κώδικας που γράφει τα δεδομένα μπορεί να έχει χρησιμοποιήσει είτε το
       ένα είτε το άλλο, και ο άνθρωπος που πληκτρολογεί γράφει το δεύτερο.
       Η αφαίρεση τόνων (NFD) ενώνει ΚΑΙ ΤΙΣ ΤΡΕΙΣ περιπτώσεις. */
    expect('Αθήνα'.toUpperCase()).toBe('ΑΘΉΝΑ')
    expect('Αθήνα'.toLocaleUpperCase('el')).toBe('ΑΘΗΝΑ')
    expect(canonicalCity('ΑΘΉΝΑ')).toBe('Αθήνα')
    expect(canonicalCity('ΑΘΗΝΑ')).toBe('Αθήνα')
  })

  it('άγνωστη πόλη επιστρέφεται όπως γράφτηκε, χωρίς να μαντευτεί', () => {
    expect(canonicalCity('Ατλαντίδα')).toBe('Ατλαντίδα')
    expect(canonicalCity('')).toBe('')
  })

  it('το κανονικό όνομα είναι ΚΛΕΙΔΙ του καταλόγου, άρα η αναζήτηση πετυχαίνει', () => {
    /* Αυτό προστατεύει τη γραμμή του app/members/page.tsx που κατέτασσε
       μέλη στο «Εξωτερικό» επειδή το CITY_TO_PROVINCE['ΑΘΗΝΑ'] ήταν κενό. */
    expect(CITY_TO_PROVINCE[canonicalCity('ΑΘΗΝΑ')]).toBeDefined()
    expect(CITY_TO_PROVINCE[canonicalCity('ΘΕΣΣΑΛΟΝΙΚΗ')]).toBeDefined()
    expect(CITY_TO_PROVINCE[canonicalCity('ΠΑΤΡΑ')]).toBeDefined()
  })
})
