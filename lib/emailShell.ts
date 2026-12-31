/**
 * ΤΟ ΚΕΛΥΦΟΣ ΤΩΝ ΓΡΑΜΜΑΤΩΝ — ΜΙΑ ΦΟΡΑ, ΟΧΙ ΑΝΑ ΓΡΑΜΜΑ.
 *
 * Το «σπιτικό» ύφος του CforC (κοραλί ζώνη, λευκή κάρτα, σκούρο υποσέλιδο με
 * τα κοινωνικά δίκτυα και τη ρήτρα) ζει μέσα στα πρότυπα του lib/ocEmails ως
 * 120 γραμμές HTML ΑΝΑ ΓΡΑΜΜΑ. Για τα γράμματα των Ομάδων Εργασίας θα ήταν
 * το έκτο αντίγραφο — και η πρώτη διόρθωση θα απέκλινε.
 *
 * ΤΑ ΥΠΑΡΧΟΝΤΑ ΠΡΟΤΥΠΑ ΔΕΝ ΑΓΓΙΖΟΝΤΑΙ: περνούν αληθινές πληρωμές και
 * εγγραφές, και μια «βελτίωση» εκεί δεν ζητήθηκε. Το κοινό κέλυφος
 * χρησιμοποιείται από τα ΝΕΑ γράμματα· αν κάποτε μεταφερθούν και τα παλιά,
 * γίνεται με δική του απόφαση και δικό του έλεγχο.
 *
 * ΓΙΑΤΙ ΠΙΝΑΚΕΣ ΚΑΙ ΕΜΦΥΤΑ STYLES: το Outlook αγνοεί flexbox και grid, και
 * τα <style> blocks τα πετά σε μέρη. Ό,τι πρέπει να φανεί, φαίνεται inline.
 */
import { confidentialityBubbleRow } from '@/lib/emailDisclaimer'

export interface HouseEmailOpts {
  /** Η μικρή γραμμή πάνω από τον τίτλο — μένει «CULTURE FOR CHANGE» */
  eyebrow?: string
  /** Ο τίτλος μέσα στην κοραλί ζώνη, κεφαλαία */
  title: string
  /** Το κείμενο της προθεώρησης στο inbox — ΠΡΙΝ ανοίξει το γράμμα */
  preview: string
  /** Το σώμα: έτοιμο HTML (παράγραφοι με inline styles) */
  body: string
  /** Προαιρετικό κουμπί */
  cta?: { href: string; label: string } | null
  /** Κλείσιμο πάνω από την υπογραφή */
  closing?: string
  /**
   * Ο χαιρετισμός ΑΚΡΙΒΩΣ πάνω από το όνομα. Προεπιλογή «Φιλικά,» — ό,τι
   * έγραφε πάντα το κέλυφος, ώστε κανένα υπάρχον γράμμα να μην αλλάξει.
   * Υπάρχει επειδή ένα γράμμα που κλείνει στον πληθυντικό θέλει «Με εκτίμηση,»:
   * χωρίς αυτό, το κέλυφος θα άλλαζε το κείμενο του ανθρώπου που το έγραψε.
   */
  signOff?: string
  signerName?: string
  signerRole?: string
  signerEmail?: string
  /** «Λαμβάνεις αυτό το email επειδή…» — αλλάζει ανά γράμμα */
  footerNote: string
}

/** Παράγραφος σώματος στο ύφος του σπιτιού — για να μη γράφεται inline κάθε φορά. */
export const p = (html: string, mb = 20): string =>
  `<p style="margin:0 0 ${mb}px 0;">${html}</p>`

/** Πλαίσιο με κοραλί γραμμή στο πλάι: για κείμενο που παρατίθεται. */
export const quoteBox = (html: string): string => `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px 0;">
        <tr>
          <td width="4" style="width:4px;background-color:#FF8B6A;border-radius:2px;">&nbsp;</td>
          <td style="padding:12px 0 12px 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;mso-line-height-rule:exactly;">${html}</td>
        </tr>
      </table>`

export function houseEmail(o: HouseEmailOpts): string {
  const cta = o.cta ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${o.cta.href}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">${o.cta.label}&nbsp;→</a>
          </td>
        </tr>
      </table>` : ''

  /* Χωρίς όνομα ανθρώπου: δύο γραμμές που λένε και οι δύο «Community»
     διαβάζονται ως λάθος. Η δεύτερη γραμμή λέει ΠΟΙΟΣ τομέας γράφει. */
  const signerName = o.signerName || 'Culture for Change'
  const signerRole = o.signerRole || 'Κοινότητα — Ομάδες Εργασίας'
  const signerEmail = o.signerEmail || 'community@cultureforchange.net'

  return `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${o.title} — Culture for Change</title>
<!--[if mso]>
<style>body,table,td,a{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .stack{display:block !important;width:100% !important;}
    .btn a{display:block !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${o.preview}</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">${o.eyebrow || 'CULTURE FOR CHANGE'}</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${o.title}</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      ${o.body}
      ${cta}
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      ${o.closing ? p(o.closing) : ''}
      <p style="margin:0;">${o.signOff || 'Φιλικά,'}</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">${signerRole}</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:${signerEmail}" style="color:#C9552F;text-decoration:underline;">${signerEmail}</a></td></tr>
      </table>
    </td>
  </tr>

  <!-- Footer -->
  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:32px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#F5F0EB;font-weight:bold;mso-line-height-rule:exactly;">Join our Social Networks &amp; Get Involved!</td></tr>
        <tr><td height="14" style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:26px;color:#F5F0EB;mso-line-height-rule:exactly;">
          <a href="https://cultureforchange.net" style="color:#FF8B6A;text-decoration:none;">Website</a>&nbsp; |&nbsp;
          <a href="https://www.facebook.com/cultureforchange" style="color:#FF8B6A;text-decoration:none;">Facebook</a>&nbsp; |&nbsp;
          <a href="https://www.instagram.com/cultureforchange" style="color:#FF8B6A;text-decoration:none;">Instagram</a>&nbsp; |&nbsp;
          <a href="https://www.linkedin.com/company/cultureforchange" style="color:#FF8B6A;text-decoration:none;">LinkedIn</a>&nbsp; |&nbsp;
          <a href="https://www.youtube.com/@cultureforchange" style="color:#FF8B6A;text-decoration:none;">YouTube</a>
        </td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>${o.footerNote}</td></tr>
        <tr><td height="18" style="height:18px;line-height:18px;font-size:0;">&nbsp;</td></tr>
        ${confidentialityBubbleRow('dark', 0)}
      </table>
    </td>
  </tr>

</table>

</td></tr>
</table>
</body>
</html>
`
}
