import {
  TAXONOMY,
  getCategoryForSubcategory,
  getSubLabel,
  isCategory,
} from './memberTaxonomy'

/**
 * ΠΟΙΟΣ ΣΥΜΠΛΗΡΩΝΕΙ ΠΟΙΟΝ — Η ΜΗΧΑΝΗ ΤΩΝ «ΠΙΘΑΝΩΝ ΣΥΝΕΡΓΑΤΩΝ».
 *
 * Το ζητούμενο ΔΕΝ είναι «βρες μου τον πιο όμοιο». Δύο παραγωγοί που
 * δηλώνουν τα ίδια τρία πεδία δεν έχουν λόγο να συνεργαστούν· ένας
 * παραγωγός και μια εικαστικός στον ΙΔΙΟ τομέα έχουν. Γι' αυτό η
 * βαθμολογία ανταμείβει τον **κοινό τομέα με ΔΙΑΦΟΡΕΤΙΚΗ τέχνη**.
 *
 * ΤΡΙΑ ΠΡΑΓΜΑΤΑ ΠΟΥ ΜΕΤΡΗΘΗΚΑΝ ΣΤΑ ΑΛΗΘΙΝΑ ΔΕΔΟΜΕΝΑ (6/12/2026, 97 ορατά
 * μέλη) και καθορίζουν κάθε σταθερά εδώ:
 *
 * 1. ΤΑ ΣΥΧΝΑ ΠΕΔΙΑ ΔΕΝ ΛΕΝΕ ΤΙΠΟΤΑ. «Παραγωγή & Οργάνωση» το έχουν 30
 *    άτομα, «Πολιτιστική Διαχείριση» 28. Απλή επικάλυψη θα ανακοίνωνε
 *    «ταιριάζεις με 30 μέλη». Γι' αυτό κάθε τομέας ζυγίζεται με τη
 *    ΣΠΑΝΙΟΤΗΤΑ του (idf) μέσα στη δεξαμενή.
 *
 * 2. ΤΟ «ΑΛΛΗ ΤΕΧΝΗ» ΘΕΛΕΙ ΑΠΟΔΕΙΞΗ. 18 μέλη δηλώνουν σκέτη κατηγορία
 *    χωρίς υποκατηγορία. Όταν ο ένας (ή και οι δύο) δεν δήλωσε τέχνη, ΔΕΝ
 *    ξέρουμε ότι διαφέρουν — και μια οθόνη που το ισχυρίζεται λέει ψέματα.
 *    Αυτά τα ζεύγη παίρνουν το `BARE` και σημαίνονται `proven: false`.
 *
 * 3. Η ΣΥΜΜΕΤΡΙΚΗ ΚΑΝΟΝΙΚΟΠΟΙΗΣΗ ΑΝΤΑΜΕΙΒΕΙ ΤΟΥΣ ΣΤΕΝΟΥΣ. Με διαίρεση δια
 *    `sqrt(self(a)·self(b))` όποιος είχε ΕΝΑΝ τομέα έπαιρνε 1.00 και
 *    σάρωνε την κορυφή. Εδώ η διαίρεση γίνεται ΜΟΝΟ με τους τομείς του
 *    αναζητούντα: «πόσο από τα δικά ΜΟΥ πεδία καλύπτει, και πόσο
 *    διαφορετικά».
 */

/* ── Οι σταθερές της βαθμολογίας ──────────────────────────────────────
 * Κοινός τομέας + διαφορετική τέχνη = 1.00 (το ζητούμενο).
 * Κοινός τομέας + ΙΔΙΑ τέχνη = 0.45 (όμοιοι, όχι συμπληρωματικοί· μετρά,
 *   γιατί κάποιος ΘΑ θέλει κάποτε και τον όμοιο — απλώς πιο κάτω).
 * Κοινός τομέας χωρίς δηλωμένη τέχνη = 0.35 (υπόνοια, όχι απόδειξη).
 */
const BARE = 0.35
const SAME_CRAFT = 0.45
const DIFFERENT_CRAFT = 1.0

