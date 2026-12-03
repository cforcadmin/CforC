import { isIssueCampaign, NON_ISSUE_DESKS, archiveCampaign } from '@/lib/newsletterArchive'
import { NEWSLETTER_DESKS, bulkLabel } from '@/components/oc/ocPrefs'

/**
 * ΤΟ BULK EMAIL ΤΗΣ ΔΙΑΧΕΙΡΙΣΗΣ ΔΕΝ ΕΙΝΑΙ ΤΕΥΧΟΣ.
 *
 * 3/12/2026: στην ενότητα Newsletters του προφίλ κάθονταν δύο υπενθυμίσεις
 * του hello@ ως «τεύχη» — «Υπενθύμιση-Επόμενες Δράσεις-Φόρμες Συμμετοχής»
 * και η ΟΡΘΗ ΕΠΑΝΑΛΗΨΗ της. Η αιτία: Επικοινωνία και Διαχείριση στέλνουν
 * από την ΙΔΙΑ διαδρομή, με το ίδιο `Kind: 'newsletter'`, και η
 * αρχειοθέτηση δεν ρωτούσε ποτέ ποιο γραφείο έστειλε.
 */
describe('ποια μαζική αποστολή είναι τεύχος', () => {
  it('η Επικοινωνία στέλνει τεύχη', () => {
    expect(isIssueCampaign({ Desk: 'comms' })).toBe(true)
  })

  it('η Διαχείριση ΔΕΝ στέλνει τεύχη', () => {
    expect(isIssueCampaign({ Desk: 'admin' })).toBe(false)
  })

  /**
   * Κενό γραφείο = παλιά καμπάνια, πριν βγει το πεδίο `Desk`. Μετράει ως
   * τεύχος: τα 4 υπάρχοντα τεύχη του αρχείου δεν επιτρέπεται να χαθούν
   * επειδή κάποιο δεν πρόλαβε να γράψει γραφείο.
   */
  it('το κενό γραφείο μετράει ως τεύχος', () => {
    expect(isIssueCampaign({})).toBe(true)
    expect(isIssueCampaign({ Desk: null })).toBe(true)
    expect(isIssueCampaign({ Desk: '  ' })).toBe(true)
  })

  /**
   * ΤΟ ΤΕΣΤ ΚΛΕΙΔΩΝΕΙ ΤΗ ΣΧΕΣΗ, ΟΧΙ ΤΟ ΟΝΟΜΑ. Η οθόνη λέει ήδη ποιο γραφείο
   * στέλνει «Newsletter» και ποιο «Bulk email» (`bulkLabel`). Αν αύριο
   * αλλάξει εκεί και όχι εδώ, το αρχείο θα διαφωνεί σιωπηλά με την οθόνη —
   * και αυτό σπάει ΕΔΩ αντί να φανεί ως παράξενο τεύχος σε τρεις μήνες.
   */
  it('συμφωνεί με το τι λέει η ίδια η οθόνη για κάθε γραφείο', () => {
    for (const desk of NEWSLETTER_DESKS) {
      expect(isIssueCampaign({ Desk: desk })).toBe(bulkLabel(desk) === 'Newsletter')
    }
  })

  it('μόνο η Διαχείριση εξαιρείται — αν προστεθεί άλλο, είναι συνειδητό', () => {
    expect([...NON_ISSUE_DESKS]).toEqual(['admin'])
  })
})

/**
 * Η πύλη ζει ΜΕΣΑ στην `archiveCampaign`, όχι στους δύο καλούντες της: η
 * διαδρομή αποστολής και η συμφιλίωση περνούν και οι δύο από εδώ.
 */
describe('η αρχειοθέτηση σταματά πριν γράψει', () => {
  it('το Bulk email δεν γράφεται — και δεν αναφέρεται ως αποτυχία', async () => {
    const fetchSpy = jest.spyOn(global, 'fetch' as any)
    const res = await archiveCampaign({ Desk: 'admin', Subject: 'Υπενθύμιση', Blocks: [] })
    expect(res).toEqual({ ok: true, skipped: true })
    // ΚΑΜΙΑ κλήση: ούτε καν ανάγνωση του αρχείου για σύγκριση
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })
})
