/**
 * Εξοδολόγια μελών — κοινό λεξιλόγιο και κανόνες, ίδιοι σε φόρμα και server.
 *
 * Η φόρμα στο /expenses και η διαδρομή /api/expenses/claim διαβάζουν ΤΑ ΙΔΙΑ
 * σταθερά από εδώ: ό,τι βλέπει το μέλος είναι ό,τι ελέγχει ο server. Ο
 * έλεγχος στον browser είναι ευγένεια — η απόφαση είναι πάντα του server.
 */

/** Αφορμές μετακίνησης. Οι τρεις τελευταίες θέλουν όνομα δράσης/έργου. */
/**
 * ──────────────────────────────────────────────────────────────────────
 *  MIDTERM 2026 — ΟΛΟΚΛΗΡΟΣ ο κανόνας της δράσης, σε ΕΝΑ σημείο.
 *
 *  ΓΙΑ ΝΑ ΦΥΓΕΙ ΜΕΤΑ ΤΗ ΔΡΑΣΗ: `grep -rn MIDTERM_2026` και σβήσε ό,τι
 *  βρεις, μαζί με αυτό το μπλοκ και το label από τα EVENT_TYPES. Τίποτα
 *  άλλο δεν χρειάζεται επαναφορά — καμία άλλη δράση δεν το ακουμπά.
 *
 *  Απαντήσεις Γιώργου, 1/10/2026:
 *   · 40 € ανά άτομο ΣΤΑΘΕΡΑ, ανεξαρτήτως αφετηρίας. Από Λάρισα με
 *     εισιτήριο 35 € παίρνει 35· με 45 € παίρνει 40.
 *   · Χωρίς ανώτατο πλήθος συνταξιδιωτών: «τα μέλη δεν μας κοροϊδεύουν,
 *     και θα βρεθούμε ούτως ή άλλως».
 *   · Το σκέτο «Midterm» ΜΕΝΕΙ για τα επόμενα.
 * ──────────────────────────────────────────────────────────────────────
 */
export const MIDTERM_2026 = {
  label: 'Midterm 2026 - Θεσσαλονίκη/Goethe Institut',
  /** Οι ημερομηνίες της ΔΡΑΣΗΣ — κλειδωμένες, δεν τις ορίζει το μέλος */
  start: '2026-11-20',
  end: '2026-11-22',
  /** Η αφετηρία αλλάζει (κάποιοι έρχονται από αλλού)· ο προορισμός όχι */
  defaultFrom: 'Αθήνα',
  lockedTo: 'Θεσσαλονίκη',
  /** Αποζημιώνονται ΜΟΝΟ έξοδα ταξιδιού */
  lockedCategory: 'Ταξίδι',
  /** Ανά άτομο — ο αιτών συν όσοι δηλωθούν στη «Μετακίνηση μαζί με μέλη» */
  capPerPerson: 40,
  coTravellerWarning: 'Μόνο 1 άτομο ανά όχημα κάνει το εξοδολόγιο!',
  capNote: 'Η κάλυψη του CforC για αυτή τη δράση είναι 50% του ΚΤΕΛ Αθήνα–Θεσσαλονίκη, δηλαδή 40 € ανά άτομο.',
  /** Το κομμάτι της διεύθυνσης: /expenses?event=midterm-2026 */
  slug: 'midterm-2026',
  /**
   * Το όριο των υποτρόφων BAN — ΟΧΙ των μελών.
   *
   * Η χρηματοδότηση του BAN καλύπτει συγκεκριμένο αριθμό ατόμων, και όποιος
   * το μάθει ΜΕΤΑ τη δήλωση το μαθαίνει αργά. Φαίνεται μόνο στην ιδιότητα
   * που αφορά: ένα μέλος που το διάβαζε θα νόμιζε ότι ισχύει και για εκείνο.
   */
  banSeats: 14,
  banCapacity: 'non-member-ban',
  /**
   * Ως πότε δέχεται εξοδολόγια η γραμματεία χωρίς συνεννόηση.
   *
   * Δεν είναι προθεσμία δικαιώματος — είναι ροή εργασίας: μετά από αυτό το
   * σημείο η εκκαθάριση έχει κλείσει και η υποβολή θέλει άνθρωπο. Γι' αυτό
   * η οθόνη ΔΕΝ λέει «έχασες», λέει «γράψε στο finance@».
   */
  claimsCloseOn: '2026-11-30',
} as const