/**
 * Πόσο ζυγίζουν οι κοινές λέξεις-κλειδιά από τα βιογραφικά.
 *
 * Είναι ΕΝΙΣΧΥΣΗ, όχι υποκατάστατο: ένα μέλος με άδειο `MatchKeywords`
 * βαθμολογείται ΑΚΡΙΒΩΣ όπως πριν υπάρξει το πεδίο. Το 0,5 σημαίνει ότι
 * πλήρης συμφωνία λέξεων αξίζει το μισό ενός πλήρως συμπληρωματικού
 * τομέα — προσθέτει σήμα χωρίς να μπορεί ΠΟΤΕ να επιβάλει μια πρόταση που
 * δεν έχει κανένα κοινό πεδίο πρακτικής.
 */
const KEYWORD_WEIGHT = 0.5

/** Το ελάχιστο βάρος ενός κοινού τομέα — δες το σχόλιο στο `idf` */
const MIN_IDF = 0.15

/**
 * ΤΙ ΔΕΝ ΕΙΝΑΙ ΠΕΔΙΟ ΠΡΑΚΤΙΚΗΣ.
 *
 * Η «Διοίκηση CforC» είναι ρόλος μέσα στο δίκτυο, όχι τέχνη: δύο άνθρωποι
 * δεν συνεργάζονται «πάνω στη διοίκηση του CforC» επειδή και οι δύο το
 * δήλωσαν. Μένει έξω από το ταίριασμα (και μόνο από εκεί — στο προφίλ
 * εμφανίζεται κανονικά).
 */
const NOT_A_PRACTICE = new Set(['Διοίκηση CforC'])

export interface MatchableMember {
  id: number
  Name?: string
  Slug?: string
  FieldsOfWork?: string
  /** Λέξεις-κλειδιά από το βιογραφικό (μηνιαίο πέρασμα AI), χωρισμένες με κόμμα */
  MatchKeywords?: string | null
  HideProfile?: boolean
  [key: string]: unknown
}

/** Ένας λόγος που δύο μέλη προτείνονται — αυτό που βλέπει ο άνθρωπος */
export interface MatchReason {
  /** Η κατηγορία της ταξινομίας που μοιράζονται */
  domain: string
  /** Οι τέχνες ΜΟΥ σε αυτόν τον τομέα που ΔΕΝ έχει ο άλλος */
  mine: string[]
  /** Οι τέχνες ΤΟΥ που δεν έχω εγώ — εδώ είναι η συμπληρωματικότητα */
  theirs: string[]
  /** Οι τέχνες που δηλώνουμε ΚΑΙ ΟΙ ΔΥΟ */
  shared: string[]
  /** Δήλωσαν ΚΑΙ ΟΙ ΔΥΟ τέχνη εδώ; Αν όχι, «άλλη τέχνη» είναι αναπόδεικτο */
  proven: boolean
}

export interface Match<T extends MatchableMember = MatchableMember> {
  member: T
  /** Εσωτερικό: καθορίζει ΣΕΙΡΑ. Δεν εμφανίζεται ποτέ σε χρήστη. */
  score: number
  /** Οι τομείς, από τον βαρύτερο προς τον ελαφρύτερο */
  reasons: MatchReason[]
  /** Κοινές λέξεις-κλειδιά βιογραφικού, από τη σπανιότερη */
  keywords: string[]
}

interface Profile {
  /** Κατηγορίες που αγγίζει */
  cats: Set<string>
  /** Κατηγορία → οι υποκατηγορίες που δήλωσε εκεί */
  subs: Map<string, Set<string>>
  keywords: Set<string>
}

export interface MatchIndex<T extends MatchableMember = MatchableMember> {
  /** Τα μέλη που ΜΠΟΡΟΥΝ να προταθούν: ορατά, με πεδία */
  pool: T[]
  profiles: Map<number, Profile>
  idfCat: (cat: string) => number
  /** Σπανιότητα ΥΠΟΚΑΤΗΓΟΡΙΑΣ — ξεχωρίζει τους υποψήφιους ΜΕΣΑ σε έναν τομέα */
  idfSub: (sub: string) => number
  idfKeyword: (kw: string) => number
}

