/**
 * ΑΦΟΡΜΕΣ ΕΠΙΚΟΙΝΩΝΙΑΣ — από άλλη οθόνη προς τη φόρμα.
 *
 * Ο σύνδεσμος κουβαλά ΚΛΕΙΔΙ (`/contact?topic=network-suggestion`), όχι το
 * ίδιο το κείμενο. Τρεις λόγοι, όλοι πρακτικοί:
 *  - το κείμενο ζει ΜΙΑ φορά, εδώ, και αλλάζει από ένα σημείο·
 *  - το URL μένει σύντομο και διαβάσιμο·
 *  - κανείς δεν μπορεί να στείλει αυθαίρετο κείμενο στο θέμα ενός email
 *    μέσω διεύθυνσης — η λίστα των επιτρεπτών τιμών είναι ΑΥΤΗ εδώ.
 */

export interface ContactTopic {
  /** Έτοιμο θέμα της φόρμας */
  subject: string
  /** Σε ποιον πάει — email από τη λίστα παραληπτών της φόρμας */
  to?: string
}

export const CONTACT_TOPICS: Record<string, ContactTopic> = {
  'network-suggestion': {
    subject: 'Πρόταση για προσθήκη δικτύου στους πιθανούς εξωτερικούς συνεργάτες',
    to: 'it@cultureforchange.net',
  },
}

/** Το κλειδί του URL → αφορμή, ή `null` αν δεν το ξέρουμε. */
export function contactTopic(key: string | null | undefined): ContactTopic | null {
  if (!key) return null
  return CONTACT_TOPICS[key] ?? null
}

/**
 * Καθάρισμα θέματος πριν φύγει σε κεφαλίδα email.
 *
 * ΤΟ ΑΛΛΑΓΜΑ ΓΡΑΜΜΗΣ ΕΙΝΑΙ ΤΟ ΕΠΙΚΙΝΔΥΝΟ: μια κεφαλίδα `Subject:` που
 * περιέχει CR ή LF επιτρέπει να κολληθούν ΑΛΛΕΣ κεφαλίδες από κάτω (Bcc,
 * Reply-To). Το πεδίο το συμπληρώνει χρήστης, άρα δεν εμπιστευόμαστε τίποτα.
 *
 * Το `\s` της JavaScript καλύπτει ΗΔΗ CR, LF, tab, vertical tab, form feed
 * ΚΑΙ τους διαχωριστές γραμμής U+2028/U+2029 — δεν χρειάζεται να γραφτούν
 * ονομαστικά. Η πρώτη γραφή τους έβαζε ρητά μέσα στο regex και έσπαγε τη
 * μεταγλώττιση, γιατί στον πηγαίο κώδικα μετρούν κι αυτοί ως τέλος γραμμής.
 */
export function sanitizeSubject(raw: string | null | undefined): string {
  if (!raw) return ''
  return raw.replace(/\s+/g, ' ').trim().slice(0, 200)
}