/**
 * Η σημείωση των θέσεων, για το μπλοκ που τη χρειάζεται.
 *
 * ΠΑΡΑΓΕΤΑΙ, δεν αντιγράφεται: το όριο ισχύει και για τη μετακίνηση και για
 * τη διαμονή, και δύο χειρόγραφες προτάσεις με τον ίδιο αριθμό θα απέκλιναν
 * την πρώτη φορά που αλλάξει ο αριθμός — σε ένα μόνο από τα δύο σημεία.
 */
export const BAN_SEAT_NOTE_FOR: Record<string, string> = {
  travel: 'εξόδων μετακίνησης',
  accommodation: 'διαμονής',
}

export function banSeatNote(key: string): string | null {
  const what = BAN_SEAT_NOTE_FOR[key]
  if (!what) return null
  return `Η κάλυψη ${what} για υποτρόφους START αφορά έως ${MIDTERM_2026.banSeats} άτομα. `
    + 'Θα ενημερωθείτε γι\u2019 αυτό με email.'
}

/**
 * Από τη διεύθυνση στην αφορμή.
 *
 * Κλειστός χάρτης, ΟΧΙ ελεύθερη αντιστοίχιση: ό,τι δεν αναγνωρίζεται
 * αγνοείται και η φόρμα ανοίγει κανονικά. Έτσι μια χαλασμένη διεύθυνση δεν
 * κλειδώνει κανέναν έξω — απλώς δεν προεπιλέγει τίποτα.
 */
const EVENT_SLUGS: Record<string, { label: string; end: string; closes: string; title: string }> = {
  [MIDTERM_2026.slug]: {
    label: MIDTERM_2026.label,
    end: MIDTERM_2026.end,
    closes: MIDTERM_2026.claimsCloseOn,
    title: '5ο CforC Midterm & ReStart 2026',
  },
}

export function eventFromSlug(slug: string | null | undefined) {
  const k = String(slug || '').trim().toLowerCase()
  return (k && Object.prototype.hasOwnProperty.call(EVENT_SLUGS, k)) ? EVENT_SLUGS[k] : null
}

/**
 * Σε ποια φάση βρίσκεται το παράθυρο υποβολής.
 *
 * ΤΡΕΙΣ καταστάσεις, όχι δύο, γιατί το «κλειστό» σημαίνει δύο τελείως
 * διαφορετικά πράγματα για τον άνθρωπο μπροστά στην οθόνη: «δεν ήρθε η ώρα,
 * κράτα τον σύνδεσμο» και «πέρασε η ώρα, μίλα με τη γραμματεία». Ένα
 * boolean θα τα έλεγε και τα δύο «όχι».
 *
 * Και τα δύο άκρα ΜΕΤΡΑΝΕ ΜΕΣΑ: η δράση τελειώνει 22/11 και η υποβολή
 * ανοίγει 23/11· κλείνει στο τέλος της 30/11.
 */
export type ClaimWindow = 'early' | 'open' | 'late'

export function claimWindow(slug: string | null | undefined, today: string): ClaimWindow {
  const ev = eventFromSlug(slug)
  if (!ev) return 'open'      // χωρίς αναγνωρισμένη δράση, η φόρμα είναι πάντα ανοιχτή
  if (today <= ev.end) return 'early'
  if (ev.closes && today > ev.closes) return 'late'
  return 'open'
}

/** Συντομογραφία για τις διαδρομές που θέλουν μόνο «περνά ή όχι» */
export function claimWindowOpen(slug: string | null | undefined, today: string): boolean {
  return claimWindow(slug, today) === 'open'
}

/** Πού στέλνουμε όποιον άργησε — άνθρωπος, όχι φόρμα */
export const CLAIMS_LATE_CONTACT = 'finance@cultureforchange.net'

/**
 * Πόσοι συνταξίδεψαν — ΜΙΑ συνάρτηση για οθόνη και διαδρομή.
 *
 * Η οθόνη κρατά πίνακα και τον στέλνει με `join(', ')`· ο server παίρνει
 * τη συμβολοσειρά. Αν ο καθένας μετρούσε μόνος του, θα απόκλιναν σιωπηλά
 * και το όριο θα έβγαινε αλλιώς στα δύο άκρα.
 */
export function countCoTravellers(value: string | string[] | null | undefined): number {
  if (Array.isArray(value)) return value.filter(v => String(v).trim()).length
  return String(value || '').split(',').map(s => s.trim()).filter(Boolean).length
}

