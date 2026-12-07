/**
 * ΤΟ ΣΦΡΑΓΙΣΜΕΝΟ ΚΟΥΤΙ — «ΠΟΙΟΣ ΤΟ ΕΓΡΑΨΕ» ΓΡΑΦΕΤΑΙ, ΔΕΝ ΔΙΑΒΑΖΕΤΑΙ.
 *
 * Όταν ένα μέλος γράφει «θα ήθελα να σε δω στο ΔΣ» σε άλλο μέλος, η
 * ταυτότητά του κρυπτογραφείται με το ΔΗΜΟΣΙΟ κλειδί πριν φτάσει στη βάση.
 * Το ιδιωτικό κλειδί ΔΕΝ υπάρχει πουθενά στο σύστημα — ζει στο Vaultwarden.
 * Άρα ο server μπορεί να γράψει ποιος έγραψε, και δεν μπορεί να το διαβάσει.
 *
 * ΓΙΑΤΙ ΟΧΙ ΣΚΕΤΗ ΔΙΑΓΡΑΦΗ ΤΟΥ ΟΝΟΜΑΤΟΣ: σε κατάχρηση (απειλή, προσβολή)
 * ένα δίκτυο πρέπει να μπορεί να απαντήσει. Η σφραγίδα κρατά αυτή τη
 * δυνατότητα ΕΞΩ από το σύστημα: χρειάζεται άνθρωπος, με το κλειδί στο χέρι,
 * και η πράξη αφήνει ίχνος στο ότι κάποιος πήγε να το πάρει.
 *
 * ΤΙ ΔΕΝ ΠΡΟΣΤΑΤΕΥΕΙ, ΡΗΤΑ:
 *  α) Το `createdAt` του Strapi λέει ΠΟΤΕ γράφτηκε η γραμμή. Όποιος κρατά
 *     ΚΑΙ τη βάση ΚΑΙ αρχεία πρόσβασης της ίδιας στιγμής μπορεί να
 *     συσχετίσει. Η τυχαία καθυστέρηση κρύβει τον χρόνο από τον ΠΑΡΑΛΗΠΤΗ,
 *     όχι από τη βάση.
 *  β) Το αποτύπωμα (παρακάτω) είναι ντετερμινιστικό: όποιος κρατά ΚΑΙ τη
 *     βάση ΚΑΙ το μυστικό του Vercel δοκιμάζει 120 μέλη σε χιλιοστά του
 *     δευτερολέπτου. Είπαμε «ναι» σε αυτό συνειδητά (7/12/2026) για να
 *     υπάρχει ο κανόνας «ένα μήνυμα το άτομο».
 *
 * Τίποτα εδώ δεν τυπώνει ποτέ κλειδί ή μυστικό — ούτε σε μήνυμα σφάλματος.
 */
import crypto from 'crypto'
import { NUDGE_DELAY_MIN_HOURS, NUDGE_DELAY_MAX_HOURS } from '@/lib/elections'

export class SealNotConfigured extends Error {
  constructor(what: string) {
    super(`Η ανώνυμη αποστολή δεν είναι ρυθμισμένη (${what})`)
    this.name = 'SealNotConfigured'
  }
}

/**
 * Το PEM από μεταβλητή περιβάλλοντος έρχεται με δύο μορφές.
 *
 * Το Vercel δέχεται πραγματικές αλλαγές γραμμής, αλλά η επικόλληση συχνά
 * γίνεται με «\n» ως δύο χαρακτήρες. Και οι δύο δουλεύουν εδώ: χωρίς αυτό,
 * το σφάλμα θα ήταν «λάθος κλειδί» σε ένα κλειδί που είναι σωστό.
 */
function readPem(raw: string): string {
  return raw.includes('-----BEGIN') ? raw.replace(/\\n/g, '\n').trim() : ''
}

function publicKey(): crypto.KeyObject {
  const pem = readPem(process.env.ELECTION_PUBLIC_KEY || '')
  if (!pem) throw new SealNotConfigured('λείπει το ELECTION_PUBLIC_KEY')
  try {
    return crypto.createPublicKey(pem)
  } catch {
    /* Το αρχικό μήνυμα ΔΕΝ προωθείται: δεν δίνουμε στο transcript
       οτιδήποτε βγήκε από κλειδί, ακόμη κι αν είναι το δημόσιο μισό. */
    throw new SealNotConfigured('το ELECTION_PUBLIC_KEY δεν διαβάζεται ως κλειδί')
  }
}

