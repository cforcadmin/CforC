import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  confidentialityBubble, confidentialityBubbleRow, confidentialityBubbleBand,
  DISCLAIMER_URL, DISCLAIMER_LEAD, DISCLAIMER_CTA,
} from '@/lib/emailDisclaimer'

/**
 * ΓΙΑΤΙ ΥΠΑΡΧΕΙ ΑΥΤΟ ΤΟ ΤΕΣΤ.
 *
 * Στις 4/12/2026 η ρήτρα εμπιστευτικότητας ήταν γραμμένη με το χέρι σε 17
 * σημεία και ΕΛΕΙΠΕ από 27 — χωρίς κανένα σημείο απ' όπου να φαίνεται ποιο
 * από τα δύο ίσχυε πού. Κανένα τεστ δεν θα το έπιανε: ένα γράμμα χωρίς ρήτρα
 * φεύγει μια χαρά και κανείς δεν το προσέχει ποτέ.
 *
 * Ο σαρωτής παρακάτω δεν ελέγχει κώδικα που έγραψα — ελέγχει ότι το ΕΠΟΜΕΝΟ
 * γράμμα, αυτό που δεν έχει γραφτεί ακόμη, δεν θα ξεφύγει.
 */

const ROOT = process.cwd()

/** Σελίδες για τον browser, όχι email: επιστρέφονται ως text/html στον χρήστη */
const NOT_EMAIL = new Set([
  'app/api/events/confirm/route.ts',
  'app/api/oc/content/route.ts',
])

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`
    if (name === 'node_modules' || name.startsWith('.')) continue
    if (statSync(join(ROOT, rel)).isDirectory()) walk(rel, out)
    else if (name.endsWith('.ts')) out.push(rel)
  }
  return out
}

describe('Η ρήτρα εμπιστευτικότητας', () => {
  it('ο σύνδεσμος γράφεται «confidentiality», με https, ποτέ localhost', () => {
    // «confidenciality» δίνει 404 — η λάθος γραφή δοκιμάστηκε στις 4/12/2026
    expect(DISCLAIMER_URL).toContain('/email-confidentiality-disclaimer')
    expect(DISCLAIMER_URL).not.toMatch(/confidenciality/i)
    expect(DISCLAIMER_URL).toMatch(/^https:\/\//)
    expect(DISCLAIMER_URL).not.toMatch(/localhost|127\.0\.0\.1/)
  })

  it('η φούσκα λέει το κείμενο και κρύβει τον σύνδεσμο πίσω από το CTA', () => {
    const html = confidentialityBubble('light')
    expect(html).toContain(DISCLAIMER_LEAD)
    expect(html).toContain(`>${DISCLAIMER_CTA}</a>`)
    expect(html).toContain(`href="${DISCLAIMER_URL}"`)
  })

  it('κάθε τόνος δίνει ΑΛΛΟ φόντο — αλλιώς σβήνει στη μία από τις τέσσερις ζώνες', () => {
    const bgs = (['light', 'cream', 'coral', 'dark'] as const).map(t => {
      const m = confidentialityBubble(t).match(/bgcolor="(#[0-9A-Fa-f]{6})"/)
      return m![1].toUpperCase()
    })
    expect(new Set(bgs).size).toBe(4)
    // η σκούρα ζώνη δεν παίρνει ποτέ ανοιχτό φόντο, ούτε το αντίστροφο
    expect(bgs[3]).toBe('#3A3A3A')
    expect(bgs[0]).toBe('#F5F0EB')
  })

  it('το bgcolor μπαίνει ΚΑΙ ως attribute — το Outlook αγνοεί το σκέτο style', () => {
    const html = confidentialityBubble('dark')
    expect(html).toMatch(/bgcolor="#3A3A3A"/)
    expect(html).toContain('background-color:#3A3A3A')
  })

  it('η γραμμή και η μπάντα τυλίγουν την ΙΔΙΑ φούσκα', () => {
    expect(confidentialityBubbleRow('dark')).toContain(DISCLAIMER_CTA)
    expect(confidentialityBubbleRow('dark')).toMatch(/^\s*<tr>/)
    expect(confidentialityBubbleBand('light')).toContain(DISCLAIMER_CTA)
    expect(confidentialityBubbleBand('light')).toMatch(/<tr>/)
  })

  it('ΚΑΝΕΝΑ αρχείο δεν ξαναγράφει τη ρήτρα με το χέρι', () => {
    const guilty = [...walk('app'), ...walk('lib')]
      .filter(f => f !== 'lib/emailDisclaimer.ts')
      .filter(f => readFileSync(join(ROOT, f), 'utf8').includes(DISCLAIMER_LEAD))
    expect(guilty).toEqual([])
  })

  it('ΚΑΘΕ αρχείο που φτιάχνει email HTML περνά από την κοινή πηγή', () => {
    const missing = [...walk('app'), ...walk('lib')]
      .filter(f => !NOT_EMAIL.has(f) && f !== 'lib/emailDisclaimer.ts')
      .filter(f => {
        const src = readFileSync(join(ROOT, f), 'utf8')
        return src.includes('</body>') && !src.includes('confidentialityBubble')
      })
    expect(missing).toEqual([])
  })
})