/** Το όριο κάλυψης για μια δράση, ή null αν δεν έχει. */
export function eventCap(eventType: string, coTravellers: number): number | null {
  if (eventType !== MIDTERM_2026.label) return null
  // +1 ο ίδιος ο αιτών. Μη αρνητικό, ακόμη κι αν έρθει σκουπίδι.
  const people = Math.max(0, Math.floor(coTravellers)) + 1
  return MIDTERM_2026.capPerPerson * people
}

export const EVENT_TYPES = [
  'Γενική Συνέλευση',
  'Midterm',
  MIDTERM_2026.label,
  'ΟΣ meetup',
  'Δράση εσωτερικού',
  'Δράση εξωτερικού',
  'Project',
  'Άλλο',
] as const
export type EventType = (typeof EVENT_TYPES)[number]

/** Πότε ζητάμε επιπλέον ελεύθερο κείμενο («ποια δράση;») */
export const EVENT_NEEDS_NAME: readonly EventType[] = [
  'Δράση εσωτερικού', 'Δράση εξωτερικού', 'Project', 'Άλλο',
]

export const EXPENSE_CATEGORIES = [
  'Ταξίδι',
  'Διαμονή',
  'Τοπικές μετακινήσεις',
  'Διατροφή',
  'Άλλο',
] as const
export type ExpenseLineCategory = (typeof EXPENSE_CATEGORIES)[number]

/**
 * Τράπεζες που λειτουργούν στην Ελλάδα, όπως τις γράφουν στα IBAN τους.
 * Η τελευταία επιλογή αφήνει το μέλος να γράψει ό,τι δεν είναι στη λίστα
 * (ξένη τράπεζα, νέος πάροχος) — δεν κλειδώνουμε κανέναν έξω.
 */
export const BANKS = [
  'Alpha Bank',
  'Εθνική Τράπεζα',
  'Eurobank',
  'Τράπεζα Πειραιώς',
  'Attica Bank',
  'Optima Bank',
  'Παγκρήτια Τράπεζα',
  'Συνεταιριστική Τράπεζα Ηπείρου',
  'Συνεταιριστική Τράπεζα Θεσσαλίας',
  'Συνεταιριστική Τράπεζα Καρδίτσας',
  'Συνεταιριστική Τράπεζα Χανίων',
  'Viva.com',
  'Revolut',
  'Wise',
  'N26',
] as const
export const BANK_OTHER = 'Άλλη τράπεζα'

export interface ReceiptTypeSpec {
  label: string
  /** Απαιτεί ΔΥΟ αρχεία: το παραστατικό πληρωμής ΚΑΙ την απόδειξη επιβίβασης */
  pair?: { first: string; second: string }
}

/**
 * Είδη παραστατικών ανά κατηγορία. Το αεροπορικό εισιτήριο θέλει δύο
 * αρχεία: η πληρωμή δείχνει το ποσό, η κάρτα επιβίβασης δείχνει ότι το
 * ταξίδι έγινε — χωρίς το δεύτερο δεν τεκμηριώνεται η δαπάνη.
 */
export const RECEIPT_TYPES: Record<ExpenseLineCategory, ReceiptTypeSpec[]> = {
  'Ταξίδι': [
    { label: 'Αεροπορικό εισιτήριο', pair: { first: 'απόδειξη πληρωμής', second: 'κάρτα επιβίβασης' } },
    { label: 'Ακτοπλοϊκό εισιτήριο' },
    { label: 'Εισιτήριο τρένου' },
    { label: 'Εισιτήριο ΚΤΕΛ / λεωφορείου' },
    { label: 'Καύσιμα' },
    { label: 'Διόδια' },
    { label: 'Ενοικίαση αυτοκινήτου' },
    { label: 'Άλλο παραστατικό ταξιδιού' },
  ],
  'Διαμονή': [
    { label: 'Ξενοδοχείο' },
    { label: 'Ενοικιαζόμενο κατάλυμα' },
    { label: 'Άλλο παραστατικό διαμονής' },
  ],
  'Τοπικές μετακινήσεις': [
    { label: 'Ταξί' },
    { label: 'Αστική συγκοινωνία (λεωφορείο/μετρό)' },
    { label: 'Στάθμευση' },
    { label: 'Άλλη τοπική μετακίνηση' },
  ],
  'Διατροφή': [
    { label: 'Εστιατόριο / καφέ' },
    { label: 'Σούπερ μάρκετ' },
    { label: 'Άλλο παραστατικό διατροφής' },
  ],
  'Άλλο': [
    { label: 'Εκτυπώσεις / αναλώσιμα' },
    { label: 'Εισιτήριο εκδήλωσης' },
    { label: 'Άλλο' },
  ],
}

