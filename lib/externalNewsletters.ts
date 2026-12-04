/**
 * Τεύχη ΑΛΛΩΝ δικτύων — σύνδεσμοι, όχι δικά μας γράμματα.
 *
 * ΓΙΑΤΙ ΞΕΧΩΡΙΣΤΗ ΣΥΛΛΟΓΗ ΚΑΙ ΟΧΙ ΠΕΔΙΟ ΣΤΑ `newsletters`:
 * τη συλλογή `newsletter` τη διαβάζουν ΤΕΣΣΕΡΑ σημεία που όλα υποθέτουν
 * «κάθε γραμμή εδώ είναι δική μας» —
 *   1. `app/api/profile/hero-stats`: «ποιο είναι το νεότερο τεύχος των μελών;»
 *      με `MEMBERS_ISSUE_FILTER`, που περιλαμβάνει ΕΠΙΤΗΔΕΣ το `Audience $null`
 *      για να επιβιώνουν τα 12 παλιά PDF. Ένα ξένο τεύχος με κενό Audience θα
 *      περνούσε το φίλτρο, θα έβγαινε πρώτο στο `sort=Date:desc` και θα άναβε
 *      «νέο newsletter» σε κάθε μέλος για γράμμα που δεν στείλαμε ποτέ.
 *   2. `lib/newsletterArchive.recentArchiveEntries`: έλεγχος διπλοεγγραφής στις
 *      τελευταίες 45 ημέρες — ξένες γραμμές μπαίνουν μέσα στη σύγκριση.
 *   3. `app/newsletters/[slug]`: σερβίρει αποθηκευμένο τεύχος· ο σύνδεσμος δεν
 *      έχει `Html`, άρα θα έδινε σελίδα χωρίς περιεχόμενο.
 *   4. `components/NewslettersContent`: το αρχείο του μέλους.
 *
 * Ένα πεδίο θα ήταν μία γραμμή κώδικα και τέσσερις σιωπηλές αλλοιώσεις.
 */

export type NetworkId = 'cae' | 'encc' | 'alf' | 'ban' | 'reset'

export interface Network {
  id: NetworkId
  /** Το ακρωνύμιο, όπως φαίνεται στην καρτέλα */
  label: string
  /** Το πλήρες όνομα — tooltip και aria-label */
  name: string
}

/**
 * Η ΟΡΘΟΓΡΑΦΙΑ ΕΙΝΑΙ ΤΟΥ ΟΡΓΑΝΙΣΜΟΥ, ΟΧΙ ΔΙΚΗ ΜΑΣ. Επαληθεύτηκε 3/12/2026:
 * το ENCC γράφει «Centres» στη δική του σελίδα διακυβέρνησης (βρετανική
 * γραφή) και το ίδρυμα είναι «Anna Lindh» — από την Άννα Λιντ.
 */
export const NETWORKS: Network[] = [
  { id: 'cae', label: 'CAE', name: 'Culture Action Europe' },
  { id: 'encc', label: 'ENCC', name: 'European Network of Cultural Centres' },
  { id: 'alf', label: 'ALF', name: 'Anna Lindh Foundation' },
  { id: 'ban', label: 'BAN', name: 'Bosch Alumni Network' },
  { id: 'reset', label: 'RESET!', name: 'Reset! Network' },
]

/**
 * ΠΟΙΟΣ ΓΡΑΦΕΙ ΤΕΥΧΗ ΑΛΛΩΝ ΔΙΚΤΥΩΝ.
 *
 * Ζει ΕΔΩ και όχι στη διαδρομή, γιατί το ίδιο σύνολο κρίνεται σε τρία
 * σημεία: POST, PUT και DELETE. Η Κοινότητα μπήκε στις 4/12/26 — το
 * γραφείο της είναι τα Μέλη, και από εκεί καταχωρεί.
 */
export const EXTERNAL_NEWSLETTER_WRITER_SEATS: string[] =
  ['comms', 'media', 'admin', 'it', 'community']

const IDS = new Set<string>(NETWORKS.map(n => n.id))

export const isNetworkId = (v: unknown): v is NetworkId => IDS.has(String(v || ''))

export const networkOf = (id: unknown): Network | undefined =>
  NETWORKS.find(n => n.id === String(id || ''))

/**
 * ΚΟΒΕΙ ΤΟΝ ΔΕΙΚΤΗ ΠΑΡΑΛΗΠΤΗ ΑΠΟ ΤΟΝ ΣΥΝΔΕΣΜΟ.
 *
 * Το γράμμα που προωθεί κάποιος φτάνει με το δικό ΤΟΥ αναγνωριστικό μέσα:
 * `https://mailchi.mp/encc/...-6753550?e=13fb8f74f5`. Το `e=` ΔΕΝ είναι
 * διακοσμητικό — ταυτοποιεί τον συγκεκριμένο συνδρομητή. Αποθηκευμένο ως
 * έχει, κάθε μέλος που το ανοίγει μετριέται στο ENCC ως ΕΚΕΙΝΟΣ ο άνθρωπος,
 * και σε κάποιες πλατφόρμες ο σύνδεσμος ανοίγει τις ΔΙΚΕΣ ΤΟΥ προτιμήσεις
 * ή απεγγραφή.
 *
 * Κόβουμε ΟΛΟ το query και το fragment: κανένα από τα δύο δεν χρειάζεται για
 * να διαβαστεί ένα δημόσιο τεύχος, και η λίστα «ποια κλειδιά είναι αθώα»
 * αλλάζει ανά πλατφόρμα — άρα δεν τη συντηρούμε.
 */
export function cleanNewsletterUrl(input: string): string {
  const raw = String(input || '').trim()
  if (!raw) return ''
  try {
    const u = new URL(raw)
    u.search = ''
    u.hash = ''
    return u.toString()
  } catch {
    return raw
  }
}

export interface ExternalNewsletterDraft {
  Network?: unknown
  Title?: unknown
  Date?: unknown
  Url?: unknown
}

export interface DraftValidation { ok: boolean; errors: string[] }

/**
 * Τι δεν συγχωρείται. Ο σύνδεσμος ελέγχεται για **https** και όχι απλώς για
 * «μη κενό»: ό,τι μπαίνει εδώ το ανοίγει άλλος άνθρωπος σε άλλο μηχάνημα.
 */
export function validateExternalNewsletter(d: ExternalNewsletterDraft): DraftValidation {
  const errors: string[] = []

  if (!isNetworkId(d.Network)) errors.push('Δεν έχει επιλεγεί δίκτυο')

  const title = String(d.Title || '').trim()
  if (!title) errors.push('Λείπει ο τίτλος')
  else if (title.length > 200) errors.push('Ο τίτλος ξεπερνά τους 200 χαρακτήρες')

  const date = String(d.Date || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.push('Λείπει ή είναι άκυρη η ημερομηνία')

  const url = cleanNewsletterUrl(String(d.Url || ''))
  if (!url) errors.push('Λείπει ο σύνδεσμος')
  else {
    let parsed: URL | null = null
    try { parsed = new URL(url) } catch { parsed = null }
    if (!parsed) errors.push('Ο σύνδεσμος δεν είναι έγκυρη διεύθυνση')
    else if (parsed.protocol !== 'https:') errors.push('Ο σύνδεσμος πρέπει να είναι https')
    else if (/^(localhost|127\.|\[::1\])/i.test(parsed.hostname)) errors.push('Ο σύνδεσμος δείχνει σε τοπικό μηχάνημα')
  }

  return { ok: errors.length === 0, errors }
}
