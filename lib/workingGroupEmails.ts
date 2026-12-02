/**
 * ΤΑ ΓΡΑΜΜΑΤΑ ΤΗΣ ΟΜΑΔΑΣ ΕΡΓΑΣΙΑΣ.
 *
 * Τέσσερα, και τα τέσσερα πάνε στο ΜΕΛΟΣ — όχι στον συντονιστή, που έκανε
 * την ενέργεια και την είδε στην οθόνη του.
 *
 * ΓΙΑΤΙ ΚΑΙ ΓΙΑ ΤΗΝ ΑΦΑΙΡΕΣΗ: «With an email — transparency» (2/12/2026).
 * Ένα μέλος που βγαίνει από ομάδα χωρίς να του πει κανείς, το ανακαλύπτει
 * μόνο αν τυχόν ξανακοιτάξει τη λίστα.
 *
 * ΤΟ ΘΕΜΑ ΕΙΝΑΙ ΑΠΛΟ ΚΕΙΜΕΝΟ. Το όνομα μιας ομάδας μπορεί να έχει «&» —
 * «Digital Transformation & AI» έφτασε κάποτε ως «&amp; AI» σε παραλήπτη
 * (αναφορά μέλους 2/12/2026). Στο σώμα HTML η escapeHtml είναι απαραίτητη,
 * στη γραμμή του θέματος είναι σφάλμα.
 */

import { wrap, COMMUNITY_EMAIL } from '@/lib/ocEmails'
import { escapeHtml } from '@/lib/campaignBlocks'

const sign = `
  <p style="margin:24px 0 0 0;">Με εκτίμηση,<br/>
    <strong>Culture for Change</strong><br/>
    <a href="mailto:${COMMUNITY_EMAIL}" style="color:#FF8B6A;">${COMMUNITY_EMAIL}</a>
  </p>`

const greeting = (name: string) =>
  `<p style="margin:0 0 16px 0;">Γεια σου ${escapeHtml(name.split(' ')[0] || name)},</p>`

export interface GroupLetterOpts {
  memberName: string
  groupName: string
  /** Η σελίδα όπου φαίνονται οι ομάδες του μέλους */
  groupsUrl: string
}

export function joinAcceptedEmail(o: GroupLetterOpts): { subject: string; html: string } {
  return {
    subject: `Καλώς όρισες στην Ομάδα Εργασίας: ${o.groupName}`,
    html: wrap(`
      ${greeting(o.memberName)}
      <p style="margin:0 0 16px 0;">Το αίτημά σου για συμμετοχή στην ομάδα
        <strong>${escapeHtml(o.groupName)}</strong> εγκρίθηκε — είσαι πλέον μέλος της.</p>
      <p style="margin:0 0 16px 0;">Θα βρεις την ομάδα και τα μέλη της στη σελίδα σου:</p>
      <p style="margin:0 0 16px 0;">
        <a href="${escapeHtml(o.groupsUrl)}" style="display:inline-block;background:#FF8B6A;color:#2D2D2D;
           text-decoration:none;padding:12px 28px;border-radius:50px;font-weight:bold;">Οι ομάδες μου</a>
      </p>
      ${sign}`),
  }
}

export function joinRejectedEmail(o: GroupLetterOpts): { subject: string; html: string } {
  return {
    subject: `Το αίτημά σου για την Ομάδα Εργασίας: ${o.groupName}`,
    html: wrap(`
      ${greeting(o.memberName)}
      <p style="margin:0 0 16px 0;">Το αίτημά σου για συμμετοχή στην ομάδα
        <strong>${escapeHtml(o.groupName)}</strong> δεν προχώρησε αυτή τη φορά.</p>
      <p style="margin:0 0 16px 0;">Αν θέλεις να μάθεις περισσότερα ή να το συζητήσεις,
        γράψε μας — και οι υπόλοιπες ομάδες του δικτύου παραμένουν ανοιχτές.</p>
      <p style="margin:0 0 16px 0;">
        <a href="${escapeHtml(o.groupsUrl)}" style="color:#FF8B6A;">Δες όλες τις Ομάδες Εργασίας</a>
      </p>
      ${sign}`),
  }
}

export function addedToGroupEmail(o: GroupLetterOpts): { subject: string; html: string } {
  return {
    subject: `Προστέθηκες στην Ομάδα Εργασίας: ${o.groupName}`,
    html: wrap(`
      ${greeting(o.memberName)}
      <p style="margin:0 0 16px 0;">Ο/Η συντονιστής/τρια της ομάδας
        <strong>${escapeHtml(o.groupName)}</strong> σε πρόσθεσε στα μέλη της.</p>
      <p style="margin:0 0 16px 0;">Αν αυτό έγινε κατά λάθος, απάντησε σε αυτό το γράμμα
        και θα το διορθώσουμε.</p>
      <p style="margin:0 0 16px 0;">
        <a href="${escapeHtml(o.groupsUrl)}" style="display:inline-block;background:#FF8B6A;color:#2D2D2D;
           text-decoration:none;padding:12px 28px;border-radius:50px;font-weight:bold;">Οι ομάδες μου</a>
      </p>
      ${sign}`),
  }
}

export function removedFromGroupEmail(o: GroupLetterOpts): { subject: string; html: string } {
  return {
    subject: `Αποχώρηση από την Ομάδα Εργασίας: ${o.groupName}`,
    html: wrap(`
      ${greeting(o.memberName)}
      <p style="margin:0 0 16px 0;">Δεν είσαι πλέον στα μέλη της ομάδας
        <strong>${escapeHtml(o.groupName)}</strong>.</p>
      <p style="margin:0 0 16px 0;">Σου το γράφουμε για να το ξέρεις από εμάς και όχι από τη λίστα.
        Αν έγινε κατά λάθος, απάντησε σε αυτό το γράμμα.</p>
      ${sign}`),
  }
}