export function receiptSpec(category: string, receiptType: string): ReceiptTypeSpec | null {
  const list = RECEIPT_TYPES[category as ExpenseLineCategory]
  return list?.find(r => r.label === receiptType) || null
}

/**
 * Τα μέσα μετακίνησης είναι ΤΑ ΙΔΙΑ με τα παραστατικά της κατηγορίας
 * «Ταξίδι»: ό,τι δηλώνεις ως μέσο, το ίδιο παραστατικό θα ανεβάσεις.
 */
export const TRAVEL_MODES = RECEIPT_TYPES['Ταξίδι'].map(r => r.label)

export interface TravelLeg {
  from: string
  to: string
  mode: string
  /** Η επιστροφή παράγεται από τα σκέλη μετάβασης όταν ζητηθεί */
  direction: 'outbound' | 'return'
}

/**
 * Η επιστροφή είναι η διαδρομή ανάποδα: τελευταίος σταθμός → πρώτος.
 * Με μία στάση (Α→Β) γίνεται Β→Α· με δύο (Α→Β→Γ) γίνεται Γ→Β→Α, ώστε να
 * τεκμηριώνεται και το ενδιάμεσο σκέλος.
 */
export function buildReturnLegs(outbound: TravelLeg[]): TravelLeg[] {
  return outbound
    .filter(l => l.from.trim() && l.to.trim())
    .slice()
    .reverse()
    .map(l => ({ from: l.to, to: l.from, mode: l.mode, direction: 'return' as const }))
}

export function allLegs(outbound: TravelLeg[], returnIncluded: boolean): TravelLeg[] {
  const out = outbound.filter(l => l.from.trim() && l.to.trim())
  return returnIncluded ? [...out, ...buildReturnLegs(out)] : out
}

export interface ClaimLineFile {
  /**
   * Θέση στο ζεύγος: 1 = πληρωμή, 2 = κάρτα επιβίβασης.
   * Η θέση 2 μπορεί να έχει ΠΟΛΛΑ αρχεία: ένα εισιτήριο μετ' επιστροφής
   * έχει δύο κάρτες, μια πτήση με ανταπόκριση τέσσερις.
   */
  slot: 1 | 2
  name: string
  size: number
  /** id στη Media Library του Strapi (Μονάδα 1) */
  mediaId?: number
  url?: string
  /** id στο Drive (Μονάδα 2) */
  driveId?: string
}

export interface ClaimLine {
  category: string
  receiptType: string
  description: string
  /** Έναρξη του εξόδου — και η ημερομηνία που μπαίνει στο όνομα του αρχείου */
  date: string          // yyyy-MM-dd
  /** Λήξη· ίδια με την έναρξη σε έξοδα μιας ημέρας (π.χ. ταξί) */
  dateEnd?: string      // yyyy-MM-dd
  amount: number
  files: ClaimLineFile[]
  /**
   * Ένα παραστατικό για πήγαινε ΚΑΙ έλα — εισιτήριο μετ' επιστροφής.
   * Το ποσό είναι ΜΙΑ πληρωμή και καλύπτει δύο σκέλη της διαδρομής· χωρίς
   * αυτό, το μέλος αναγκαζόταν να «μοιράσει» το ποσό σε δύο γραμμές ή να
   * βάλει 0 στην επιστροφή, που απορρίπτεται. (5/11/2026, Midterm)
   */
  coversReturn?: boolean
}

/**
 * Σκέλη της διαδρομής που δεν έχουν ακόμη το έξοδό τους.
 *
 * Κάθε σκέλος δηλώνει το δικό του μέσο, οπότε μια μικτή διαδρομή —
 * αεροπλάνο πήγαινε, ΚΤΕΛ επιστροφή — παράγει δύο διαφορετικές υποδείξεις.
 * Μετράμε ανά μέσο: αν η διαδρομή έχει δύο αεροπορικά σκέλη και μία γραμμή
 * «Αεροπορικό εισιτήριο», λείπει ένα.
 *
 * Είναι ΥΠΟΔΕΙΞΗ, όχι κανόνας: μπορεί ένα εισιτήριο να καλύπτει και τις δύο
 * κατευθύνσεις, ή να πλήρωσε κάποιος άλλος (π.χ. συνεπιβάτης σε αυτοκίνητο).
 * Γι' αυτό επιστρέφουμε τι λείπει και αποφασίζει το μέλος.
 */
