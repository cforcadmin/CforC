import {
  composeDescription, uniqueSlug, nextSortOrder, blockingReason, groupPayloadFromProposal,
} from '@/lib/workingGroupCreation'

/**
 * ΑΠΟ ΕΓΚΕΚΡΙΜΕΝΗ ΠΡΟΤΑΣΗ ΣΕ ΟΜΑΔΑ.
 *
 * 2/12/2026, 19:07: η «Ομάδα Βιωσιμότητας» εγκρίθηκε και δεν εμφανίστηκε
 * πουθενά. Δύο αιτίες στη σειρά — δεν υπήρχε βήμα δημιουργίας, ΚΑΙ το
 * διακριτικό δεν είχε δικαίωμα create. Η καθεμία μόνη της έδινε ΤΗΝ ΙΔΙΑ
 * σιωπή, και η τρίτη που θα την έδινε ξανά είναι ομάδα χωρίς publishedAt.
 */

const PROPOSAL = {
  Status: 'approved',
  Title: 'Ομάδα Βιωσιμότητας',
  Theme: 'Σχεδιασμός δράσεων βιωσιμότητας',
  Goal: 'Αναζήτηση χρηματοδοτήσεων',
}

describe('η περιγραφή της ομάδας', () => {
  it('θέμα και στόχος, με κενή γραμμή ανάμεσα', () => {
    expect(composeDescription(PROPOSAL)).toBe(
      'Σχεδιασμός δράσεων βιωσιμότητας\n\nΑναζήτηση χρηματοδοτήσεων')
  })

  it('ένα από τα δύο αρκεί', () => {
    expect(composeDescription({ Theme: 'μόνο θέμα' })).toBe('μόνο θέμα')
    expect(composeDescription({ Goal: 'μόνο στόχος' })).toBe('μόνο στόχος')
  })

  /** Το MoreInfo γράφτηκε για όσους θα ΕΚΡΙΝΑΝ την πρόταση, όχι για το δίκτυο. */
  it('δεν παρασύρει το MoreInfo στη δημόσια περιγραφή', () => {
    const d = composeDescription({ ...PROPOSAL, MoreInfo: 'εμπιστευτικά για το ΔΣ' } as any)
    expect(d).not.toMatch(/εμπιστευτικά/)
  })

  it('κενή πρόταση δίνει κενή περιγραφή — δεν επινοεί κείμενο', () => {
    expect(composeDescription({})).toBe('')
    expect(composeDescription({ Theme: '   ', Goal: null })).toBe('')
  })
})

describe('η διεύθυνση (slug)', () => {
  it('ελληνικά σε λατινικά, χωρίς τόνους', () => {
    expect(uniqueSlug('Ομάδα Βιωσιμότητας', [])).toBe('omada-viosimotitas')
  })

  /** Το Slug είναι required· σύγκρουση σημαίνει απόρριψη από το Strapi. */
  it('σύγκρουση παίρνει αριθμό, δεν σκάει', () => {
    expect(uniqueSlug('Ομάδα Δικτύων', ['omada-diktyon'])).toBe('omada-diktyon-2')
    expect(uniqueSlug('Ομάδα Δικτύων', ['omada-diktyon', 'omada-diktyon-2'])).toBe('omada-diktyon-3')
  })

  it('αγνοεί πεζά-κεφαλαία στη σύγκριση των υπαρχόντων', () => {
    expect(uniqueSlug('Art Synergies', ['ART-SYNERGIES'])).toBe('art-synergies-2')
  })

  it('τίτλος χωρίς λατινικό αποτύπωμα δεν δίνει κενή διεύθυνση', () => {
    expect(uniqueSlug('!!!', [])).toBe('omada-ergasias')
  })
})

