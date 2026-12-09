/**
 * Η σήμανση της ΧΕΙΡΟΚΙΝΗΤΗΣ καταχώρησης εξόδου — μία πηγή, δύο αναγνώστες.
 *
 * Ο server τη γράφει στις Σημειώσεις (βάση + ΕΞΟΔΑ), η οθόνη τη δείχνει στον
 * άνθρωπο ΠΡΙΝ πατήσει «Προσθήκη». Όσο τα δύο κείμενα ήταν αντίγραφα, η οθόνη
 * υποσχόταν «από IT» ακόμη κι όταν την καταχώρηση την έκανε ο/η Ταμίας.
 */
export function manualEntryActor(seat: string | null | undefined): string {
  return seat === 'financer' ? 'τον Ταμία' : 'το IT'
}

export function manualEntryNote(seat: string | null | undefined): string {
  return `Χειροκίνητη καταχώρηση από ${manualEntryActor(seat)} (χωρίς αρχείο)`
}
