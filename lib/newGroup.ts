/**
 * «ΝΕΑ ΟΜΑΔΑ» — ΓΙΑ 30 ΜΕΡΕΣ, ΚΑΙ ΜΕΤΑ ΤΙΠΟΤΑ.
 *
 * Η σήμανση ΔΕΝ είναι πεδίο που γυρίζει κάποιος σε διακόπτη: βγαίνει από το
 * `createdAt` της ίδιας της εγγραφής. Κανείς δεν χρειάζεται να θυμηθεί να τη
 * σβήσει — και δεν υπάρχει περίπτωση να μείνει μια ομάδα «νέα» για έναν χρόνο
 * επειδή ξεχάστηκε ένα κουτάκι τσεκαρισμένο.
 *
 * ΓΙΑΤΙ ΔΕΝ ΠΕΡΝΑ ΑΠΟ ΤΟ lib/dateOnly. Το `createdAt` του Strapi είναι
 * `datetime`, δηλαδή ΣΤΙΓΜΗ — έχει ζώνη και σωστά μεταφράζεται σε τοπική ώρα.
 * Η διόρθωση του dateOnly αφορά τα σκέτα `date`, που ζώνη ΔΕΝ έχουν. Εδώ η
 * σύγκριση είναι στιγμή-με-στιγμή, άρα η ζώνη δεν παίζει κανέναν ρόλο.
 */

/** Ένας μήνας, σε μέρες. Η μόνη ρύθμιση αυτού του αρχείου. */
export const NEW_GROUP_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

/** Είναι η ομάδα νεότερη από 30 ημέρες; */
export function isNewGroup(createdAt?: string | null, now: Date = new Date()): boolean {
  if (!createdAt) return false
  const born = new Date(createdAt).getTime()
  if (Number.isNaN(born)) return false
  const age = now.getTime() - born
  /* Ημερομηνία στο ΜΕΛΛΟΝ δεν σημαίνει «πολύ νέα» — σημαίνει χαλασμένη τιμή,
     και μια χαλασμένη τιμή δεν δικαιούται να κάθεται πρώτη στη λίστα. */
  if (age < 0) return false
  return age < NEW_GROUP_DAYS * DAY_MS
}

/**
 * Αλφαβητικά — με τις νέες ομάδες πρώτες.
 *
 * Η σειρά είναι ΣΥΝΕΠΕΙΑ της ηλικίας, όχι χειροκίνητη: μόλις περάσουν οι 30
 * μέρες η ομάδα γλιστρά μόνη της στη θέση που της αναλογεί αλφαβητικά, την
 * ίδια στιγμή που χάνει τη σήμανση. Δύο πράγματα, μία αιτία.
 *
 * Το `localeCompare` με 'el' είναι απαραίτητο: με την προεπιλογή, το «Ά»
 * δεν κάθεται δίπλα στο «Α».
 */
export function sortGroupsNewFirst<T extends { Name: string; createdAt?: string }>(
  groups: T[], now: Date = new Date(),
): T[] {
  return [...groups].sort((a, b) => {
    const an = isNewGroup(a.createdAt, now)
    const bn = isNewGroup(b.createdAt, now)
    if (an !== bn) return an ? -1 : 1
    /* Δύο νέες ομάδες μεταξύ τους: πάλι αλφαβητικά. Η μία δεν είναι
       «νεότερη» από την άλλη με τρόπο που να ενδιαφέρει κανέναν. */
    return (a.Name || '').localeCompare(b.Name || '', 'el')
  })
}
