/**
 * @jest-environment node
 */
import crypto from 'crypto'
import {
  sealAuthor, authorFingerprint, deliverAfter, sealReady, SealNotConfigured,
} from '@/lib/electionSeal'
import { NUDGE_DELAY_MIN_HOURS, NUDGE_DELAY_MAX_HOURS } from '@/lib/elections'

/**
 * ΤΟ ΣΦΡΑΓΙΣΜΕΝΟ ΚΟΥΤΙ — ΤΟ ΜΟΝΟ ΣΗΜΕΙΟ ΟΠΟΥ Η ΑΝΩΝΥΜΙΑ ΕΙΝΑΙ ΚΩΔΙΚΑΣ.
 *
 * Τα κλειδιά εδώ φτιάχνονται ΜΕΣΑ στο τεστ και πεθαίνουν μαζί του: κανένα
 * πραγματικό κλειδί, καμία τιμή από .env, τίποτα που να γραφτεί σε αρχείο.
 * 2048 bits και όχι 3072 — η παραγωγή κλειδιού στο τεστ είναι ο χρόνος, όχι
 * η ασφάλεια· ο ΑΛΓΟΡΙΘΜΟΣ είναι το ζητούμενο.
 */
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const PUB = publicKey.export({ type: 'spki', format: 'pem' }).toString()

const unseal = (sealed: string): { author: string; at: string } =>
  JSON.parse(
    crypto.privateDecrypt(
      { key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      Buffer.from(sealed, 'base64'),
    ).toString('utf8'),
  )

const ENV = { ...process.env }
beforeEach(() => {
  process.env.ELECTION_PUBLIC_KEY = PUB
  process.env.ELECTION_FINGERPRINT_SECRET = 'δοκιμαστικό-μυστικό-τεστ'
})
afterEach(() => { process.env = { ...ENV } })

describe('sealAuthor — γράφεται, δεν διαβάζεται', () => {
  it('ΤΟ ΖΗΤΟΥΜΕΝΟ: μόνο το ιδιωτικό κλειδί γυρίζει το όνομα πίσω', () => {
    const sealed = sealAuthor('abc123')
    expect(sealed).not.toContain('abc123')
    expect(unseal(sealed).author).toBe('abc123')
  })

  it('δύο μηνύματα του ΙΔΙΟΥ ανθρώπου δεν δίνουν ίδιο κρυπτογράφημα', () => {
    /* Αλλιώς η ισότητα δύο πεδίων θα έλεγε «ίδιος συντάκτης» χωρίς κλειδί. */
    expect(sealAuthor('abc123')).not.toBe(sealAuthor('abc123'))
  })

  it('κρατά και την ώρα, για να ξέρει ο άνθρωπος πότε γράφτηκε', () => {
    const when = new Date(2026, 11, 7, 13, 45)
    expect(unseal(sealAuthor('abc123', when)).at).toBe(when.toISOString())
  })

  it('ΧΩΡΙΣ ΚΛΕΙΔΙ ΡΙΧΝΕΙ — δεν αποθηκεύεται «προσωρινά» καθαρό όνομα', () => {
    delete process.env.ELECTION_PUBLIC_KEY
    expect(() => sealAuthor('abc123')).toThrow(SealNotConfigured)
  })

  it('το μήνυμα σφάλματος ΔΕΝ περιέχει υλικό κλειδιού', () => {
    process.env.ELECTION_PUBLIC_KEY = '-----BEGIN PUBLIC KEY-----\nΧΑΛΑΣΜΕΝΟ\n-----END PUBLIC KEY-----'
    try {
      sealAuthor('abc123')
      throw new Error('έπρεπε να ρίξει')
    } catch (e) {
      expect(e).toBeInstanceOf(SealNotConfigured)
      expect((e as Error).message).not.toContain('ΧΑΛΑΣΜΕΝΟ')
      expect((e as Error).message).not.toContain('BEGIN')
    }
  })

  it('δέχεται PEM γραμμένο με «\\n» αντί για αλλαγές γραμμής', () => {
    /* Η συνηθισμένη επικόλληση στο Vercel. Χωρίς αυτό, ένα σωστό κλειδί
       θα έδινε «λάθος κλειδί». */
    process.env.ELECTION_PUBLIC_KEY = PUB.replace(/\n/g, '\\n')
    expect(unseal(sealAuthor('abc123')).author).toBe('abc123')
  })
})

describe('authorFingerprint — ψευδώνυμο, όχι όνομα', () => {
  it('ίδιο μέλος → ίδιο αποτύπωμα· άλλο μέλος → άλλο', () => {
    expect(authorFingerprint('abc')).toBe(authorFingerprint('abc'))
    expect(authorFingerprint('abc')).not.toBe(authorFingerprint('xyz'))
  })

  it('δεν περιέχει το αναγνωριστικό, και έχει σταθερό μήκος', () => {
    const fp = authorFingerprint('abc')
    expect(fp).not.toContain('abc')
    expect(fp).toMatch(/^[0-9a-f]{32}$/)
  })

  it('αλλάζει αν αλλάξει το μυστικό — άρα το μυστικό μετράει', () => {
    const a = authorFingerprint('abc')
    process.env.ELECTION_FINGERPRINT_SECRET = 'άλλο'
    expect(authorFingerprint('abc')).not.toBe(a)
  })

  it('χωρίς μυστικό ρίχνει αντί να γυρίσει κάτι σταθερό για όλους', () => {
    delete process.env.ELECTION_FINGERPRINT_SECRET
    expect(() => authorFingerprint('abc')).toThrow(SealNotConfigured)
  })
})

describe('deliverAfter — η καθυστέρηση είναι άμυνα', () => {
  it('πάντα μέσα στο παράθυρο των ωρών', () => {
    const now = new Date(2026, 11, 7, 10, 0, 0)
    for (let i = 0; i < 200; i++) {
      const d = deliverAfter(now).getTime() - now.getTime()
      expect(d).toBeGreaterThanOrEqual(NUDGE_DELAY_MIN_HOURS * 3600_000)
      expect(d).toBeLessThanOrEqual(NUDGE_DELAY_MAX_HOURS * 3600_000)
    }
  })

  it('ΔΕΝ είναι ποτέ άμεση — το κάτω όριο δεν αγγίζει το μηδέν', () => {
    expect(NUDGE_DELAY_MIN_HOURS).toBeGreaterThan(0)
  })

  it('δεν δίνει πάντα την ίδια στιγμή', () => {
    const now = new Date(2026, 11, 7, 10, 0, 0)
    const set = new Set(Array.from({ length: 20 }, () => deliverAfter(now).getTime()))
    expect(set.size).toBeGreaterThan(1)
  })
})

describe('sealReady — δύο προϋποθέσεις, όχι μία', () => {
  it('λέει ΠΟΙΟ σκέλος λείπει, όχι σκέτο «όχι»', () => {
    delete process.env.ELECTION_PUBLIC_KEY
    expect(sealReady()).toEqual({ ok: false, missing: ['ELECTION_PUBLIC_KEY'] })
    delete process.env.ELECTION_FINGERPRINT_SECRET
    expect(sealReady().missing).toEqual(['ELECTION_PUBLIC_KEY', 'ELECTION_FINGERPRINT_SECRET'])
  })

  it('με τα δύο στη θέση τους, εντάξει', () => {
    expect(sealReady()).toEqual({ ok: true, missing: [] })
  })
})