/* ── Από την τιμή του μέλους στην ταξινομία ────────────────────────────
 *
 * 35 από τις 76 μοναδικές τιμές ΔΕΝ ταίριαζαν με ετικέτα της ταξινομίας —
 * «Θέατρο», «Μουσεία», «Κινηματογράφος», «Πολιτιστική Πολιτική». Δεν είναι
 * σκουπίδια: είναι ΜΕΡΗ σύνθετων ετικετών («Θέατρο / Χορός / Performing
 * Arts»), γραμμένα από παλιότερη φόρμα ή με το χέρι. Ο χάρτης παράγεται
 * από την ΙΔΙΑ την ταξινομία — χειρόγραφη λίστα αντιστοιχίσεων θα έπαιρνε
 * σιωπηλά λάθος την επόμενη φορά που αλλάξει μια ετικέτα.
 */
const partToSubs = new Map<string, string[]>()
for (const cat of TAXONOMY) {
  for (const sub of cat.subcategories) {
    const label = getSubLabel(sub)
    for (const part of label.split('/').map(p => p.trim()).filter(Boolean)) {
      const list = partToSubs.get(part)
      if (list) { if (!list.includes(label)) list.push(label) } else partToSubs.set(part, [label])
    }
  }
}

/** Μία δηλωμένη τιμή → σε ποια κατηγορία και ποια τέχνη αντιστοιχεί */
function resolveValue(value: string): { cat: string | null; subs: string[] } | null {
  if (NOT_A_PRACTICE.has(value)) return null
  if (isCategory(value)) return { cat: value, subs: [] }
  const direct = getCategoryForSubcategory(value)
  if (direct) return { cat: direct, subs: [value] }
  /* Σύνθετη τιμή («Θέατρο / Performing Arts»): δοκιμάζονται τα μέρη της */
  const hits = new Set<string>()
  for (const part of value.split('/').map(p => p.trim()).filter(Boolean)) {
    for (const sub of partToSubs.get(part) || []) hits.add(sub)
  }
  if (hits.size) return { cat: null, subs: [...hits] }
  return null
}

const splitList = (raw?: string | null): string[] =>
  (raw || '').split(/[,;·|\n]/).map(s => s.trim()).filter(Boolean)

function profileOf(member: MatchableMember): Profile {
  const cats = new Set<string>()
  const subs = new Map<string, Set<string>>()
  const add = (cat: string, sub?: string) => {
    cats.add(cat)
    if (!subs.has(cat)) subs.set(cat, new Set())
    if (sub) subs.get(cat)!.add(sub)
  }
  for (const value of splitList(member.FieldsOfWork)) {
    const r = resolveValue(value)
    if (!r) continue
    if (r.cat && r.subs.length === 0) add(r.cat)
    for (const sub of r.subs) {
      const cat = getCategoryForSubcategory(sub)
      if (cat) add(cat, sub)
    }
  }
  const keywords = new Set(
    splitList(member.MatchKeywords).map(k => k.toLocaleLowerCase('el')),
  )
  return { cats, subs, keywords }
}

/**
 * Προϋπολογίζει ό,τι είναι ίδιο για ΟΛΑ τα ζεύγη.
 *
 * Η σπανιότητα είναι ιδιότητα της ΔΕΞΑΜΕΝΗΣ, όχι του ζεύγους: αν
 * υπολογιζόταν ανά σύγκριση, 97 μέλη × 97 θα ξαναμέτραγαν τα ίδια
 * αθροίσματα 9.409 φορές.
 */
