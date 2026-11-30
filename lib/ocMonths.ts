/**
 * ΜΗΝΑΣ ΣΤΟ OC — μία πηγή για το όνομα και τη μετακίνηση.
 *
 * Ζούσε ως ιδιωτικό κομμάτι του OcMonthlyView. Όταν χρειάστηκε δεύτερος
 * επιλογέας μήνα (πληρωμένα εξοδολόγια), η εύκολη κίνηση ήταν η αντιγραφή —
 * και η πρώτη διόρθωση στο ένα αντίγραφο θα άφηνε το άλλο πίσω, όπως ακριβώς
 * έγινε με το «τι κατατέθηκε» που ζούσε σε δύο αρχεία.
 *
 * Η μορφή είναι πάντα `YYYY-MM`.
 */

export const MONTH_NAMES = [
  'Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος',
  'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος',
]

/**
 * Η ΑΙΤΙΑΤΙΚΗ — «πληρώθηκαν τον Νοέμβριο», όχι «τον Νοέμβριος».
 * Δεν είναι διπλό της ονομαστικής· είναι δεύτερη πτώση, και η ελληνική
 * πρόταση τη χρειάζεται. Μαζί εδώ ώστε να μη γεννηθεί τρίτος πίνακας.
 */
export const MONTH_NAMES_ACC = [
  'Ιανουάριο', 'Φεβρουάριο', 'Μάρτιο', 'Απρίλιο', 'Μάιο', 'Ιούνιο',
  'Ιούλιο', 'Αύγουστο', 'Σεπτέμβριο', 'Οκτώβριο', 'Νοέμβριο', 'Δεκέμβριο',
]

/** `2026-11` → «Νοέμβριο» (για «τον …»)· άγνωστος μήνας → κενό */
export function monthNameAcc(m: string): string {
  return MONTH_NAMES_ACC[Number(String(m).slice(5, 7)) - 1] || ''
}

/** `2026-11` → «Νοέμβριος 2026»· ό,τι δεν είναι μήνας γυρίζει αυτούσιο */
export function monthLabel(m: string): string {
  const [y, mm] = String(m).split('-').map(Number)
  if (!y || !mm || mm < 1 || mm > 12) return String(m)
  return `${MONTH_NAMES[mm - 1]} ${y}`
}

/** Μετακίνηση κατά `delta` μήνες — περνά σωστά τα όρια του έτους */
export function shiftMonth(m: string, delta: number): string {
  const [y, mm] = String(m).split('-').map(Number)
  if (!y || !mm) return m
  const d = new Date(y, mm - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Ο ΤΡΕΧΩΝ μήνας σε ώρα Αθήνας — όχι η ζώνη του μηχανήματος.
 *  (16/10/2026: το Mac ήταν στο −03:00 και τρεις οθόνες «διαφωνούσαν».) */
export function currentMonthAthens(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Athens', year: 'numeric', month: '2-digit',
  }).format(now).slice(0, 7)
}
