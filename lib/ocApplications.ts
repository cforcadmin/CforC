/**
 * Σειρά των αιτήσεων στην «Έγκριση/Απόρριψη Μελών».
 *
 * ΓΙΑΤΙ ΤΑΞΙΝΟΜΟΥΜΕ ΕΜΕΙΣ ΚΑΙ ΟΧΙ ΤΟ STRAPI: το `sort=SubmittedAt:desc`
 * περνά σε SQL `ORDER BY ... DESC`, και εκεί το NULL δεν είναι «παλιό» —
 * είναι ΠΡΩΤΟ. Μετρημένο στο ζωντανό 4/12/2026: 35 από 107 αιτήσεις δεν
 * έχουν ημερομηνία (μπήκαν πριν υπάρξει το πεδίο) και κάθονταν όλες στην
 * κορυφή, πάνω από τη χθεσινή αίτηση. Το REST δεν έχει «NULLS LAST», άρα
 * η σειρά φτιάχνεται εδώ — όπου φαίνεται και ελέγχεται.
 */
export interface DatedRow { submittedAt: string | null }

/**
 * Πιο πρόσφατο πρώτο· τα αχρονολόγητα στο ΤΕΛΟΣ, με τη σειρά που ήρθαν.
 * Οι ISO συμβολοσειρές συγκρίνονται λεξικογραφικά = χρονολογικά.
 */
export function byNewestUndatedLast<T extends DatedRow>(a: T, b: T): number {
  if (!a.submittedAt && !b.submittedAt) return 0
  if (!a.submittedAt) return 1
  if (!b.submittedAt) return -1
  return b.submittedAt.localeCompare(a.submittedAt)
}
