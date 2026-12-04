/**
 * ΗΜΕΡΟΜΗΝΙΑ ΧΩΡΙΣ ΩΡΑ ΔΕΝ ΕΧΕΙ ΖΩΝΗ — ΚΑΙ ΔΕΝ ΠΡΕΠΕΙ ΝΑ ΑΠΟΚΤΗΣΕΙ.
 *
 * Το `new Date('2026-12-04')` ΔΕΝ είναι η 4η Δεκεμβρίου: είναι μεσάνυχτα
 * UTC. Σε κάθε ζώνη πίσω από το UTC — όλη η Αμερική — το
 * `toLocaleDateString` γυρίζει την ΠΡΟΗΓΟΥΜΕΝΗ μέρα.
 *
 *     TZ=America/Sao_Paulo
 *     new Date('2026-12-04').toLocaleDateString('el-GR')  →  «3/12/2026»
 *
 * Μετρημένο στις 4/12/2026. Το σφάλμα δεν φαίνεται ΠΟΤΕ από την Ελλάδα, που
 * είναι μπροστά από το UTC — γι' αυτό έζησε σε 15 σημεία: προθεσμίες
 * προσκλήσεων, ημερομηνίες άρθρων, διάρκειες έργων, τεύχη. Μια προθεσμία που
 * δείχνει μία μέρα νωρίτερα δεν είναι καλλωπιστικό λάθος.
 *
 * ΠΟΙΑ ΠΕΔΙΑ. Μόνο όσα είναι `"type": "date"` στο Strapi — 27 συνολικά.
 * Ένα `datetime` (π.χ. `publication_date`, `createdAt`) είναι ΣΤΙΓΜΗ και
 * σωστά μεταφράζεται σε τοπική ώρα: εκεί η μετατροπή ΔΕΝ πρέπει να γίνει.
 * Γι' αυτό ο έλεγχος παρακάτω δέχεται μόνο σκέτο `YYYY-MM-DD`· οτιδήποτε
 * κουβαλά ώρα περνά ανέπαφο στη ζώνη του αναγνώστη.
 */

/** Τα μέρη μιας σκέτης ημερομηνίας, ή null αν η τιμή κουβαλά ώρα ή είναι άκυρη */
export function dateOnlyParts(value: unknown): { y: number; m: number; d: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim())
  if (!m) return null
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }
}

/**
 * Η ίδια μέρα, σε ΤΟΠΙΚΑ μεσάνυχτα.
 *
 * Ο κατασκευαστής με αριθμητικά ορίσματα διαβάζει τοπική ώρα — σε αντίθεση
 * με τη συμβολοσειρά, που διαβάζεται ως UTC. Αυτή είναι ΟΛΗ η διόρθωση.
 */
export function dateOnlyToLocal(value: unknown): Date | null {
  const p = dateOnlyParts(value)
  return p ? new Date(p.y, p.m - 1, p.d) : null
}

/**
 * Αντικαθιστά το `new Date(x).toLocaleDateString(locale, opts)`.
 *
 * Κρατά την ίδια υπογραφή ώστε τα σημεία κλήσης να αλλάζουν με μία γραμμή —
 * και ό,τι ΔΕΝ είναι σκέτη ημερομηνία να συμπεριφέρεται ΑΚΡΙΒΩΣ όπως πριν.
 */
export function formatDateOnly(
  value: unknown,
  locale = 'el-GR',
  opts?: Intl.DateTimeFormatOptions,
): string {
  const local = dateOnlyToLocal(value)
  if (local) return local.toLocaleDateString(locale, opts)

  /* Στιγμή (datetime) ή σκουπίδια: η παλιά συμπεριφορά, αυτούσια. Κενό
     κείμενο αντί για «Invalid Date» — αυτό δεν το θέλει καμία οθόνη. */
  const d = new Date(String(value ?? ''))
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(locale, opts)
}
