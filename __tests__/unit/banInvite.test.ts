import { shouldShowBanInvite, banDismissKey } from '@/components/profile/BanInviteModal'

/**
 * Πότε εμφανίζεται η πρόσκληση για το Bosch Alumni Network.
 *
 * Η απόφαση έχει ΤΕΣΣΕΡΙΣ ανεξάρτητες εισόδους (μέλος ήδη / πατημένο τικ /
 * ενότητα / διακόπτης δοκιμής), άρα το πεδίο σφαλμάτων δεν είναι «ναι-όχι»
 * αλλά οι συνδυασμοί τους — ιδίως εκείνοι όπου ο διακόπτης δοκιμής ΔΕΝ
 * επιτρέπεται να υπερισχύσει.
 */
describe('shouldShowBanInvite', () => {
  it('εμφανίζεται στην κανονική περίπτωση', () => {
    expect(shouldShowBanInvite({ ban: 'Όχι', dismissed: false })).toBe(true)
  })

  it('εμφανίζεται όταν το πεδίο είναι κενό — «δεν ρωτήθηκε ποτέ» δεν είναι «όχι»', () => {
    expect(shouldShowBanInvite({ ban: null, dismissed: false })).toBe(true)
    expect(shouldShowBanInvite({ ban: undefined, dismissed: false })).toBe(true)
  })

  it('ΔΕΝ εμφανίζεται σε μέλος που είναι ήδη στο BAN', () => {
    expect(shouldShowBanInvite({ ban: 'Ναι', dismissed: false })).toBe(false)
  })

  it('ΔΕΝ εμφανίζεται όταν έχει πατηθεί «να μην ξαναεμφανιστεί»', () => {
    expect(shouldShowBanInvite({ ban: 'Όχι', dismissed: true })).toBe(false)
  })

  it('ΔΕΝ εμφανίζεται πάνω από άλλη ενότητα (σύνδεσμος email)', () => {
    expect(shouldShowBanInvite({ ban: 'Όχι', dismissed: false, section: 'library' })).toBe(false)
  })

  it('εμφανίζεται όταν η ενότητα είναι ρητά το profile ή κενή', () => {
    expect(shouldShowBanInvite({ ban: 'Όχι', dismissed: false, section: 'profile' })).toBe(true)
    expect(shouldShowBanInvite({ ban: 'Όχι', dismissed: false, section: '' })).toBe(true)
    expect(shouldShowBanInvite({ ban: 'Όχι', dismissed: false, section: null })).toBe(true)
  })

  describe('ο διακόπτης δοκιμής ?banInvite=1', () => {
    it('παρακάμπτει το «είμαι ήδη μέλος BAN»', () => {
      expect(shouldShowBanInvite({ ban: 'Ναι', dismissed: false, preview: true })).toBe(true)
    })

    it('παρακάμπτει το πατημένο τικ', () => {
      expect(shouldShowBanInvite({ ban: 'Όχι', dismissed: true, preview: true })).toBe(true)
    })

    it('ΔΕΝ παρακάμπτει το φράγμα της ενότητας', () => {
      /* Ένα pop-up πάνω από τον έλεγχο τεκμηρίου είναι λάθος ακόμη και σε
         δοκιμή — ο διακόπτης σβήνει τη σίγαση, όχι την ευπρέπεια. */
      expect(shouldShowBanInvite({ ban: 'Ναι', dismissed: true, section: 'library', preview: true })).toBe(false)
    })
  })
})

describe('banDismissKey', () => {
  it('είναι ανά μέλος, ώστε δύο λογαριασμοί στον ίδιο browser να μη μπερδεύονται', () => {
    expect(banDismissKey(42)).not.toBe(banDismissKey(43))
    expect(banDismissKey(42)).toContain('42')
  })
})
