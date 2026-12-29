/**
 * ΤΟ ΓΡΑΜΜΑ ΠΟΥ ΛΕΕΙ «ΚΑΠΟΙΟΣ ΣΕ ΣΚΕΦΤΗΚΕ».
 *
 * Ένα γράμμα, ένας παραλήπτης: το μέλος για το οποίο έγραψε κάποιος άλλος.
 * Στο κέλυφος του σπιτιού (lib/emailShell) — όχι έκτο αντίγραφο HTML.
 *
 * ΓΙΑΤΙ ΦΕΥΓΕΙ EMAIL ΚΑΙ ΔΕΝ ΑΡΚΕΙ ΤΟ ΣΗΜΑ ΣΤΟ ΠΡΟΦΙΛ: το μήνυμα έχει νόημα
 * μόνο αν φτάσει ΠΡΙΝ κλείσουν οι υποψηφιότητες. Ένα σήμα που περιμένει την
 * επόμενη σύνδεση μπορεί να το δει ο παραλήπτης τον Μάρτιο.
 *
 * ΤΙ ΔΕΝ ΓΡΑΦΕΙ ΠΟΤΕ: ποιος έγραψε. Ούτε υπαινιγμό — ούτε «ένα μέλος της
 * ομάδας σου», ούτε «κάποιος που δουλεύει στον χώρο σου». Ο περιορισμός του
 * συνόλου είναι ταυτοποίηση.
 *
 * ΚΑΙ ΛΕΕΙ ΤΗΝ ΑΛΗΘΕΙΑ ΓΙΑ ΤΗΝ ΑΠΑΝΤΗΣΗ: όποιος έγραψε ΞΕΡΕΙ σε ποιον
 * έγραψε, άρα μια απάντηση δεν είναι ανώνυμη από την πλευρά του παραλήπτη.
 * Αν δεν το πει το γράμμα, το μέλος απαντά νομίζοντας ότι είναι κρυμμένο.
 */
import { houseEmail, p, quoteBox } from '@/lib/emailShell'
import { greetingName } from '@/lib/firstNames'
import { escapeHtml } from '@/lib/campaignBlocks'
import { PUBLIC_SITE_URL } from '@/lib/siteUrl'
import { ASSEMBLY_DATE_TEXT, TERM_TEXT, deadlineText, daysUntilDeadline } from '@/lib/elections'

const firstName = (full: string) => String(full || '').trim().split(/\s+/)[0] || String(full || '')

/** Ο σύνδεσμος που πηγαίνει ΑΚΡΙΒΩΣ στο μήνυμα, όχι στην αρχή του προφίλ. */
export const nudgeLink = (nudgeId: string): string =>
  `${PUBLIC_SITE_URL}/profile?section=elections#m-${encodeURIComponent(nudgeId)}`

export interface NudgeLetterOpts {
  memberName: string
  message: string
  nudgeId: string
  today?: Date
}

export function nudgeArrivedEmail(o: NudgeLetterOpts): { subject: string; html: string } {
  const days = daysUntilDeadline(o.today ?? new Date())
  /* Η ΠΡΟΘΕΣΜΙΑ ΜΠΑΙΝΕΙ ΜΟΝΟ ΟΣΟ ΕΙΝΑΙ ΑΝΟΙΧΤΗ. Ένα γράμμα που λέει
     «πρόλαβε ως τις 7 Φεβρουαρίου» στις 9 Φεβρουαρίου είναι χειρότερο από
     σιωπή: στέλνει κάποιον να βιαστεί για πόρτα που έκλεισε. */
  const deadlineLine = days >= 0
    ? p(`Αν το σκέφτεσαι: η προθεσμία για υποψηφιότητες είναι η <strong>${deadlineText()}</strong>, και η εκλογή γίνεται στη Γενική Συνέλευση (${escapeHtml(ASSEMBLY_DATE_TEXT)}) για τη θητεία ${escapeHtml(TERM_TEXT)}.`)
    : ''

  return {
    subject: 'Κάποιο μέλος σε σκέφτηκε για το επόμενο ΔΣ',
    html: houseEmail({
      title: 'ΚΑΠΟΙΟΣ ΣΕ ΣΚΕΦΤΗΚΕ',
      preview: 'Ένα μέλος του δικτύου άφησε ένα μήνυμα για σένα.',
      body: p(`Αγαπητή/αγαπητέ ${escapeHtml(greetingName(firstName(o.memberName)))},`)
        + p('Ένα μέλος του δικτύου άφησε ένα μήνυμα για σένα, με αφορμή τις εκλογές του Φεβρουαρίου.')
        + quoteBox(escapeHtml(o.message).replace(/\n+/g, '<br>'))
        + p('Ποιο μέλος είναι, δεν το ξέρουμε ούτε εμείς: το όνομά του κρυπτογραφείται πριν αποθηκευτεί και το κλειδί δεν βρίσκεται στο site.')
        + p('Αυτό <strong>δεν είναι υποψηφιότητα</strong> και δεν σε δεσμεύει σε τίποτα. Είναι κάποιος που σε σκέφτηκε και θέλησε να το ξέρεις.')
        + p('Μπορείς να απαντήσεις μία φορά, από το προφίλ σου (Εκλογές 27). Να το ξέρεις: εκείνος ξέρει σε ποιον έγραψε, άρα θα καταλάβει ότι η απάντηση είναι δική σου — εσύ δεν θα μάθεις ποιος είναι.', 24)
        + deadlineLine,
      cta: { href: nudgeLink(o.nudgeId), label: 'Δες το μήνυμα' },
      closing: 'Ό,τι αποφασίσεις, καλό είναι να ξέρεις ότι κάποιος σε σκέφτηκε.',
      signerRole: 'Εκλογές 2027 — Ομάδα Συντονισμού',
      signerEmail: 'community@cultureforchange.net',
      footerNote: 'Λαμβάνεις αυτό το email επειδή ένα μέλος του δικτύου άφησε ένα μήνυμα για σένα στην ενότητα «Εκλογές 27» του προφίλ σου.',
    }),
  }
}
