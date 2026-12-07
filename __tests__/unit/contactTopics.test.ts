import { contactTopic, sanitizeSubject, CONTACT_TOPICS } from '@/lib/contactTopics'

/**
 * Το θέμα της φόρμας επικοινωνίας γίνεται ΚΕΦΑΛΙΔΑ email.
 *
 * Μια κεφαλίδα `Subject:` που περιέχει αλλαγή γραμμής επιτρέπει να κολληθούν
 * από κάτω ΑΛΛΕΣ κεφαλίδες — Bcc προς άγνωστο παραλήπτη, Reply-To σε ξένη
 * διεύθυνση. Το πεδίο το γεμίζει χρήστης, άρα αυτός ο έλεγχος δεν είναι
 * καλλωπισμός: είναι η άμυνα.
 */
describe('sanitizeSubject', () => {
  it('κρατά ένα κανονικό θέμα ως έχει', () => {
    expect(sanitizeSubject('Πρόταση για νέο δίκτυο')).toBe('Πρόταση για νέο δίκτυο')
  })

  it('ΔΙΩΧΝΕΙ την αλλαγή γραμμής — εκεί κρύβεται η ένεση κεφαλίδας', () => {
    expect(sanitizeSubject('Καλημέρα\nBcc: kakos@example.com'))
      .toBe('Καλημέρα Bcc: kakos@example.com')
    expect(sanitizeSubject('Καλημέρα\r\nReply-To: kakos@example.com'))
      .toBe('Καλημέρα Reply-To: kakos@example.com')
  })

  it('διώχνει και τους διαχωριστές γραμμής U+2028 / U+2029', () => {
    const sep = String.fromCharCode(0x2028) + String.fromCharCode(0x2029)
    const out = sanitizeSubject('Α' + sep + 'Β')
    expect(out).toBe('Α Β')
    expect(out).not.toContain(String.fromCharCode(0x2028))
    expect(out).not.toContain(String.fromCharCode(0x2029))
  })

  it('μαζεύει τα πολλαπλά κενά και κόβει τα άκρα', () => {
    expect(sanitizeSubject('  Θέμα    με   κενά  ')).toBe('Θέμα με κενά')
  })

  it('κόβει στους 200 χαρακτήρες', () => {
    expect(sanitizeSubject('α'.repeat(500))).toHaveLength(200)
  })

  it('το κενό και το απόν δίνουν κενή συμβολοσειρά, όχι «undefined»', () => {
    expect(sanitizeSubject(null)).toBe('')
    expect(sanitizeSubject(undefined)).toBe('')
    expect(sanitizeSubject('   ')).toBe('')
  })
})

describe('contactTopic', () => {
  it('βρίσκει την αφορμή της πρότασης δικτύου', () => {
    const t = contactTopic('network-suggestion')
    expect(t?.subject).toBe('Πρόταση για προσθήκη δικτύου στους πιθανούς εξωτερικούς συνεργάτες')
    expect(t?.to).toBe('it@cultureforchange.net')
  })

  it('άγνωστο ή κενό κλειδί δεν προσυμπληρώνει τίποτα', () => {
    expect(contactTopic('ό,τι να ναι')).toBeNull()
    expect(contactTopic(null)).toBeNull()
    expect(contactTopic('')).toBeNull()
  })

  it('κάθε αφορμή έχει θέμα που επιβιώνει του καθαρισμού', () => {
    /* Αν μια αφορμή έμπαινε με αλλαγή γραμμής μέσα, ο καθαριστής θα την
       άλλαζε σιωπηλά και το θέμα θα έφτανε διαφορετικό απ' ό,τι γράφτηκε. */
    for (const [key, topic] of Object.entries(CONTACT_TOPICS)) {
      expect(sanitizeSubject(topic.subject)).toBe(topic.subject)
      expect(key).toMatch(/^[a-z0-9-]+$/)
    }
  })
})
