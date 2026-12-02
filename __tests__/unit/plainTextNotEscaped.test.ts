import fs from 'node:fs'
import path from 'node:path'

/**
 * ΤΟ ΘΕΜΑ ΕΝΟΣ EMAIL ΔΕΝ ΕΙΝΑΙ HTML.
 *
 * 2/12/2026. Μέλος ανέφερε ότι ο τίτλος του γράμματος έφτασε ως
 * «Αίτημα Συμμετοχής στην Ομάδα Εργασίας: Digital Transformation &amp; AI».
 * Το όνομα της ομάδας στο Strapi ήταν σωστό — «Digital Transformation & AI»
 * με αληθινό «&». Η φθορά γινόταν ΣΤΗΝ ΑΠΟΣΤΟΛΗ: η `escapeHtml` είχε
 * μπει και στη γραμμή του θέματος, όχι μόνο στο σώμα.
 *
 * Η παγίδα είναι ότι ο κώδικας διαβάζεται ΣΩΣΤΟΣ: η ίδια συνάρτηση, στην
 * ίδια κλήση, δύο γραμμές πιο κάτω, είναι απαραίτητη. Το ίδιο λάθος υπήρχε
 * και στη φόρμα αναφοράς (app/api/feedback) χωρίς να το δει ποτέ κανείς —
 * θα χάλαγε κάθε όνομα με «&», «<», «>» ή εισαγωγικά.
 *
 * Απλό κείμενο είναι: το θέμα, το όνομα αρχείου ενός συνημμένου, και κάθε
 * διεύθυνση παραλήπτη. Τίποτα από αυτά δεν περνά από escape.
 */

const ROOT = path.join(__dirname, '..', '..')

/** Πεδία που ταξιδεύουν ως ΑΠΛΟ ΚΕΙΜΕΝΟ, όχι ως HTML */
const PLAIN_FIELDS = /\b(subject|filename|reply_to|replyTo)\s*:/

function offenders(): string[] {
  const bad: string[] = []
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name)
      if (e.isDirectory()) { if (e.name !== 'node_modules') walk(full); continue }
      if (!/\.tsx?$/.test(e.name)) continue
      const lines = fs.readFileSync(full, 'utf8').split('\n')
      lines.forEach((ln, i) => {
        // Τα σχόλια δεν στέλνουν τίποτα. Χωρίς αυτό, η τεκμηρίωση του
        // κανόνα — που παραθέτει τη λάθος μορφή — καταγγέλλει τον εαυτό της.
        const t = ln.trim()
        if (t.startsWith('*') || t.startsWith('//') || t.startsWith('/*')) return
        if (!PLAIN_FIELDS.test(ln)) return
        if (/escapeHtml\s*\(/.test(ln) || ln.includes('&amp;')) {
          bad.push(`${path.relative(ROOT, full)}:${i + 1}`)
        }
      })
    }
  }
  for (const d of ['app', 'lib', 'scripts', 'components']) {
    const p = path.join(ROOT, d)
    if (fs.existsSync(p)) walk(p)
  }
  return bad
}

describe('τα πεδία απλού κειμένου δεν περνούν από escape', () => {
  it('βρίσκει πηγαίο κώδικα — αλλιώς το τεστ δεν ελέγχει τίποτα', () => {
    expect(fs.existsSync(path.join(ROOT, 'app'))).toBe(true)
  })

  /**
   * Αν αυτό πέσει: μην αφαιρέσεις το τεστ και μην πειράξεις το σώμα του
   * γράμματος. Βγάλε την `escapeHtml` ΜΟΝΟ από το πεδίο απλού κειμένου —
   * το σώμα HTML τη χρειάζεται και μένει ως έχει.
   */
  it('κανένα subject / filename / reply_to δεν περνά από escapeHtml', () => {
    expect(offenders()).toEqual([])
  })
})