export function buildMatchIndex<T extends MatchableMember>(members: T[]): MatchIndex<T> {
  const pool = members.filter(m => !m.HideProfile && splitList(m.FieldsOfWork).length > 0)
  const profiles = new Map<number, Profile>()
  for (const m of pool) profiles.set(m.id, profileOf(m))

  const N = pool.length
  const dfCat = new Map<string, number>()
  const dfSub = new Map<string, number>()
  const dfKw = new Map<string, number>()
  for (const m of pool) {
    const p = profiles.get(m.id)!
    p.cats.forEach(c => dfCat.set(c, (dfCat.get(c) || 0) + 1))
    p.subs.forEach(set => set.forEach(sub => dfSub.set(sub, (dfSub.get(sub) || 0) + 1)))
    p.keywords.forEach(k => dfKw.set(k, (dfKw.get(k) || 0) + 1))
  }
  /**
   * log(N / (1+df)): όσο σπανιότερος ο τομέας, τόσο βαρύτερος.
   *
   * ΤΟ ΚΑΤΩΦΛΙ ΔΕΝ ΕΙΝΑΙ ΚΑΛΛΩΠΙΣΜΟΣ. Όταν έναν τομέα τον έχουν ΟΛΟΙ
   * (df ≈ N) ο λογάριθμος πέφτει στο μηδέν — και τότε ΚΑΘΕ ζεύγος
   * βαθμολογείται 0 και φιλτράρεται ως «τίποτα κοινό». Σε δεξαμενή 97
   * μελών δεν συμβαίνει ποτέ, σε μικρή ομάδα (νέο δίκτυο, ένα τεστ,
   * φιλτραρισμένη λίστα) συμβαίνει ΠΑΝΤΑ: η λειτουργία θα έδειχνε άδεια
   * λίστα χωρίς κανένα σφάλμα πουθενά. Το κατώφλι κρατά τον κοινό τομέα
   * να μετράει λίγο, ώστε να αποφασίζει η διαφορά της τέχνης.
   */
  const idf = (df: Map<string, number>) => (key: string) =>
    N > 0 ? Math.max(MIN_IDF, Math.log(N / (1 + (df.get(key) || 0)))) : MIN_IDF

  return { pool, profiles, idfCat: idf(dfCat), idfSub: idf(dfSub), idfKeyword: idf(dfKw) }
}

/** Το συνολικό βάρος των τομέων ενός μέλους — ο παρονομαστής της κάλυψης */
function selfWeight(p: Profile, idfCat: (c: string) => number): number {
  let total = 0
  p.cats.forEach(c => { total += idfCat(c) })
  return total
}

/** Βαθμολογεί ΕΝΑ ζεύγος. Εξαγόμενο για να το ελέγχουν τα τεστ ξεχωριστά. */
export function scorePair<T extends MatchableMember>(
  index: MatchIndex<T>, me: MatchableMember, other: MatchableMember,
): { score: number; reasons: MatchReason[]; keywords: string[] } {
  const A = index.profiles.get(me.id) || profileOf(me)
  const B = index.profiles.get(other.id) || profileOf(other)

  const reasons: MatchReason[] = []
  let domainScore = 0
  for (const domain of A.cats) {
    if (!B.cats.has(domain)) continue
    const as = A.subs.get(domain) || new Set<string>()
    const bs = B.subs.get(domain) || new Set<string>()
    const shared = [...as].filter(x => bs.has(x))
    const mine = [...as].filter(x => !bs.has(x))
    const theirs = [...bs].filter(x => !as.has(x))
    const proven = as.size > 0 && bs.size > 0
    /* 0 = ίδιες τέχνες, 1 = καμία κοινή τέχνη μέσα στον τομέα */
    const distinct = proven ? 1 - shared.length / Math.min(as.size, bs.size) : 0
    const multiplier = proven ? SAME_CRAFT + (DIFFERENT_CRAFT - SAME_CRAFT) * distinct : BARE
    domainScore += index.idfCat(domain) * multiplier
    reasons.push({ domain, mine, theirs, shared, proven })
  }
  reasons.sort((a, b) => {
    /* Πρώτα όσα έχουν απόδειξη διαφοράς, μετά κατά σπανιότητα τομέα */
    if (a.proven !== b.proven) return a.proven ? -1 : 1
    return index.idfCat(b.domain) - index.idfCat(a.domain)
  })

  const keywords = [...A.keywords].filter(k => B.keywords.has(k))
    .sort((a, b) => index.idfKeyword(b) - index.idfKeyword(a))
  let keywordScore = 0
  if (A.keywords.size > 0 && keywords.length > 0) {
    const mineTotal = [...A.keywords].reduce((s, k) => s + index.idfKeyword(k), 0) || 1
    const sharedTotal = keywords.reduce((s, k) => s + index.idfKeyword(k), 0)
    keywordScore = KEYWORD_WEIGHT * (sharedTotal / mineTotal)
  }

  const denom = selfWeight(A, index.idfCat) || 1
  return { score: domainScore / denom + keywordScore, reasons, keywords }
}

