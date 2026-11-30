import {
  expenseClaimSubmittedEmailHtml, expenseClaimReceivedEmailHtml, expenseClaimPaidEmailHtml,
} from '@/lib/ocEmails'

const base = {
  claimNumber: 'ΕΞ-2026-002',
  memberName: 'Έφη Πρόικου',
  eventLabel: 'Συνάντηση — ΔΣ',
  eventDates: '20/09/2026 – 20/09/2026',
  route: 'Αθήνα → Θεσσαλονίκη',
  payable: '39,78 €',
  total: '39,78 €',
  advance: null,
  accountHolder: 'Έφη Πρόικου',
  bankName: 'ALPHA BANK',
  iban: 'GR7101401420142002320005140',
  lines: [{ date: '06/04/2026', type: 'Σούπερ μάρκετ', amount: '3,70 €' }],
}

describe('Εξοδολόγιο — τα δύο γράμματα της υποβολής', () => {
  const internal = expenseClaimSubmittedEmailHtml({ ...base, ocUrl: 'https://x/oc?section=finances' })
  const mine = expenseClaimReceivedEmailHtml(base)

  it('το εσωτερικό μιλά για τον Ταμία και έχει κουμπί προς τα Οικονομικά', () => {
    expect(internal.html).toContain('υπέβαλε εξοδολόγιο')
    expect(internal.html).toContain('Άνοιγμα στα Οικονομικά')
  })

  it('το γράμμα του μέλους ΔΕΝ δίνει εσωτερικές οδηγίες', () => {
    // Αυτό ακριβώς διάβαζε το μέλος όσο έμπαινε σε cc στο εσωτερικό γράμμα
    expect(mine.html).not.toContain('σημείωσέ το στα Οικονομικά')
    expect(mine.html).not.toContain('σημείωσέ την κατάθεση')
    expect(mine.html).not.toContain('Άνοιγμα στα Οικονομικά')
    expect(mine.html).not.toContain('/oc')
  })

  it('ούτε το εσωτερικό ζητά πια από τον παραλήπτη να σημειώσει την κατάθεση', () => {
    // Έφευγε με κοινοποίηση στο μέλος· η οδηγία ζει στο email υπενθύμισης
    expect(internal.html).not.toContain('σημείωσέ το στα Οικονομικά')
  })

  it('το γράμμα του μέλους δείχνει ΟΣΑ υπέβαλε — ώστε να πιάσει λάθος', () => {
    expect(mine.html).toContain('ΕΞ-2026-002')
    expect(mine.html).toContain('Σούπερ μάρκετ')
    expect(mine.html).toContain('39,78 €')
    expect(mine.html).toContain('GR7101401420142002320005140')
    expect(mine.html).toContain('ALPHA BANK')
  })

  it('τα δύο γράμματα έχουν ΔΙΑΦΟΡΕΤΙΚΟ θέμα — αλλιώς νήμα με τον εαυτό του', () => {
    expect(mine.subject).not.toBe(internal.subject)
    expect(mine.subject).toContain('ΕΞ-2026-002')
  })

  it('η προκαταβολή εμφανίζεται μόνο όταν υπάρχει', () => {
    expect(expenseClaimReceivedEmailHtml(base).html).not.toContain('προκαταβολή')
    expect(expenseClaimReceivedEmailHtml({ ...base, advance: '10,00 €' }).html).toContain('προκαταβολή')
  })

  it('τα στοιχεία του μέλους περνούν από escaping', () => {
    const html = expenseClaimReceivedEmailHtml({ ...base, memberName: '<script>x</script>' }).html
    expect(html).not.toContain('<script>x</script>')
    expect(html).toContain('&lt;script&gt;')
  })
})

