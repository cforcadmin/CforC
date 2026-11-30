import {
  computeTotals, eventDays, ibanLooksValid, normaliseIban, validateClaim, validateClaimDetail,
  buildAttachmentName, buildClaimPdfName, formatClaimNumber, receiptSpec, paidAmountOf,
  buildReturnLegs, allLegs, missingTravelLines, TRAVEL_MODES, RECEIPT_TYPES,
  type ClaimLine, eventFromSlug, claimWindowOpen, claimWindow, banSeatNote, MIDTERM_2026 } from '@/lib/expenseClaims'

/** Μια έγκυρη γραμμή εξόδου — οι δοκιμές χαλάνε ένα πράγμα τη φορά */
const line = (over: Partial<ClaimLine> = {}): ClaimLine => ({
  category: 'Διαμονή',
  receiptType: 'Ξενοδοχείο',
  description: 'Δύο διανυκτερεύσεις',
  date: '2026-10-02',
  amount: 120,
  files: [{ slot: 1, name: 'apodeixi.pdf', size: 1000 }],
  ...over,
})

const claim = (over: any = {}) => ({
  eventType: 'Midterm', eventStart: '2026-10-01', eventEnd: '2026-10-03',
  lines: [line()], advance: 0,
  bankName: 'Alpha Bank', accountHolder: 'Argyro Barata',
  iban: 'GR2501407050705002310020006',
  ...over,
})

describe('εξοδολόγια — υπολογισμοί', () => {
  it('αθροίζει χωρίς δεκαδικά σκουπίδια', () => {
    const t = computeTotals([line({ amount: 0.1 }), line({ amount: 0.2 })], 0)
    expect(t.total).toBe(0.3)
    expect(t.payable).toBe(0.3)
  })

  it('αφαιρεί την προκαταβολή — το παράδειγμα ΜΠΑΡΑΤΑ', () => {
    const t = computeTotals([line({ amount: 183.2 }), line({ amount: 82.7 }), line({ amount: 12.22 })], 175)
    expect(t.total).toBe(278.12)
    expect(t.payable).toBe(103.12)
  })

  it('μετράει και τις δύο άκρες στη διάρκεια', () => {
    expect(eventDays('2026-10-01', '2026-10-03')).toBe(3)
    expect(eventDays('2026-10-01', '2026-10-01')).toBe(1)
    expect(eventDays('2026-10-03', '2026-10-01')).toBeNull()
    expect(eventDays('', '2026-10-01')).toBeNull()
  })
})

describe('εξοδολόγια — IBAN', () => {
  it('δέχεται έγκυρο ελληνικό IBAN με ή χωρίς κενά', () => {
    expect(ibanLooksValid('GR2501407050705002310020006')).toBe(true)
    expect(ibanLooksValid('GR25 0140 7050 7050 0231 0020 006')).toBe(true)
    expect(normaliseIban('gr25 0140 7050')).toBe('GR2501407050')
  })

  it('απορρίπτει λάθος μήκος και λάθος ψηφίο ελέγχου', () => {
    expect(ibanLooksValid('GR250140705070500231002000')).toBe(false)
    expect(ibanLooksValid('GR2501407050705002310020007')).toBe(false)
    expect(ibanLooksValid('')).toBe(false)
  })
})

