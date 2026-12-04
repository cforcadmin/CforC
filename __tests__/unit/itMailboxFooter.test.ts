import { campaignEmailHtml, FOOTER_STYLES, FOOTER_LOOKS } from '@/lib/campaignBlocks'

/**
 * ΔΥΟ ΔΙΑΦΟΡΕΤΙΚΟΙ ΚΑΝΟΝΕΣ, ΠΟΥ ΕΠΙ ΜΗΝΕΣ ΕΜΟΙΑΖΑΝ ΕΝΑΣ.
 *
 * ΤΟ ΤΗΛΕΦΩΝΟ είναι ιδιότητα της ΘΥΡΙΔΑΣ it@: στοιχείο επικοινωνίας που δεν
 * έχουν οι άλλοι ρόλοι. Μένει όπως ήταν.
 *
 * Η ΡΗΤΡΑ είναι ιδιότητα του ΟΡΓΑΝΙΣΜΟΥ, όχι μιας θυρίδας. Ως τις 4/12/2026
 * τυπωνόταν μόνο όταν υπέγραφε το it@ — κι επειδή το it@ ήταν ακριβώς η
 * θυρίδα από την οποία γίνονταν οι δοκιμές, το κενό δεν φάνηκε ποτέ: κάθε
 * γράμμα Συντονισμού, Ταμείου και Γραμματείας έφευγε χωρίς ρήτρα. Τώρα
 * μπαίνει σε ΚΑΘΕ υπογραφή, ΚΑΘΕ εμφάνιση και ΚΑΘΕ ρόλο.
 */
const render = (email: string, footerStyle: any, footerLook: any) => campaignEmailHtml({
  subject: 'Δοκιμή', blocks: [{ type: 'text', html: '<p>σώμα</p>' }] as any,
  signer: { name: 'Γιώργος Στυλ', role: 'IT', email },
  footerStyle, footerLook,
}).html

const CLAUSE = 'This email may contain confidential information'
const LINK = '/email-confidentiality-disclaimer'

describe('Το υποσέλιδο της θυρίδας it@', () => {
  it('το τηλέφωνο μπαίνει σε ΚΑΘΕ υπογραφή — και πατιέται', () => {
    for (const st of FOOTER_STYLES) {
      const html = render('it@cultureforchange.net', st.id, 'cream')
      expect(html).toContain('tel:+306906601429')
      expect(html).toContain('+30 690 660 1429')
      expect(html).toContain('WhatsApp, Viber')
    }
  })

  it('καμία άλλη θυρίδα δεν δίνει τηλέφωνο', () => {
    for (const box of ['hello@cultureforchange.net', 'communication@cultureforchange.net']) {
      expect(render(box, 'signature', 'cream')).not.toContain('tel:+30')
    }
  })

  it('η ρήτρα φαίνεται σε ΚΑΘΕ συνδυασμό υπογραφής και εμφάνισης', () => {
    for (const s of FOOTER_STYLES) {
      for (const l of FOOTER_LOOKS) {
        const html = render('it@cultureforchange.net', s.id, l.id)
        expect(html).toContain(CLAUSE)
        expect(html).toContain(LINK)
      }
    }
  })

  it('η ρήτρα μπαίνει σε ΟΛΕΣ τις θυρίδες, όχι μόνο στο it@', () => {
    for (const box of ['hello@cultureforchange.net', 'finance@cultureforchange.net',
      'communication@cultureforchange.net', 'community@cultureforchange.net',
      'coordination@cultureforchange.net']) {
      for (const l of FOOTER_LOOKS) {
        const html = render(box, 'signature', l.id)
        expect(html).toContain(CLAUSE)
        expect(html).toContain(LINK)
      }
    }
  })

  /** Μία φορά ανά γράμμα: δύο ρήτρες είναι το αποτύπωμα διπλού σημείου εισόδου */
  it('μπαίνει ΜΙΑ φορά, όχι δύο', () => {
    for (const box of ['it@cultureforchange.net', 'hello@cultureforchange.net']) {
      for (const l of FOOTER_LOOKS) {
        const html = render(box, 'signature', l.id)
        expect(html.split(CLAUSE).length - 1).toBe(1)
      }
    }
  })

  it('ο σύνδεσμος δεν δείχνει ΠΟΤΕ σε μηχάνημα ανάπτυξης', () => {
    const html = render('it@cultureforchange.net', 'detailed', 'darkFull')
    expect(html).toMatch(/https:\/\/[^"]*\/email-confidentiality-disclaimer/)
    expect(html).not.toMatch(/localhost|127\.0\.0\.1/)
  })
})
