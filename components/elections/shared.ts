/**
 * Ό,τι μοιράζονται οι ενότητες των Εκλογών — μία φορά, όχι τρεις.
 *
 * Το κουτί γράφτηκε πρώτα στο ElectionsContent· μόλις χρειάστηκε και στα
 * μηνύματα, βγήκε εδώ αντί να αντιγραφεί. Ένα «CARD» που μοιάζει, αποκλίνει
 * στην πρώτη διόρθωση.
 */

/** Το λευκό (ή σκούρο) κουτί της ενότητας. */
export const CARD = 'bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-6 md:p-8'

/** Οι εικόνες του Strapi έρχονται και σχετικές και απόλυτες. */
export function imageUrl(url: string | null): string | null {
  if (!url) return null
  return url.startsWith('http') ? url : `${process.env.NEXT_PUBLIC_STRAPI_URL}${url}`
}

/** Αρχικά για όποιον δεν έχει (ή έχει κρύψει) φωτογραφία. */
export function initials(name: string): string {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0] || '')
    .join('')
    .toLocaleUpperCase('el')
}