describe('η σειρά στη λίστα', () => {
  it('μετά τη μεγαλύτερη υπάρχουσα', () => {
    expect(nextSortOrder([{ SortOrder: 0 }, { SortOrder: 2 }, { SortOrder: 1 }])).toBe(3)
  })

  it('κενή λίστα ή σκουπίδια δίνουν 1, ποτέ 0 ή NaN', () => {
    expect(nextSortOrder([])).toBe(1)
    expect(nextSortOrder([{ SortOrder: null }, {} as any])).toBe(1)
  })
})

describe('τι εμποδίζει τη δημιουργία', () => {
  it('ομάδα γεννιέται μόνο από εγκεκριμένη πρόταση', () => {
    expect(blockingReason({ ...PROPOSAL, Status: 'new' }, false)).toMatch(/ΕΓΚΕΚΡΙΜΕΝΗ/)
    expect(blockingReason({ ...PROPOSAL, Status: 'rejected' }, false)).toMatch(/ΕΓΚΕΚΡΙΜΕΝΗ/)
  })

  /** Ο μάρτυρας πριν τη γραφή: δεύτερο κλικ δεν φτιάχνει δεύτερη ομάδα. */
  it('πρόταση που έχει ήδη ομάδα δεν ξαναγεννά', () => {
    expect(blockingReason(PROPOSAL, true)).toMatch(/ήδη/)
  })

  it('χωρίς τίτλο ή χωρίς κείμενο δεν προχωρά — τα πεδία είναι required', () => {
    expect(blockingReason({ ...PROPOSAL, Title: '  ' }, false)).toMatch(/τίτλο/)
    expect(blockingReason({ Status: 'approved', Title: 'Κάτι' }, false)).toMatch(/κενή/)
  })

  it('εγκεκριμένη και πλήρης: τίποτα δεν εμποδίζει', () => {
    expect(blockingReason(PROPOSAL, false)).toBeNull()
  })
})

describe('το ωφέλιμο φορτίο της νέας ομάδας', () => {
  const payload = groupPayloadFromProposal(PROPOSAL, {
    slug: 'omada-viosimotitas',
    coordinatorDocId: 'member-31',
    sortOrder: 3,
    publishedAt: '2026-12-02T21:19:19.937Z',
  })

  /**
   * ΤΟ ΤΕΣΤ ΠΟΥ ΦΥΛΑΕΙ ΤΟ ΑΡΧΙΚΟ ΣΦΑΛΜΑ. Η συλλογή έχει draftAndPublish και
   * το getWorkingGroups ζητά ΜΟΝΟ δημοσιευμένες: ομάδα χωρίς publishedAt
   * υπάρχει στη βάση και ΔΕΝ φαίνεται — δηλαδή η έγκριση μοιάζει πάλι να
   * μην έκανε τίποτα.
   */
  it('φέρνει publishedAt — αλλιώς η ομάδα γεννιέται αόρατη', () => {
    expect(payload.publishedAt).toBe('2026-12-02T21:19:19.937Z')
  })

  it('όνομα, περιγραφή, διεύθυνση και σειρά', () => {
    expect(payload.Name).toBe('Ομάδα Βιωσιμότητας')
    expect(payload.Description).toMatch(/Σχεδιασμός/)
    expect(payload.Slug).toBe('omada-viosimotitas')
    expect(payload.SortOrder).toBe(3)
  })

  /** Μορφή `connect` — αυτή χρησιμοποιούν οι δοκιμασμένες διαδρομές πληρωμής. */
  it('ο συντονιστής μπαίνει ως connect', () => {
    expect(payload.Coordinator).toEqual({ connect: ['member-31'] })
  })

  it('χωρίς μέλος που ταυτοποιήθηκε, το πεδίο ΛΕΙΠΕΙ — δεν στέλνεται null', () => {
    const p = groupPayloadFromProposal(PROPOSAL, {
      slug: 'x', coordinatorDocId: null, sortOrder: 1, publishedAt: 'now',
    })
    expect('Coordinator' in p).toBe(false)
  })
})