/**
 * Οι συμπληρωματικοί συνεργάτες ενός μέλους, από τον ισχυρότερο.
 *
 * ΠΟΤΕ δεν επιστρέφει: τον εαυτό του, κρυμμένο προφίλ, ή μέλος χωρίς
 * κανέναν κοινό τομέα — μια κάρτα «δεν έχετε τίποτα κοινό» είναι χειρότερη
 * από μια κενή λίστα.
 */
export function findComplementary<T extends MatchableMember>(
  index: MatchIndex<T>, me: MatchableMember, limit = 6,
): Match<T>[] {
  if (splitList(me.FieldsOfWork).length === 0) return []
  const out: Match<T>[] = []
  for (const other of index.pool) {
    if (other.id === me.id) continue
    const { score, reasons, keywords } = scorePair(index, me, other)
    if (score <= 0 || reasons.length === 0) continue
    out.push({ member: other, score, reasons, keywords })
  }
  out.sort((a, b) => b.score - a.score || (a.member.Name || '').localeCompare(b.member.Name || '', 'el'))
  return out.slice(0, limit)
}

/**
 * Πόσο δυνατό είναι ΕΝΑ ζεύγος μέσα σε ΕΝΑΝ τομέα, χωρίς τη σπανιότητα.
 *
 * Παράγεται από τα ίδια πεδία του `MatchReason` αντί να αποθηκευτεί ως
 * τέταρτος αριθμός: ένα πεδίο που μπορεί να ξεσυγχρονιστεί με τα τρία από
 * τα οποία προκύπτει είναι πεδίο που ΚΑΠΟΤΕ θα ξεσυγχρονιστεί.
 */
function domainStrength(r: MatchReason): number {
  if (!r.proven) return BARE
  const mineSize = r.shared.length + r.mine.length
  const theirSize = r.shared.length + r.theirs.length
  const distinct = 1 - r.shared.length / Math.max(1, Math.min(mineSize, theirSize))
  return SAME_CRAFT + (DIFFERENT_CRAFT - SAME_CRAFT) * distinct
}

export interface DomainGroup<T extends MatchableMember = MatchableMember> {
  /** Η κατηγορία της ταξινομίας — ο τίτλος της ομάδας στην οθόνη */
  domain: string
  /** Τα ΔΙΚΑ ΜΟΥ πεδία που πέφτουν εδώ — η οθόνη τα δείχνει κάτω από τον τίτλο */
  myFields: string[]
  matches: Match<T>[]
}

/**
 * Οι δηλωμένες τιμές που η ταξινομία ΔΕΝ αναγνωρίζει.
 *
 * Δεν είναι σφάλμα του μέλους: το προφίλ επιτρέπει ρητά δικό του κείμενο.
 * Είναι όμως πεδίο που ΔΕΝ συμμετέχει σε κανένα ταίριασμα — και μια οθόνη
 * που το αποσιωπά αφήνει τον άνθρωπο να νομίζει ότι μετράει.
 */
export function unmatchedValues(member: MatchableMember): string[] {
  return splitList(member.FieldsOfWork).filter(v => {
    const r = resolveValue(v)
    return !r || (!r.cat && r.subs.length === 0)
  })
}

/**
 * ΟΙ ΠΡΟΤΑΣΕΙΣ ΧΩΡΙΣΜΕΝΕΣ ΑΝΑ ΤΟΜΕΑ — λίγες για ΚΑΘΕ πεδίο που δήλωσε το
 * μέλος, αντί για μία ενιαία λίστα.
 *
 * ΓΙΑΤΙ ΟΧΙ ΑΠΛΗ ΚΑΤΑΤΑΞΗ: η ενιαία λίστα των 6 γέμιζε ΟΛΗ από τον πρώτο
 * τομέα — όποιος δηλώνει «Τέχνες & Πολιτισμός» έβλεπε έξι προτάσεις από
 * εκεί και ΚΑΜΙΑ από τα άλλα τέσσερα πεδία του. Η μηχανή δούλευε σωστά·
 * η παρουσίαση έκρυβε τα δύο τρίτα της δουλειάς της.
 *
 * ΚΑΘΕ ΜΕΛΟΣ ΕΜΦΑΝΙΖΕΤΑΙ ΜΙΑ ΦΟΡΑ. Η ανάθεση είναι άπληστη και ξεκινά από
 * τον ΣΠΑΝΙΟΤΕΡΟ τομέα: εκεί οι υποψήφιοι είναι λίγοι και η επιλογή
 * ακριβή, ενώ ο συχνός τομέας έχει άφθονους αντικαταστάτες. Η αντίστροφη
 * σειρά θα άδειαζε τα σπάνια πεδία για να γεμίσει τα κοινότοπα.
 */
