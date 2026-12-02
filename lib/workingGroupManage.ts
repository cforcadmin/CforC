/**
 * ΔΙΑΧΕΙΡΙΣΗ ΟΜΑΔΑΣ ΕΡΓΑΣΙΑΣ — ΠΟΙΟΣ ΜΠΟΡΕΙ, ΚΑΙ ΤΙ ΕΠΙΤΡΕΠΕΤΑΙ ΝΑ ΑΛΛΑΞΕΙ.
 *
 * ΔΕΝ ΕΙΝΑΙ ΕΔΡΑ. Ο συντονιστής μιας ομάδας είναι ΑΠΛΟ ΜΕΛΟΣ που τυχαίνει να
 * συντονίζει: ο Στέλιος Βούλγαρης συντονίζει τη Συνηγορία και ΔΕΝ είναι στη
 * Συντονιστική Ομάδα. Κάθε έλεγχος που περνά από `resolveOcAccess` ως
 * ΠΡΟΫΠΟΘΕΣΗ θα του έκλεινε την πόρτα της δικής του ομάδας.
 *
 * Το it@ μπαίνει ΠΡΟΣΘΕΤΙΚΑ (απόφαση 2/12/2026, «α»): βλέπει και αλλάζει
 * κάθε ομάδα, ως δίχτυ ασφαλείας — όπως ήδη ορίζει το lib/ocRoles για το ΔΣ.
 */

export interface ManageViewer {
  /** documentId του μέλους που κοιτάζει */
  viewerDocId: string
  /** documentId του συντονιστή της ομάδας — null αν η ομάδα δεν έχει */
  coordinatorDocId?: string | null
  /** Κατέχει την έδρα IT της τρέχουσας Συντονιστικής Ομάδας; */
  isIt: boolean
}

/**
 * ΤΟ ΚΟΥΜΠΙ «ΔΙΑΧΕΙΡΙΣΗ» — ΠΡΟΣ ΤΟ ΠΑΡΟΝ ΜΟΝΟ ΓΙΑ ΤΟ it@.
 *
 * 2/12/2026: η σελίδα βγήκε στην παραγωγή πριν σταλεί το γράμμα που την
 * εξηγεί. Χωρίς αυτό, η Κωνσταντίνα Καραμέρη θα έβρισκε κουμπί σε δύο
 * ομάδες και ο Στέλιος Βούλγαρης σε μία, χωρίς να τους έχει πει κανείς τι
 * είναι — και με την περιγραφή της Βιωσιμότητας ακόμη να είναι το κείμενο
 * της αίτησής της.
 *
 * ΔΕΝ ΕΙΝΑΙ ΦΡΑΓΜΑ ΠΡΟΣΒΑΣΗΣ, ΕΙΝΑΙ ΟΡΑΤΟΤΗΤΑ: ο συντονιστής που ανοίγει
 * τον σύνδεσμο του γράμματος μπαίνει κανονικά. Έτσι το γράμμα δουλεύει τη
 * στιγμή που θα σταλεί, χωρίς δεύτερο deploy.
 *
 * ΑΝΟΙΞΕ 3/12/2026, μόλις στάλθηκε το γράμμα έγκρισης στην Κωνσταντίνα
 * Καραμέρη (DecisionNotifiedAt 2026-12-02T22:56:54Z). Μένει ως σημαία και
 * όχι ως διαγραμμένος κώδικας: η ίδια ανάγκη επιστρέφει σε κάθε νέα οθόνη
 * που βγαίνει πριν από το γράμμα που την εξηγεί.
 */
export const MANAGE_BUTTON_FOR_COORDINATORS = true

export function canManageGroup(v: ManageViewer): boolean {
  if (!v.viewerDocId) return false
  if (v.isIt) return true
  return !!v.coordinatorDocId && v.coordinatorDocId === v.viewerDocId
}

/**
 * ΤΙ ΔΕΝ ΑΓΓΙΖΕΙ Ο ΣΥΝΤΟΝΙΣΤΗΣ: Coordinator, Admin/Comms/IT, SortOrder, Slug.
 *
 * Όχι από καχυποψία. Όποιος μπορεί να αλλάξει τον Coordinator μπορεί να
 * κλειδωθεί έξω από τη δική του ομάδα με ένα κλικ, και το Slug ζει μέσα σε
 * κάθε σύνδεσμο που έχει ήδη σταλεί — μαζί με το γράμμα προς τη συντονίστρια.
 * Η σειρά (SortOrder) είναι απόφαση του ΔΣ για τη λίστα, όχι της ομάδας.
 */
export const EDITABLE_FIELDS = [
  'Name', 'EngName', 'Description', 'EngDescription', 'MaterialUrl', 'ImageAltText',
] as const

const LIMITS: Record<string, number> = {
  Name: 120, EngName: 120, Description: 4000, EngDescription: 4000,
  MaterialUrl: 500, ImageAltText: 200,
}

/** Τα υποχρεωτικά του σχήματος: κενό Name ή Description σπάει την κάρτα. */
const REQUIRED = ['Name', 'Description'] as const

export interface DetailsResult {
  patch: Record<string, string | null>
  error?: string
}

/**
 * Κρατά ΜΟΝΟ τα επιτρεπτά πεδία. Ό,τι άλλο σταλεί αγνοείται σιωπηλά — η
 * φόρμα δεν είναι φράγμα, ο καθένας στέλνει POST.
 */
export function detailsPatch(body: Record<string, unknown>): DetailsResult {
  const patch: Record<string, string | null> = {}
  for (const f of EDITABLE_FIELDS) {
    if (!(f in body)) continue
    const raw = body[f]
    const value = raw === null ? '' : String(raw ?? '').trim()
    if (value.length > LIMITS[f]) {
      return { patch: {}, error: `Το πεδίο «${f}» ξεπερνά τους ${LIMITS[f]} χαρακτήρες` }
    }
    if ((REQUIRED as readonly string[]).includes(f) && !value) {
      return { patch: {}, error: f === 'Name'
        ? 'Η ομάδα δεν μπορεί να μείνει χωρίς όνομα'
        : 'Η ομάδα δεν μπορεί να μείνει χωρίς περιγραφή' }
    }
    patch[f] = value || null
  }
  if (!Object.keys(patch).length) return { patch: {}, error: 'Καμία αλλαγή' }
  return { patch }
}

/** Σύνδεσμος διαχείρισης — ΜΙΑ πηγή, για οθόνη και για γράμμα. */
export const groupManageUrl = (site: string, slug: string): string =>
  `${site.replace(/\/+$/, '')}/working-groups/${encodeURIComponent(slug)}/manage`

/** Κρίνεται ΜΟΝΟ ό,τι εκκρεμεί: δεύτερη απόφαση στο ίδιο αίτημα δεν υπάρχει. */
export const canDecideRequest = (status: string | null | undefined): boolean =>
  status === 'pending'
