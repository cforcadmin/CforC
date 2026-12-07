import {
  daysUntilDeadline, isCandidacyOpen, deadlineLabel,
  CANDIDACY_DEADLINE, BOARD_ROLES, BOARD_COMMON, BODIES, deadlineText,
} from '@/lib/elections'

/**
 * Η ΠΡΟΘΕΣΜΙΑ ΕΙΝΑΙ ΗΜΕΡΟΜΗΝΙΑ ΧΩΡΙΣ ΩΡΑ — και αυτό είναι παγίδα.
 *
 * Το `new Date('2027-02-07')` είναι μεσάνυχτα UTC· σε κάθε ζώνη πίσω από
 * το UTC γυρίζει την ΠΡΟΗΓΟΥΜΕΝΗ μέρα. Από την Ελλάδα δεν φαίνεται ΠΟΤΕ,
 * γι' αυτό τέτοια σφάλματα ζουν χρόνια. Τα τεστ τρέχουν με αριθμητικά
 * ορίσματα, που διαβάζονται τοπικά.
 */
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d)

describe('αντίστροφη μέτρηση ως την προθεσμία', () => {
  it('η προθεσμία είναι 7/2/2027 — επιβεβαιωμένη από τον Γιώργο', () => {
    expect(CANDIDACY_DEADLINE).toBe('2027-02-07')
  })

  it('μετρά σωστά τις ημέρες', () => {
    expect(daysUntilDeadline(at(2027, 1, 31))).toBe(7)
    expect(daysUntilDeadline(at(2027, 2, 6))).toBe(1)
    expect(daysUntilDeadline(at(2027, 2, 7))).toBe(0)
  })

  it('ΤΗΝ ΤΕΛΕΥΤΑΙΑ ΜΕΡΑ ΟΙ ΥΠΟΨΗΦΙΟΤΗΤΕΣ ΕΙΝΑΙ ΑΝΟΙΧΤΕΣ', () => {
    /* Το «έως 7/2» σημαίνει ότι η 7/2 μετράει. Ένα >= αντί για > εδώ
       κλείνει την πόρτα μια μέρα νωρίτερα σε όποιον το άφησε τελευταία
       στιγμή — και αυτοί είναι οι περισσότεροι. */
    expect(isCandidacyOpen(at(2027, 2, 7))).toBe(true)
    expect(isCandidacyOpen(at(2027, 2, 8))).toBe(false)
  })

  it('η ώρα της ημέρας δεν αλλάζει το αποτέλεσμα', () => {
    const early = new Date(2027, 1, 7, 0, 1)
    const late = new Date(2027, 1, 7, 23, 59)
    expect(daysUntilDeadline(early)).toBe(0)
    expect(daysUntilDeadline(late)).toBe(0)
    expect(isCandidacyOpen(late)).toBe(true)
  })

  it('οι ετικέτες διαβάζονται σαν ελληνικά, όχι σαν αριθμοί', () => {
    expect(deadlineLabel(at(2027, 1, 15))).toBe('23 ημέρες')
    expect(deadlineLabel(at(2027, 2, 6))).toBe('Αύριο η προθεσμία')
    expect(deadlineLabel(at(2027, 2, 7))).toBe('Τελευταία μέρα')
    expect(deadlineLabel(at(2027, 2, 8))).toBe('Οι υποψηφιότητες έκλεισαν')
  })
})

describe('κείμενα που διαβάζουν άνθρωποι', () => {
  it('ΚΑΜΙΑ λέξη «ψήφος» — η εκλογή γίνεται στη ΓΣ', () => {
    /* Αν κάποιος νομίσει ότι ψήφισε από τη σελίδα, δεν θα έρθει στη
       Γενική Συνέλευση. Αυτό το τεστ φυλάει τη διαφορά. */
    const all = [
      ...BOARD_COMMON,
      ...BOARD_ROLES.map(r => r.duties),
      ...BODIES.map(b => b.label),
    ].join(' ').toLowerCase()
    expect(all).not.toMatch(/ψήφ|ψηφοφορ|ψηφίζ/)
  })

  it('κάθε ρόλος έχει πραγματική περιγραφή, όχι placeholder', () => {
    expect(BOARD_ROLES.length).toBeGreaterThan(0)
    for (const r of BOARD_ROLES) {
      expect(r.duties.length).toBeGreaterThan(30)
      expect(r.duties).not.toMatch(/TODO|…{2,}|XXX/)
      expect(r.label.trim()).toBe(r.label)
    }
  })

  it('τα κλειδιά των ρόλων είναι μοναδικά', () => {
    const keys = BOARD_ROLES.map(r => r.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('δύο σώματα: ΔΣ και ΕΕ', () => {
    expect(BODIES.map(b => b.key)).toEqual(['DS', 'EE'])
  })
})

describe('η προθεσμία με λόγια — μπαίνει σε γράμμα', () => {
  it('«7 Φεβρουαρίου 2027», ελληνικά και ολογράφως', () => {
    expect(deadlineText()).toBe('7 Φεβρουαρίου 2027')
  })

  it('ΔΕΝ γλιστράει μια μέρα πίσω — ο έλεγχος που πιάνει το σφάλμα του UTC', () => {
    /* Το `new Date('2027-02-07')` θα έδινε «6 Φεβρουαρίου» σε κάθε ζώνη πίσω
       από το UTC. Από την Ελλάδα δεν φαίνεται· ένα γράμμα διαβάζεται κι αλλού. */
    expect(deadlineText()).not.toContain('6 Φεβρουαρίου')
  })
})
