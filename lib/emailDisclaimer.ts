import { PUBLIC_SITE_URL } from '@/lib/siteUrl'

/**
 * Η ΡΗΤΡΑ ΕΜΠΙΣΤΕΥΤΙΚΟΤΗΤΑΣ — ΜΙΑ ΠΗΓΗ ΓΙΑ ΟΛΑ ΤΑ EMAIL.
 *
 * Ήταν γραμμένη ΟΛΟΙΔΙΑ σε 17 σημεία (14 στο ocEmails, από ένα σε emailShell,
 * libraryEmails, campaignBlocks) — και έλειπε από 27 άλλα. Δηλαδή το χειρότερο
 * και από τα δύο: αντιγραφή εκεί που υπήρχε, κενό εκεί που δεν υπήρχε, και
 * καμία θέση από την οποία να φαίνεται ποιο από τα δύο ισχύει πού.
 *
 * ΤΡΙΑ ΠΟΥ ΣΠΑΝΕ ΣΙΩΠΗΛΑ ΚΑΙ ΓΙ' ΑΥΤΟ ΖΟΥΝ ΕΔΩ:
 *
 * 1. Η ΔΙΕΥΘΥΝΣΗ. Βγαίνει από το φρουρημένο `PUBLIC_SITE_URL` και ποτέ από
 *    χειρόγραφη συμβολοσειρά: ένα `localhost` σε email είναι νεκρός σύνδεσμος
 *    στον υπολογιστή ΑΛΛΟΥ ανθρώπου.
 *
 * 2. Η ΟΡΘΟΓΡΑΦΙΑ. «confidentiality», όχι «confidenciality». Η δεύτερη δίνει
 *    404 — και επειδή ο σύνδεσμος δεν ελέγχεται από κανένα τεστ, ένα τέτοιο
 *    λάθος σε 32 αντίγραφα δεν θα το έβρισκε ποτέ κανείς. (4/12/2026: ο
 *    Γιώργος δοκίμασε ακριβώς τη λάθος γραφή και είδε 404.)
 *
 * 3. Ο ΤΟΝΟΣ. Η φούσκα κάθεται ΜΕΣΑ στην κάρτα της υπογραφής, άρα το φόντο
 *    της δεν είναι πάντα λευκό: στα αυτόματα email η ζώνη είναι ανθρακί, στα
 *    μηνύματα του OC μπορεί να είναι κρεμ, coral ή ανθρακί. Σταθερό γκρι
 *    κείμενο θα εξαφανιζόταν στη μία από τις τέσσερις — σφάλμα ορατό μόνο σε
 *    ένα σενάριο, δηλαδή σφάλμα που φεύγει στην παραγωγή.
 */

export const DISCLAIMER_PATH = '/email-confidentiality-disclaimer'
export const DISCLAIMER_URL = `${PUBLIC_SITE_URL}${DISCLAIMER_PATH}`
export const DISCLAIMER_LEAD = 'This email may contain confidential information.'
export const DISCLAIMER_CTA = 'Read full disclaimer here'

/** Σε τι φόντο κάθεται η φούσκα — όχι τι χρώμα έχει η ίδια */
export type DisclaimerTone = 'light' | 'cream' | 'coral' | 'dark'

/**
 * Η φούσκα είναι ΠΑΝΤΑ ένα σκαλί μακριά από το φόντο της, όχι ένα σταθερό
 * χρώμα: πάνω σε κρεμ γίνεται λευκή, πάνω σε λευκό γίνεται κρεμ. Έτσι
 * διαβάζεται σαν ένθετο και στις τέσσερις ζώνες.
 */
const TONES: Record<DisclaimerTone, { bg: string; ink: string; link: string }> = {
  // cream · inkMuted · coralDeep
  light: { bg: '#F5F0EB', ink: '#8A8A8A', link: '#C9552F' },
  // white · inkMuted · coralDeep
  cream: { bg: '#FFFFFF', ink: '#8A8A8A', link: '#C9552F' },
  // coralTint · inkSoft · coralDeep
  coral: { bg: '#FFE7DF', ink: '#5A5A5A', link: '#C9552F' },
  // Η σκούρα ζώνη έχει ήδη δικές της αποχρώσεις εκτός BRAND (#A0A0A0, #D8D8D8)·
  // το #3A3A3A είναι το αντίστοιχο «ένα σκαλί πάνω από το ανθρακί».
  dark: { bg: '#3A3A3A', ink: '#A0A0A0', link: '#FF8B6A' },
}

const FONT = 'Arial,Helvetica,sans-serif'

/**
 * Η ίδια η φούσκα, ως αυτοτελής πίνακας.
 *
 * `border-radius` το αγνοεί ο Outlook (μηχανή του Word) και δείχνει ορθή
 * γωνία — αποδεκτή υποβάθμιση. Το `bgcolor` μπαίνει ΚΑΙ ως attribute, γιατί
 * το `background-color` μόνο σε style το τρώει ο ίδιος Outlook.
 */
export function confidentialityBubble(tone: DisclaimerTone = 'light'): string {
  const t = TONES[tone] || TONES.light
  return `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-radius:14px;">
        <tr><td align="center" bgcolor="${t.bg}" style="background-color:${t.bg};border-radius:14px;padding:11px 18px;font-family:${FONT};font-size:11px;line-height:17px;color:${t.ink};mso-line-height-rule:exactly;">
          ${DISCLAIMER_LEAD} <a href="${DISCLAIMER_URL}" style="color:${t.link};text-decoration:underline;font-weight:bold;">${DISCLAIMER_CTA}</a>
        </td></tr>
      </table>`
}

/** Γραμμή πίνακα, για ένθεση ΜΕΣΑ στην κάρτα της υπογραφής */
export function confidentialityBubbleRow(tone: DisclaimerTone = 'light', padTop = 18): string {
  return `
    <tr><td colspan="2" style="padding-top:${padTop}px;">${confidentialityBubble(tone)}</td></tr>`
}

/**
 * Γραμμή με δικά της πλάγια περιθώρια, για email όπου η φούσκα ΔΕΝ μπαίνει σε
 * κάρτα αλλά απευθείας στον κορμό των 600px.
 */
export function confidentialityBubbleBand(
  tone: DisclaimerTone = 'light', pad = '4px 48px 28px 48px',
): string {
  return `
  <tr>
    <td class="px" style="padding:${pad};">${confidentialityBubble(tone)}</td>
  </tr>`
}