export function findByDomain<T extends MatchableMember>(
  index: MatchIndex<T>, me: MatchableMember, perField = 3,
): DomainGroup<T>[] {
  if (splitList(me.FieldsOfWork).length === 0) return []
  const A = index.profiles.get(me.id) || profileOf(me)
  if (A.cats.size === 0) return []

  const scored: Match<T>[] = []
  for (const other of index.pool) {
    if (other.id === me.id) continue
    const { score, reasons, keywords } = scorePair(index, me, other)
    if (score <= 0 || reasons.length === 0) continue
    scored.push({ member: other, score, reasons, keywords })
  }

  const domains = [...A.cats].sort((a, b) => index.idfCat(b) - index.idfCat(a))
  const taken = new Set<number>()
  const groups: DomainGroup<T>[] = []

  for (const domain of domains) {
    /* Η ΠΟΣΟΣΤΩΣΗ ΜΕΤΡΑΕΙ ΠΕΔΙΑ, ΟΧΙ ΤΟΜΕΙΣ. Πέντε δηλωμένα πεδία μπορεί να
       είναι ΔΥΟ τομείς: τρία κάτω από «Τέχνες & Πολιτισμός» και ένα κάτω
       από «Υγεία». Με σταθερό όριο ανά τομέα, ο άνθρωπος που εμβάθυνε σε
       έναν τομέα έπαιρνε ΛΙΓΟΤΕΡΑ από αυτόν που άγγιξε πολλούς — ακριβώς
       ανάποδα από εκεί που έχει να δώσει η δεξαμενή. */
    const myFields = [...(A.subs.get(domain) || new Set<string>())]
    const quota = perField * Math.max(1, myFields.length)
    const here = scored
      .filter(m => !taken.has(m.member.id) && m.reasons.some(r => r.domain === domain))
      .map(m => {
        const r = m.reasons.find(x => x.domain === domain)!
        /* ΤΙ ΜΟΥ ΦΕΡΝΕΙ ΠΟΥ ΔΕΝ ΕΧΩ, ΖΥΓΙΣΜΕΝΟ ΜΕ ΤΗ ΣΠΑΝΙΟΤΗΤΑ ΤΟΥ.
           Χωρίς αυτό, 49 υποψήφιοι στον ίδιο τομέα έπαιρναν ΤΟ ΙΔΙΟ σκορ
           (όλοι «διαφορετική τέχνη» = 1.0) και η σειρά έπεφτε στον τελευταίο
           κρίκο: το ΑΛΦΑΒΗΤΟ. Η οθόνη έλεγε «οι καλύτερες προτάσεις» και
           έδειχνε όποιον άρχιζε από Α. */
        const brings = r.theirs.reduce((sum, sub) => sum + index.idfSub(sub), 0)
        return { m, strength: domainStrength(r), brings }
      })
      .sort((a, b) =>
        b.strength - a.strength ||
        b.brings - a.brings ||
        b.m.keywords.length - a.m.keywords.length ||
        b.m.score - a.m.score ||
        (a.m.member.Name || '').localeCompare(b.m.member.Name || '', 'el'))
      .slice(0, quota)
    if (!here.length) continue
    here.forEach(x => taken.add(x.m.member.id))
    /* Ο λόγος ΑΥΤΗΣ της ομάδας μπροστά: η κάρτα δείχνει τον τομέα κάτω από
       τον οποίο στέκεται, όχι τον συνολικά ισχυρότερο του ζεύγους. */
    groups.push({
      domain,
      myFields,
      matches: here.map(x => ({
        ...x.m,
        reasons: [
          x.m.reasons.find(r => r.domain === domain)!,
          ...x.m.reasons.filter(r => r.domain !== domain),
        ],
      })),
    })
  }
  return groups
}

