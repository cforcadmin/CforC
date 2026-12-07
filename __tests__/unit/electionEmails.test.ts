/**
 * @jest-environment node
 */
import { nudgeArrivedEmail, nudgeLink } from '@/lib/electionEmails'

/**
 * ΤΟ ΓΡΑΜΜΑ ΠΟΥ ΜΕΤΑΦΕΡΕΙ ΚΕΙΜΕΝΟ ΤΡΙΤΟΥ — ΤΟ ΜΟΝΟ ΣΗΜΕΙΟ ΟΠΟΥ ΚΕΙΜΕΝΟ
 * ΓΡΑΜΜΕΝΟ ΑΠΟ ΜΕΛΟΣ ΜΠΑΙΝΕΙ ΣΕ HTML ΠΟΥ ΔΙΑΒΑΖΕΙ ΑΛΛΟΣ ΑΝΘΡΩΠΟΣ.
 */
const letter = (over: Partial<Parameters<typeof nudgeArrivedEmail>[0]> = {}) =>
  nudgeArrivedEmail({
    memberName: 'Μαρία Παπαδοπούλου',
    message: 'Σε βλέπω στο ΔΣ — έχεις τον τρόπο να βάζεις τάξη.',
    nudgeId: 'abc123',
    today: new Date(2026, 11, 7),
    ...over,
  })

describe('το γράμμα «κάποιος σε σκέφτηκε»', () => {
  it('ΔΕΝ ΛΕΕΙ ΠΟΤΕ ΠΟΙΟΣ ΕΓΡΑΨΕ — ούτε υπαινιγμό', () => {
    const { html } = letter()
    expect(html).toContain('δεν το ξέρουμε ούτε εμείς')
    expect(html).not.toMatch(/από τ[οη]ν? [Α-ΩΆΈΉΊΌΎΏ]/)
  })

  it('ΞΕΦΕΥΓΕΙ ΤΟ HTML ΤΟΥ ΜΕΛΟΥΣ — το μήνυμα δεν είναι κώδικας', () => {
    const { html } = letter({ message: '<script>alert(1)</script> & «εισαγωγικά»' })
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('οι αλλαγές γραμμής γίνονται <br>, δεν χάνονται', () => {
    expect(letter({ message: 'πρώτη\nδεύτερη' }).html).toContain('πρώτη<br>δεύτερη')
  })

  it('ΚΑΜΙΑ ΛΕΞΗ «ΨΗΦΟΣ» — η εκλογή γίνεται στη ΓΣ', () => {
    const { html, subject } = letter()
    expect(html).not.toMatch(/ψήφ|ψηφοφορ|ψηφίζ/)
    expect(subject).not.toMatch(/ψήφ|ψηφοφορ|ψηφίζ/)
  })

  it('ΛΕΕΙ ΤΗΝ ΑΛΗΘΕΙΑ ΓΙΑ ΤΗΝ ΑΠΑΝΤΗΣΗ: ο αποστολέας θα καταλάβει', () => {
    /* Χωρίς αυτή τη γραμμή, το μέλος απαντά νομίζοντας ότι είναι κρυμμένο. */
    expect(letter().html).toContain('θα καταλάβει ότι η απάντηση είναι δική σου')
  })

  it('ο σύνδεσμος είναι https και πάει ΣΤΟ μήνυμα — ποτέ localhost', () => {
    const link = nudgeLink('abc123')
    expect(link.startsWith('https://')).toBe(true)
    expect(link).not.toContain('localhost')
    expect(link).toContain('/profile?section=elections#m-abc123')
    expect(letter().html).toContain(link)
  })

  it('χαιρετά με το μικρό όνομα', () => {
    expect(letter().html).toContain('Αγαπητή/αγαπητέ Μαρία')
  })

  it('Η ΠΡΟΘΕΣΜΙΑ ΜΠΑΙΝΕΙ ΜΟΝΟ ΟΣΟ ΕΙΝΑΙ ΑΝΟΙΧΤΗ', () => {
    expect(letter({ today: new Date(2027, 1, 1) }).html).toContain('7 Φεβρουαρίου 2027')
    /* Μετά την προθεσμία, το «πρόλαβε» στέλνει κόσμο σε πόρτα που έκλεισε. */
    expect(letter({ today: new Date(2027, 1, 9) }).html).not.toContain('η προθεσμία για υποψηφιότητες')
  })
})