describe('Εξοδολόγιο — το γράμμα «πληρώθηκε» λέει ΤΙ κατατέθηκε', () => {
  const paid = {
    firstName: 'Έφη', claimNumber: 'ΕΞ-2026-002', payable: '120,00 €',
    accountHolder: 'Έφη Πρόικου', bankName: 'ALPHA BANK', ibanTail: '5140',
    financerName: 'Γιώργος Στυλ',
  }

  it('ολική πληρωμή: ούτε λέξη για μικρότερο ποσό', () => {
    const { html } = expenseClaimPaidEmailHtml(paid)
    expect(html).toContain('120,00 €')
    expect(html).not.toContain('μικρότερο')
    expect(html).not.toContain('αντί για')
  })

  it('μερική πληρωμή: το ποσό που μπήκε, το ζητούμενο και ο λόγος — αυτούσιος', () => {
    const { html } = expenseClaimPaidEmailHtml({
      ...paid, claimed: '150,00 €', differenceNote: 'Δεν καλύπτεται το γεύμα της 2ης ημέρας.',
    })
    expect(html).toContain('120,00 €')
    expect(html).toContain('αντί για 150,00 € του εξοδολογίου')
    expect(html).toContain('είναι μικρότερο</strong> από το ποσό του εξοδολογίου (150,00 €)')
    expect(html).toContain('Δεν καλύπτεται το γεύμα της 2ης ημέρας.')
  })

  it('μερική χωρίς λόγο: η πρόταση κλείνει μετά το ποσό, χωρίς «undefined»', () => {
    const { html } = expenseClaimPaidEmailHtml({ ...paid, claimed: '150,00 €', differenceNote: null })
    expect(html).toContain('(150,00 €).</p>')
    expect(html).not.toContain('undefined')
    expect(html).not.toContain('null')
  })

  it('ο λόγος περνά από escaping', () => {
    const { html } = expenseClaimPaidEmailHtml({ ...paid, claimed: '150,00 €', differenceNote: '<b>x</b> & y' })
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt; &amp; y')
    expect(html).not.toContain('<b>x</b>')
  })

  /**
   * Υπερπληρωμή. Η ίδια δομή με τη μερική, ΑΝΤΙΘΕΤΗ φράση: ένα email που λέει
   * «μικρότερο» για ποσό που είναι μεγαλύτερο στέλνει το μέλος να ψάξει λάθος
   * που δεν έγινε — και κάνει την Ομάδα Οικονομικών να μοιάζει ότι μπερδεύτηκε.
   */
  it('υπερπληρωμή: λέει ΜΕΓΑΛΥΤΕΡΟ, ποτέ μικρότερο', () => {
    const { html } = expenseClaimPaidEmailHtml({
      ...paid, payable: '180,00 €', claimed: '150,00 €', overpaid: true,
      differenceNote: 'Καλύπτει τα τραπεζικά έξοδα.',
    })
    expect(html).toContain('είναι μεγαλύτερο</strong> από το ποσό του εξοδολογίου (150,00 €)')
    expect(html).not.toContain('μικρότερο')
    expect(html).toContain('αντί για 150,00 € του εξοδολογίου')
    expect(html).toContain('Καλύπτει τα τραπεζικά έξοδα.')
  })

  it('υπερπληρωμή χωρίς λόγο: καθαρή πρόταση, χωρίς «undefined»', () => {
    const { html } = expenseClaimPaidEmailHtml({
      ...paid, payable: '180,00 €', claimed: '150,00 €', overpaid: true, differenceNote: null,
    })
    expect(html).toContain('(150,00 €).</p>')
    expect(html).not.toContain('undefined')
  })

  it('overpaid χωρίς claimed δεν τυπώνει τίποτα — η σημαία μόνη της δεν φτιάχνει πρόταση', () => {
    const { html } = expenseClaimPaidEmailHtml({ ...paid, overpaid: true })
    expect(html).not.toContain('μεγαλύτερο')
    expect(html).not.toContain('αντί για')
  })
})

/**
 * ΚΛΕΙΣΙΜΟ ΧΩΡΙΣ ΚΑΤΑΘΕΣΗ. Το κανονικό γράμμα λέει «τσέκαρε τον λογαριασμό
 * σου» και «δύο εργάσιμες είναι το ανώτατο». Σε κατάθεση που δεν έγινε ποτέ
 * αυτό στέλνει τον άνθρωπο στην τράπεζα και μετά στο τηλέφωνο, για λάθος που
 * δεν υπάρχει. Ίδιο πρότυπο, άλλη μεσαία ενότητα.
 */