export interface SubGroup<T extends MatchableMember = MatchableMember> {
  /** Η υποκατηγορία — η ΑΚΡΙΒΗΣ πρακτική που μοιράζονται */
  sub: string
  /** Ο τομέας στον οποίο ανήκει, για τα συμφραζόμενα */
  domain: string
  matches: Match<T>[]
}

/**
 * ΟΙ ΟΜΟΤΕΧΝΟΙ — ΟΣΟΙ ΚΑΝΟΥΝ ΑΚΡΙΒΩΣ ΤΟ ΔΙΚΟ ΜΟΥ.
 *
 * Είναι το ΑΝΤΙΘΕΤΟ του `findByDomain`, και σκόπιμα: μέσα σε μία
 * υποκατηγορία δεν υπάρχει περιθώριο συμπληρωματικότητας — αν
 * μοιραζόμαστε την ίδια ακριβώς πρακτική, δεν υπάρχει τίποτα να
 * «διαφέρει» σε αυτό το επίπεδο. Άρα η γραμμή απαντά σε άλλη ερώτηση:
 * ποιος άλλος κάνει αυτό που κάνω; Αυτοί είναι οι συνάδελφοι — ανταλλαγή
 * τεχνικής, από κοινού αιτήματα, κοινά εργαλεία.
 *
 * Η σειρά μέσα στη γραμμή κρίνεται από το τι ΑΛΛΟ φέρνουν: ίδιος πυρήνας,
 * όσο πιο διαφορετικά τα υπόλοιπα. Αλλιώς η γραμμή θα ήταν αλφαβητική,
 * όπως ήταν οι τομείς πριν μετρηθεί η σπανιότητα.
 *
 * Το `exclude` κρατά την οθόνη χωρίς διπλοεμφανίσεις: όποιος φάνηκε ήδη
 * ως συμπληρωματικός δεν ξαναεμφανίζεται ως ομότεχνος.
 */
export function findBySubcategory<T extends MatchableMember>(
  index: MatchIndex<T>, me: MatchableMember, perSub = 3, exclude?: Set<number>,
): SubGroup<T>[] {
  const A = index.profiles.get(me.id) || profileOf(me)
  const taken = new Set<number>(exclude || [])
  const rows: SubGroup<T>[] = []

  const mySubs: { sub: string; domain: string }[] = []
  A.subs.forEach((set, domain) => set.forEach(sub => mySubs.push({ sub, domain })))
  mySubs.sort((a, b) => index.idfSub(b.sub) - index.idfSub(a.sub))

  for (const { sub, domain } of mySubs) {
    const here = index.pool
      .filter(o => o.id !== me.id && !taken.has(o.id))
      .filter(o => (index.profiles.get(o.id)?.subs.get(domain) || new Set<string>()).has(sub))
      .map(o => {
        const { score, reasons, keywords } = scorePair(index, me, o)
        const r = reasons.find(x => x.domain === domain)
        const brings = (r?.theirs || []).reduce((sum, x) => sum + index.idfSub(x), 0)
        return { member: o, score, reasons: r ? [r, ...reasons.filter(x => x !== r)] : reasons, keywords, brings }
      })
      .sort((a, b) =>
        b.brings - a.brings ||
        b.keywords.length - a.keywords.length ||
        (a.member.Name || '').localeCompare(b.member.Name || '', 'el'))
      .slice(0, perSub)
    if (!here.length) continue
    here.forEach(x => taken.add(x.member.id))
    rows.push({ sub, domain, matches: here.map(({ brings, ...m }) => m) })
  }
  return rows
}

/** Πόσους τομείς αναγνωρίζει η ταξινομία σε ένα μέλος — για το κενό μήνυμα */
export function countDomains(member: MatchableMember): number {
  return profileOf(member).cats.size
}

export const __testing = { profileOf, resolveValue, domainStrength, BARE, SAME_CRAFT, DIFFERENT_CRAFT, KEYWORD_WEIGHT }
