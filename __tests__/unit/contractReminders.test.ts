import {
  buildBuckets, findUrgent, daysUntil, isDigestDay, weekAnchor, totalCount,
  PAYMENT_LEAD_DAYS,
  type ReminderContract,
} from '@/lib/contractReminders'

const TODAY = '2026-09-01' // Τρίτη
const c = (over: Partial<ReminderContract>): ReminderContract => ({
  documentId: over.documentId || 'x1', Name: 'Δοκιμή', ...over,
} as ReminderContract)

describe('υπενθυμίσεις συμβάσεων', () => {
  it('μετρά σωστά τις ημέρες προς τα εμπρός και πίσω', () => {
    expect(daysUntil('2026-09-08', TODAY)).toBe(7)
    expect(daysUntil('2026-08-25', TODAY)).toBe(-7)
    expect(daysUntil(null, TODAY)).toBeNull()
  })

  it('λήξη: μπαίνει μέσα στις 45 ημέρες, όχι νωρίτερα', () => {
    const b = buildBuckets([
      c({ documentId: 'a', EndDate: '2026-09-20', ContractStatus: 'ΕΝΕΡΓΗ' }),
      c({ documentId: 'b', EndDate: '2027-03-31', ContractStatus: 'ΕΝΕΡΓΗ' }),
    ], TODAY)
    expect(b.expiring.map(i => i.documentId)).toEqual(['a'])
  })

  it('η ημερομηνία αποφασίζει την καθυστέρηση, όχι το πληκτρολογημένο πεδίο', () => {
    const b = buildBuckets([
      c({ documentId: 'late', NextPaymentDate: '2026-08-30', NextPaymentStatus: 'ΜΕΛΛΟΝΤΙΚΗ', PaymentStatus: 'Εκκρεμεί Τιμολόγιο' }),
    ], TODAY)
    expect(b.overdue).toHaveLength(1)
    // …και η διαφωνία καταγράφεται ως ασυμφωνία
    expect(b.inconsistencies.some(i => i.note?.includes('ΜΕΛΛΟΝΤΙΚΗ'))).toBe(true)
  })

  it('πληρωμένη σύμβαση δεν μπαίνει σε καθυστερήσεις', () => {
    const b = buildBuckets([c({ NextPaymentDate: '2026-08-01', PaymentStatus: 'Πληρώθηκε' })], TODAY)
    expect(b.overdue).toHaveLength(0)
  })

  it('επόμενη δόση μέσα σε 7 ημέρες → προειδοποίηση, μαζί με το εκκρεμές τιμολόγιο', () => {
    const b = buildBuckets([c({ NextPaymentDate: '2026-09-05', PaymentStatus: 'Εκκρεμεί Τιμολόγιο' })], TODAY)
    expect(b.paymentSoon).toHaveLength(1)
    expect(b.invoicePending).toHaveLength(1)
  })

  it('«Έτοιμο για eBanking» εμφανίζεται ώστε να μη μείνει αστάλτο', () => {
    const b = buildBuckets([c({ PaymentStatus: 'Έτοιμο για eBanking', NextPaymentDate: '2026-08-20' })], TODAY)
    expect(b.readyToPay).toHaveLength(1)
  })

  it('ληγμένη σύμβαση με ανοιχτή πληρωμή', () => {
    const b = buildBuckets([c({ ContractStatus: 'ΛΗΞΗ', EndDate: '2026-08-30', PaymentStatus: 'Εκκρεμεί Τιμολόγιο' })], TODAY)
    expect(b.endedOpen).toHaveLength(1)
  })

  it('σίγαση και αρχειοθέτηση βγάζουν τη σύμβαση από όλα', () => {
    const base = { NextPaymentDate: '2026-08-01', PaymentStatus: 'Εκκρεμεί Τιμολόγιο' }
    expect(totalCount(buildBuckets([c({ ...base, NoReminders: true })], TODAY))).toBe(0)
    expect(totalCount(buildBuckets([c({ ...base, Archived: true })], TODAY))).toBe(0)
  })

  it('ασυμφωνία: έληξε αλλά δηλώνεται ΕΝΕΡΓΗ', () => {
    const b = buildBuckets([c({ EndDate: '2026-08-01', ContractStatus: 'ΕΝΕΡΓΗ' })], TODAY)
    expect(b.inconsistencies.some(i => i.note?.includes('έληξε'))).toBe(true)
  })

  it('ασυμφωνία: ενεργή χωρίς ημερομηνία επόμενης πληρωμής', () => {
    const b = buildBuckets([c({ ContractStatus: 'ΕΝΕΡΓΗ' })], TODAY)
    expect(b.inconsistencies.some(i => i.note?.includes('χωρίς ημερομηνία'))).toBe(true)
  })

  it('άμεση ειδοποίηση λήξης μία φορά ανά λήξη', () => {
    const near = c({ documentId: 'n', EndDate: '2026-09-05', ContractStatus: 'ΕΝΕΡΓΗ' })
    const first = findUrgent([near], TODAY)
    expect(first).toHaveLength(1)
    expect(first[0].kind).toBe('expiry')
    // αφού καταγραφεί, δεν ξαναστέλνεται
    const logged = { ...near, ReminderLog: { [first[0].logKey]: '2026-09-01T06:00:00Z' } }
    expect(findUrgent([logged], TODAY)).toHaveLength(0)
  })

  it('άμεση ειδοποίηση για αστάλτη πληρωμή, με εβδομαδιαίο κλειδί όταν λείπει ημερομηνία', () => {
    const r = c({ documentId: 'r', PaymentStatus: 'Έτοιμο για eBanking' })
    const u = findUrgent([r], TODAY)
    expect(u).toHaveLength(1)
    expect(u[0].logKey).toBe(`ready:${weekAnchor(TODAY)}`)
  })

  it('η σύνοψη φεύγει μόνο στις 15 του μήνα', () => {
    expect(isDigestDay('2026-08-15')).toBe(true)   // 15η
    expect(isDigestDay('2026-09-15')).toBe(true)   // 15η, άλλος μήνας
    expect(isDigestDay('2026-08-14')).toBe(false)  // παραμονή
    expect(isDigestDay('2026-08-16')).toBe(false)  // επομένη
    expect(isDigestDay('2026-08-31')).toBe(false)  // Δευτέρα, αλλά όχι 15

    /* Η 15η υπάρχει σε ΚΑΘΕ μήνα — και στον Φεβρουάριο, και στον δίσεκτο.
       Με 29η ή 31η θα χρειαζόταν εφεδρική λύση· με τη 15η όχι. */
    for (const m of ['01','02','03','04','05','06','07','08','09','10','11','12']) {
      expect(isDigestDay(`2026-${m}-15`)).toBe(true)
    }
    expect(isDigestDay('2028-02-15')).toBe(true)   // δίσεκτο έτος
  })

  it('ΤΟ ΠΑΡΑΘΥΡΟ ΠΛΗΡΩΜΩΝ ΚΑΛΥΠΤΕΙ ΟΛΟ ΤΟ ΚΕΝΟ ΩΣ ΤΗΝ ΕΠΟΜΕΝΗ ΣΥΝΟΨΗ', () => {
    /* Ο ΛΟΓΟΣ ΠΟΥ ΥΠΑΡΧΕΙ ΑΥΤΟ ΤΟ ΤΕΣΤ.
       Η σύνοψη ήταν εβδομαδιαία με παράθυρο 7 ημερών — ταίριαζαν. Όταν
       έγινε μηνιαία (7/12/2026), το παράθυρο έπρεπε να μεγαλώσει μαζί της:
       αλλιώς μια πληρωμή της 25ης δεν φαίνεται ΠΟΥΘΕΝΑ μέχρι να γίνει
       ληξιπρόθεσμη, γιατί η καθημερινή ειδοποίηση πιάνει λήξεις συμβάσεων
       και εγκεκριμένες-αστάλτες, ΟΧΙ επερχόμενες πληρωμές.

       Αν κάποιος ξαναμικρύνει το παράθυρο χωρίς να αλλάξει τη συχνότητα,
       το τυφλό σημείο επιστρέφει αθόρυβα. Εδώ σκάει. */
    expect(PAYMENT_LEAD_DAYS).toBeGreaterThanOrEqual(31)
  })

  it('πληρωμή τρεις εβδομάδες μπροστά μπαίνει στη σύνοψη', () => {
    /* Η συγκεκριμένη περίπτωση που έσπαγε: σύνοψη 15/1, πληρωμή 5/2.
       21 ημέρες μπροστά — έξω από το παλιό παράθυρο των 7, μέσα στο νέο. */
    const b = buildBuckets([
      c({ documentId: 'σε-21-ημέρες', NextPaymentDate: '2027-02-05', NextPaymentStatus: 'ΜΕΛΛΟΝΤΙΚΗ' }),
      c({ documentId: 'σε-60-ημέρες', NextPaymentDate: '2027-03-16', NextPaymentStatus: 'ΜΕΛΛΟΝΤΙΚΗ' }),
    ], '2027-01-15')
    expect(b.paymentSoon.map(i => i.documentId)).toEqual(['σε-21-ημέρες'])
    expect(b.overdue).toHaveLength(0)
  })
})