/**
 * Σφραγίζει την ταυτότητα του συντάκτη. RSA-OAEP με SHA-256.
 *
 * Μπαίνει μέσα και η ώρα, ώστε δύο μηνύματα του ίδιου ανθρώπου να ΜΗΝ
 * δίνουν το ίδιο κρυπτογράφημα — αλλιώς η ίδια τιμή σε δύο γραμμές θα
 * έλεγε «ίδιος συντάκτης» χωρίς κανένα κλειδί. (Το RSA-OAEP έχει τυχαιότητα
 * από μόνο του· η ώρα είναι χρήσιμη ΜΕΤΑ το ξεσφράγισμα, για να ξέρει ο
 * άνθρωπος πότε γράφτηκε.)
 */
export function sealAuthor(memberId: string, now: Date = new Date()): string {
  const payload = JSON.stringify({ author: String(memberId), at: now.toISOString() })
  return crypto.publicEncrypt(
    { key: publicKey(), padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
    Buffer.from(payload, 'utf8'),
  ).toString('base64')
}

/**
 * Το ΨΕΥΔΩΝΥΜΟ του συντάκτη — σταθερό ανά μέλος, άχρηστο χωρίς το μυστικό.
 *
 * ΤΙ ΕΠΙΤΡΕΠΕΙ: «έχεις ήδη γράψει σε αυτό το μέλος» και «αυτές είναι οι
 * απαντήσεις στα ΔΙΚΑ ΣΟΥ μηνύματα» — και τα δύο με ΕΝΑ φίλτρο, χωρίς το
 * σύστημα να μάθει ποιος είσαι.
 *
 * ΤΟ ΤΙΜΗΜΑ, ΡΗΤΑ: οι γραμμές του ίδιου συντάκτη συνδέονται μεταξύ τους.
 * Χωρίς το μυστικό είναι «ο ίδιος άγνωστος», όχι όνομα. Η εναλλακτική
 * (αποτύπωμα συντάκτη+παραλήπτη) θα έσπαγε αυτή τη σύνδεση, αλλά τότε για
 * να βρεις τα δικά σου μηνύματα θα χρειαζόταν ερώτημα με 120 τιμές.
 */
export function authorFingerprint(memberId: string): string {
  const secret = process.env.ELECTION_FINGERPRINT_SECRET || ''
  if (!secret) throw new SealNotConfigured('λείπει το ELECTION_FINGERPRINT_SECRET')
  return crypto.createHmac('sha256', secret).update(`author:${String(memberId)}`).digest('hex').slice(0, 32)
}

/** Είναι ρυθμισμένα ΚΑΙ ΤΑ ΔΥΟ σκέλη; Δύο προϋποθέσεις, τέσσερις καταστάσεις. */
export function sealReady(): { ok: boolean; missing: string[] } {
  const missing: string[] = []
  if (!readPem(process.env.ELECTION_PUBLIC_KEY || '')) missing.push('ELECTION_PUBLIC_KEY')
  if (!process.env.ELECTION_FINGERPRINT_SECRET) missing.push('ELECTION_FINGERPRINT_SECRET')
  return { ok: missing.length === 0, missing }
}

/**
 * ΠΟΤΕ ΘΑ ΦΤΑΣΕΙ. Τυχαία στιγμή μέσα στο παράθυρο των ωρών.
 *
 * `randomInt` και όχι `Math.random`: η τυχαιότητα εδώ είναι ΑΜΥΝΑ, όχι
 * διακόσμηση — βλ. το σχόλιο του παραθύρου στο lib/elections.
 */
export function deliverAfter(now: Date = new Date()): Date {
  const minMs = NUDGE_DELAY_MIN_HOURS * 3600_000
  const maxMs = NUDGE_DELAY_MAX_HOURS * 3600_000
  return new Date(now.getTime() + crypto.randomInt(minMs, maxMs + 1))
}
