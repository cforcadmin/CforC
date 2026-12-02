import {
  canManageGroup, detailsPatch, groupManageUrl, canDecideRequest, EDITABLE_FIELDS,
} from '@/lib/workingGroupManage'

/**
 * Η ΔΙΑΧΕΙΡΙΣΗ ΟΜΑΔΑΣ ΔΕΝ ΕΙΝΑΙ ΕΔΡΑ ΤΟΥ OC.
 *
 * 2/12/2026: ο πρώτος σχεδιασμός έβαζε τη σελίδα πίσω από έδρα του ΔΣ. Ο
 * Στέλιος Βούλγαρης συντονίζει την Ομάδα Συνηγορίας και ΔΕΝ είναι στη
 * Συντονιστική Ομάδα — θα του έκλεινε την πόρτα της δικής του ομάδας.
 */

const SYNIGORIA = 'coordinator-stelios'
const RANDOM = 'member-random'

describe('ποιος διαχειρίζεται μια ομάδα', () => {
  it('ο συντονιστής της ομάδας — χωρίς καμία έδρα', () => {
    expect(canManageGroup({ viewerDocId: SYNIGORIA, coordinatorDocId: SYNIGORIA, isIt: false })).toBe(true)
  })

  it('το it@ σε ΚΑΘΕ ομάδα, ακόμη και χωρίς συντονιστή (απόφαση «α», 2/12/2026)', () => {
    expect(canManageGroup({ viewerDocId: 'it-person', coordinatorDocId: SYNIGORIA, isIt: true })).toBe(true)
    expect(canManageGroup({ viewerDocId: 'it-person', coordinatorDocId: null, isIt: true })).toBe(true)
  })

  it('κανένα άλλο μέλος — ούτε το υπόλοιπο ΔΣ', () => {
    expect(canManageGroup({ viewerDocId: RANDOM, coordinatorDocId: SYNIGORIA, isIt: false })).toBe(false)
  })

  /** Ομάδα χωρίς συντονιστή δεν ανοίγει σε όλους: το null δεν ταιριάζει με τίποτα. */
  it('ομάδα χωρίς συντονιστή δεν γίνεται δημόσια', () => {
    expect(canManageGroup({ viewerDocId: RANDOM, coordinatorDocId: null, isIt: false })).toBe(false)
    expect(canManageGroup({ viewerDocId: '', coordinatorDocId: '', isIt: false })).toBe(false)
  })

  /** Χωρίς συνεδρία δεν υπάρχει viewerDocId — και το κενό δεν είναι ταυτότητα. */
  it('κενός χρήστης δεν περνά ποτέ, ούτε ως IT', () => {
    expect(canManageGroup({ viewerDocId: '', coordinatorDocId: SYNIGORIA, isIt: true })).toBe(false)
  })
})

describe('τι επιτρέπεται να αλλάξει ο συντονιστής', () => {
  /**
   * ΤΟ ΚΡΙΣΙΜΟ ΤΕΣΤ. Όποιος αλλάζει τον Coordinator κλειδώνεται έξω από τη
   * δική του ομάδα με ένα κλικ· το Slug ζει μέσα σε κάθε σύνδεσμο που έχει
   * ήδη σταλεί (μαζί με το γράμμα προς τη συντονίστρια). Η φόρμα ΔΕΝ είναι
   * φράγμα — ο καθένας στέλνει POST.
   */
  it('αγνοεί Coordinator, Slug, SortOrder, Admin/Comms/IT, Image', () => {
    const { patch } = detailsPatch({
      Name: 'Ομάδα Βιωσιμότητας',
      Description: 'Περιγραφή',
      Coordinator: 'someone-else',
      Slug: 'alli-dieythinsi',
      SortOrder: 0,
      Admin: 'x', Comms: 'y', IT: 'z', Image: 99,
      publishedAt: null,
    })
    expect(Object.keys(patch).sort()).toEqual(['Description', 'Name'])
    expect(patch).not.toHaveProperty('Coordinator')
    expect(patch).not.toHaveProperty('Slug')
    expect(patch).not.toHaveProperty('SortOrder')
  })

  it('ο κατάλογος των επιτρεπτών πεδίων δεν περιέχει τίποτα δομικό', () => {
    for (const forbidden of ['Coordinator', 'Slug', 'SortOrder', 'Admin', 'Comms', 'IT', 'publishedAt']) {
      expect(EDITABLE_FIELDS as readonly string[]).not.toContain(forbidden)
    }
  })

  it('τα υποχρεωτικά του σχήματος δεν μηδενίζονται', () => {
    expect(detailsPatch({ Name: '   ' }).error).toMatch(/χωρίς όνομα/)
    expect(detailsPatch({ Description: '' }).error).toMatch(/χωρίς περιγραφή/)
    expect(detailsPatch({ Name: null }).error).toMatch(/χωρίς όνομα/)
  })

  it('τα προαιρετικά αδειάζουν ως null, όχι ως κενό κείμενο', () => {
    expect(detailsPatch({ MaterialUrl: '' }).patch).toEqual({ MaterialUrl: null })
    expect(detailsPatch({ EngName: '  ' }).patch).toEqual({ EngName: null })
  })

  it('κόβει ό,τι ξεπερνά το όριο, αντί να το στείλει στο Strapi', () => {
    const r = detailsPatch({ Name: 'α'.repeat(121) })
    expect(r.error).toMatch(/ξεπερνά/)
    expect(r.patch).toEqual({})
  })

  it('«καμία αλλαγή» δεν είναι σιωπηλή επιτυχία', () => {
    expect(detailsPatch({}).error).toBe('Καμία αλλαγή')
    expect(detailsPatch({ Unknown: 'x' }).error).toBe('Καμία αλλαγή')
  })

  it('κρατά τα κείμενα κουρεμένα από κενά', () => {
    expect(detailsPatch({ Name: '  Ομάδα  ' }).patch).toEqual({ Name: 'Ομάδα' })
  })
})

describe('ο σύνδεσμος διαχείρισης', () => {
  it('μία πηγή για οθόνη και για γράμμα', () => {
    expect(groupManageUrl('https://www.cultureforchange.net', 'omada-viosimotitas'))
      .toBe('https://www.cultureforchange.net/working-groups/omada-viosimotitas/manage')
  })

  it('δεν διπλασιάζει την κάθετο', () => {
    expect(groupManageUrl('https://x.gr/', 'a')).toBe('https://x.gr/working-groups/a/manage')
  })
})

describe('δεύτερη απόφαση στο ίδιο αίτημα δεν υπάρχει', () => {
  it('κρίνεται μόνο ό,τι εκκρεμεί', () => {
    expect(canDecideRequest('pending')).toBe(true)
    expect(canDecideRequest('accepted')).toBe(false)
    expect(canDecideRequest('rejected')).toBe(false)
    expect(canDecideRequest('withdrawn')).toBe(false)
    expect(canDecideRequest(null)).toBe(false)
  })
})
