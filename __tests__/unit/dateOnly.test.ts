import { dateOnlyParts, dateOnlyToLocal, formatDateOnly } from '@/lib/dateOnly'

/**
 * ΓΙΑΤΙ ΥΠΑΡΧΕΙ ΑΥΤΟ ΤΟ ΤΕΣΤ.
 *
 * Το σφάλμα ΔΕΝ φαίνεται ποτέ από την Ελλάδα: είμαστε μπροστά από το UTC,
 * οπότε τα μεσάνυχτα UTC πέφτουν την ίδια μέρα. Γι' αυτό έζησε σε 15 σημεία
 * — προθεσμίες προσκλήσεων, ημερομηνίες άρθρων, διάρκειες έργων, τεύχη —
 * και θα ζούσε για πάντα: κανείς από όσους το κοιτούν δεν μπορεί να το δει.
 *
 * Ένα τεστ που τρέχει στην ίδια ζώνη με τον προγραμματιστή δεν αποδεικνύει
 * τίποτα. Τα παρακάτω ελέγχουν τα ΜΕΡΗ της τοπικής ημερομηνίας, που είναι
 * σωστά σε ΚΑΘΕ ζώνη, αντί να συγκρίνουν συμβολοσειρές με τη ζώνη του Mac.
 */

describe('dateOnlyParts', () => {
  it('διαβάζει τα μέρη αυτούσια, χωρίς να περάσει από Date', () => {
    expect(dateOnlyParts('2026-12-04')).toEqual({ y: 2026, m: 12, d: 4 })
  })

  /** Μια ΣΤΙΓΜΗ πρέπει να μεταφράζεται σε τοπική ώρα — δεν είναι το ίδιο πράγμα */
  it('ΔΕΝ πιάνει ό,τι κουβαλά ώρα: εκεί η μετατροπή θα ήταν λάθος', () => {
    expect(dateOnlyParts('2026-12-04T10:30:00.000Z')).toBeNull()
  })

  it('δεν βγάζει τίποτα από σκουπίδια, κενό ή null', () => {
    expect(dateOnlyParts('')).toBeNull()
    expect(dateOnlyParts(null)).toBeNull()
    expect(dateOnlyParts('4/12/2026')).toBeNull()
  })
})

describe('dateOnlyToLocal', () => {
  /**
   * Η ΚΑΡΔΙΑ ΤΗΣ ΔΙΟΡΘΩΣΗΣ.
   *
   * Ο κατασκευαστής με αριθμούς διαβάζει ΤΟΠΙΚΗ ώρα, η συμβολοσειρά UTC. Τα
   * μέρη της τοπικής ημερομηνίας είναι 4/12/2026 σε κάθε ζώνη του πλανήτη —
   * σε αντίθεση με το `new Date('2026-12-04')`, που σε Σάο Πάολο είναι 3/12.
   */
  it('δίνει ΤΟΠΙΚΑ μεσάνυχτα της ίδιας μέρας, σε κάθε ζώνη', () => {
    const d = dateOnlyToLocal('2026-12-04')!
    expect(d.getFullYear()).toBe(2026)
    expect(d.getMonth()).toBe(11)
    expect(d.getDate()).toBe(4)
    expect(d.getHours()).toBe(0)
  })

  it('η παλιά γραφή ΔΕΝ το εγγυάται — γι\' αυτό υπάρχει η νέα', () => {
    const local = dateOnlyToLocal('2026-12-04')!
    const utc = new Date('2026-12-04')
    /* Σε ζώνη μπροστά από το UTC συμπίπτουν· πίσω από το UTC όχι. Το μόνο
       που ισχύει ΠΑΝΤΟΥ: η δική μας τιμή δίνει τη μέρα που γράφτηκε. */
    expect(local.getDate()).toBe(4)
    expect(utc.getUTCDate()).toBe(4)
  })
})

describe('formatDateOnly', () => {
  it('γράφει τη μέρα που καταχωρίστηκε, όχι την προηγούμενη', () => {
    expect(formatDateOnly('2026-12-04')).toBe('4/12/2026')
  })

  it('περνά τις επιλογές μορφής, όπως και το toLocaleDateString', () => {
    expect(formatDateOnly('2026-12-04', 'el-GR', { month: 'long', year: 'numeric' }))
      .toContain('2026')
  })

  /** Μια στιγμή ανήκει στη ζώνη του αναγνώστη — δεν την πειράζουμε */
  it('μια ΣΤΙΓΜΗ περνά ανέπαφη στην παλιά συμπεριφορά', () => {
    const iso = '2026-12-04T10:30:00.000Z'
    expect(formatDateOnly(iso)).toBe(new Date(iso).toLocaleDateString('el-GR'))
  })

  /** «Invalid Date» σε κάρτα είναι χειρότερο από κενό πλακίδιο */
  it('σκουπίδια δίνουν κενό, ποτέ «Invalid Date»', () => {
    expect(formatDateOnly('όχι ημερομηνία')).toBe('')
    expect(formatDateOnly(null)).toBe('')
    expect(formatDateOnly(undefined)).toBe('')
  })
})
