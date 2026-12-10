import { campaignEmailHtml, FOOTER_STYLES, FOOTER_LANGS, asFooterLang } from '@/lib/campaignBlocks'
import { SEAT_LABELS, SEAT_LABELS_EN } from '@/lib/ocRoles'

/**
 * Η ΑΓΓΛΙΚΗ ΥΠΟΓΡΑΦΗ — ΤΕΣΣΕΡΑ ΠΡΑΓΜΑΤΑ ΑΛΛΑΖΟΥΝ, ΤΟ ΣΩΜΑ ΟΧΙ.
 *
 * Ζητήθηκε στις 10/12/2026 για τα γράμματα του OC προς το εξωτερικό. Ο
 * χαιρετισμός ήταν το ΜΟΝΟ που ονομάστηκε ρητά· τα άλλα τρία — ρόλος, όνομα,
 * γραμμή του δικτύου — βρέθηκαν διαβάζοντας την υπογραφή, και χωρίς αυτά το
 * γράμμα θα έβγαινε μισομεταφρασμένο: «With best regards, Γιώργος Στυλ,
 * Ταμίας». Σφάλμα που δεν το βλέπει ποτέ ο αποστολέας, μόνο ο παραλήπτης.
 *
 * Η ΜΑΖΙΚΗ ΑΠΟΣΤΟΛΗ ΔΕΝ ΤΟ ΕΧΕΙ: το newsletter έχει δικό του υποσέλιδο, με
 * τη γραμμή απεγγραφής — άλλος δρόμος, που αυτή η επιλογή δεν τον αγγίζει.
 */

const SIGNER = {
  name: 'Γιώργος Στυλ', role: 'Ταμίας',
  nameEn: 'Yoryos Styl', roleEn: 'Financer',
  email: 'finance@cultureforchange.net',
}

const render = (signer: any, footerStyle: any, footerLang: any) => campaignEmailHtml({
  subject: 'Δοκιμή', blocks: [{ type: 'text', html: '<p>σώμα</p>' }] as any,
  signer, footerStyle, footerLook: 'plain', footerLang,
}).html

describe('Η γλώσσα της υπογραφής', () => {
  it('στα αγγλικά αλλάζουν ΚΑΙ ΤΑ ΤΕΣΣΕΡΑ: χαιρετισμός, όνομα, ρόλος, δίκτυο', () => {
    const en = render(SIGNER, 'detailed', 'en')
    expect(en).toContain('With best regards,')
    expect(en).toContain('Yoryos Styl')
    expect(en).toContain('Financer')
    expect(en).toContain('Network of Cultural Professionals')
    // και ΚΑΝΕΝΑ ίχνος της ελληνικής εκδοχής
    expect(en).not.toContain('Φιλικά,')
    expect(en).not.toContain('Γιώργος Στυλ')
    expect(en).not.toContain('Ταμίας')
    expect(en).not.toContain('Δίκτυο Επαγγελματιών Πολιτισμού')
  })

  it('τα ελληνικά μένουν ΑΚΡΙΒΩΣ όπως ήταν — και είναι η προεπιλογή', () => {
    const asked = render(SIGNER, 'detailed', 'el')
    // Χωρίς καθόλου όρισμα: ό,τι έγραψε οποιοσδήποτε ως σήμερα
    const silent = campaignEmailHtml({
      subject: 'Δοκιμή', blocks: [{ type: 'text', html: '<p>σώμα</p>' }] as any,
      signer: SIGNER, footerStyle: 'detailed', footerLook: 'plain',
    }).html
    expect(asked).toBe(silent)
    expect(asked).toContain('Φιλικά,')
    expect(asked).toContain('Γιώργος Στυλ')
    expect(asked).toContain('Ταμίας')
    expect(asked).toContain('Δίκτυο Επαγγελματιών Πολιτισμού')
  })

  it('ΚΑΘΕ εμφάνιση υπογραφής δέχεται τη γλώσσα, όχι μόνο η προεπιλεγμένη', () => {
    for (const st of FOOTER_STYLES) {
      const en = render(SIGNER, st.id, 'en')
      // Το «Ως δίκτυο» υπογράφει χωρίς πρόσωπο: δεν έχει ΚΑΘΟΛΟΥ χαιρετισμό
      if (st.id === 'organisation') {
        expect(en).not.toContain('Φιλικά,')
        expect(en).not.toContain('With best regards,')
        expect(en).toContain('Network of Cultural Professionals')
      } else {
        expect(en).toContain('With best regards,')
        expect(en).toContain('Financer')
      }
      expect(en).not.toContain('Ταμίας')
    }
  })

  it('παλιό προσχέδιο χωρίς αγγλικά στοιχεία: πέφτει στα ελληνικά, ΔΕΝ μένει ανώνυμο', () => {
    const old = { name: 'Γιώργος Στυλ', role: 'Ταμίας', email: 'finance@cultureforchange.net' }
    const en = render(old, 'signature', 'en')
    expect(en).toContain('With best regards,')
    // Μισομεταφρασμένο είναι αποδεκτό· υπογραφή χωρίς όνομα ΔΕΝ είναι
    expect(en).toContain('Γιώργος Στυλ')
    expect(en).toContain('Ταμίας')
  })

  it('κενό EngName μετράει σαν να λείπει — ποτέ ανώνυμη υπογραφή', () => {
    const blank = { ...SIGNER, nameEn: '', roleEn: '' }
    const en = render(blank, 'signature', 'en')
    expect(en).toContain('Γιώργος Στυλ')
    expect(en).toContain('Ταμίας')
  })

  it('η ρήτρα εμπιστευτικότητας είναι αγγλική και στις δύο γλώσσες', () => {
    for (const lang of FOOTER_LANGS) {
      expect(render(SIGNER, 'signature', lang.id))
        .toContain('This email may contain confidential information')
    }
  })

  it('ό,τι έρθει από το δίκτυο ή από παλιό πεδίο γίνεται έγκυρη γλώσσα', () => {
    expect(asFooterLang('en')).toBe('en')
    expect(asFooterLang('el')).toBe('el')
    for (const junk of [null, undefined, '', 'EN', 'fr', 0, {}, []]) {
      expect(asFooterLang(junk)).toBe('el')
    }
  })

  it('κάθε έδρα έχει αγγλικό τίτλο — καμία δεν βγαίνει κενή σε αγγλικό γράμμα', () => {
    for (const seat of Object.keys(SEAT_LABELS) as Array<keyof typeof SEAT_LABELS>) {
      expect(SEAT_LABELS_EN[seat]).toBeTruthy()
    }
    expect(SEAT_LABELS_EN.financer).toBe('Financer')
    expect(SEAT_LABELS_EN.coordinator).toBe('Coordination')
    expect(SEAT_LABELS_EN.community).toBe('Community')
    expect(SEAT_LABELS_EN.comms).toBe('Communication')
    // Όσες γράφονται ΗΔΗ λατινικά μένουν απαράλλαχτες: ίδιος άνθρωπος, ίδιος τίτλος
    for (const seat of ['admin', 'it', 'outreach', 'media'] as const) {
      expect(SEAT_LABELS_EN[seat]).toBe(SEAT_LABELS[seat])
    }
  })
})