describe('εξοδολόγιο που έκλεισε χωρίς πληρωμή', () => {
  const zero = {
    firstName: 'Νατάσα', claimNumber: 'ΕΞ-2026-009', payable: '0,00 €',
    claimed: '40,00 €', noPayment: true, differenceNote: 'Η προκαταβολή κάλυψε όλα τα έξοδα.',
    accountHolder: 'Νατάσα Χάντα-Μάρτιν', bankName: 'Alpha Bank', ibanTail: '4609',
    financerName: 'η Ταμίας',
  }

  it('το θέμα δεν υπόσχεται πληρωμή', () => {
    const { subject } = expenseClaimPaidEmailHtml(zero)
    expect(subject).toBe('Το εξοδολόγιο ΕΞ-2026-009 έκλεισε χωρίς πληρωμή')
    expect(subject).not.toContain('στάλθηκε')
  })

  it('ΔΕΝ στέλνει κανέναν στην τράπεζα', () => {
    const { html } = expenseClaimPaidEmailHtml(zero)
    expect(html).not.toContain('τσέκαρε τον λογαριασμό σου')
    expect(html).not.toContain('δύο εργάσιμες ημέρες είναι το ανώτατο')
    expect(html).not.toContain('σχεδόν αμέσως')
    expect(html).not.toContain('Η ΠΛΗΡΩΜΗ ΣΟΥ ΣΤΑΛΘΗΚΕ')
  })

  it('λέει τι ισχύει, τον λόγο, και πού να απευθυνθεί', () => {
    const { html } = expenseClaimPaidEmailHtml(zero)
    expect(html).toContain('ΤΟ ΕΞΟΔΟΛΟΓΙΟ ΣΟΥ ΕΚΛΕΙΣΕ')
    expect(html).toContain('χωρίς να γίνει κατάθεση')
    expect(html).toContain('Δεν χρειάζεται να κάνεις κάτι')
    expect(html).toContain('δεν θα λάβεις άλλες υπενθυμίσεις')
    expect(html).toContain('finance@cultureforchange.net')
  })

  /**
   * Η σύγκριση ποσών ΔΕΝ βοηθά εδώ: το μέλος δεν θέλει να μάθει πόσο
   * λιγότερο πήρε, θέλει να μάθει ΓΙΑΤΙ δεν πήρε.
   */
  it('ΚΑΜΙΑ σύγκριση ποσών — ούτε «αντί για», ούτε «μικρότερο»', () => {
    const { html } = expenseClaimPaidEmailHtml(zero)
    expect(html).not.toContain('αντί για')
    expect(html).not.toContain('μικρότερο')
    expect(html).not.toContain('40,00 €')
  })

  it('η αιτιολόγηση του Ταμία γίνεται δική της ενότητα', () => {
    const { html } = expenseClaimPaidEmailHtml(zero)
    expect(html).toContain('Γιατί δεν έγινε κατάθεση')
    expect(html).toContain('Η προκαταβολή κάλυψε όλα τα έξοδα.')
  })

  it('χωρίς αιτιολόγηση η ενότητα δεν μένει κενή — στέλνει στο finance@', () => {
    const { html } = expenseClaimPaidEmailHtml({ ...zero, differenceNote: null })
    expect(html).toContain('Γιατί δεν έγινε κατάθεση')
    expect(html).toContain('Ο λόγος δεν καταγράφηκε')
    expect(html).not.toContain('undefined')
    expect(html).not.toContain('null')
  })

  it('η αιτιολόγηση περνά από escaping και εδώ', () => {
    const { html } = expenseClaimPaidEmailHtml({ ...zero, differenceNote: '<b>x</b> & y' })
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt; &amp; y')
    expect(html).not.toContain('<b>x</b>')
  })

  it('δεν αναφέρει τραπεζικό λογαριασμό — δεν στάλθηκε τίποτα εκεί', () => {
    const { html } = expenseClaimPaidEmailHtml(zero)
    expect(html).not.toContain('λογαριασμός που λήγει σε')
  })

  it('χωρίς τη σημαία, το γράμμα μένει ΑΚΡΙΒΩΣ όπως ήταν', () => {
    const { html } = expenseClaimPaidEmailHtml({ ...zero, payable: '120,00 €', noPayment: false })
    expect(html).toContain('Η ΠΛΗΡΩΜΗ ΣΟΥ ΣΤΑΛΘΗΚΕ')
    expect(html).toContain('τσέκαρε τον λογαριασμό σου')
    expect(html).toContain('λογαριασμός που λήγει σε 4609')
  })
})
