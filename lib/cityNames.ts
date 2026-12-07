/**
 * ΚΑΝΟΝΙΚΟ ΟΝΟΜΑ ΠΟΛΗΣ — μία γραφή, από τον κατάλογο.
 *
 * Ζει σε δικό του αρχείο και όχι μέσα στο `mapUtils`, επειδή το
 * χρειάζονται ΚΑΙ οι φόρμες (αίτηση μέλους, προφίλ) — που δεν έχουν καμία
 * δουλειά να φορτώνουν τη λογική του χάρτη για να εξομαλύνουν ένα πεδίο.
 *
 * ΓΙΑΤΙ ΕΙΝΑΙ ΙΣΧΥΡΟΤΕΡΟ ΑΠΟ ΤΑ ΠΕΖΑ: ο κανόνας «κεφαλαίο μόνο το πρώτο
 * γράμμα» δίνει «Αθηνα» από το «ΑΘΗΝΑ» — σωστό σχήμα, λάθος ελληνικά, ο
 * τόνος χάθηκε. Εδώ δεν μαντεύουμε: διαβάζουμε το «Αθήνα» από τον
 * κατάλογο. Πιάνει και τα greeklish («ATTIKH» → «Αττική»), που κανένας
 * κανόνας κεφαλαίων δεν θα διόρθωνε.
 */

import { CITY_TO_PROVINCE } from './greekCities'
import { CITY_COORDINATES, NUTS_TO_PROVINCE } from './mapData'

/**
 * Μορφή σύγκρισης: κεφαλαία ΧΩΡΙΣ τόνους.
 *
 * Οι τόνοι φεύγουν γιατί οι δύο μορφές κεφαλαίων διαφέρουν — μετρημένο:
 *   'Αθήνα'.toUpperCase()           → 'ΑΘΉΝΑ'  κρατά τον τόνο
 *   'Αθήνα'.toLocaleUpperCase('el') → 'ΑΘΗΝΑ'  τον αφαιρεί
 * Χωρίς το NFD, η εξομάλυνση πιάνει τη μία και χάνει την άλλη.
 */
export function normalizeCityKey(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleUpperCase('el').trim()
}

/**
 * Λατινικές γραφές ελληνικών τοπωνυμίων που υπάρχουν ΗΔΗ στη βάση.
 * Προστίθεται εγγραφή μόνο όταν εμφανιστεί πραγματική τιμή — όχι εκ των
 * προτέρων, γιατί ένας αυτόματος μεταγραφέας θα έκανε περισσότερη ζημιά.
 */
const GREEKLISH: Record<string, string> = {
  ATTIKH: 'Αττική',
  ATHINA: 'Αθήνα',
  ATHENS: 'Αθήνα',
  THESSALONIKI: 'Θεσσαλονίκη',
}

/** Γραφή σύγκρισης → το κλειδί όπως είναι γραμμένο στους καταλόγους. */
const CANONICAL: Map<string, string> = (() => {
  const m = new Map<string, string>()
  for (const k of Object.keys(CITY_TO_PROVINCE)) m.set(normalizeCityKey(k), k)
  for (const k of Object.keys(CITY_COORDINATES)) if (!m.has(normalizeCityKey(k))) m.set(normalizeCityKey(k), k)
  // Οι περιφέρειες περνούν από την ΙΔΙΑ συνάρτηση: το «ATTIKH» του μέλους
  // ήταν σε πεδίο Περιφέρειας, όχι Πόλης.
  for (const k of Object.values(NUTS_TO_PROVINCE)) if (!m.has(normalizeCityKey(k))) m.set(normalizeCityKey(k), k)
  // Greeklish που συναντήθηκαν στα πραγματικά δεδομένα. Δεν είναι
  // μεταγραφέας — είναι ρητός κατάλογος για ό,τι έχει ήδη γραφτεί.
  for (const [greeklish, greek] of Object.entries(GREEKLISH)) m.set(normalizeCityKey(greeklish), greek)
  return m
})()

/**
 * Το όνομα όπως το ξέρουν οι κατάλογοι, ή το αρχικό αν δεν αναγνωρίζεται.
 *
 * ΑΓΝΩΣΤΗ ΠΟΛΗ ΠΕΡΝΑΕΙ ΑΠΕΙΡΑΧΤΗ. Καμία μαντεψιά: αν κάποιος μένει σε
 * χωριό που δεν είναι στον κατάλογο, κρατάει ό,τι έγραψε.
 */
export function canonicalCity(raw: string): string {
  if (!raw) return raw
  return CANONICAL.get(normalizeCityKey(raw)) ?? raw
}

/** Αναγνωρίζεται από τον κατάλογο; — για να ξέρει η φόρμα αν θα σταθεροποιήσει. */
export function isKnownCity(raw: string): boolean {
  return !!raw && CANONICAL.has(normalizeCityKey(raw))
}

/**
 * Λίστα χωρισμένη με κόμμα → κανονικοποιημένη λίστα.
 * Τα πεδία πόλης δέχονται πολλές πόλεις («Αθήνα, Θεσσαλονίκη»).
 */
export function canonicalCityList(raw: string): string {
  if (!raw) return raw
  return raw
    .split(',')
    .map(c => c.trim())
    .filter(c => c && c !== '-')
    .map(canonicalCity)
    .join(', ')
}