export function missingTravelLines(
  legs: TravelLeg[],
  lines: Array<{ receiptType: string; coversReturn?: boolean }>,
): TravelLeg[] {
  const counted = new Map<string, number>()
  for (const l of lines) {
    const t = String(l.receiptType || '').trim()
    // Το μετ' επιστροφής μετράει για δύο σκέλη του ίδιου μέσου
    if (t) counted.set(t, (counted.get(t) || 0) + (l.coversReturn ? 2 : 1))
  }
  const missing: TravelLeg[] = []
  for (const leg of legs) {
    const mode = String(leg.mode || '').trim()
    if (!mode || !leg.from.trim() || !leg.to.trim()) continue
    const left = counted.get(mode) ?? 0
    if (left > 0) counted.set(mode, left - 1)
    else missing.push(leg)
  }
  return missing
}

export const MAX_LINES = 40
export const MAX_FILE_BYTES = 10 * 1024 * 1024
export const MAX_TOTAL_BYTES = 40 * 1024 * 1024
export const ALLOWED_FILE_TYPES = [
  'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic',
]

/** Στρογγυλοποίηση σε λεπτά — ποτέ αθροίσματα με δεκαδικά σκουπίδια */
export const round2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

/**
 * Σύνολα, με προαιρετικό ΑΝΩΤΑΤΟ ΟΡΙΟ κάλυψης.
 *
 * Σειρά πράξεων, απόφαση Γιώργου 1/10/2026: ΠΡΩΤΑ κόβει το όριο, ΜΕΤΑ
 * αφαιρείται η προκαταβολή. Έξοδα 100 €, προκαταβολή 30 €, όριο 40 € →
 * πληρωτέο 10 €, όχι 40 €. Το όριο είναι ό,τι πληρώνει συνολικά το CforC
 * γι' αυτό το άτομο, και η προκαταβολή είναι ΜΕΡΟΣ του.
 *
 * Χωρίς `cap` η συμπεριφορά είναι ακριβώς η παλιά — καμία άλλη δράση δεν
 * αλλάζει.
 */
export function computeTotals(lines: ClaimLine[], advance: number, cap?: number | null) {
  const total = round2(lines.reduce((s, l) => s + (Number(l.amount) || 0), 0))
  const adv = round2(Math.max(0, Number(advance) || 0))
  const covered = typeof cap === 'number' && cap >= 0 ? Math.min(total, cap) : total
  return {
    total,
    advance: adv,
    payable: round2(covered - adv),
    /** Κόπηκε από το όριο; Το χρειάζεται η οθόνη για να εξηγήσει γιατί */
    capped: covered < total,
    cap: typeof cap === 'number' ? cap : null,
  }
}