describe('εξοδολόγια — έλεγχος υποβολής', () => {
  it('δέχεται πλήρες εξοδολόγιο', () => {
    expect(validateClaim(claim() as any)).toBeNull()
  })

  it('ζητά όνομα δράσης στα Project/Δράση/Άλλο', () => {
    expect(validateClaim(claim({ eventType: 'Project' }) as any)).toMatch(/δράση ή project/)
    expect(validateClaim(claim({ eventType: 'Project', eventName: 'Tandem' }) as any)).toBeNull()
  })

  it('απαιτεί παραστατικό σε κάθε γραμμή', () => {
    expect(validateClaim(claim({ lines: [line({ files: [] })] }) as any)).toMatch(/επισύναψε το παραστατικό/)
  })

  it('απαιτεί ΔΕΥΤΕΡΟ αρχείο στο αεροπορικό εισιτήριο', () => {
    const air = line({ category: 'Ταξίδι', receiptType: 'Αεροπορικό εισιτήριο' })
    expect(validateClaim(claim({ lines: [air] }) as any)).toMatch(/κάρτα επιβίβασης/)
    air.files.push({ slot: 2, name: 'boarding.jpg', size: 500 })
    expect(validateClaim(claim({ lines: [air] }) as any)).toBeNull()
  })

  it('δεν δέχεται προκαταβολή μεγαλύτερη από τα έξοδα', () => {
    expect(validateClaim(claim({ advance: 500 }) as any)).toMatch(/προκαταβολή/i)
  })

  it('δεν δέχεται μηδενικό πληρωτέο', () => {
    expect(validateClaim(claim({ advance: 120 }) as any)).toMatch(/πληρωτέο είναι 0/)
  })

  it('απορρίπτει άγνωστη κατηγορία ή είδος παραστατικού', () => {
    expect(validateClaim(claim({ lines: [line({ category: 'Καύσιμα' })] }) as any)).toMatch(/ΕΞΟΔΟ 1: διάλεξε «Κατηγορία»/)
    expect(validateClaim(claim({ lines: [line({ receiptType: 'Κάτι άλλο' })] }) as any)).toMatch(/ΕΞΟΔΟ 1: διάλεξε «Είδος παραστατικού»/)
  })

  it('απορρίπτει άκυρες ημερομηνίες και αρνητικά ποσά', () => {
    expect(validateClaim(claim({ eventEnd: '2026-09-01' }) as any)).toMatch(/ημερομηνίες/)
    expect(validateClaim(claim({ lines: [line({ amount: 0 })] }) as any)).toMatch(/μεγαλύτερο από 0/)
  })

  it('απορρίπτει άκυρο IBAN', () => {
    expect(validateClaim(claim({ iban: 'GR00' }) as any)).toMatch(/IBAN/)
  })
})

describe('εξοδολόγια — ονόματα αρχείων', () => {
  it('το παραστατικό φέρει όνομα, είδος, ημερομηνία, ποσό και αριθμό', () => {
    const name = buildAttachmentName({
      memberName: 'ΜΠΑΡΑΤΑ ΑΡΓΥΡΩ', receiptType: 'Αεροπορικό εισιτήριο', date: '2026-12-22',
      amount: 148.5, claimNumber: 'ΕΞ-2026-014', slot: 2,
      pair: receiptSpec('Ταξίδι', 'Αεροπορικό εισιτήριο')!.pair, ext: 'jpg',
    })
    expect(name).toBe('ΜΠΑΡΑΤΑ ΑΡΓΥΡΩ_Αεροπορικό εισιτήριο_22-12-2026_148,50_ΕΞ-2026-014_2of2-κάρτα επιβίβασης.jpg')
  })

  it('το PDF γράφει ΜΟΝΟ το πληρωτέο όταν δεν υπάρχει προκαταβολή', () => {
    expect(buildClaimPdfName({
      memberName: 'ΜΠΑΡΑΤΑ ΑΡΓΥΡΩ', claimNumber: 'ΕΞ-2026-014',
      submittedDate: '2026-12-22', total: 103.12, payable: 103.12,
    })).toBe('ΕΞΟΔΟΛΟΓΙΟ ΜΠΑΡΑΤΑ ΑΡΓΥΡΩ_ΕΞ-2026-014_22-12-2026_103,12.pdf')
  })

  it('με προκαταβολή γράφει «σύνολο→πληρωτέο», όπως τα τιμολόγια', () => {
    expect(buildClaimPdfName({
      memberName: 'ΜΠΑΡΑΤΑ ΑΡΓΥΡΩ', claimNumber: 'ΕΞ-2026-014',
      submittedDate: '2026-12-22', total: 278.12, payable: 103.12,
    })).toContain('278,12→103,12')
  })

  it('καθαρίζει χαρακτήρες που σπάνε ονόματα αρχείων', () => {
    const name = buildAttachmentName({
      memberName: 'A/B: C', receiptType: 'Ταξί', date: '2026-10-02',
      amount: 12, claimNumber: 'ΕΞ-2026-001', slot: 1, ext: 'PDF',
    })
    expect(name).not.toMatch(/[\\/:*?"<>|]/)
    expect(name.endsWith('.pdf')).toBe(true)
  })

  it('ο αριθμός εξοδολογίου έχει σταθερό πλάτος', () => {
    expect(formatClaimNumber(2026, 14)).toBe('ΕΞ-2026-014')
    expect(formatClaimNumber(2026, 7)).toBe('ΕΞ-2026-007')
  })
})

describe('εξοδολόγια — σκέλη διαδρομής', () => {
  const leg = (from: string, to: string, mode = 'Καύσιμα'): any => ({ from, to, mode, direction: 'outbound' })

  it('η επιστροφή είναι η διαδρομή ανάποδα', () => {
    expect(buildReturnLegs([leg('Θεσσαλονίκη', 'Πάτρα')])).toEqual([
      { from: 'Πάτρα', to: 'Θεσσαλονίκη', mode: 'Καύσιμα', direction: 'return' },
    ])
  })

  it('με ενδιάμεση στάση γυρίζει και τα δύο σκέλη, με τη σωστή σειρά', () => {
    const back = buildReturnLegs([leg('Αθήνα', 'Λάρισα'), leg('Λάρισα', 'Θεσσαλονίκη', 'Εισιτήριο τρένου')])
    expect(back.map(l => `${l.from}→${l.to}`)).toEqual(['Θεσσαλονίκη→Λάρισα', 'Λάρισα→Αθήνα'])
    expect(back[0].mode).toBe('Εισιτήριο τρένου')
  })

  it('αγνοεί τα μισοσυμπληρωμένα σκέλη', () => {
    expect(buildReturnLegs([leg('Αθήνα', 'Πάτρα'), leg('Πάτρα', '')])).toHaveLength(1)
  })

  it('το allLegs προσθέτει την επιστροφή μόνο όταν ζητηθεί', () => {
    const out = [leg('Αθήνα', 'Πάτρα')]
    expect(allLegs(out, true)).toHaveLength(2)
    expect(allLegs(out, false)).toHaveLength(1)
  })

  it('τα μέσα μετακίνησης είναι ίδια με τα παραστατικά «Ταξίδι»', () => {
    expect(TRAVEL_MODES).toContain('Αεροπορικό εισιτήριο')
    expect(TRAVEL_MODES).toContain('Καύσιμα')
    expect(TRAVEL_MODES).toEqual(RECEIPT_TYPES['Ταξίδι'].map(r => r.label))
  })

  it('το μισό σκέλος κόβεται στην υποβολή', () => {
    expect(validateClaim(claim({ travelLegs: [{ from: 'Αθήνα', to: '', mode: 'Καύσιμα' }] }) as any))
      .toMatch(/και τις δύο πόλεις/)
    expect(validateClaim(claim({ travelLegs: [{ from: 'Αθήνα', to: 'Πάτρα', mode: '' }] }) as any))
      .toMatch(/μέσο μετακίνησης/)
    expect(validateClaim(claim({ travelLegs: [{ from: '', to: '', mode: '' }] }) as any)).toBeNull()
  })
})

describe('εξοδολόγια — τι λείπει από τη διαδρομή', () => {
  const leg = (from: string, to: string, mode: string, direction: 'outbound' | 'return' = 'outbound') =>
    ({ from, to, mode, direction }) as any
  const line = (receiptType: string) => ({ receiptType })

  it('δύο αεροπορικά σκέλη με ένα εισιτήριο → λείπει ένα', () => {
    const missing = missingTravelLines(
      [leg('Αθήνα', 'Λονδίνο', 'Αεροπορικό εισιτήριο'), leg('Λονδίνο', 'Αθήνα', 'Αεροπορικό εισιτήριο', 'return')],
      [line('Αεροπορικό εισιτήριο')],
    )
    expect(missing).toHaveLength(1)
    expect(`${missing[0].from}→${missing[0].to}`).toBe('Λονδίνο→Αθήνα')
  })

  it('μικτή διαδρομή: αεροπλάνο πήγαινε, ΚΤΕΛ επιστροφή', () => {
    const legs = [
      leg('Αθήνα', 'Ιωάννινα', 'Αεροπορικό εισιτήριο'),
      leg('Ιωάννινα', 'Αθήνα', 'Εισιτήριο ΚΤΕΛ / λεωφορείου', 'return'),
    ]
    expect(missingTravelLines(legs, []).map(l => l.mode))
      .toEqual(['Αεροπορικό εισιτήριο', 'Εισιτήριο ΚΤΕΛ / λεωφορείου'])
    // με το αεροπορικό καταχωρημένο, μένει μόνο το ΚΤΕΛ
    expect(missingTravelLines(legs, [line('Αεροπορικό εισιτήριο')]).map(l => l.mode))
      .toEqual(['Εισιτήριο ΚΤΕΛ / λεωφορείου'])
  })

  it('λεωφορείο πήγαινε, μοιρασμένο αυτοκίνητο επιστροφή', () => {
    const legs = [
      leg('Θεσσαλονίκη', 'Αθήνα', 'Εισιτήριο ΚΤΕΛ / λεωφορείου'),
      leg('Αθήνα', 'Θεσσαλονίκη', 'Καύσιμα', 'return'),
    ]
    // Αν τα καύσιμα τα πλήρωσε άλλος, το μέλος απλώς αγνοεί την υπόδειξη
    expect(missingTravelLines(legs, [line('Εισιτήριο ΚΤΕΛ / λεωφορείου')]).map(l => l.mode)).toEqual(['Καύσιμα'])
    expect(missingTravelLines(legs, [line('Εισιτήριο ΚΤΕΛ / λεωφορείου'), line('Καύσιμα')])).toHaveLength(0)
  })

  it('ένα εισιτήριο μετ’ επιστροφής καλύπτει ένα σκέλος — το άλλο προτείνεται', () => {
    const legs = [leg('Αθήνα', 'Βερολίνο', 'Αεροπορικό εισιτήριο'), leg('Βερολίνο', 'Αθήνα', 'Αεροπορικό εισιτήριο', 'return')]
    expect(missingTravelLines(legs, [line('Αεροπορικό εισιτήριο'), line('Αεροπορικό εισιτήριο')])).toHaveLength(0)
  })

  it('αγνοεί μισοσυμπληρωμένα σκέλη και σκέλη χωρίς μέσο', () => {
    expect(missingTravelLines([leg('Αθήνα', '', 'Αεροπορικό εισιτήριο'), leg('Αθήνα', 'Πάτρα', '')], [])).toHaveLength(0)
  })
  it('μετ’ επιστροφής: ΜΙΑ γραμμή καλύπτει και τα δύο σκέλη του μέσου της', () => {
    const legs = [leg('Αθήνα', 'Θεσσαλονίκη', 'Αεροπορικό εισιτήριο'), leg('Θεσσαλονίκη', 'Αθήνα', 'Αεροπορικό εισιτήριο', 'return')]
    expect(missingTravelLines(legs, [{ receiptType: 'Αεροπορικό εισιτήριο', coversReturn: true }])).toHaveLength(0)
    // αλλά ΟΧΙ σκέλος άλλου μέσου
    const mixed = [leg('Αθήνα', 'Ιωάννινα', 'Αεροπορικό εισιτήριο'), leg('Ιωάννινα', 'Αθήνα', 'Εισιτήριο ΚΤΕΛ / λεωφορείου', 'return')]
    expect(missingTravelLines(mixed, [{ receiptType: 'Αεροπορικό εισιτήριο', coversReturn: true }]).map(l => l.mode))
      .toEqual(['Εισιτήριο ΚΤΕΛ / λεωφορείου'])
  })
})

describe('εξοδολόγια — πολλές κάρτες επιβίβασης', () => {
  it('δέχεται δύο αρχεία στη θέση 2 και το μετ’ επιστροφής', () => {
    const air = line({
      category: 'Ταξίδι', receiptType: 'Αεροπορικό εισιτήριο', amount: 145, coversReturn: true,
      files: [
        { slot: 1, name: 'payment.pdf', size: 1000 },
        { slot: 2, name: 'boarding-out.jpg', size: 500 },
        { slot: 2, name: 'boarding-back.jpg', size: 500 },
      ],
    })
    expect(validateClaim(claim({ lines: [air] }))).toBeNull()
  })

  it('αριθμεί τις κάρτες στο όνομα μόνο όταν είναι πάνω από μία', () => {
    const base = {
      memberName: 'ΜΠΑΡΑΤΑ ΑΡΓΥΡΩ', receiptType: 'Αεροπορικό εισιτήριο', date: '2026-12-22',
      amount: 145, claimNumber: 'ΕΞ-2026-020', slot: 2 as const,
      pair: receiptSpec('Ταξίδι', 'Αεροπορικό εισιτήριο')!.pair, ext: 'jpg',
    }
    expect(buildAttachmentName({ ...base, seq: 1, count: 2 })).toMatch(/_2of2-κάρτα επιβίβασης 1\.jpg$/)
    expect(buildAttachmentName({ ...base, seq: 2, count: 2 })).toMatch(/_2of2-κάρτα επιβίβασης 2\.jpg$/)
    expect(buildAttachmentName({ ...base, seq: 1, count: 1 })).toMatch(/_2of2-κάρτα επιβίβασης\.jpg$/)
  })
})

describe('eventFromSlug', () => {
  it('αναγνωρίζει το midterm-2026', () => {
    expect(eventFromSlug('midterm-2026')?.label).toBe(MIDTERM_2026.label)
  })
  it('αγνοεί πεζά/κεφαλαία και κενά', () => {
    expect(eventFromSlug('  Midterm-2026 ')?.label).toBe(MIDTERM_2026.label)
  })
  it('άγνωστο ή κενό δίνει null', () => {
    expect(eventFromSlug('κάτι-άλλο')).toBeNull()
    expect(eventFromSlug('')).toBeNull()
    expect(eventFromSlug(null)).toBeNull()
  })
  /* Κλειστός χάρτης: ένα κλειδί του prototype δεν πρέπει να περάσει ποτέ
     για συνάρτηση — το ίδιο φρένο με το OC_EMAIL_DESKS. */
  it('δεν επιστρέφει κλειδιά του prototype', () => {
    expect(eventFromSlug('toString')).toBeNull()
    expect(eventFromSlug('constructor')).toBeNull()
  })
})

describe('claimWindowOpen', () => {
  it('κλειστό πριν τη δράση', () => {
    expect(claimWindowOpen('midterm-2026', '2026-10-02')).toBe(false)
  })
  it('κλειστό ΚΑΤΑ τη διάρκεια', () => {
    expect(claimWindowOpen('midterm-2026', '2026-11-21')).toBe(false)
  })
  /* Η τελευταία μέρα μετράει ΜΕΣΑ: τα έξοδα της επιστροφής δεν έχουν γίνει */
  it('κλειστό την ΤΕΛΕΥΤΑΙΑ μέρα', () => {
    expect(claimWindowOpen('midterm-2026', MIDTERM_2026.end)).toBe(false)
  })
  it('ανοιχτό την επομένη', () => {
    expect(claimWindowOpen('midterm-2026', '2026-11-23')).toBe(true)
  })
  it('χωρίς αναγνωρισμένη δράση η φόρμα μένει ανοιχτή', () => {
    expect(claimWindowOpen(null, '2026-01-01')).toBe(true)
    expect(claimWindowOpen('άγνωστο', '2026-01-01')).toBe(true)
  })
})

/* Η σημείωση των 14 θέσεων: ΜΙΑ ιδιότητα, όχι όλες όσες βλέπουν το μπλοκ */
describe('banSeatNote', () => {
  it('αφορά τους υποτρόφους START που ΔΕΝ είναι μέλη', () => {
    expect(MIDTERM_2026.banCapacity).toBe('non-member-ban')
  })
  it('εμφανίζεται ΚΑΙ στη μετακίνηση ΚΑΙ στη διαμονή', () => {
    expect(banSeatNote('travel')).toMatch(/εξόδων μετακίνησης/)
    expect(banSeatNote('accommodation')).toMatch(/διαμονής/)
  })
  it('σε κανένα άλλο μπλοκ', () => {
    for (const k of ['transport', 'lunch', 'dinner', 'dietary', 'agenda', '']) {
      expect(banSeatNote(k)).toBeNull()
    }
  })
  /* Ο αριθμός ζει ΜΙΑ φορά: δύο χειρόγραφες προτάσεις θα απέκλιναν την πρώτη
     φορά που άλλαζε, σε ένα μόνο από τα δύο σημεία. */
  it('ο ίδιος αριθμός και στις δύο, από τη σταθερά', () => {
    for (const k of ['travel', 'accommodation']) {
      expect(banSeatNote(k)).toContain(String(MIDTERM_2026.banSeats))
    }
  })
  it('δεν υπόσχεται κάλυψη σε μέλη', () => {
    expect(banSeatNote('travel')).toMatch(/υποτρόφους START/)
  })
  it('λέει ΚΑΙ ότι θα ακολουθήσει email — αλλιώς το όριο μοιάζει με άρνηση', () => {
    expect(banSeatNote('accommodation')).toMatch(/email/)
  })
})

/* ΤΡΕΙΣ φάσεις, όχι δύο: το «κλειστό» σημαίνει δύο διαφορετικά πράγματα για
   τον άνθρωπο — «κράτα τον σύνδεσμο» και «μίλα με τη γραμματεία». */
describe('claimWindow', () => {
  it.each([
    ['πριν τη δράση', '2026-10-02', 'early'],
    ['κατά τη διάρκεια', '2026-11-21', 'early'],
    ['την τελευταία μέρα της δράσης', MIDTERM_2026.end, 'early'],
    ['την επομένη — ανοίγει', '2026-11-23', 'open'],
    ['μέσα στο παράθυρο', '2026-11-27', 'open'],
    ['την τελευταία μέρα του παραθύρου', MIDTERM_2026.claimsCloseOn, 'open'],
    ['την επομένη του κλεισίματος', '2026-12-01', 'late'],
    ['πολύ αργότερα', '2027-03-01', 'late'],
  ] as const)('%s → %s', (_l, day, expected) => {
    expect(claimWindow('midterm-2026', day)).toBe(expected)
  })

  it('χωρίς αναγνωρισμένη δράση η φόρμα είναι πάντα ανοιχτή', () => {
    expect(claimWindow(null, '2030-01-01')).toBe('open')
  })

  /* Το boolean μένει συμβατό με τις διαδρομές που δεν χρειάζονται τη φάση */
  it('το claimWindowOpen συμφωνεί με τη φάση', () => {
    for (const d of ['2026-10-02', '2026-11-23', '2026-12-01']) {
      expect(claimWindowOpen('midterm-2026', d)).toBe(claimWindow('midterm-2026', d) === 'open')
    }
  })

  it('το παράθυρο ανοίγει ΜΕΤΑ τη δράση και κλείνει μέσα στον ίδιο μήνα', () => {
    expect(MIDTERM_2026.claimsCloseOn > MIDTERM_2026.end).toBe(true)
    expect(MIDTERM_2026.claimsCloseOn.startsWith('2026-11')).toBe(true)
  })
})

describe('validateClaimDetail — θέση του σφάλματος', () => {
  it('κενή «Έναρξη» στη δεύτερη γραμμή: line 1, field date, λέξεις της οθόνης', () => {
    const p = validateClaimDetail(claim({ lines: [line(), line({ date: '' })] }) as any)
    expect(p).toMatchObject({ line: 1, field: 'date' })
    expect(p!.message).toMatch(/^ΕΞΟΔΟ 2: συμπλήρωσε την «Έναρξη»/)
  })
  it('σφάλμα εκτός γραμμών: χωρίς line/field', () => {
    const p = validateClaimDetail(claim({ eventType: 'Project' }) as any)
    expect(p!.line).toBeUndefined()
    expect(p!.field).toBeUndefined()
  })
  it('validateClaim = μόνο το μήνυμα', () => {
    expect(validateClaim(claim({ lines: [line(), line({ date: '' })] }) as any)).toBe(validateClaimDetail(claim({ lines: [line(), line({ date: '' })] }) as any)!.message)
  })
})

/**
 * ΤΙ ΚΑΤΑΤΕΘΗΚΕ. Το μηδέν είναι ΤΙΜΗ, όχι απουσία τιμής — ο παλιός έλεγχος
 * `> 0` το έριχνε στην εφεδρική και εμφάνιζε ΟΛΟΚΛΗΡΟ το εξοδολόγιο σαν να
 * πληρώθηκε. Το ίδιο λάθος ζούσε σε δύο αρχεία· τώρα ελέγχεται μία φορά.
 */
describe('εξοδολόγια — τι κατατέθηκε', () => {
  it('χωρίς PaidAmount απαντά το Payable — πληρώθηκε ολόκληρο', () => {
    expect(paidAmountOf({ Payable: 40 })).toBe(40)
    expect(paidAmountOf({ PaidAmount: null, Payable: 40 })).toBe(40)
    expect(paidAmountOf({ PaidAmount: '', Payable: 40 })).toBe(40)
  })

  it('ΜΗΔΕΝ σημαίνει μηδέν, όχι «ολόκληρο»', () => {
    expect(paidAmountOf({ PaidAmount: 0, Payable: 40 })).toBe(0)
    expect(paidAmountOf({ PaidAmount: '0', Payable: 40 })).toBe(0)
  })

  it('μερική και υπερπληρωμή περνούν αυτούσιες', () => {
    expect(paidAmountOf({ PaidAmount: 25, Payable: 40 })).toBe(25)
    expect(paidAmountOf({ PaidAmount: 68.8, Payable: 40 })).toBe(68.8)
  })

  it('σκουπίδια πέφτουν στο Payable αντί να γίνουν NaN στην οθόνη', () => {
    expect(paidAmountOf({ PaidAmount: 'όχι αριθμός', Payable: 40 })).toBe(40)
    expect(paidAmountOf({ PaidAmount: -5, Payable: 40 })).toBe(40)
    expect(paidAmountOf({})).toBe(0)
  })
})

import { monthLabel, monthNameAcc, shiftMonth, currentMonthAthens } from '@/lib/ocMonths'

/**
 * Ο μήνας ζούσε ως ιδιωτικό κομμάτι του OcMonthlyView· ο δεύτερος επιλογέας
 * (πληρωμένα εξοδολόγια) θα τον αντέγραφε. Δύο πτώσεις, ΕΝΑ αρχείο.
 */
describe('μήνας στο OC', () => {
  it('ονομαστική και αιτιατική — και οι δύο χρειάζονται στα ελληνικά', () => {
    expect(monthLabel('2026-11')).toBe('Νοέμβριος 2026')
    expect(monthNameAcc('2026-11')).toBe('Νοέμβριο')
    expect(monthLabel('2026-01')).toBe('Ιανουάριος 2026')
    expect(monthNameAcc('2026-05')).toBe('Μάιο')
  })

  it('η μετακίνηση περνά σωστά τα όρια του έτους', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-06', -6)).toBe('2025-12')
  })

  it('άκυρη είσοδος δεν γίνεται «NaN» στην οθόνη', () => {
    expect(monthLabel('σκουπίδια')).toBe('σκουπίδια')
    expect(monthNameAcc('2026-13')).toBe('')
    expect(shiftMonth('όχι μήνας', 1)).toBe('όχι μήνας')
  })

  it('ο τρέχων μήνας μετριέται σε ώρα Αθήνας, όχι του μηχανήματος', () => {
    // 31/12/2026 23:30 UTC = 01:30 της 1/1/2027 στην Αθήνα
    expect(currentMonthAthens(new Date('2026-12-31T23:30:00Z'))).toBe('2027-01')
  })
})

import { isExpenseClaimSupplier } from '@/lib/expenseClaims'
import { parseInvoiceFilename } from '@/lib/invoiceFilename'

/**
 * ΤΟ ΟΝΟΜΑ ΕΙΝΑΙ Η ΓΕΦΥΡΑ. Τα έξοδα του μήνα χτίζονται από τα ονόματα των
 * αρχείων του Drive, και το ταίριασμα με την τράπεζα έχει «κύριο κλειδί το
 * ΠΟΣΟ». Αν το όνομα κρατά το ΖΗΤΟΥΜΕΝΟ ενώ η τράπεζα χρέωσε άλλο, το
 * εξοδολόγιο δεν ταιριάζει ποτέ — ή κολλάει σε ΑΛΛΗ χρέωση ίδιου ποσού.
 */
describe('εξοδολόγιο → γραμμή του μήνα', () => {
  const base = { memberName: 'Νατάσα Χάντα-Μάρτιν', claimNumber: 'ΕΞ-2026-009', submittedDate: '2026-09-21' }

  it('χωρίς πληρωμή το όνομα γράφει το ζητούμενο, όπως πάντα', () => {
    expect(buildClaimPdfName({ ...base, total: 40, payable: 40 })).toContain('_40,00.pdf')
  })

  it('μερική πληρωμή → «ζητούμενο→πληρωθέν», και το ΠΛΗΡΩΘΕΝ είναι το ποσό', () => {
    const name = buildClaimPdfName({ ...base, total: 40, payable: 40, paidAmount: 20 })
    expect(name).toContain('_40,00→20,00.pdf')
    const p = parseInvoiceFilename(name)
    expect(p.amount).toBe(20)          // ← αυτό ψάχνει στις χρεώσεις της τράπεζας
    expect(p.grossAmount).toBe(40)
    expect(p.withholding).toBe(20)
  })

  it('υπερπληρωμή → το ποσό είναι το μεγαλύτερο, η διαφορά αρνητική', () => {
    const name = buildClaimPdfName({ ...base, total: 40, payable: 40, paidAmount: 68.8 })
    expect(name).toContain('_40,00→68,80.pdf')
    const p = parseInvoiceFilename(name)
    expect(p.amount).toBe(68.8)
    expect(p.withholding).toBe(-28.8)
  })

  it('μηδενική πληρωμή → 0,00 στη θέση του ποσού', () => {
    const name = buildClaimPdfName({ ...base, total: 40, payable: 40, paidAmount: 0 })
    expect(name).toContain('_40,00→0,00.pdf')
    expect(parseInvoiceFilename(name).amount).toBe(0)
  })

  it('ίδιο ποσό δεν γράφει ζεύγος — καμία αλλαγή χωρίς λόγο', () => {
    expect(buildClaimPdfName({ ...base, total: 40, payable: 40, paidAmount: 40 })).toContain('_40,00.pdf')
  })

  it('η πληρωμή κερδίζει τη θέση του ζεύγους από την προκαταβολή', () => {
    // Μία θέση, δύο υποψήφιοι: η τράπεζα χρέωσε 50, άρα 50 πρέπει να φτάσει
    const name = buildClaimPdfName({ ...base, total: 120, payable: 96, paidAmount: 50 })
    expect(name).toContain('_96,00→50,00.pdf')
    expect(parseInvoiceFilename(name).amount).toBe(50)
  })

  it('αναγνωρίζει τη γραμμή εξοδολογίου από τον προμηθευτή', () => {
    expect(isExpenseClaimSupplier('ΕΞΟΔΟΛΟΓΙΟ Στεργιανή Τσιαρβούλα')).toBe(true)
    expect(isExpenseClaimSupplier('Alpha bank')).toBe(false)
    expect(isExpenseClaimSupplier(null)).toBe(false)
    expect(isExpenseClaimSupplier('ΕΞΟΔΟΛΟΓΙΑ ΑΕ')).toBe(false)
  })
})