/** Ημέρες διεξαγωγής, με τις δύο άκρες να μετράνε (1η–3η = 3 ημέρες) */
export function eventDays(start: string, end: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return null
  const a = Date.parse(`${start}T00:00:00Z`)
  const b = Date.parse(`${end}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null
  return Math.round((b - a) / 86400000) + 1
}

export interface ClaimInput {
  eventType: string
  eventName?: string
  eventStart: string
  eventEnd: string
  travelLegs?: TravelLeg[]
  returnIncluded?: boolean
  coTravellers?: string
  lines: ClaimLine[]
  advance: number
  bankName: string
  accountHolder: string
  iban: string
  signature?: string
  notes?: string
}

/** Ελληνικό IBAN: GR + 25 χαρακτήρες· δεχόμαστε και ξένα (15-34) */
export function normaliseIban(raw: string): string {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}
export function ibanLooksValid(raw: string): boolean {
  const v = normaliseIban(raw)
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v)) return false
  if (v.startsWith('GR') && v.length !== 27) return false
  // Έλεγχος mod-97 (ISO 13616) — πιάνει τα τυπογραφικά, όχι λάθος λογαριασμό
  const re = v.slice(4) + v.slice(0, 4)
  let rem = 0
  for (const ch of re) {
    const part = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55)
    for (const d of part) rem = (rem * 10 + Number(d)) % 97
  }
  return rem === 1
}

/** Ο server ΔΕΝ εμπιστεύεται τη φόρμα: ό,τι φτάνει εδώ ξαναελέγχεται */
/** Ποιο πεδίο μιας γραμμής εξόδου φταίει — για να το δείξει η φόρμα ΕΠΙ ΤΟΠΟΥ. */
export type ClaimLineField = 'category' | 'receiptType' | 'amount' | 'date' | 'dateEnd' | 'file1' | 'file2'
export type ClaimProblem = { message: string; line?: number; field?: ClaimLineField }

/**
 * Ο ΙΔΙΟΣ έλεγχος με το validateClaim, με θέση: ποια γραμμή (0-based) και
 * ποιο πεδίο. Τα μηνύματα χρησιμοποιούν τις ΛΕΞΕΙΣ ΤΗΣ ΟΘΟΝΗΣ («ΕΞΟΔΟ 2»,
 * «Έναρξη») — το «Γραμμή 2: ημερομηνία έναρξης» διαβάστηκε ως η ημερομηνία
 * της δράσης, που ήταν συμπληρωμένη (5/11/2026).
 */
export function validateClaimDetail(input: ClaimInput): ClaimProblem | null {
  if (!EVENT_TYPES.includes(input.eventType as EventType)) return { message: 'Διάλεξε αφορμή μετακίνησης' }
  if (EVENT_NEEDS_NAME.includes(input.eventType as EventType) && !String(input.eventName || '').trim()) {
    return { message: 'Συμπλήρωσε για ποια δράση ή project πρόκειται' }
  }
  const days = eventDays(input.eventStart, input.eventEnd)
  if (days === null) return { message: 'Οι ημερομηνίες διεξαγωγής δεν είναι έγκυρες' }
  if (days > 60) return { message: 'Οι ημερομηνίες διεξαγωγής μοιάζουν λάθος (πάνω από 60 ημέρες)' }

  const legs = Array.isArray(input.travelLegs) ? input.travelLegs : []
  for (const [i, l] of legs.entries()) {
    const from = String(l?.from || '').trim()
    const to = String(l?.to || '').trim()
    if (!from && !to) continue
    if (!from || !to) return { message: `Σκέλος ${i + 1}: συμπλήρωσε και τις δύο πόλεις` }
    if (!String(l?.mode || '').trim()) return { message: `Σκέλος ${i + 1}: διάλεξε μέσο μετακίνησης` }
  }

  const lines = Array.isArray(input.lines) ? input.lines : []
  if (!lines.length) return { message: 'Πρόσθεσε τουλάχιστον ένα έξοδο' }
  if (lines.length > MAX_LINES) return { message: `Το πολύ ${MAX_LINES} γραμμές εξόδων` }
  for (const [i, l] of lines.entries()) {
    const n = i + 1
    if (!EXPENSE_CATEGORIES.includes(l.category as ExpenseLineCategory)) return { message: `ΕΞΟΔΟ ${n}: διάλεξε «Κατηγορία»`, line: i, field: 'category' }
    const spec = receiptSpec(l.category, l.receiptType)
    if (!spec) return { message: `ΕΞΟΔΟ ${n}: διάλεξε «Είδος παραστατικού»`, line: i, field: 'receiptType' }
    if (!(Number(l.amount) > 0)) return { message: `ΕΞΟΔΟ ${n}: το «Ποσό» πρέπει να είναι μεγαλύτερο από 0`, line: i, field: 'amount' }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(l.date || ''))) return { message: `ΕΞΟΔΟ ${n}: συμπλήρωσε την «Έναρξη» — την ημερομηνία του εξόδου`, line: i, field: 'date' }
    if (l.dateEnd) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(l.dateEnd))) return { message: `ΕΞΟΔΟ ${n}: μη έγκυρη «Ολοκλήρωση»`, line: i, field: 'dateEnd' }
      if (l.dateEnd < l.date) return { message: `ΕΞΟΔΟ ${n}: η «Ολοκλήρωση» δεν μπορεί να προηγείται της «Έναρξης»`, line: i, field: 'dateEnd' }
    }
    const files = Array.isArray(l.files) ? l.files : []
    if (!files.some(f => f.slot === 1)) return { message: `ΕΞΟΔΟ ${n}: επισύναψε το παραστατικό`, line: i, field: 'file1' }
    if (spec.pair && !files.some(f => f.slot === 2)) {
      return { message: `ΕΞΟΔΟ ${n} (${spec.label}): λείπει η ${spec.pair.second}`, line: i, field: 'file2' }
    }
  }

  // Με το ΙΔΙΟ όριο που θα αποθηκευτεί — αλλιώς ο έλεγχος κρίνει άλλο ποσό
  // από αυτό που γράφεται, και περνά αίτηση που μετά βγαίνει μηδενική.
  const capForCheck = eventCap(String(input.eventType || ''), countCoTravellers(input.coTravellers))
  const { total, payable } = computeTotals(lines, input.advance, capForCheck)
  if (total <= 0) return { message: 'Το σύνολο πρέπει να είναι μεγαλύτερο από 0' }
  if (payable < 0) return { message: 'Η προκαταβολή δεν μπορεί να ξεπερνά το ποσό που καλύπτεται' }
  if (payable === 0) return { message: 'Το πληρωτέο είναι 0 — δεν χρειάζεται εξοδολόγιο' }

  if (!String(input.accountHolder || '').trim()) return { message: 'Συμπλήρωσε το όνομα δικαιούχου' }
  if (!ibanLooksValid(input.iban)) return { message: 'Το IBAN δεν είναι έγκυρο' }
  return null
}

/** Μόνο το μήνυμα — για τον server και τα τεστ. */
export function validateClaim(input: ClaimInput): string | null {
  return validateClaimDetail(input)?.message ?? null
}

/** Ο αριθμός εξοδολογίου: ΕΞ-2026-014 */
export function formatClaimNumber(year: number, seq: number): string {
  return `ΕΞ-${year}-${String(seq).padStart(3, '0')}`
}

const clean = (s: string) =>
  String(s || '').replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim()

/**
 * Όνομα αρχείου παραστατικού — φτιαγμένο για να ξαναβρίσκεται:
 *   ΜΠΑΡΑΤΑ ΑΡΓΥΡΩ_Αεροπορικό εισιτήριο_22-12-2026_148,50_ΕΞ-2026-014_1of2-πληρωμή.pdf
 */
export function buildAttachmentName(opts: {
  memberName: string
  receiptType: string
  date: string
  amount: number
  claimNumber: string
  slot: 1 | 2
  pair?: { first: string; second: string }
  /** Όταν η θέση έχει πολλά αρχεία: ποιο είναι αυτό (από 1) και πόσα είναι όλα */
  seq?: number
  count?: number
  ext: string
}): string {
  const [y, m, d] = opts.date.split('-')
  const amount = opts.amount.toFixed(2).replace('.', ',')
  // Δύο κάρτες επιβίβασης δεν γίνεται να έχουν το ΙΔΙΟ όνομα: «κάρτα
  // επιβίβασης 1», «κάρτα επιβίβασης 2» — μόνο όταν όντως είναι πάνω από μία
  const multi = (opts.count ?? 1) > 1 && opts.seq ? ` ${opts.seq}` : ''
  const part = opts.pair
    ? `_${opts.slot}of2-${clean(opts.slot === 1 ? opts.pair.first : opts.pair.second)}${multi}`
    : ''
  const ext = opts.ext.replace(/^\./, '').toLowerCase() || 'pdf'
  return `${clean(opts.memberName)}_${clean(opts.receiptType)}_${d}-${m}-${y}_${amount}_${opts.claimNumber}${part}.${ext}`
}

/**
 * Όνομα του ίδιου του εξοδολογίου, φτιαγμένο για τον parser των παραστατικών
 * (lib/invoiceFilename): το ΠΟΣΟ στο όνομα είναι το ΠΛΗΡΩΤΕΟ — αυτό που θα
 * βρεθεί στις χρεώσεις της τράπεζας στο τέλος του μήνα. Μόνο όταν υπάρχει
 * προκαταβολή γράφουμε «σύνολο→πληρωτέο», όπως ήδη κάνουν τα τιμολόγια.
 */
export function buildClaimPdfName(opts: {
  memberName: string
  claimNumber: string
  submittedDate: string   // yyyy-MM-dd
  total: number
  payable: number
  /**
   * Τι πληρώθηκε ΣΤ' ΑΛΗΘΕΙΑ — δίνεται μόνο μετά την πληρωμή.
   *
   * ΓΙΑΤΙ ΜΠΑΙΝΕΙ ΣΤΟ ΟΝΟΜΑ: τα έξοδα του μήνα χτίζονται από τα ΟΝΟΜΑΤΑ των
   * αρχείων του φακέλου Drive, και το `expense-intake` ταιριάζει κάθε
   * παραστατικό με τις χρεώσεις της τράπεζας έχοντας «κύριο κλειδί το ΠΟΣΟ».
   * Αν το όνομα κρατούσε το ΖΗΤΟΥΜΕΝΟ ενώ η τράπεζα χρέωσε άλλο, το
   * εξοδολόγιο είτε δεν θα ταίριαζε ποτέ είτε θα κολλούσε σε ΑΛΛΗ χρέωση
   * του ίδιου ποσού.
   *
   * Το `parseInvoiceFilename` διαβάζει ήδη ζεύγος «α→β» και κρατά το ΔΕΥΤΕΡΟ
   * ως ποσό. Άρα `ζητούμενο→πληρωθέν` δίνει δωρεάν και σωστό ταίριασμα και
   * ορατή διαφορά, χωρίς νέα σύμβαση για τα υπόλοιπα παραστατικά.
   */
  paidAmount?: number | null
}): string {
  const [y, m, d] = opts.submittedDate.split('-')
  const money = (n: number) => n.toFixed(2).replace('.', ',')
  // Η θέση του ζεύγους είναι ΜΙΑ. Όταν υπάρχει πληρωμή με άλλο ποσό, αυτή
  // κερδίζει: το σύνολο πριν την προκαταβολή δεν είναι ποτέ αυτό που χρέωσε
  // η τράπεζα, και ζει ούτως ή άλλως μέσα στο PDF και στο Strapi.
  const paidDiffers = opts.paidAmount != null && Math.abs(opts.paidAmount - opts.payable) > 0.004
  const amount = paidDiffers
    ? `${money(opts.payable)}→${money(opts.paidAmount as number)}`
    : opts.total - opts.payable > 0.004
      ? `${money(opts.total)}→${money(opts.payable)}`
      : money(opts.payable)
  return `ΕΞΟΔΟΛΟΓΙΟ ${clean(opts.memberName)}_${opts.claimNumber}_${d}-${m}-${y}_${amount}.pdf`
}

/**
 * ΤΙ ΚΑΤΑΤΕΘΗΚΕ ΣΤ' ΑΛΗΘΕΙΑ — μία πηγή, όχι μία ανά οθόνη.
 *
 * Το PaidAmount γράφεται μόνο όταν το ποσό ΔΙΑΦΕΡΕΙ από το Payable· όταν
 * λείπει, πληρώθηκε ολόκληρο και η απάντηση είναι το Payable.
 *
 * Η ΠΑΓΙΔΑ ΕΙΝΑΙ ΤΟ ΜΗΔΕΝ: ο έλεγχος ήταν `> 0`, οπότε ένα αποθηκευμένο
 * 0 έπεφτε στην εφεδρική τιμή και εμφανιζόταν ως ΟΛΟΚΛΗΡΟ το εξοδολόγιο —
 * και στο OC και στη σελίδα του ίδιου του μέλους. Μηδέν είναι ΤΙΜΗ, όχι
 * απουσία τιμής· μόνο το `null` είναι απουσία.
 *
 * Ζούσε σε δύο αντίγραφα (OC και «τα εξοδολόγιά μου») με πανομοιότυπο
 * κείμενο. Εδώ είναι ένα: η επόμενη διόρθωση δεν μπορεί να πιάσει το ένα
 * και να ξεχάσει το άλλο.
 */
/**
 * Είναι αυτή η γραμμή εξόδου ΕΞΟΔΟΛΟΓΙΟ;
 *
 * Το κριτήριο είναι το όνομα προμηθευτή, γιατί αυτό είναι ό,τι φτάνει στα
 * ΕΣΟΔΑ-ΕΞΟΔΑ: η γραμμή χτίζεται από το όνομα του αρχείου στο Drive, που
 * φτιάχνει το buildClaimPdfName με πρόθεμα «ΕΞΟΔΟΛΟΓΙΟ ». Δεν υπάρχει
 * σύνδεσμος προς τη συλλογή expense-claims — αυτό είναι το μόνο νήμα.
 *
 * Χρειάζεται επειδή η ΔΙΑΦΟΡΑ δύο ποσών σημαίνει άλλο πράγμα εδώ: σε
 * τιμολόγιο είναι κρατήσεις, σε εξοδολόγιο είναι «δεν καλύφθηκε όλο».
 */
export function isExpenseClaimSupplier(name: string | null | undefined): boolean {
  // ΟΧΙ `\b`: το JS το ορίζει πάνω σε [A-Za-z0-9_], οπότε μετά από ελληνικό
  // κεφαλαίο δεν ταιριάζει ΠΟΤΕ. Ρητό διαχωριστικό αντί για όριο λέξης.
  return /^\s*ΕΞΟΔΟΛΟΓΙΟ(\s|_|$)/.test(String(name || ''))
}

export function paidAmountOf(c: { PaidAmount?: unknown; Payable?: unknown }): number {
  const stored = Number(c.PaidAmount)
  if (c.PaidAmount !== null && c.PaidAmount !== undefined && c.PaidAmount !== '' && Number.isFinite(stored) && stored >= 0) {
    return stored
  }
  return Number(c.Payable) || 0
}
