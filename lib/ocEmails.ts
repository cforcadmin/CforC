/**
 * OC transactional emails (server-only, sent via Resend).
 *
 * ΔΟΜΗ — τα κείμενα είναι λειτουργικά αλλά τα σημεία με ⟨…⟩ είναι
 * placeholders που θα οριστικοποιηθούν σε επόμενο γύρο:
 *   - στοιχεία τραπέζης/ποσό στο approval email
 *   - συνημμένα: PDF απόδειξη (Πληρώθηκε) + Οδηγός Συμπλήρωσης (welcome)
 */

import { FINANCE_MONTHLY_STEPS, renderGuideHtml, adminPhrase } from './financeMonthlyGuide'
import { PUBLIC_SITE_URL } from '@/lib/siteUrl'
import { confidentialityBubble, confidentialityBubbleRow, confidentialityBubbleBand } from '@/lib/emailDisclaimer'
import { greetingName } from '@/lib/firstNames'
import { DIGEST_DAY_OF_MONTH } from '@/lib/contractReminders'

const RESEND_API_KEY = process.env.RESEND_API_KEY
const FROM = 'Culture for Change <noreply@cultureforchange.net>'
/** Approval flow: υπογράφει η Γεν. Γραμματέας — από/απαντήσεις στο community@ */
export const COMMUNITY_FROM = 'Culture for Change <community@cultureforchange.net>'
export const COMMUNITY_EMAIL = 'community@cultureforchange.net'
/** Θέματα πληρωμών: αναλαμβάνει ο/η Financer — από/απαντήσεις στο finance@ */
export const FINANCE_FROM = 'Culture for Change <finance@cultureforchange.net>'
/** Onboarding/τεχνικά: IT */
export const IT_FROM = 'Culture for Change <it@cultureforchange.net>'
export const IT_EMAIL = 'it@cultureforchange.net'
/** Διαχείριση/Admin: επίσημη αλληλογραφία (λογιστήριο κ.λπ.) */
/* Και ως αποστολέας: το admin@ ανήκει στο IT και δεν το διαβάζει η Διαχείριση.
   Όποιος απαντήσει αγνοώντας το reply-to, ή γράψει εξαρχής στη διεύθυνση που
   βλέπει, πρέπει να φτάνει στο hello@ (2/9/2026). */
export const ADMIN_FROM = 'Culture for Change <hello@cultureforchange.net>'
/**
 * Πού ΔΙΑΒΑΖΕΙ η Διαχείριση: hello@, όχι admin@.
 *
 * Το admin@ είναι θυρίδα του IT και μένει μόνο ως ταυτότητα αποστολής
 * (ADMIN_FROM). Κάθε κοινοποίηση, απάντηση και διεύθυνση επικοινωνίας προς τη
 * Διαχείριση πηγαίνει στο hello@ — αλλιώς τα μηνύματα καταλήγουν σε γραμματοκιβώτιο
 * που δεν παρακολουθεί κανείς (2/9/2026).
 */
export const ADMIN_EMAIL = 'hello@cultureforchange.net'
/** Κοινοποίηση welcome email σε όλες τις εμπλεκόμενες θέσεις */
export const WELCOME_CC = ['hello@cultureforchange.net', 'media@cultureforchange.net', 'communication@cultureforchange.net', 'it@cultureforchange.net']

/** Αντίγραφα της «ΛΑΒΑΜΕ ΤΗΝ ΑΙΤΗΣΗ ΣΟΥ»: Διαχείριση, Community, Οικονομικά —
 *  ώστε να ξέρουν και οι τρεις ότι μπήκε νέα αίτηση, χωρίς να μπει κανείς στο OC. */
export const APPLICATION_RECEIVED_CC = [
  'hello@cultureforchange.net',
  'community@cultureforchange.net',
  'finance@cultureforchange.net',
]
/** Αντίγραφα της απόδειξης είσπραξης: Οικονομικά (αρχείο), Διαχείριση και
 *  Community. Ήταν μόνο το finance@ — αλλά την είσπραξη τη θέλουν και οι
 *  τρεις, και το αντίγραφο είναι η μόνη ειδοποίηση που φτάνει χωρίς να μπει
 *  κανείς στο OC. Ισχύει και για τις δύο διαδρομές έκδοσης: χειροκίνητη από
 *  τα Οικονομικά και αυτόματη με την ολοκλήρωση πληρωμής. */
export const RECEIPT_CC = [
  'finance@cultureforchange.net',
  'hello@cultureforchange.net',
  'community@cultureforchange.net',
]
/** Κοινοποίηση αποχαιρετιστήριου email στις εμπλεκόμενες θέσεις */
export const DEPARTURE_CC = ['hello@cultureforchange.net', 'finance@cultureforchange.net', 'community@cultureforchange.net']

/**
 * Κοινοποίηση στο αποχαιρετιστήριο της απεγγραφής από το newsletter.
 *
 * Η απεγγραφή γίνεται στον Sender και δεν τη βλέπει κανείς μας· η κοινοποίηση
 * είναι ο μόνος τρόπος να το μάθει το γραφείο τη στιγμή που συμβαίνει.
 * ΠΡΟΣΟΧΗ ΣΤΟ ΚΟΣΤΟΣ: κάθε CC μετράει ως ξεχωριστό email στο Resend, οπότε
 * μία απεγγραφή κοστίζει τέσσερα.
 */
export const UNSUBSCRIBE_CC = [
  'it@cultureforchange.net',
  'hello@cultureforchange.net',
  'community@cultureforchange.net',
]
const SITE_URL = PUBLIC_SITE_URL

/** Εσωτερική διεύθυνση οικονομικών ειδοποιήσεων */
export const FINANCE_EMAIL = 'finance@cultureforchange.net'

/**
 * Ο λογαριασμός του σωματείου.
 *
 * Το ίδιο IBAN είναι ΚΑΡΦΩΤΟ σε πέντε πρότυπα παραπάνω — δεν τα αγγίζω εδώ
 * (ζωντανά γράμματα, καμία οπτική επαλήθευση), αλλά ούτε προσθέτω έκτο
 * αντίγραφο. Η επόμενη αλλαγή τραπεζικού λογαριασμού πρέπει να περάσει από
 * ΟΛΑ: grep «GR7101401420» πριν αγγίξεις το πρώτο.
 */
export const CFORC_IBAN = 'GR71 0140 1420 1420 0232 0005 140'

/** ⟨ΓΙΑ ΟΡΙΣΤΙΚΟΠΟΙΗΣΗ⟩ — ερωτηματολόγιο αποχώρησης */
export const EXIT_QUESTIONNAIRE_URL = '⟨QUESTIONNAIRE_URL⟩'

export function paymentClaimUrl(token: string): string {
  return `${SITE_URL}/payment-claim/${encodeURIComponent(token)}`
}

/** ⟨ΓΙΑ ΟΡΙΣΤΙΚΟΠΟΙΗΣΗ⟩ — στοιχεία πληρωμής συνδρομής */
export const PAYMENT_DETAILS = {
  amount: '⟨ΠΟΣΟ⟩ €',
  bank: '⟨ΤΡΑΠΕΖΑ⟩',
  iban: '⟨IBAN⟩',
  beneficiary: 'Culture For Change',
  reference: 'Ονοματεπώνυμο + «Συνδρομή»',
  /** Πού δηλώνει ο αιτών ότι πλήρωσε (θα γίνει signed link αργότερα) */
  paidNoticeAddress: 'finance@cultureforchange.net',
}

export interface SendResult { ok: boolean; error?: string }

/**
 * Ίδια αποστολή, αλλά επιστρέφει ΚΑΙ τον λόγο αποτυχίας.
 *
 * Το σκέτο boolean έκρυβε το «γιατί»: στην αποστολή του Αυγούστου η οθόνη
 * έλεγε μόνο «Αποτυχία αποστολής email» και κανείς δεν μπορούσε να μάθει αν
 * έφταιγε ο παραλήπτης, το συνημμένο ή το δίκτυο (2/9/2026).
 * Καταγράφεται μόνο κατάσταση και μήνυμα — ποτέ το περιεχόμενο.
 */
export async function sendOcEmailResult(
  to: string,
  subject: string,
  html: string,
  opts?: { from?: string; replyTo?: string; cc?: string[]; attachments?: Array<{ filename: string; content: string }> }
): Promise<SendResult> {
  if (!RESEND_API_KEY) return { ok: false, error: 'Λείπει το RESEND_API_KEY' }
  const clean = (a?: string) => String(a || '').trim().replace(/^["']|["']$/g, '')
  const toClean = clean(to)
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toClean)) {
    return { ok: false, error: `Μη έγκυρος παραλήπτης: «${toClean}»` }
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: opts?.from || FROM,
        to: toClean,
        subject,
        html,
        ...(opts?.replyTo && { reply_to: clean(opts.replyTo) }),
        ...(opts?.cc?.length && { cc: opts.cc.map(clean).filter(Boolean) }),
        ...(opts?.attachments?.length && { attachments: opts.attachments }),
      }),
    })
    if (res.ok) return { ok: true }
    let detail = ''
    try {
      const j = await res.json()
      detail = String(j?.message || j?.error?.message || j?.name || '').slice(0, 200)
    } catch { /* χωρίς σώμα */ }
    console.error('resend: send failed', res.status, detail)
    return { ok: false, error: `Το Resend απέρριψε την αποστολή (${res.status})${detail ? `: ${detail}` : ''}` }
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 160) : 'άγνωστο σφάλμα'
    console.error('resend: request failed', msg)
    return { ok: false, error: `Δεν ολοκληρώθηκε η κλήση προς το Resend: ${msg}` }
  }
}

/**
 * ΣΤΕΙΛΕ, ΚΑΙ ΑΝ ΑΠΟΤΥΧΕΙ ΦΩΝΑΞΕ.
 *
 * 24/10/2026: μέλος δήλωσε συμμετοχή και είπε ότι δεν πήρε email. Η απάντηση
 * βρέθηκε μόνο ρωτώντας ΑΠΕΥΘΕΙΑΣ το Resend — γιατί η διαδρομή έκανε σκέτο
 * `await sendOcEmail(...)` χωρίς να κοιτάξει το αποτέλεσμα. Και η sendOcEmail
 * ΔΕΝ ρίχνει σφάλμα όταν αποτύχει: γυρίζει `false`. Άρα το try/catch από πάνω
 * δεν έπιανε τίποτα, και μια απόρριψη του Resend θα ήταν ΕΝΤΕΛΩΣ αόρατη —
 * η εγγραφή περασμένη, το γράμμα πουθενά, κανένα ίχνος.
 *
 * Εδώ το γράμμα που δεν έφυγε αφήνει ΠΑΝΤΑ γραμμή, με παραλήπτη και αιτία,
 * κάτω από ένα πρόθεμα που ψάχνεται: `[EMAIL-FAIL]`.
 *
 * ΔΕΝ ρίχνει: μια ειδοποίηση που δεν έφυγε δεν ακυρώνει τη δουλειά που έγινε.
 * Γυρίζει false, ώστε ο καλών να το πει κι αυτός παραπέρα αν μπορεί.
 */
export async function sendOcEmailOrWarn(
  context: string,
  to: string,
  subject: string,
  html: string,
  opts?: { from?: string; replyTo?: string; cc?: string[]; attachments?: Array<{ filename: string; content: string }> },
): Promise<boolean> {
  const r = await sendOcEmailResult(to, subject, html, opts)
  if (!r.ok) console.error(`[EMAIL-FAIL] ${context} → ${to}: ${r.error || 'άγνωστη αιτία'}`)
  return r.ok
}

/** Συμβατή μορφή για όσους δεν χρειάζονται τον λόγο */
export async function sendOcEmail(
  to: string,
  subject: string,
  html: string,
  opts?: { from?: string; replyTo?: string; cc?: string[]; attachments?: Array<{ filename: string; content: string }> }
): Promise<boolean> {
  return (await sendOcEmailResult(to, subject, html, opts)).ok
}

export const wrap = (inner: string) => `
  <div style="font-family:Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;color:#2D2D2D;line-height:1.6;">
    ${inner}
    <hr style="border:none;border-top:1px solid #eee;margin:28px 0 16px;">
    <p style="font-size:13px;color:#888;">
      Culture For Change · <a href="https://cultureforchange.net" style="color:#FF8B6A;">cultureforchange.net</a><br>
      Είμαστε στη διάθεσή σου — απάντησε σε αυτό το email για οτιδήποτε χρειαστείς.
    </p>
  </div>`

const sectionTitle = (t: string) => `
  <p style="margin:26px 0 10px;font-weight:bold;letter-spacing:.08em;color:#2D2D2D;">
    ━━━━━━━━━━━━━━━━━━━━<br>&nbsp;&nbsp;${t}<br>━━━━━━━━━━━━━━━━━━━━
  </p>`

const claimButton = (claimUrl: string, label = 'Πλήρωσα — ενημερώστε το CforC') => `
  <p style="margin:24px 0;">
    <a href="${claimUrl}"
       style="background:#FF8B6A;color:#fff;font-weight:bold;text-decoration:none;
              padding:12px 28px;border-radius:999px;display:inline-block;">
      ${label}
    </a>
  </p>
  <p style="font-size:13px;color:#888;">Με το κλικ ενημερώνεται αυτόματα ο/η ταμίας
  ότι η κατάθεση έγινε, ώστε να την επιβεβαιώσει και να ολοκληρώσει την εγγραφή σου.</p>`

/**
 * Application-received email — αυτόματη επιβεβαίωση με την υποβολή της
 * αίτησης στο /apply. Design shell, υπογραφή Community, από community@.
 */
export function applicationReceivedEmailHtml(firstName: string, signerName = 'Culture for Change — Community'): { subject: string; html: string } {
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Λάβαμε την αίτησή σου — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Λάβαμε την αίτηση εγγραφής σου — θα απαντήσουμε το συντομότερο δυνατόν.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΛΑΒΑΜΕ ΤΗΝ ΑΙΤΗΣΗ ΣΟΥ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε! Λάβαμε την αίτηση εγγραφής σου στο <strong>Culture For Change</strong>.</p>
      <p style="margin:0 0 20px 0;">Η Ομάδα Συντονισμού θα την εξετάσει και θα λάβεις απάντηση στο email σου
      το συντομότερο δυνατόν.</p>
      <p style="margin:0 0 24px 0;">Μέχρι τότε, μπορείς να γνωρίσεις καλύτερα το δίκτυο και τα μέλη του:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="https://cultureforchange.net" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Γνώρισε το δίκτυο&nbsp;→</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Ευχαριστούμε πολύ και είμαστε στη διάθεσή σου για οτιδήποτε.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Secretary General<br>Community - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:community@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">community@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή υπέβαλες αίτημα εγγραφής μέλους.</td></tr>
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
  return { subject: 'Λάβαμε την αίτησή σου — Culture for Change', html }
}

/**
 * Approval email — στέλνεται αυτόματα όταν η αίτηση εγκρίνεται (ψηφοφορία
 * ή IT/Admin). Ευχαριστεί και δίνει οδηγίες πληρωμής.
 */
export function approvedEmailHtml(firstName: string, claimUrl: string, signerName = 'Culture for Change — Community'): { subject: string; html: string } {
  const year = new Date().getFullYear()
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Έγκριση αιτήματος εγγραφής — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Το αίτημα εγγραφής σου στο Culture for Change εγκρίθηκε — δες τα επόμενα βήματα.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΤΟ ΑΙΤΗΜΑ ΕΓΓΡΑΦΗΣ ΣΟΥ ΕΓΚΡΙΘΗΚΕ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Aγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Θα θέλαμε να σε ενημερώσουμε ότι το αίτημα εγγραφής μέλους που υπέβαλες στο Culture for Change έχει εγκριθεί!</p>
      <p style="margin:0 0 20px 0;">Για να ολοκληρωθεί η διαδικασία της εγγραφής σου στο δίκτυο θα χρειαστεί, εντός 30 ημερών, να καταθέσεις το κόστος της εγγραφής που ανέρχεται στα 10€ (εφάπαξ ποσό) και την ετήσια συνδρομή σου για το οικονομικό έτος ${year} που ανέρχεται στα 35€ (ανανεώνεται κάθε έτος).</p>
    </td>
  </tr>

  <!-- Amount summary -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#F5F0EB;border-radius:16px;">
        <tr>
          <td style="padding:20px 24px 8px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;mso-line-height-rule:exactly;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">Εγγραφή (εφάπαξ)</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">10,00 €</td>
              </tr>
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">Ετήσια συνδρομή ${year}</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">35,00 €</td>
              </tr>
              <tr><td colspan="2" style="padding:10px 0 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E0D8D0;">&nbsp;</td></tr></table></td></tr>
              <tr>
                <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">Σύνολο</td>
                <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">45,00 €</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr><td height="16" style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Παρακάτω σημειώνονται τα στοιχεία του Τραπεζικού Λογαριασμού στην Τράπεζα ΑLPHA BANK, όπου θα χρειαστεί να καταθέσεις το συνολικό ποσό των 45€, σημειώνοντας στην Αιτιολογία:<br>Ονοματεπώνυμό και τη φράση Εγγραφή και Ετήσια Συνδρομή Μέλους CforC ${year}.</p>
    </td>
  </tr>

  <!-- IBAN -->
  <tr>
    <td class="px" style="padding:0 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border:1px solid #E5E7EB;border-radius:16px;">
        <tr>
          <td style="padding:24px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΙBAN CULTURE FOR CHANGE</td></tr>
              <tr><td height="10" style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:'Courier New',Courier,monospace;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;word-break:break-all;mso-line-height-rule:exactly;">GR7101401420142002320005140</td></tr>
              <tr><td height="10" style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">ALPHA BANK — στη μεταφορά επίλεξε χρέωση εξόδων <strong>«OUR»</strong>, ώστε όλα τα τραπεζικά έξοδα να καλύπτονται από το μέλος. Αν η κατάθεση γίνει από λογαριασμό ALPHA BANK, δεν υπάρχουν επιπλέον έξοδα.</td></tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Μόλις ολοκληρώσεις την κατάθεση, πάτησε το παρακάτω κουμπί για να ενημερωθεί αυτόματα ο/η ταμίας και ανέβασε το αποδεικτικό της κατάθεσης στην πλατφόρμα μας — θα λάβεις απόδειξη είσπραξης ψηφιακά. Αν χρειάζεσαι το πρωτότυπο της απόδειξης είσπραξης, μας ενημερώνεις για να τη στείλουμε ταχυδρομικά.</p>
      <p style="margin:0 0 20px 0;">📄 <strong>Κατέβασε το αποδεικτικό της συναλλαγής σε PDF</strong> από το e-banking σου (συνήθως «Αποδεικτικό συναλλαγής» ή «Απόδειξη πληρωμής») και ανέβασέ το με το κουμπί πιο πάνω. Στιγμιότυπο οθόνης γίνεται δεκτό, αλλά το PDF είναι προτιμότερο: δείχνει τον αριθμό συναλλαγής και βεβαιώνει ότι η μεταφορά ολοκληρώθηκε. Αν πλήρωσες σε κατάστημα, φωτογράφισε το χάρτινο παραστατικό.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px 0;border:1px solid #E0D8D0;border-radius:16px;">
        <tr><td style="padding:18px 20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#2D2D2D;">
          <strong>Γιατί υπάρχει προθεσμία 30 ημερών</strong><br>
          Αν η εγγραφή δεν ολοκληρωθεί μέσα σε αυτό το διάστημα, η αίτησή σου ακυρώνεται και
          <strong>διαγράφουμε όλα τα προσωπικά σου στοιχεία</strong> από τα αρχεία μας, όπως επιβάλλει ο
          Γενικός Κανονισμός Προστασίας Δεδομένων (GDPR): χωρίς ενεργή ιδιότητα μέλους δεν έχουμε νόμιμο
          λόγο να τα κρατάμε. Αν θελήσεις αργότερα να γίνεις μέλος, θα χρειαστεί να υποβάλεις
          <strong>νέα αίτηση από την αρχή</strong>, με νέα έγκριση από το ΔΣ.
        </td></tr>
      </table>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${claimUrl}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Έκανα την κατάθεση&nbsp;✓</a>
          </td>
        </tr>
        <tr><td height="24" style="height:24px;line-height:24px;font-size:0;">&nbsp;</td></tr>
      </table>
      <p style="margin:0 0 20px 0;">Στην <a href="https://cultureforchange.net" style="color:#C9552F;text-decoration:underline;">πλατφόρμα</a> του Culture for Change μπορείς να ενημερωθείς για τις δράσεις και τα νέα του δικτύου και <a href="https://cultureforchange.net/members" style="color:#C9552F;text-decoration:underline;">εδώ</a> να γνωρίσεις τα μέλη και να συνδεθείς μαζί τους. Με την ολοκλήρωση της κατάθεσής σου θα μπορείς να φτιάξεις το δικό σου προφίλ στην ιστοσελίδα μας και θα προωθήσουμε το βιογραφικό σου ως νέο μέλος στα Social Media, Newsletter του δικτύου.</p>
      <p style="margin:0 0 24px 0;">Εδώ σημειώνουμε συνδέσμους στο Καταστατικό και στον Εσωτερικό Κανονισμό για να ενημερωθείς για το όραμα και τις διαδικασίες του CforC.</p>
    </td>
  </tr>

  <!-- Buttons -->
  <tr>
    <td class="px" style="padding:0 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" style="border:1px solid #2D2D2D;border-radius:999px;">
            <a href="https://cultureforchange.net" style="display:block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Μετάβαση στην πλατφόρμα</a>
          </td>
        </tr>
        <tr><td height="12" style="height:12px;line-height:12px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td class="stack" width="49%" style="width:49%;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                    <tr><td class="btn" align="center" style="border:1px solid #2D2D2D;border-radius:999px;">
                      <a href="https://drive.google.com/file/d/19lZ6Ns6ai-HNn91j2-gpxIAQa5380XNE/view" style="display:block;padding:14px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Καταστατικό</a>
                    </td></tr>
                  </table>
                </td>
                <td class="stack" width="2%" style="width:2%;font-size:0;line-height:12px;">&nbsp;</td>
                <td class="stack" width="49%" style="width:49%;">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                    <tr><td class="btn" align="center" style="border:1px solid #2D2D2D;border-radius:999px;">
                      <a href="https://drive.google.com/file/d/1bGdHe3rsuoCMNSPs7PUSEllG_0Ml5jrk/view?usp=sharing" style="display:block;padding:14px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Εσωτερικός Κανονισμός</a>
                    </td></tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Ευχαριστούμε πολύ και είμαστε στη διάθεσή σου για οτιδήποτε.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Secretary General<br>Community - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:community@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">community@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή υπέβαλες αίτημα εγγραφής μέλους.</td></tr>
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
  return { subject: 'Έγκριση αιτήματος εγγραφής — Culture for Change', html }
}

/**
 * Έγκριση για αίτηση που ήρθε από την ΠΑΛΙΑ φόρμα Google.
 *
 * Ίδιο email με το κανονικό — χτίζεται πάνω του, ώστε να μην αποκλίνουν
 * ποτέ τα δύο κείμενα — με μία επιπλέον ενότητα: η παλιά φόρμα δεν ζητούσε
 * φωτογραφία προφίλ ούτε τα στοιχεία τιμολόγησης, και χωρίς αυτά δεν
 * μπορούμε να φτιάξουμε το προφίλ ούτε να εκδώσουμε την απόδειξη.
 *
 * Βιογραφικό ΔΕΝ ζητάμε: η παλιά φόρμα το ζητούσε κανονικά και όλες οι
 * μεταφερμένες αιτήσεις το έχουν. Το να ζητάς κάτι που κάποιος σου έχει ήδη
 * δώσει υπονομεύει και τα υπόλοιπα δύο αιτήματα του γράμματος.
 *
 * Ποιος το παίρνει: όποια αίτηση δεν έχει φωτογραφία — αυτό ακριβώς
 * ξεχωρίζει τις μεταφερμένες αιτήσεις από όσες ήρθαν μέσω /apply.
 */
export function approvedLegacyEmailHtml(
  firstName: string,
  claimUrl: string,
  signerName = 'Culture for Change — Community',
): { subject: string; html: string } {
  const base = approvedEmailHtml(firstName, claimUrl, signerName)
  // Το κουτί μπαίνει ΑΜΕΣΩΣ κάτω από το κουμπί «Έκανα την κατάθεση»: εκεί
  // κοιτάει ήδη το μάτι, και το αίτημα δεν χάνεται στο τέλος του γράμματος.
  //
  // Γι' αυτό είναι ΕΝΘΕΤΟΣ πίνακας, όχι <tr> του εξωτερικού: το κουμπί ζει
  // μέσα σε <td>, οπότε σειρές του εξωτερικού πίνακα δεν χωράνε εκεί.
  const extra = `
      <!-- Συμπληρωματικά στοιχεία (αίτηση από την παλιά φόρμα) -->
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#F5F0EB;border-radius:16px;margin:0 0 20px 0;">
        <tr>
          <td style="padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;mso-line-height-rule:exactly;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.2px;color:#C9552F;font-weight:bold;mso-line-height-rule:exactly;">ΧΡΕΙΑΖΟΜΑΣΤΕ ΑΚΟΜΗ ΔΥΟ ΠΡΑΓΜΑΤΑ</td></tr>
              <tr><td height="12" style="height:12px;line-height:12px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;mso-line-height-rule:exactly;">
                Η αίτησή σου υποβλήθηκε με την προηγούμενη φόρμα μας, η οποία δεν ζητούσε δύο στοιχεία που
                χρειαζόμαστε για να ετοιμάσουμε το προφίλ σου και την απόδειξη είσπραξης. Απάντησε απλώς
                σε αυτό το email με τα παρακάτω:
              </td></tr>
              <tr><td height="14" style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;mso-line-height-rule:exactly;">
                <strong>1. Φωτογραφία προφίλ</strong><br>
                Μια καθαρή φωτογραφία σου (JPG ή PNG, έως 5MB) — αυτή θα συνοδεύει το προφίλ σου στην ιστοσελίδα.
              </td></tr>
              <tr><td height="8" style="height:8px;line-height:8px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">
                Ιδανικά <strong>τετράγωνη (αναλογία 1:1)</strong>, τουλάχιστον 1000×1000 pixels — 1200×1200 είναι η
                καλύτερη επιλογή. Στη λίστα μελών η φωτογραφία εμφανίζεται σε κύκλο, οπότε κράτησε το πρόσωπο
                κεντραρισμένο και άφησε λίγο χώρο γύρω του. Αν έχεις μόνο κατακόρυφη φωτογραφία, στείλ' την
                όπως είναι και την προσαρμόζουμε εμείς.
              </td></tr>
              <tr><td height="14" style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;mso-line-height-rule:exactly;">
                <strong>2. Στοιχεία για την απόδειξη</strong><br>
                Αν την θέλεις <em>στο όνομά σου</em>: πατρώνυμο και ΑΦΜ.<br>
                Αν την θέλεις <em>σε εταιρεία</em>: επωνυμία, διεύθυνση έδρας και ΑΦΜ εταιρείας.
              </td></tr>
              <tr><td height="14" style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">
                Προαιρετικά: το ονοματεπώνυμό σου με λατινικούς χαρακτήρες, όπως θα ήθελες να εμφανίζεται
                στην αγγλική εκδοχή της σελίδας σου.
              </td></tr>
            </table>
          </td>
        </tr>
      </table>
`
  // Άγκυρα: το κλείσιμο του πίνακα του κουμπιού, ακριβώς πριν την παράγραφο
  // «Στην πλατφόρμα…». Εμφανίζεται μία φορά στο γράμμα.
  const anchor = `      </table>
      <p style="margin:0 0 20px 0;">Στην <a href="https://cultureforchange.net"`
  if (!base.html.includes(anchor)) {
    throw new Error('approvedLegacyEmailHtml: δεν βρέθηκε το σημείο κάτω από το κουμπί')
  }
  return {
    subject: base.subject,
    html: base.html.replace(anchor, `      </table>\n${extra}      <p style="margin:0 0 20px 0;">Στην <a href="https://cultureforchange.net"`),
  }
  return { subject: base.subject, html: base.html.replace('  <!-- Signature -->', extra) }
}

/**
 * Reminder email — «Υπενθύμιση» από τον/την Financer στο popup του OC.
 * Ίδιο design shell με το approval email (παράγωγό του — αλλαγές: τίτλος,
 * intro, κουμπί «Έχω ήδη πληρώσει», χωρίς Καταστατικό/Κανονισμό).
 */
export function reminderEmailHtml(firstName: string, claimUrl: string, signerName = 'Culture for Change — Community'): { subject: string; html: string } {
  const year = new Date().getFullYear()
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Υπενθύμιση συνδρομής — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Φιλική υπενθύμιση: εκκρεμεί η συνδρομή εγγραφής σου στο Culture for Change.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΥΠΕΝΘΥΜΙΣΗ ΣΥΝΔΡΟΜΗΣ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Aγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Μια φιλική υπενθύμιση από το Culture for Change: το αίτημα εγγραφής σου έχει εγκριθεί και το μόνο που απομένει για να ολοκληρωθεί η εγγραφή σου είναι η καταβολή της εγγραφής και της ετήσιας συνδρομής σου.</p>
          </td>
  </tr>

  <!-- Amount summary -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#F5F0EB;border-radius:16px;">
        <tr>
          <td style="padding:20px 24px 8px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;mso-line-height-rule:exactly;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">Εγγραφή (εφάπαξ)</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">10,00 €</td>
              </tr>
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">Ετήσια συνδρομή ${year}</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">35,00 €</td>
              </tr>
              <tr><td colspan="2" style="padding:10px 0 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E0D8D0;">&nbsp;</td></tr></table></td></tr>
              <tr>
                <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">Σύνολο</td>
                <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">45,00 €</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr><td height="16" style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Παρακάτω σημειώνονται τα στοιχεία του Τραπεζικού Λογαριασμού στην Τράπεζα ΑLPHA BANK, όπου θα χρειαστεί να καταθέσεις το συνολικό ποσό των 45€, σημειώνοντας στην Αιτιολογία:<br>Ονοματεπώνυμό και τη φράση Εγγραφή και Ετήσια Συνδρομή Μέλους CforC ${year}.</p>
    </td>
  </tr>

  <!-- IBAN -->
  <tr>
    <td class="px" style="padding:0 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border:1px solid #E5E7EB;border-radius:16px;">
        <tr>
          <td style="padding:24px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΙBAN CULTURE FOR CHANGE</td></tr>
              <tr><td height="10" style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:'Courier New',Courier,monospace;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;word-break:break-all;mso-line-height-rule:exactly;">GR7101401420142002320005140</td></tr>
              <tr><td height="10" style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">ALPHA BANK — στη μεταφορά επίλεξε χρέωση εξόδων <strong>«OUR»</strong>, ώστε όλα τα τραπεζικά έξοδα να καλύπτονται από το μέλος. Αν η κατάθεση γίνει από λογαριασμό ALPHA BANK, δεν υπάρχουν επιπλέον έξοδα.</td></tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Μόλις ολοκληρώσεις την κατάθεση, πάτησε το παρακάτω κουμπί για να ενημερωθεί αυτόματα ο/η ταμίας και ανέβασε το αποδεικτικό της κατάθεσης στην πλατφόρμα μας — θα λάβεις απόδειξη είσπραξης ψηφιακά. Αν χρειάζεσαι το πρωτότυπο της απόδειξης είσπραξης, μας ενημερώνεις για να τη στείλουμε ταχυδρομικά.</p>
      <p style="margin:0 0 20px 0;">📄 <strong>Κατέβασε το αποδεικτικό της συναλλαγής σε PDF</strong> από το e-banking σου (συνήθως «Αποδεικτικό συναλλαγής» ή «Απόδειξη πληρωμής») και ανέβασέ το με το κουμπί πιο πάνω. Στιγμιότυπο οθόνης γίνεται δεκτό, αλλά το PDF είναι προτιμότερο: δείχνει τον αριθμό συναλλαγής και βεβαιώνει ότι η μεταφορά ολοκληρώθηκε. Αν πλήρωσες σε κατάστημα, φωτογράφισε το χάρτινο παραστατικό.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${claimUrl}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Έχω ήδη πληρώσει&nbsp;✓</a>
          </td>
        </tr>
        <tr><td height="24" style="height:24px;line-height:24px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αν η κατάθεσή σου διασταυρώθηκε με αυτό το email, αγνόησέ το — θα την καταχωρήσουμε άμεσα. Είμαστε στη διάθεσή σου για οτιδήποτε.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Secretary General<br>Community - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:community@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">community@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή υπέβαλες αίτημα εγγραφής μέλους.</td></tr>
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
  return { subject: 'Υπενθύμιση: εκκρεμεί η συνδρομή εγγραφής σου — Culture for Change', html }
}

/**
 * Payment-failure email — «Αποτυχία πληρωμής» από τον/την Financer όταν η
 * δηλωμένη κατάθεση δεν εμφανίστηκε στον λογαριασμό. Ίδιο design shell.
 */
export function paymentFailedEmailHtml(firstName: string, claimUrl: string, signerName = 'Culture for Change — Finance'): { subject: string; html: string } {
  const year = new Date().getFullYear()
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Σχετικά με την πληρωμή σου — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Η κατάθεση της συνδρομής σου δεν έχει εμφανιστεί ακόμη στον λογαριασμό μας — δες τι μπορεί να συνέβη.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΣΧΕΤΙΚΑ ΜΕ ΤΗΝ ΠΛΗΡΩΜΗ ΣΟΥ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Aγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε που μας ενημέρωσες για την καταβολή της συνδρομής σου. Δυστυχώς, μέχρι στιγμής <strong>η κατάθεση δεν έχει εμφανιστεί στον τραπεζικό μας λογαριασμό</strong>.</p>
      <p style="margin:0 0 20px 0;">Σε παρακαλούμε να ελέγξεις ότι η μεταφορά ολοκληρώθηκε σωστά (σωστό IBAN, αιτιολογία, ποσό). Έχε υπόψη ότι:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px 0;">
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 8px 0;">•&nbsp;&nbsp;Οι μεταφορές μεταξύ διαφορετικών τραπεζών μπορεί να χρειαστούν <strong>έως δύο εργάσιμες ημέρες</strong>.</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">•&nbsp;&nbsp;Ορισμένες φορές οι τράπεζες <strong>απορρίπτουν αυτόματα διατραπεζικές συναλλαγές για τεχνικούς λόγους</strong> — έχει ξανασυμβεί σε μέλη μας. Αν το ποσό επέστρεψε στον λογαριασμό σου, χρειάζεται να επαναλάβεις την κατάθεση.</td></tr>
      </table>
          </td>
  </tr>

  <!-- Amount summary -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#F5F0EB;border-radius:16px;">
        <tr>
          <td style="padding:20px 24px 8px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;mso-line-height-rule:exactly;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">Εγγραφή (εφάπαξ)</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">10,00 €</td>
              </tr>
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">Ετήσια συνδρομή ${year}</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">35,00 €</td>
              </tr>
              <tr><td colspan="2" style="padding:10px 0 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E0D8D0;">&nbsp;</td></tr></table></td></tr>
              <tr>
                <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">Σύνολο</td>
                <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">45,00 €</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr><td height="16" style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Παρακάτω σημειώνονται τα στοιχεία του Τραπεζικού Λογαριασμού στην Τράπεζα ΑLPHA BANK, όπου θα χρειαστεί να καταθέσεις το συνολικό ποσό των 45€, σημειώνοντας στην Αιτιολογία:<br>Ονοματεπώνυμό και τη φράση Εγγραφή και Ετήσια Συνδρομή Μέλους CforC ${year}.</p>
    </td>
  </tr>

  <!-- IBAN -->
  <tr>
    <td class="px" style="padding:0 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border:1px solid #E5E7EB;border-radius:16px;">
        <tr>
          <td style="padding:24px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΙBAN CULTURE FOR CHANGE</td></tr>
              <tr><td height="10" style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:'Courier New',Courier,monospace;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;word-break:break-all;mso-line-height-rule:exactly;">GR7101401420142002320005140</td></tr>
              <tr><td height="10" style="height:10px;line-height:10px;font-size:0;">&nbsp;</td></tr>
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">ALPHA BANK — στη μεταφορά επίλεξε χρέωση εξόδων <strong>«OUR»</strong>, ώστε όλα τα τραπεζικά έξοδα να καλύπτονται από το μέλος. Αν η κατάθεση γίνει από λογαριασμό ALPHA BANK, δεν υπάρχουν επιπλέον έξοδα.</td></tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Μόλις επιβεβαιώσεις ή επαναλάβεις την κατάθεση, πάτησε το παρακάτω κουμπί για να μας ενημερώσεις ξανά και ανέβασε το αποδεικτικό της κατάθεσης στην πλατφόρμα μας — έτσι μπορούμε να την εντοπίσουμε άμεσα.</p>
      <p style="margin:0 0 20px 0;">📄 <strong>Κατέβασε το αποδεικτικό της συναλλαγής σε PDF</strong> από το e-banking σου (συνήθως «Αποδεικτικό συναλλαγής» ή «Απόδειξη πληρωμής») και ανέβασέ το με το κουμπί πιο πάνω. Στιγμιότυπο οθόνης γίνεται δεκτό, αλλά το PDF είναι προτιμότερο: δείχνει τον αριθμό συναλλαγής και βεβαιώνει ότι η μεταφορά ολοκληρώθηκε. Αν πλήρωσες σε κατάστημα, φωτογράφισε το χάρτινο παραστατικό.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${claimUrl}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Επιβεβαιώνω ξανά την πληρωμή&nbsp;✓</a>
          </td>
        </tr>
        <tr><td height="24" style="height:24px;line-height:24px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αν θέλεις να το δούμε μαζί, γράψε μας απευθείας στο <a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a> — είμαστε στη διάθεσή σου.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Finance - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή υπέβαλες αίτημα εγγραφής μέλους.</td></tr>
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
  return { subject: 'Σχετικά με την πληρωμή της συνδρομής σου — Culture for Change', html }
}

/**
 * Welcome/first-login email — στέλνεται όταν ο/η Financer καταχωρεί την
 * πληρωμή («Πληρώθηκε η εγγραφή»). Design shell + περιεχόμενο πρώτης
 * σύνδεσης. Αποστολή/υπογραφή: IT. ⟨TODO⟩: συνημμένα PDF (απόδειξη + Οδηγός).
 */
export function welcomeEmailHtml(firstName: string, signerName = 'Culture for Change — IT'): { subject: string; html: string } {
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Καλώς ήρθες — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Η πληρωμή σου καταχωρήθηκε — το προφίλ σου στο Culture for Change είναι έτοιμο για ενεργοποίηση.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΚΑΛΩΣ ΗΡΘΕΣ ΣΤΟ CULTURE FOR CHANGE</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Σε καλωσορίζουμε στο <strong>Culture For Change</strong>! 🎉 Η πληρωμή σου καταχωρήθηκε, το email σου έχει προστεθεί στη βάση δεδομένων της ιστοσελίδας μας και το προφίλ σου είναι έτοιμο για ενεργοποίηση.</p>
    </td>
  </tr>

<tr><td class="px" style="padding:28px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΠΡΩΤΗ ΣΥΝΔΕΣΗ</td></tr>
  <tr>
    <td class="px" style="padding:12px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;"><strong>1.</strong>&nbsp; Μπες στο <a href="https://cultureforchange.net/login" style="color:#C9552F;text-decoration:underline;">cultureforchange.net/login</a></td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;"><strong>2.</strong>&nbsp; Πήγαινε στην καρτέλα «Πρώτη Σύνδεση»</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;"><strong>3.</strong>&nbsp; Βάλε το email σου και πάτα «Αποστολή συνδέσμου»</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;"><strong>4.</strong>&nbsp; Θα λάβεις ένα email — κάνε κλικ στον σύνδεσμο που περιέχει</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;"><strong>5.</strong>&nbsp; Όρισε τον κωδικό πρόσβασής σου — θα μεταφερθείς αυτόματα στο προφίλ σου για να ξεκινήσεις την επεξεργασία των στοιχείων σου!</td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:8px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:16px 20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#2D2D2D;mso-line-height-rule:exactly;">💡 Σημείωσε κάπου τον κωδικό που θα ορίσεις — θα τον χρειαστείς για μελλοντικές συνδέσεις. Αν τον ξεχάσεις, μπορείς να κάνεις επαναφορά κωδικού (reset password) από τη σελίδα σύνδεσης.</td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:20px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="https://cultureforchange.net/login" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Πρώτη Σύνδεση&nbsp;→</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

<tr><td class="px" style="padding:28px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΤΙ ΠΡΕΠΕΙ ΝΑ ΚΑΝΕΙΣ</td></tr>
  <tr>
    <td class="px" style="padding:12px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Αφού συνδεθείς, μπες στο προφίλ σου και ενημέρωσε <strong>ΟΛΑ</strong> τα στοιχεία σου (βιογραφικό, πόλη, πεδία πρακτικής, ιστοσελίδες/social media κλπ.).</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Στα <strong>Πεδία Πρακτικής</strong> διάλεξε από την έτοιμη λίστα κατηγοριών και υποκατηγοριών — ή πρόσθεσε δικά σου.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Πρόσθεσε <strong>2 αντιπροσωπευτικά έργα σου</strong> με φωτογραφίες (προαιρετικό, αλλά το συνιστούμε θερμά — βοηθά στην προβολή σου!).</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Συμπλήρωσε τα πεδία προσβασιμότητας (accessibility): εναλλακτικό κείμενο για τη φωτογραφία προφίλ σου και τις εικόνες των έργων σου. Βοηθούν τυφλά άτομα να κατανοήσουν τις εικόνες μέσω αναγνωστών οθόνης — περίγραψε τι απεικονίζεται, μη γράψεις απλώς το όνομά σου ή τον τίτλο του έργου.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Πριν αποθηκεύσεις, δες πώς θα φαίνεται το προφίλ σου με την <strong>προεπισκόπηση προφίλ</strong>.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Μέσα στο προφίλ θα βρεις οδηγίες για κάθε πεδίο — μπορείς να τις ξαναβρείς οποιαδήποτε στιγμή πατώντας <strong>«Οδηγίες Συμπλήρωσης»</strong> πάνω δεξιά.</td></tr>
      </table>
    </td>
  </tr>

<tr><td class="px" style="padding:28px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">Ο ΧΩΡΟΣ ΜΟΥ</td></tr>
<tr><td class="px" style="padding:10px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">Στο προφίλ σου («Ο Χώρος Μου») υπάρχει ένα δευτερεύον μενού με πρόσβαση σε:</td></tr>
  <tr>
    <td class="px" style="padding:12px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Προφίλ</strong> — τα στοιχεία σου, με επεξεργασία ανά πεδίο και προεπισκόπηση</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Εκλογές 27</strong> — υποψηφιότητες για το ΔΣ και την ΕΕ, θητεία 2027–2029</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Πιθανοί Συνεργάτες</strong> — μέλη που δουλεύουν στους ίδιους τομείς με εσένα, με άλλη πρακτική</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Ανοιχτές Προσκλήσεις</strong> — δες τι ευκαιρίες υπάρχουν για σένα</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Εκπαιδευτικό Υλικό</strong> — το εκπαιδευτικό υλικό και τα εργαλεία του CforC</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Δίκτυα / Κοινότητες</strong> — πληροφορίες για δίκτυα που συμμετέχει το CforC και όχι μόνο</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Ομάδες Εργασίας</strong> — πληροφορίες σχετικές με τις ΟΕ</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Οδηγός Τσέπης</strong> — πρακτικός οδηγός για μέλη</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Newsletters</strong> — τα newsletter που λαμβάνεις και μέσω email</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Ανοιχτή Βιβλιοθήκη</strong> — ο κοινός κατάλογος τεκμηρίων του δικτύου· μπορείς και να προσθέσεις δικά σου</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Δράσεις</strong> — οι συναντήσεις του δικτύου και οι δηλώσεις συμμετοχής σου</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;<strong>Εξοδολόγια</strong> — υποβολή εξόδων μετακίνησης και η πορεία τους</td></tr>
      </table>
    </td>
  </tr>

<tr><td class="px" style="padding:28px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΣΗΜΑΝΤΙΚΟ</td></tr>
  <tr>
    <td class="px" style="padding:12px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Είσαι υπεύθυνη/ος για την ενημέρωση του προφίλ σου. Φρόντισε να κάνεις μια ενημέρωση κάθε φορά που αλλάζει κάτι στο βιογραφικό ή στα projects σου, ή τουλάχιστον κάθε λίγους μήνες.</td></tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Καλή αρχή! 🚀 Είμαστε στη διάθεσή σου για οτιδήποτε χρειαστείς — απάντησε σε αυτό το email αν έχεις ερωτήσεις.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">IT - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:it@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">it@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή ολοκληρώθηκε η εγγραφή σου ως μέλος.</td></tr>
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
  return { subject: 'Καλώς ήρθες στο Culture for Change — το προφίλ σου είναι έτοιμο!', html }
}

/**
 * Finance receipt email — συνοδεύει το welcome όταν καταχωρείται η πληρωμή:
 * σύντομο καλωσόρισμα από finance@ με συνημμένη την απόδειξη είσπραξης.
 */
export function financeWelcomeEmailHtml(firstName: string, signerName = 'Culture for Change — Finance'): { subject: string; html: string } {
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Απόδειξη είσπραξης — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Η απόδειξη είσπραξης της συνδρομής σου — Culture for Change.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">Η ΑΠΟΔΕΙΞΗ ΕΙΣΠΡΑΞΗΣ ΣΟΥ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Καλώς ήρθες στο Culture For Change! Η πληρωμή της εγγραφής και της ετήσιας συνδρομής σου καταχωρήθηκε.</p>
      <p style="margin:0 0 20px 0;">📎 Επισυνάπτεται η <strong>απόδειξη είσπραξης</strong> σε PDF. Αν χρειάζεσαι το πρωτότυπο, απάντησε σε αυτό το email για να τη στείλουμε ταχυδρομικά.</p>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε και καλώς όρισες στο δίκτυο!</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Finance - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή ολοκληρώθηκε η εγγραφή σου ως μέλος.</td></tr>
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
  return { subject: 'Η απόδειξη είσπραξης της συνδρομής σου — Culture for Change', html }
}

/**
 * Απόδειξη από χειροκίνητη έκδοση (φόρμα Financer στο OC) — ανανεώσεις
 * συνδρομής, έκτακτες εισφορές, δωρεές. Design shell, υπογραφή Financer.
 * detail: π.χ. «Ετήσια συνδρομή 2026» ή «Δωρεά».
 */
export function manualReceiptEmailHtml(firstName: string, detail: string, signerName = 'Culture for Change — Finance'): { subject: string; html: string } {
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Η απόδειξή σου — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Η απόδειξη είσπραξής σου — Culture for Change.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">Η ΑΠΟΔΕΙΞΗ ΣΟΥ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Η πληρωμή σου (<strong>${detail}</strong>) καταχωρήθηκε. Σε ευχαριστούμε!</p>
      <p style="margin:0 0 20px 0;">📎 Επισυνάπτεται η <strong>απόδειξη είσπραξης</strong> σε PDF. Αν χρειάζεσαι κάτι σχετικό με την απόδειξη, απάντησε σε αυτό το email.</p>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Finance - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή καταχωρήθηκε πληρωμή σου προς το Culture for Change.</td></tr>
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
  return { subject: 'Η απόδειξη είσπραξής σου — Culture for Change', html }
}

/**
 * Υπενθύμιση συνδρομής ΜΕΛΟΥΣ (ανανέωση) — από τα bubbles «Προς ειδοποίηση /
 * Προς διαγραφή» στα Οικονομικά του OC. Design shell, υπογραφή Financer.
 * owedYears: τα έτη που εκκρεμούν (1 ή 2) · amount: το σύνολο (35 ή 70).
 */
export function renewalClaimUrl(token: string): string {
  return `${SITE_URL}/renewal-claim/${encodeURIComponent(token)}`
}

export function subscriptionReminderEmailHtml(
  firstName: string,
  memberFullName: string,
  owedYears: number[],
  amount: number,
  claimUrl: string,
  signerName = 'Culture for Change — Finance',
): { subject: string; html: string } {
  const yearsText = owedYears.length > 1
    ? `τα έτη ${owedYears.join(' και ')}`
    : `το έτος ${owedYears[0]}`
  const amountText = `${amount},00 €`
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Υπενθύμιση συνδρομής — Culture for Change</title>
<!--[if mso]>
<style>body,table,td,a{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .stack{display:block !important;width:100% !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Μια φιλική υπενθύμιση για τη συνδρομή σου στο Culture for Change.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΥΠΕΝΘΥΜΙΣΗ ΣΥΝΔΡΟΜΗΣ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Μια φιλική υπενθύμιση: η συνδρομή σου στο Δίκτυο Culture for Change για ${yearsText} εκκρεμεί. Η ετήσια συνδρομή είναι το πιο άμεσο στήριγμα της δράσης του δικτύου — σε ευχαριστούμε προκαταβολικά!</p>
    </td>
  </tr>

  <!-- Payment box -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">
          <p style="margin:0 0 6px 0;"><strong>Ποσό:</strong> ${amountText}</p>
          <p style="margin:0 0 6px 0;"><strong>Τράπεζα:</strong> ALPHA BANK</p>
          <p style="margin:0 0 6px 0;"><strong>IBAN:</strong> <span style="white-space:nowrap;">GR71 0140 1420 1420 0232 0005 140</span></p>
          <p style="margin:0 0 6px 0;"><strong>Δικαιούχος:</strong> Culture for Change — Σωματείο</p>
          <p style="margin:0;"><strong>Αιτιολογία:</strong> ${memberFullName} — Συνδρομή</p>
        </td></tr>
      </table>
    </td>
  </tr>

  <!-- Claim button -->
  <tr>
    <td class="px" align="center" style="padding:24px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn">
        <tr>
          <td style="background-color:#2D2D2D;border-radius:999px;">
            <a href="${claimUrl}" style="display:inline-block;padding:15px 36px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#FFFFFF;text-decoration:none;border-radius:999px;">Έκανα την κατάθεση — ανέβασε το αποδεικτικό ✓</a>
          </td>
        </tr>
      </table>
      <p style="margin:12px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#8A8A8A;">Πάτησέ το μόλις κάνεις τη μεταφορά. Στη σελίδα που θα ανοίξει ζητείται το <strong>αποδεικτικό της συναλλαγής</strong> — έτσι ο/η ταμίας μπορεί να το αντιπαραβάλει με την κίνηση του λογαριασμού και θα λάβεις την απόδειξή σου συντομότερα.</p>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:16px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;mso-line-height-rule:exactly;">
      <p style="margin:0 0 12px 0;">📄 <strong>Κατέβασε το αποδεικτικό της συναλλαγής σε PDF</strong> από το e-banking σου (συνήθως «Αποδεικτικό συναλλαγής» ή «Απόδειξη πληρωμής») και ανέβασέ το με το κουμπί πιο πάνω. Στιγμιότυπο οθόνης γίνεται δεκτό, αλλά το PDF είναι προτιμότερο: δείχνει τον αριθμό συναλλαγής και βεβαιώνει ότι η μεταφορά ολοκληρώθηκε. Αν πλήρωσες σε κατάστημα, φωτογράφισε το χάρτινο παραστατικό.</p>
      <p style="margin:0 0 12px 0;">💡 Αν μεταφέρεις από άλλη τράπεζα, επίλεξε χρέωση εξόδων <strong>«OUR»</strong> ώστε να φτάσει ολόκληρο το ποσό.</p>
      <p style="margin:0 0 12px 0;">Μόλις καταχωρηθεί η πληρωμή σου θα λάβεις την απόδειξή σου με email. Αν έχεις ήδη πληρώσει, ενημέρωσέ μας για να το ελέγξουμε.</p>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Finance - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email ως μέλος του δικτύου Culture for Change.</td></tr>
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
  return { subject: 'Υπενθύμιση συνδρομής — Culture for Change', html }
}

/**
 * ΕΥΓΕΝΙΚΗ ΥΠΕΝΘΥΜΙΣΗ σε ΜΕΛΟΣ με δύο έτη ανεξόφλητα — το bubble «Προς
 * διαγραφή» στα Οικονομικά· το καταστατικό προβλέπει διαγραφή
 * (docs/OC-Processes.md). ΔΕΝ είναι δικό του γράμμα: χτίζεται πάνω στην
 * `subscriptionReminderEmailHtml` και αλλάζει μόνο επικεφαλίδα, θέμα και
 * τον πρώτο παράγραφο, προσθέτοντας το κόκκινο πλαίσιο. Έτσι το IBAN, το
 * κουμπί δήλωσης και οι οδηγίες για το αποδεικτικό μένουν σε ΕΝΑ σημείο —
 * αν αλλάξει ο λογαριασμός, αλλάζει μία φορά. Ίδια τεχνική με την
 * τελευταία ειδοποίηση των αιτήσεων (§4α).
 *
 * Κάθε αντικατάσταση ΕΛΕΓΧΕΤΑΙ: ένα replace που δεν βρήκε το κείμενό του
 * γράφεται ΙΔΙΑ με το κανονικό αποτέλεσμα, και θα έστελνε στο μέλος το
 * χαρούμενο γράμμα της απλής υπενθύμισης με θέμα «τελευταία υπενθύμιση».
 *
 * deadlineText: η ημερομηνία όπως θα τη διαβάσει το μέλος («1 Ιανουαρίου
 * 2027»). Δεν υπολογίζεται εδώ — είναι απόφαση της ΟΣ, όχι του κώδικα.
 */
export function subscriptionFinalNoticeEmailHtml(
  firstName: string,
  memberFullName: string,
  owedYears: number[],
  amount: number,
  claimUrl: string,
  deadlineText: string,
  signerName = 'Culture for Change — Finance',
): { subject: string; html: string } {
  const base = subscriptionReminderEmailHtml(firstName, memberFullName, owedYears, amount, claimUrl, signerName)

  // ΠΡΟΣΟΧΗ: μπαίνει ανάμεσα σε <tr> του εξωτερικού πίνακα, άρα ΠΡΕΠΕΙ να
  // είναι ολόκληρη γραμμή. Σκέτο <table> εκεί το βγάζει ο browser ΕΞΩ από
  // την άσπρη κάρτα και απλώνεται από άκρη σε άκρη (το είδα, 23/12/2026).
  const notice = `  <tr>
    <td class="px" style="padding:8px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0;background-color:#FDECEA;border:2px solid #D93025;border-radius:16px;">
        <tr><td style="padding:20px 22px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;mso-line-height-rule:exactly;">
          <span style="font-size:17px;font-weight:bold;color:#B3261E;">Εκκρεμούν δύο έτη συνδρομής</span><br><br>
          Σύμφωνα με το καταστατικό του σωματείου, όταν εκκρεμούν <strong>δύο έτη συνδρομής</strong> είμαστε
          υποχρεωμένοι να προχωρήσουμε σε <strong>διαγραφή μέλους</strong>. Για σένα αυτό σημαίνει
          <strong>${deadlineText}</strong>.
          <br><br>
          Αν υπάρχει κώλυμα οικονομικής φύσης και θέλεις να παραμείνεις μέλος, <strong>απάντησε σε αυτό
          το email</strong> και θα βρούμε λύση μαζί. Προτιμούμε πολύ περισσότερο να μείνεις.
        </td></tr>
      </table>
    </td>
  </tr>`

  // Κάθε βήμα ξεχωριστά, με έλεγχο — όχι αλυσίδα από .replace() που σιωπά.
  // Η ΣΕΙΡΑ είναι σκόπιμη: πρώτα η τηλεφωνική προσπάθεια, μετά τι εκκρεμεί,
  // και ΜΟΝΟ ΜΕΤΑ το κόκκινο πλαίσιο. Το αντίστροφο — προειδοποίηση
  // διαγραφής πριν από κάθε συμφραζόμενο — διαβάζεται ως απειλή, και το
  // «Μια φιλική υπενθύμιση» αμέσως από κάτω ακούγεται κοροϊδία.
  const steps: Array<[string, string]> = [
    // 1. Ανοίγουμε με ευχές — δικό της παραγράφου, όχι κολλημένες στο χρέος
    [
      'Μια φιλική υπενθύμιση: η συνδρομή σου στο Δίκτυο Culture for Change για ',
      'Χρόνια πολλά! Καλές γιορτές, με υγεία, ξεκούραση και δημιουργία.</p>\n      <p style="margin:0 0 20px 0;">Η συνδρομή σου στο Δίκτυο Culture for Change για ',
    ],
    // 2. Το χαρούμενο κλείσιμο δεν ταιριάζει σε ειδοποίηση διαγραφής
    [
      ' Η ετήσια συνδρομή είναι το πιο άμεσο στήριγμα της δράσης του δικτύου — σε ευχαριστούμε προκαταβολικά!',
      '',
    ],
    // 3. Το πλαίσιο μπαίνει ΜΕΤΑ τον πρώτο παράγραφο, πριν από τα ποσά
    ['  <!-- Payment box -->', `${notice}\n\n  <!-- Payment box -->`],
    // 4. Δεύτερη ευχή, αμέσως πριν την υπογραφή — κλείνει με το βλέμμα
    //    στο 2027, όχι με την προθεσμία
    [
      '<p style="margin:0;">Φιλικά,</p>',
      '<p style="margin:0 0 12px 0;">Καλή χρονιά, και ελπίζουμε να σε έχουμε μαζί μας και το 2027.</p>\n      <p style="margin:0;">Φιλικά,</p>',
    ],
    // 5. Επικεφαλίδα, τίτλος καρτέλας και preheader
    ['>ΥΠΕΝΘΥΜΙΣΗ ΣΥΝΔΡΟΜΗΣ<', '>ΕΥΓΕΝΙΚΗ ΥΠΕΝΘΥΜΙΣΗ<'],
    [
      '<title>Υπενθύμιση συνδρομής — Culture for Change</title>',
      '<title>Ευγενική υπενθύμιση — Culture for Change</title>',
    ],
    [
      'Μια φιλική υπενθύμιση για τη συνδρομή σου στο Culture for Change.',
      'Εκκρεμούν δύο έτη συνδρομής. Αν υπάρχει κώλυμα, γράψε μας — θέλουμε να μείνεις.',
    ],
  ]

  let html = base.html
  for (const [from, to] of steps) {
    if (!html.includes(from)) {
      throw new Error(`subscriptionFinalNoticeEmailHtml: δεν βρέθηκε το «${from.slice(0, 48)}…» στο βασικό πρότυπο`)
    }
    html = html.replace(from, to)
  }

  return { subject: 'Χρόνια πολλά - εκκρεμότητα συνδρομών CforC', html }
}

/**
 * «Δεν εντοπίσαμε την κατάθεση» για ΑΝΑΝΕΩΣΗ συνδρομής — όταν ο/η Financer
 * πατά «Αποτυχία» σε δήλωση πληρωμής μέλους. Ίδιος τόνος με το αντίστοιχο
 * email της φάσης εγγραφής (διατραπεζικές καθυστερήσεις/απορρίψεις) +
 * νέο κουμπί δήλωσης για όταν επαναληφθεί η κατάθεση.
 */
export function renewalPaymentFailedEmailHtml(
  firstName: string,
  owedYears: number[],
  claimUrl: string,
  signerName = 'Culture for Change — Finance',
): { subject: string; html: string } {
  const amount = owedYears.length * 35
  const rows = owedYears.map(y => `
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">Ετήσια συνδρομή ${y}</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">35,00 €</td>
              </tr>`).join('')
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Σχετικά με την πληρωμή σου — Culture for Change</title>
<!--[if mso]>
<style>body,table,td,a{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .btn a{display:block !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Η κατάθεση της συνδρομής σου δεν έχει εμφανιστεί ακόμη — ας το ελέγξουμε μαζί.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΣΧΕΤΙΚΑ ΜΕ ΤΗΝ ΠΛΗΡΩΜΗ ΣΟΥ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε που μας ενημέρωσες για την καταβολή της συνδρομής σου. Δυστυχώς, μέχρι στιγμής <strong>η κατάθεση δεν έχει εμφανιστεί στον τραπεζικό μας λογαριασμό</strong>.</p>
      <p style="margin:0 0 20px 0;">Σε παρακαλούμε να ελέγξεις ότι η μεταφορά ολοκληρώθηκε σωστά (σωστό IBAN, αιτιολογία, ποσό). Έχε υπόψη ότι:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 20px 0;">
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 8px 0;">•&nbsp;&nbsp;Οι μεταφορές μεταξύ διαφορετικών τραπεζών μπορεί να χρειαστούν <strong>έως δύο εργάσιμες ημέρες</strong>, και οι καταθέσεις Σαββατοκύριακου εκκαθαρίζονται τη Δευτέρα.</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">•&nbsp;&nbsp;Ορισμένες φορές οι τράπεζες <strong>απορρίπτουν αυτόματα διατραπεζικές συναλλαγές για τεχνικούς λόγους</strong> — έχει ξανασυμβεί σε μέλη μας. Αν το ποσό επέστρεψε στον λογαριασμό σου, χρειάζεται να επαναλάβεις την κατάθεση.</td></tr>
      </table>
    </td>
  </tr>

  <!-- Amount summary -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#F5F0EB;border-radius:16px;">
        <tr>
          <td style="padding:20px 24px 8px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;mso-line-height-rule:exactly;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${rows}
              <tr><td colspan="2" style="padding:10px 0 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E0D8D0;">&nbsp;</td></tr></table></td></tr>
              <tr>
                <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">Σύνολο</td>
                <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">${amount},00 €</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr><td height="16" style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:16px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;mso-line-height-rule:exactly;">
      <p style="margin:0 0 6px 0;"><strong>Τράπεζα:</strong> ALPHA BANK · <strong>IBAN:</strong> <span style="white-space:nowrap;">GR71 0140 1420 1420 0232 0005 140</span></p>
      <p style="margin:0 0 12px 0;"><strong>Δικαιούχος:</strong> Culture for Change — Σωματείο · <strong>Χρέωση εξόδων:</strong> «OUR»</p>
    </td>
  </tr>

  <!-- Re-claim button -->
  <tr>
    <td class="px" align="center" style="padding:16px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn">
        <tr>
          <td style="background-color:#2D2D2D;border-radius:999px;">
            <a href="${claimUrl}" style="display:inline-block;padding:15px 36px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;color:#FFFFFF;text-decoration:none;border-radius:999px;">Επανέλαβα την κατάθεση ✓</a>
          </td>
        </tr>
      </table>
      <p style="margin:16px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#5A5A5A;">📄 <strong>Κατέβασε το αποδεικτικό της συναλλαγής σε PDF</strong> από το e-banking σου (συνήθως «Αποδεικτικό συναλλαγής» ή «Απόδειξη πληρωμής») και ανέβασέ το με το κουμπί πιο πάνω. Στιγμιότυπο οθόνης γίνεται δεκτό, αλλά το PDF είναι προτιμότερο: δείχνει τον αριθμό συναλλαγής και βεβαιώνει ότι η μεταφορά ολοκληρώθηκε. Αν πλήρωσες σε κατάστημα, φωτογράφισε το χάρτινο παραστατικό.</p>
      <p style="margin:12px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#8A8A8A;">Αν είσαι σίγουρη/ος ότι η μεταφορά έχει ολοκληρωθεί, απάντησε σε αυτό το email για να το ελέγξουμε μαζί.</p>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Finance - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></td></tr>
      </table>
    </td>
  </tr>

  <!-- Footer -->
  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:32px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email ως μέλος του δικτύου Culture for Change.</td></tr>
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
  return { subject: 'Σχετικά με την πληρωμή της συνδρομής σου — Culture for Change', html }
}

/**
 * Μηνιαία εικόνα προς το ΛΟΓΙΣΤΙΚΟ ΓΡΑΦΕΙΟ — επίσημο εξωτερικό email,
 * πλήρες design shell, υπογραφή Διαχείρισης (admin), αποστολή από admin@.
 * Μέχρι να οριστεί ACCOUNTANT_EMAIL πηγαίνει στο finance@ για δοκιμή/προώθηση.
 */
export interface MonthlyDispatchInput {
  /** [κατηγορία, ποσό «45,00»] */
  incomeLines: Array<[string, string]>
  incomeCount: number
  incomeTotal: string          // «80,00»
  expenseLines: Array<[string, string]>
  expenseCount: number
  expenseTotal: string
  balance: string              // έσοδα − έξοδα, με πρόσημο
  signerName?: string
  viaFallback?: boolean
  /** Block Γ: εκ των υστέρων στοιχεία για μήνες που έχουν ήδη σταλεί */
  lateItems?: Array<{
    monthLabel: string; aa: string | null; kind: 'settlement' | 'addition'
    supplierName: string | null; docNumber: string | null; issueDate: string | null
    amount: string; paymentLabel: string; paymentDate: string | null; fileUrl: string | null
  }>
  expenseFolderUrl?: string | null
  incomeFolderUrl?: string | null
  /**
   * ΕΠΑΝΑΠΟΣΤΟΛΗ: το γράμμα ΑΝΤΙΚΑΘΙΣΤΑ ένα που έχει ήδη φτάσει στο λογιστήριο.
   *
   * Χωρίς ορατή σήμανση ο/η λογίστρια έχει δύο μηνύματα με ΙΔΙΟ θέμα, δύο
   * συνημμένα με ΙΔΙΟ όνομα, και τίποτα που να λέει ποιο από τα δύο ισχύει —
   * δηλαδή ο πιο σιωπηλός τρόπος να δουλέψει κανείς πάνω σε λάθος αρχείο.
   */
  resend?: {
    /** Πότε στάλθηκε αυτό που αντικαθίσταται, π.χ. «9/12/2026 13:54» */
    prevSentLabel: string
    /** Ό,τι προστέθηκε από τότε· κενό όταν η διόρθωση έγινε πάνω σε υπάρχουσα γραμμή */
    added: Array<{ block: 'income' | 'expense'; aa: string | null; title: string; detail: string | null; amount: string }>
  }
}

export function monthlyDispatchEmailHtml(
  monthLabel: string,
  input: MonthlyDispatchInput,
): { subject: string; html: string } {
  const {
    incomeLines, incomeCount, incomeTotal,
    expenseLines, expenseCount, expenseTotal, balance,
    lateItems = [], expenseFolderUrl = null, incomeFolderUrl = null,
    signerName = 'Culture for Change — Διαχείριση', viaFallback = false,
    resend,
  } = input
  const count = incomeCount + expenseCount
  const total = incomeTotal
  const rowsOf = (lines: Array<[string, string]>) => lines.map(([k, v]) => `
              <tr>
                <td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">${k}</td>
                <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">${v} €</td>
              </tr>`).join('')
  const totalsRows = rowsOf(incomeLines)
  const expenseRows = rowsOf(expenseLines)
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Μηνιαία εικόνα — Culture for Change</title>
<!--[if mso]>
<style>body,table,td,a{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Η μηνιαία εικόνα εσόδων και εξόδων του Culture for Change — ${monthLabel}.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΜΗΝΙΑΙΑ ΕΙΚΟΝΑ — ${monthLabel.toLocaleUpperCase('el')}</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητοί συνεργάτες,</p>
      ${resend ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#FEF6E7;border-radius:16px;border:2px solid #E0A106;margin:0 0 20px 0;">
        <tr>
          <td style="padding:18px 22px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#2D2D2D;">
            <strong style="font-size:13px;letter-spacing:1.2px;color:#8A6200;">⚠ ΔΙΟΡΘΩΜΕΝΗ ΕΚΔΟΣΗ</strong><br>
            Το μήνυμα αυτό <strong>αντικαθιστά</strong> τη μηνιαία εικόνα ${monthLabel} που σας στείλαμε στις ${resend.prevSentLabel}. Ισχύει το <strong>παρόν</strong> — παρακαλούμε αγνοήστε το προηγούμενο συνημμένο.
          </td>
        </tr>
      </table>` : ''}
      <p style="margin:0 0 20px 0;">σας αποστέλλουμε τη ${resend ? 'διορθωμένη ' : ''}μηνιαία εικόνα εσόδων και εξόδων του σωματείου για τον μήνα <strong>${monthLabel}</strong>. Επισυνάπτεται αναλυτικό αρχείο με ${count} παραστατικά (${incomeCount} εσόδων, ${expenseCount} εξόδων).</p>
    </td>
  </tr>

  ${resend ? `
  <!-- Τι άλλαξε από την προηγούμενη αποστολή -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#FEF6E7;border-radius:16px;border:1px solid #EFD6A0;">
        <tr>
          <td style="padding:20px 24px 16px 24px;">
            <p style="margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;letter-spacing:1.2px;color:#8A6200;font-weight:bold;">ΤΙ ΑΛΛΑΞΕ ΑΠΟ ΤΗΝ ΠΡΟΗΓΟΥΜΕΝΗ ΑΠΟΣΤΟΛΗ</p>
            ${resend.added.length > 0 ? `
            <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#5A5A5A;">Προστέθηκαν οι παρακάτω εγγραφές. Τα σύνολα του συνημμένου τις περιλαμβάνουν ήδη.</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${resend.added.map(a => `
              <tr>
                <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#2D2D2D;border-top:1px solid #EFD6A0;">
                  <strong>${a.block === 'income' ? 'Έσοδο' : 'Έξοδο'}</strong> · ${a.aa || '—'}<br>
                  ${a.title}${a.detail ? `<br><span style="color:#5A5A5A;">${a.detail}</span>` : ''}
                </td>
                <td align="right" valign="top" style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#2D2D2D;font-weight:bold;border-top:1px solid #EFD6A0;white-space:nowrap;">${a.amount} €</td>
              </tr>`).join('')}
            </table>` : `
            <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#5A5A5A;">Δεν προστέθηκαν νέες εγγραφές: η διόρθωση έγινε πάνω σε στοιχεία που ήδη περιλαμβάνονταν (ποσό, επωνυμία, κατηγορία ή ημερομηνία). Παρακαλούμε χρησιμοποιήστε το <strong>νέο</strong> συνημμένο.</p>`}
          </td>
        </tr>
      </table>
    </td>
  </tr>` : ''}

  <!-- Totals box -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#F5F0EB;border-radius:16px;">
        <tr>
          <td style="padding:20px 24px 8px 24px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${totalsRows}
              <tr><td colspan="2" style="padding:10px 0 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E0D8D0;">&nbsp;</td></tr></table></td></tr>
              <tr>
                <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">Σύνολο εσόδων</td>
                <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">${total} €</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr><td height="16" style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <!-- Έξοδα -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#F5F0EB;border-radius:16px;">
        <tr>
          <td style="padding:20px 24px 8px 24px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${expenseRows || `
              <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;">Καμία δαπάνη τον μήνα αυτό.</td></tr>`}
              <tr><td colspan="2" style="padding:10px 0 0 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E0D8D0;">&nbsp;</td></tr></table></td></tr>
              <tr>
                <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">Σύνολο εξόδων</td>
                <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:26px;color:#2D2D2D;font-weight:bold;">${expenseTotal} €</td>
              </tr>
              <tr>
                <td style="padding-top:6px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;">Ισοζύγιο μήνα</td>
                <td align="right" style="padding-top:6px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;">${balance} €</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr><td height="16" style="height:16px;line-height:16px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  ${lateItems.length > 0 ? `
  <!-- Γ. Εκ των υστέρων -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#FFF4EF;border-radius:16px;border:1px solid #F3C9B8;">
        <tr>
          <td style="padding:20px 24px 16px 24px;">
            <p style="margin:0 0 4px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;letter-spacing:1.2px;color:#C9552F;font-weight:bold;">Γ. ΕΚ ΤΩΝ ΥΣΤΕΡΩΝ — ΓΙΑ ΜΗΝΕΣ ΠΟΥ ΕΧΕΤΕ ΗΔΗ ΛΑΒΕΙ</p>
            <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#5A5A5A;">Καταχωρούνται στον μήνα έκδοσής τους (τελευταία γραμμή του μήνα) — σας τα στέλνουμε τώρα γιατί προέκυψαν μετά την αποστολή εκείνου του μήνα.</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${lateItems.map(l => `
              <tr>
                <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#2D2D2D;border-top:1px solid #F3C9B8;">
                  <strong>${l.monthLabel}</strong> · ${l.aa || '—'} · ${l.kind === 'addition' ? 'νέα καταχώρηση' : 'εξόφληση'}<br>
                  ${l.supplierName || ''}${l.docNumber ? ` · ${l.docNumber}` : ''}${l.issueDate ? ` · έκδοση ${l.issueDate}` : ''}<br>
                  <span style="color:#5A5A5A;">${l.paymentLabel}${l.paymentDate ? ` · ${l.paymentDate}` : ''}</span>${l.fileUrl ? ` · <a href="${l.fileUrl}" style="color:#C9552F;">αρχείο</a>` : ''}
                </td>
                <td align="right" valign="top" style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#2D2D2D;font-weight:bold;border-top:1px solid #F3C9B8;white-space:nowrap;">${l.amount} €</td>
              </tr>`).join('')}
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>` : ''}

  <tr>
    <td class="px" style="padding:16px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;mso-line-height-rule:exactly;">
      ${expenseFolderUrl || incomeFolderUrl
        ? `<p style="margin:0 0 12px 0;">Τα παραστατικά του μήνα στο Drive:${expenseFolderUrl ? ` <a href="${expenseFolderUrl}" style="color:#C9552F;">φάκελος Εξόδων</a>` : ''}${expenseFolderUrl && incomeFolderUrl ? ' ·' : ''}${incomeFolderUrl ? ` <a href="${incomeFolderUrl}" style="color:#C9552F;">φάκελος Εσόδων</a>` : ''}. Το πλήρες αρχείο ΕΣΟΔΑ-ΕΞΟΔΑ βρίσκεται, ως συνήθως, στο κοινόχρηστο Excel.</p>`
        : `<p style="margin:0 0 12px 0;">Το πλήρες αρχείο ΕΣΟΔΑ-ΕΞΟΔΑ και όλα τα παραστατικά βρίσκονται, ως συνήθως, στο κοινόχρηστο Excel και στους φακέλους Drive στους οποίους έχετε πρόσβαση.</p>`}
      <p style="margin:0;">Για οποιαδήποτε διευκρίνιση, απαντήστε σε αυτό το email.</p>
      ${viaFallback ? '<p style="margin:12px 0 0 0;color:#a05a2c;">⚠ Δοκιμαστική αποστολή: δεν έχει οριστεί email λογιστηρίου — το μήνυμα ήρθε στο finance@ για έλεγχο/προώθηση.</p>' : ''}
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:24px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0;">Με εκτίμηση,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Διαχείριση - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:hello@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">hello@cultureforchange.net</a></td></tr>
      </table>
    </td>
  </tr>

  <!-- Footer -->
  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:32px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Σωματείο Κοινωνικής και Πολιτισμικής Καινοτομίας — Culture for Change<br>Λεωφόρος Αλεξάνδρας 48, 11473 Αθήνα · ΑΦΜ 996788256<br>Λαμβάνετε αυτό το email ως συνεργαζόμενο λογιστικό γραφείο του σωματείου.</td></tr>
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
  return {
    subject: resend
      ? `Μηνιαία εικόνα εσόδων-εξόδων ${monthLabel} — ΔΙΟΡΘΩΜΕΝΗ ΕΚΔΟΣΗ — Culture for Change`
      : `Μηνιαία εικόνα εσόδων-εξόδων ${monthLabel} — Culture for Change`,
    html,
  }
}

/**
 * Υπενθύμιση ταμείου — φεύγει την 1η κάθε μήνα στον/στην τρέχοντα Financer.
 * Σκοπός: να μη βασίζεται η ενημέρωση του ταμείου στη μνήμη κανενός.
 */
export function treasuryReminderEmailHtml(
  firstName: string,
  monthLabel: string,
  last: { amount: string; date: string } | null,
  ocUrl: string,
): { subject: string; html: string } {
  const lastBlock = last
    ? `<p style="margin:0 0 20px 0;">Η τελευταία καταχωρημένη μέτρηση είναι <strong>${last.amount} €</strong> στις ${last.date}.</p>`
    : `<p style="margin:0 0 20px 0;">Δεν έχει καταχωρηθεί ακόμη καμία μέτρηση.</p>`
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Ενημέρωση ταμείου — Culture for Change</title>
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Ώρα να ενημερωθεί το ταμείο για τον ${monthLabel}.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;">ΕΝΗΜΕΡΩΣΗ ΤΑΜΕΙΟΥ</td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">${firstName ? greetingName(firstName) + ',' : 'Καλημέρα,'}</p>
      <p style="margin:0 0 20px 0;">αρχή μήνα — ώρα να καταχωρηθεί το υπόλοιπο του ταμείου για τον <strong>${monthLabel}</strong>.</p>
      ${lastBlock}
      <p style="margin:0 0 8px 0;">Άνοιξε το πλακίδιο «Ταμείο» στην Επισκόπηση του OC και γράψε το υπόλοιπο της τράπεζας όπως το βλέπεις σήμερα.</p>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:16px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background-color:#FF8B6A;border-radius:999px;">
          <a href="${ocUrl}" style="display:inline-block;padding:14px 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;color:#FFFFFF;text-decoration:none;font-weight:bold;">Ενημέρωση ταμείου</a>
        </td>
      </tr></table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 40px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;">
      <p style="margin:0;">Αυτόματη υπενθύμιση, την 1η κάθε μήνα.</p>
    </td>
  </tr>

  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:32px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;">Σωματείο Κοινωνικής και Πολιτισμικής Καινοτομίας — Culture for Change</td></tr>${confidentialityBubbleRow('dark')}
      </table>
    </td>
  </tr>

</table>

</td></tr>
</table>
</body>
</html>
`
  return { subject: `Ενημέρωση ταμείου — ${monthLabel}`, html }
}

/**
 * «Ο μήνας είναι έτοιμος» — προς τη Διαχείριση (hello@), μόλις ο/η Ταμίας
 * πατήσει «Έτοιμο προς αποστολή». Η δεύτερη υπογραφή του κλεισίματος
 * πρέπει να ΚΑΛΕΙΤΑΙ, όχι να το ανακαλύπτει τυχαία ανοίγοντας το OC.
 */
export function monthReadyEmailHtml(
  adminFirstName: string | null,
  monthLabel: string,
  financerName: string | null,
  ocUrl: string,
  summary: { incomeTotal: string; incomeCount: number; expenseTotal: string; expenseCount: number; balance: string; lateCount: number },
): { subject: string; html: string } {
  const who = financerName ? `${financerName} (Ταμίας)` : 'Ο/η Ταμίας'
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Ο ${monthLabel} είναι έτοιμος — Culture for Change</title>
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Ο ${monthLabel} εγκρίθηκε από το Ταμείο — περιμένει την Αποστολή στο λογιστήριο.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE — OPERATIONAL CENTER</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;">Ο ${monthLabel.toUpperCase()} ΕΙΝΑΙ ΕΤΟΙΜΟΣ</td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">${adminFirstName ? greetingName(adminFirstName) + ',' : 'Καλημέρα,'}</p>
      <p style="margin:0 0 20px 0;">${who} έλεγξε τη μηνιαία εικόνα του <strong>${monthLabel}</strong> και πάτησε «Έτοιμο προς αποστολή». Η δεύτερη υπογραφή είναι δική σου: μπες στο OC → Οικονομικά → Μηνιαία εικόνα και πάτησε <strong>«Αποστολή στο λογιστήριο»</strong>.</p>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:0 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:18px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">
          <strong>Έσοδα</strong> ${summary.incomeTotal} € (${summary.incomeCount} γραμμές)<br>
          <strong>Έξοδα</strong> ${summary.expenseTotal} € (${summary.expenseCount} γραμμές)<br>
          <strong>Ισοζύγιο</strong> ${summary.balance} €${summary.lateCount > 0 ? `<br><span style="color:#C9552F;">+ ${summary.lateCount} εκ των υστέρων για μήνες που έχουν ήδη σταλεί (τμήμα Γ)</span>` : ''}
        </td></tr>
      </table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:16px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background-color:#FF8B6A;border-radius:999px;">
          <a href="${ocUrl}" style="display:inline-block;padding:14px 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;color:#FFFFFF;text-decoration:none;font-weight:bold;">Άνοιγμα Οικονομικών στο OC</a>
        </td>
      </tr></table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 40px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;">
      <p style="margin:0;">Αυτόματη ειδοποίηση του OC. Το αρχείο φεύγει προς το λογιστήριο μόνο όταν το πατήσεις εσύ — μία φορά ανά μήνα.</p>
    </td>
  </tr>

  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:32px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;">Σωματείο Κοινωνικής και Πολιτισμικής Καινοτομίας — Culture for Change</td></tr>${confidentialityBubbleRow('dark')}
      </table>
    </td>
  </tr>

</table>

</td></tr>
</table>
</body>
</html>
`
  return { subject: `Ο ${monthLabel} είναι έτοιμος για αποστολή στο λογιστήριο`, html }
}

/* ── Υπενθυμίσεις συμβάσεων: μηνιαία σύνοψη + άμεση ειδοποίηση ──────────── */

export interface DigestLine {
  name: string
  project: string | null
  amount: string | null
  date: string | null
  days: number | null
  note?: string
}
export interface DigestBlock {
  title: string
  hint: string
  lines: DigestLine[]
  /** Κόκκινο πλαίσιο για ό,τι ζητά ενέργεια σήμερα */
  urgent?: boolean
}

/** «σε 7 ημέρες» · «πριν από 3 ημέρες» · «σήμερα» */
function whenLabel(days: number | null): string {
  if (days === null) return ''
  if (days === 0) return 'σήμερα'
  return days > 0 ? `σε ${days} ${days === 1 ? 'ημέρα' : 'ημέρες'}` : `πριν από ${Math.abs(days)} ${Math.abs(days) === 1 ? 'ημέρα' : 'ημέρες'}`
}

function blockHtml(b: DigestBlock): string {
  if (!b.lines.length) return ''
  const bg = b.urgent ? '#FFF1EC' : '#F5F0EB'
  const bar = b.urgent ? '#C9552F' : '#8A8A8A'
  return `
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:${bg};border-radius:16px;">
        <tr><td style="padding:18px 24px;border-left:4px solid ${bar};border-radius:16px;">
          <p style="margin:0 0 2px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:18px;letter-spacing:1.2px;color:${bar};font-weight:bold;">${b.title}</p>
          <p style="margin:0 0 12px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#5A5A5A;">${b.hint}</p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${b.lines.map(l => `
            <tr>
              <td style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#2D2D2D;border-top:1px solid rgba(0,0,0,0.08);">
                <strong>${l.name}</strong>${l.project ? ` · ${l.project}` : ''}<br>
                <span style="color:#5A5A5A;">${[l.date, whenLabel(l.days)].filter(Boolean).join(' — ')}${l.note ? ` · ${l.note}` : ''}</span>
              </td>
              <td align="right" valign="top" style="padding:5px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:21px;color:#2D2D2D;font-weight:bold;white-space:nowrap;border-top:1px solid rgba(0,0,0,0.08);">${l.amount ? l.amount + ' €' : ''}</td>
            </tr>`).join('')}
          </table>
        </td></tr>
      </table>
    </td>
  </tr>`
}

function shell(title: string, heading: string, preheader: string, body: string, ocUrl: string, buttonLabel: string, footerNote: string, signerName?: string): string {
  return `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${title}</title>
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">${preheader}</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE — ΣΥΜΒΑΣΕΙΣ</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;">${heading}</td></tr>
      </table>
    </td>
  </tr>
${body}
  <tr>
    <td class="px" style="padding:20px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="background-color:#FF8B6A;border-radius:999px;">
          <a href="${ocUrl}" style="display:inline-block;padding:14px 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;color:#FFFFFF;text-decoration:none;font-weight:bold;">${buttonLabel}</a>
        </td>
      </tr></table>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:24px 48px 40px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#5A5A5A;">
      <p style="margin:0;">${footerNote}</p>
      ${signerName ? `<p style="margin:12px 0 0 0;">${signerName}</p>` : ''}
    </td>
  </tr>

  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:32px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;">Σωματείο Κοινωνικής και Πολιτισμικής Καινοτομίας — Culture for Change</td></tr>${confidentialityBubbleRow('dark')}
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

/** Μηνιαία σύνοψη συμβάσεων — 15η του μήνα, πρωί, προς finance@, hello@, coordination@ */
export function contractsDigestEmailHtml(
  dateLabel: string,
  blocks: DigestBlock[],
  totals: { contracts: number; needsAttention: number },
  ocUrl: string,
): { subject: string; html: string } {
  const filled = blocks.filter(b => b.lines.length)
  const intro = filled.length === 0
    ? `<p style="margin:0 0 20px 0;">Καμία εκκρεμότητα αυτόν τον μήνα — και οι <strong>${totals.contracts}</strong> ενεργές συμβάσεις είναι σε τάξη.</p>`
    : `<p style="margin:0 0 20px 0;"><strong>${totals.needsAttention}</strong> ${totals.needsAttention === 1 ? 'σημείο θέλει' : 'σημεία θέλουν'} προσοχή, από <strong>${totals.contracts}</strong> ενεργές συμβάσεις.</p>`
  const body = `
  <tr>
    <td class="px" style="padding:36px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      ${intro}
    </td>
  </tr>
${filled.map(blockHtml).join('')}`
  return {
    subject: `Συμβάσεις — μηνιαία σύνοψη ${dateLabel}`,
    html: shell('Συμβάσεις — μηνιαία σύνοψη', 'ΜΗΝΙΑΙΑ ΣΥΝΟΨΗ',
      `${totals.needsAttention} σημεία θέλουν προσοχή στις συμβάσεις.`,
      body, ocUrl, 'Άνοιγμα μητρώου συμβάσεων',
      `Αυτόματη σύνοψη στις ${DIGEST_DAY_OF_MONTH} κάθε μήνα. Ό,τι δεν χρειάζεται πια υπενθύμιση, σημείωσέ το «Χωρίς υπενθυμίσεις» στη σύμβαση.`),
  }
}

/** Άμεση ειδοποίηση — μόνο δύο περιπτώσεις, μία φορά ανά αφορμή */
export function contractUrgentEmailHtml(
  kind: 'expiry' | 'ready-to-pay',
  line: DigestLine,
  ocUrl: string,
): { subject: string; html: string } {
  const expiring = kind === 'expiry'
  const heading = expiring ? 'ΣΥΜΒΑΣΗ ΠΟΥ ΛΗΓΕΙ' : 'ΠΛΗΡΩΜΗ ΠΟΥ ΕΚΚΡΕΜΕΙ'
  const sentence = expiring
    ? `Η σύμβαση με τον/την <strong>${line.name}</strong>${line.project ? ` (${line.project})` : ''} λήγει <strong>${whenLabel(line.days)}</strong>${line.date ? `, στις ${line.date}` : ''}. Αν πρόκειται να ανανεωθεί, η απόφαση χρειάζεται χρόνο.`
    : `Η πληρωμή προς <strong>${line.name}</strong>${line.project ? ` (${line.project})` : ''}${line.amount ? `, ${line.amount} €,` : ''} είναι σημειωμένη ως <strong>«Έτοιμο για eBanking»</strong> και δεν έχει σταλεί ακόμη.`
  const body = `
  <tr>
    <td class="px" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 16px 0;">${sentence}</p>
    </td>
  </tr>
${blockHtml({ title: expiring ? 'Η ΣΥΜΒΑΣΗ' : 'Η ΠΛΗΡΩΜΗ', hint: expiring ? 'Λήξη σύμβασης' : 'Εγκεκριμένη, σε αναμονή αποστολής', lines: [line], urgent: true })}`
  return {
    subject: expiring
      ? `Λήγει η σύμβαση: ${line.name}${line.date ? ` (${line.date})` : ''}`
      : `Εκκρεμεί αποστολή πληρωμής: ${line.name}`,
    html: shell(heading, heading,
      expiring ? 'Μια σύμβαση λήγει μέσα στην εβδομάδα.' : 'Μια εγκεκριμένη πληρωμή δεν έχει σταλεί.',
      body, ocUrl, 'Άνοιγμα μητρώου συμβάσεων',
      'Στέλνεται μία φορά για κάθε αφορμή — δεν θα επαναληφθεί αύριο.'),
  }
}

/**
 * Departure email — στέλνεται όταν διαγράφεται μέλος (OC ή Sheet).
 * Design shell, υπογραφή Community. ⟨TODO⟩: πραγματικό URL ερωτηματολογίου.
 */
export function farewellUrl(token: string): string {
  return `${SITE_URL}/farewell/${encodeURIComponent(token)}`
}

export function departureEmailHtml(firstName: string, signerName = 'Culture for Change — Community', questionnaireUrl = EXIT_QUESTIONNAIRE_URL): { subject: string; html: string } {
  const year = new Date().getFullYear()
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Σε αποχαιρετούμε — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Σε αποχαιρετούμε — και σε ευχαριστούμε για όσα μοιράστηκες με το δίκτυο.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΣΕ ΑΠΟΧΑΙΡΕΤΟΥΜΕ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${greetingName(firstName)},</p>
      <p style="margin:0 0 20px 0;">Λυπούμαστε που σε βλέπουμε να φεύγεις από το Culture For Change. Σε ευχαριστούμε
      θερμά για όσα μοιράστηκες μαζί μας όλο αυτό το διάστημα — η παρουσία σου έκανε το δίκτυο πλουσιότερο.</p>
      <p style="margin:0 0 20px 0;">Αν κάποια στιγμή θελήσεις να επιστρέψεις, οι εγγραφές είναι πάντα ανοιχτές —
      θα χρειαστεί απλώς νέα αίτηση και καταβολή της συνδρομής από την αρχή.</p>
      <p style="margin:0 0 20px 0;">Θα μας βοηθούσε πολύ αν αφιέρωνες 2-3 λεπτά σε ένα σύντομο ερωτηματολόγιο
      για τους λόγους της αποχώρησής σου και την εμπειρία σου στο δίκτυο — μας βοηθά να γινόμαστε καλύτεροι:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${questionnaireUrl}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Ερωτηματολόγιο αποχώρησης</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε για όλα και σου ευχόμαστε ό,τι καλύτερο! 💛</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Secretary General<br>Community - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:community@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">community@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή ολοκληρώθηκε η διαγραφή σου από το μητρώο μελών.</td></tr>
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
  return { subject: 'Σε αποχαιρετούμε — Culture for Change', html }
}

/** Εσωτερική ειδοποίηση finance@: δήλωση πληρωμής (design shell, χωρίς υπογραφή) */
export function paymentClaimNoticeHtml(name: string, email: string, applicationId: string, receiptUrl?: string | null): { subject: string; html: string } {
  const receiptBlock = receiptUrl
    ? `<p style="margin:0 0 20px 0;">📎 <a href="${receiptUrl}" style="color:#C9552F;font-weight:bold;text-decoration:underline;">Αποδεικτικό κατάθεσης</a> (ανέβηκε από το μέλος)</p>`
    : '<p style="margin:0 0 20px 0;color:#888;">Δεν επισυνάφθηκε αποδεικτικό κατάθεσης.</p>'
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Δήλωση πληρωμής — Culture for Change OC</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Νέα δήλωση πληρωμής συνδρομής — προς επιβεβαίωση.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΔΗΛΩΣΗ ΠΛΗΡΩΜΗΣ ΣΥΝΔΡΟΜΗΣ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 40px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;"><strong>${name}</strong> (${email}) δήλωσε ότι ολοκλήρωσε την καταβολή
      της συνδρομής εγγραφής.</p>
      ${receiptBlock}
      <p style="margin:0 0 20px 0;">Έλεγξε τον τραπεζικό λογαριασμό και, μόλις επιβεβαιωθεί η κατάθεση,
      καταχώρησε την πληρωμή από το OC:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="https://www.cultureforchange.net/oc" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Άνοιγμα OC → Εγκρίθηκαν — αναμονή πληρωμής</a>
          </td>
        </tr>
      </table>
      <p style="margin:20px 0 0 0;font-size:13px;color:#888;">Application: ${applicationId}</p>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Εσωτερική ειδοποίηση του Operational Center προς τον/την ταμία.</td></tr>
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
  return { subject: `Δήλωση πληρωμής: ${name}`, html }
}

/** Μηνιαία υπενθύμιση προς τον/την Financer (τελευταία μέρα του μήνα):
 *  αύριο κλείνει ο μήνας — προετοιμασία των παραστατικών με την ενιαία
 *  ονοματολογία και τα τρία βήματα του κύκλου στο OC. Ίδιο πρότυπο με τα
 *  υπόλοιπα email του OC. */
export function financeMonthlyReminderEmailHtml(monthLabel: string, adminName?: string | null, signerName = 'Culture for Change — Finance'): { subject: string; html: string } {
  const step = (n: string, title: string, body: string) => `
        <tr>
          <td style="padding:0 0 18px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
              <tr>
                <td width="56" valign="top" style="padding:18px 0 18px 20px;font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:30px;font-weight:bold;color:#FF8B6A;mso-line-height-rule:exactly;">${n}</td>
                <td valign="top" style="padding:18px 20px 18px 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#2D2D2D;mso-line-height-rule:exactly;">
                  <strong style="display:block;font-size:16px;margin-bottom:4px;">${title}</strong>
                  ${body}
                </td>
              </tr>
            </table>
          </td>
        </tr>`
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Μηνιαίος οικονομικός απολογισμός — Culture for Change</title>
<!--[if mso]>
<style>body,table,td,a{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .btn a{display:block !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Αύριο κλείνει ο ${monthLabel} — τα βήματα του μηνιαίου κύκλου στο OC.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE · OPERATIONAL CENTER</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΑΥΡΙΟ ΚΛΕΙΝΕΙ Ο ΜΗΝΑΣ</td>
        </tr>
        <tr><td height="8" style="height:8px;line-height:8px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#2D2D2D;mso-line-height-rule:exactly;">Μηνιαίος οικονομικός απολογισμός · ${monthLabel}</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Intro -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Γεια σου!</p>
      <p style="margin:0 0 20px 0;">Αύριο είναι η 1η του μήνα — ώρα για τον μηνιαίο οικονομικό κύκλο του <strong>${monthLabel}</strong>. Πέντε βήματα, με τη σειρά:</p>
    </td>
  </tr>

  <!-- Steps -->
  <tr>
    <td class="px" style="padding:8px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        ${FINANCE_MONTHLY_STEPS.map(st => step(st.n, st.title, (st.tip
          ? `<div style="margin:0 0 10px 0;padding:10px 12px;background:#FFFFFF;border-left:3px solid #FF8B6A;border-radius:8px;font-size:14px;line-height:21px;color:#5A5A5A;"><strong style="color:#2D2D2D;">💡 Προσωπική σημείωση:</strong> ${st.tip}</div>`
          : '') + renderGuideHtml(st.html, {
          imageUrl: file => `https://www.cultureforchange.net/email/${file}`,
          imgAttrs: 'width="100%" style="display:block;width:100%;max-width:100%;height:auto;border-radius:12px;border:1px solid #E5E7EB;margin:10px 0 4px 0;"',
          codeAttrs: 'style="font-family:Menlo,Consolas,monospace;font-size:13px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:6px;padding:2px 6px;white-space:nowrap;"',
          adminPhrase: adminPhrase(adminName),
        }) + (st.copy
          /* Στο email δεν υπάρχει κουμπί αντιγραφής — μπαίνει το ίδιο το
             κείμενο, ώστε να επιλεγεί με το χέρι. */
          ? `<div style="margin:10px 0 0 0;padding:10px 12px;background:#FFFFFF;border:1px solid #E5E7EB;border-radius:8px;font-family:Menlo,Consolas,monospace;font-size:12px;line-height:18px;color:#2D2D2D;white-space:pre-wrap;">${st.copy.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>`
          : ''))).join('')}
      </table>
    </td>
  </tr>

  <!-- CTA -->
  <tr>
    <td class="px" align="center" style="padding:16px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" class="btn">
        <tr>
          <td align="center" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="https://cultureforchange.net/oc" style="display:inline-block;padding:14px 32px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#FFFFFF;text-decoration:none;">Άνοιξε το Operational Center</a>
          </td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0;">Καλή δουλειά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${signerName}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Αυτόματη υπενθύμιση · στέλνεται την τελευταία μέρα κάθε μήνα</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></td></tr>
      </table>
    </td>
  </tr>

${confidentialityBubbleBand('light')}
</table>
</td></tr>
</table>
</body>
</html>`
  return { subject: `Υπενθύμιση: αύριο ο μηνιαίος οικονομικός απολογισμός (${monthLabel})`, html }
}

/** Διαφυγή HTML για τιμές που έρχονται από τη φόρμα (ονόματα, σχόλια) */
function escapeHtml(v: string): string {
  return String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
}

/**
 * Νέο εξοδολόγιο → Οικονομικά.
 *
 * Πάει στο finance@ με κοινοποίηση στη Διαχείριση (hello@) και στο ίδιο το
 * μέλος, ώστε να έχει γραπτή απόδειξη ότι υποβλήθηκε. Το reply-to είναι το
 * μέλος: ο/η Financer απαντά κατευθείαν αν λείπει κάτι.
 *
 * Περιέχει ό,τι χρειάζεται για να γίνει η κατάθεση ΧΩΡΙΣ να ανοίξει κανείς
 * το OC: ποσό, δικαιούχος, IBAN. Το PDF πάει συνημμένο.
 *
 * Το «light only» εδώ είναι η διόρθωση που έγινε και στα email της
 * Βιβλιοθήκης: χωρίς αυτό, το Apple Mail γυρίζει το λευκό χαρτί σε μαύρο
 * και αφήνει το κείμενο σκούρο. Τα υπόλοιπα πρότυπα αυτού του αρχείου
 * περιμένουν ακόμη το ίδιο πέρασμα.
 */
/**
 * Υποβλήθηκε εξοδολόγιο.
 *
 * ΠΡΟΣΟΧΗ στο ποιος το διαβάζει: φεύγει προς finance@ αλλά με κοινοποίηση στο
 * hello@ ΚΑΙ στο ίδιο το μέλος. Ό,τι γράφεται εδώ το διαβάζει και το μέλος,
 * που δεν σημειώνει πληρωμές και δεν μπορεί καν να μπει στα Οικονομικά — γι'
 * αυτό δεν μπαίνει καμία οδηγία προς τον/την Ταμία. Η υπενθύμιση «σημείωσε
 * την κατάθεση» ζει στο ξεχωριστό email υπενθύμισης, που πάει μόνο σε εκείνον.
 */
export function expenseClaimSubmittedEmailHtml(opts: {
  claimNumber: string
  memberName: string
  eventLabel: string
  eventDates: string
  route: string
  payable: string
  total: string
  advance: string | null
  accountHolder: string
  bankName: string | null
  iban: string
  lines: Array<{ date: string; type: string; amount: string }>
  ocUrl: string
}): { subject: string; html: string } {
  const rows = opts.lines.map(l => `
    <tr>
      <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#5A5A5A;">${escapeHtml(l.date)}</td>
      <td style="padding:6px 8px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#2D2D2D;">${escapeHtml(l.type)}</td>
      <td align="right" style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#2D2D2D;">${escapeHtml(l.amount)}</td>
    </tr>`).join('')

  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Νέο εξοδολόγιο — ${escapeHtml(opts.claimNumber)}</title>
<style>
  :root{color-scheme:light only;supported-color-schemes:light only;}
  @media only screen and (max-width:620px){ .px{padding-left:24px !important;padding-right:24px !important;} }
  @media (prefers-color-scheme: dark){
    .paper{background-color:#FFFFFF !important;}
    .ground{background-color:#F5F0EB !important;}
    .ink, .ink *{color:#2D2D2D !important;}
    .ink-soft, .ink-soft *{color:#5A5A5A !important;}
  }
</style>
</head>
<body class="ground" style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;max-height:0;overflow:hidden;">${escapeHtml(opts.memberName)} — πληρωτέο ${escapeHtml(opts.payable)}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ground" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="paper" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE</div>
      <div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:34px;color:#2D2D2D;font-weight:bold;">ΝΕΟ ΕΞΟΔΟΛΟΓΙΟ</div>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Το μέλος <strong>${escapeHtml(opts.memberName)}</strong> υπέβαλε εξοδολόγιο
      (<span style="color:#C9552F;font-weight:bold;">${escapeHtml(opts.claimNumber)}</span>) για ${escapeHtml(opts.eventLabel)}, ${escapeHtml(opts.eventDates)}.</p>
      ${opts.route ? `<p style="margin:0 0 20px 0;" class="ink-soft">Διαδρομή: ${escapeHtml(opts.route)}</p>` : ''}
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:22px 24px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${rows}</table>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:12px;border-top:1px solid #E0D8D0;">
            ${opts.advance ? `<tr>
              <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#5A5A5A;">Σύνολο ${escapeHtml(opts.total)} · προκαταβολή −${escapeHtml(opts.advance)}</td>
            </tr>` : ''}
            <tr>
              <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:18px;color:#2D2D2D;font-weight:bold;">Πληρωτέο</td>
              <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:18px;color:#2D2D2D;font-weight:bold;">${escapeHtml(opts.payable)}</td>
            </tr>
          </table>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td style="padding:22px 24px;">
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;">ΓΙΑ ΤΗΝ ΚΑΤΑΘΕΣΗ</div>
          <div style="height:10px;font-size:0;">&nbsp;</div>
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">${escapeHtml(opts.accountHolder)}${opts.bankName ? ` · ${escapeHtml(opts.bankName)}` : ''}</div>
          <div style="font-family:'Courier New',Courier,monospace;font-size:16px;line-height:26px;color:#2D2D2D;font-weight:bold;word-break:break-all;">${escapeHtml(opts.iban)}</div>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:24px 48px 32px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">
      <p style="margin:0 0 18px 0;" class="ink-soft">Το εξοδολόγιο είναι συνημμένο σε PDF.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
          <a href="${opts.ocUrl}" style="display:block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;">Άνοιγμα στα Οικονομικά&nbsp;→</a>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:24px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;">
      Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Αυτόματη ειδοποίηση από το Operational Center.<div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>${confidentialityBubble('dark')}
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`
  return { subject: `Νέο εξοδολόγιο ${opts.claimNumber} — ${opts.memberName}, ${opts.payable}`, html }
}

/**
 * Απόδειξη παραλαβής εξοδολογίου — ΠΡΟΣ ΤΟ ΜΕΛΟΣ.
 *
 * Ξεχωριστό γράμμα, χωρίς κοινοποιήσεις. Παλιά το μέλος έμπαινε απλώς σε cc
 * στο εσωτερικό γράμμα προς το finance@ και διάβαζε πράγματα γραμμένα για τον
 * Ταμία — οδηγία να σημειώσει την κατάθεση και κουμπί προς τα Οικονομικά, μια
 * σελίδα που το μέλος δεν μπορεί καν να ανοίξει.
 *
 * Εδώ μπαίνει ΜΟΝΟ ό,τι υπέβαλε το ίδιο: τι δήλωσε, πόσο, και σε ποιον
 * λογαριασμό — ώστε να πιάσει λάθος στο IBAN όσο προλαβαίνει. Κανένα κουμπί,
 * καμία εσωτερική οδηγία.
 */
export function expenseClaimReceivedEmailHtml(opts: {
  claimNumber: string
  memberName: string
  eventLabel: string
  eventDates: string
  route: string
  payable: string
  total: string
  advance: string | null
  accountHolder: string
  bankName: string | null
  iban: string
  lines: Array<{ date: string; type: string; amount: string }>
}): { subject: string; html: string } {
  const rows = opts.lines.map(l => `
    <tr>
      <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#5A5A5A;">${escapeHtml(l.date)}</td>
      <td style="padding:6px 8px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#2D2D2D;">${escapeHtml(l.type)}</td>
      <td align="right" style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#2D2D2D;">${escapeHtml(l.amount)}</td>
    </tr>`).join('')

  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Λάβαμε το εξοδολόγιό σου — ${escapeHtml(opts.claimNumber)}</title>
<style>
  :root{color-scheme:light only;supported-color-schemes:light only;}
  @media only screen and (max-width:620px){ .px{padding-left:24px !important;padding-right:24px !important;} }
  @media (prefers-color-scheme: dark){
    .paper{background-color:#FFFFFF !important;}
    .ground{background-color:#F5F0EB !important;}
    .ink, .ink *{color:#2D2D2D !important;}
    .ink-soft, .ink-soft *{color:#5A5A5A !important;}
  }
</style>
</head>
<body class="ground" style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;max-height:0;overflow:hidden;">${escapeHtml(opts.claimNumber)} — πληρωτέο ${escapeHtml(opts.payable)}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ground" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="paper" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE</div>
      <div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:34px;color:#2D2D2D;font-weight:bold;">ΛΑΒΑΜΕ ΤΟ ΕΞΟΔΟΛΟΓΙΟ ΣΟΥ</div>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">${escapeHtml(opts.memberName)}, καταχωρήθηκε το εξοδολόγιο
      <span style="color:#C9552F;font-weight:bold;">${escapeHtml(opts.claimNumber)}</span>
      για ${escapeHtml(opts.eventLabel)}, ${escapeHtml(opts.eventDates)}.</p>
      ${opts.route ? `<p style="margin:0 0 20px 0;" class="ink-soft">Διαδρομή: ${escapeHtml(opts.route)}</p>` : ''}
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:22px 24px;">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${rows}</table>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:12px;border-top:1px solid #E0D8D0;">
            ${opts.advance ? `<tr>
              <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#5A5A5A;">Σύνολο ${escapeHtml(opts.total)} · προκαταβολή −${escapeHtml(opts.advance)}</td>
            </tr>` : ''}
            <tr>
              <td style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:18px;color:#2D2D2D;font-weight:bold;">Πληρωτέο</td>
              <td align="right" style="padding-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:18px;color:#2D2D2D;font-weight:bold;">${escapeHtml(opts.payable)}</td>
            </tr>
          </table>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid #E5E7EB;border-radius:16px;">
        <tr><td style="padding:22px 24px;">
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;">ΘΑ ΚΑΤΑΤΕΘΕΙ ΣΤΟΝ ΛΟΓΑΡΙΑΣΜΟ</div>
          <div style="height:10px;font-size:0;">&nbsp;</div>
          <div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">${escapeHtml(opts.accountHolder)}${opts.bankName ? ` · ${escapeHtml(opts.bankName)}` : ''}</div>
          <div style="font-family:'Courier New',Courier,monospace;font-size:16px;line-height:26px;color:#2D2D2D;font-weight:bold;word-break:break-all;">${escapeHtml(opts.iban)}</div>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:24px 48px 32px 48px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">
      <p style="margin:0;" class="ink-soft">Το εξοδολόγιο είναι συνημμένο σε PDF. Θα ειδοποιηθείς μόλις γίνει η κατάθεση.
      Αν κάτι από τα παραπάνω δεν είναι σωστό, απάντησε σε αυτό το μήνυμα.</p>
    </td>
  </tr>
  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:24px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;">
      Δίκτυο Culture for Change — Αθήνα, Ελλάδα<div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>${confidentialityBubble('dark')}
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`
  return { subject: `Λάβαμε το εξοδολόγιό σου — ${opts.claimNumber}`, html }
}

/**
 * Υπενθύμιση: εξοδολόγιο που περιμένει πληρωμή.
 *
 * Φεύγει κάθε 5 ημέρες στο finance@ με κοινοποίηση στη Διαχείριση, μέχρι να
 * σημειωθεί η πληρωμή στο OC. Ο τόνος είναι ήπιος αλλά σαφής: το μέλος έβαλε
 * δικά του χρήματα και περιμένει.
 */
export function expenseClaimReminderEmailHtml(opts: {
  claimNumber: string
  memberName: string
  payable: string
  waiting: string
  remindersSent: number
  folderUrl: string | null
  ocUrl: string
}): { subject: string; html: string } {
  const nth = opts.remindersSent > 0
    ? `<p style="margin:0 0 20px 0;font-size:14px;color:#5A5A5A;">Είναι η ${opts.remindersSent + 1}η υπενθύμιση για αυτό το εξοδολόγιο.</p>`
    : ''
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Εκκρεμεί πληρωμή εξοδολογίου</title>
<style>
  :root{color-scheme:light only;supported-color-schemes:light only;}
  @media only screen and (max-width:620px){ .px{padding-left:24px !important;padding-right:24px !important;} }
  @media (prefers-color-scheme: dark){
    .paper{background-color:#FFFFFF !important;}
    .ground{background-color:#F5F0EB !important;}
    .ink, .ink *{color:#2D2D2D !important;}
  }
</style>
</head>
<body class="ground" style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;max-height:0;overflow:hidden;">${escapeHtml(opts.memberName)} · ${escapeHtml(opts.payable)} · ${escapeHtml(opts.waiting)}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ground" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="paper" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:32px 48px 28px 48px;">
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE</div>
      <div style="height:18px;line-height:18px;font-size:0;">&nbsp;</div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:26px;line-height:32px;color:#2D2D2D;font-weight:bold;">ΕΚΚΡΕΜΕΙ ΠΛΗΡΩΜΗ</div>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:32px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Το εξοδολόγιο <span style="color:#C9552F;font-weight:bold;">${escapeHtml(opts.claimNumber)}</span>
      του μέλους <strong>${escapeHtml(opts.memberName)}</strong>, ύψους <strong>${escapeHtml(opts.payable)}</strong>,
      περιμένει ${escapeHtml(opts.waiting)}.</p>
      ${nth}
      <p style="margin:0 0 24px 0;">Μόλις γίνει η κατάθεση, σημείωσέ το στα Οικονομικά — τότε σταματούν οι υπενθυμίσεις.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
          <a href="${opts.ocUrl}" style="display:block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;">Άνοιγμα στα Οικονομικά&nbsp;→</a>
        </td></tr>
      </table>
      ${opts.folderUrl ? `<p style="margin:20px 0 0 0;font-size:14px;"><a href="${opts.folderUrl}" style="color:#C9552F;text-decoration:underline;">Τα παραστατικά στο Drive</a></p>` : ''}
    </td>
  </tr>
  <tr><td class="px" style="padding:24px 48px 32px 48px;">&nbsp;</td></tr>
  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:24px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;">
      Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Αυτόματη υπενθύμιση κάθε 5 ημέρες, όσο το εξοδολόγιο μένει απλήρωτο.<div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>${confidentialityBubble('dark')}
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`
  return {
    subject: `Εκκρεμεί πληρωμή ${opts.claimNumber} — ${opts.memberName}, ${opts.payable}`,
    html,
  }
}

/**
 * Η κατάθεση έγινε → ειδοποίηση στο μέλος.
 *
 * Ο ρόλος αυτού του email είναι ένας: να ξέρει το μέλος ΤΙ να περιμένει και
 * ΠΟΤΕ να ανησυχήσει. Συνήθως τα χρήματα φαίνονται αμέσως· Σαββατοκύριακο
 * σημαίνει Δευτέρα ή Τρίτη· πάνω από δύο εργάσιμες σημαίνει «ρώτα».
 *
 * Δεν αυτοματοποιούμε τίποτα περισσότερο: αν κάτι δεν πήγε καλά, μιλούν
 * δύο άνθρωποι μεταξύ τους.
 */
/**
 * Η ΕΚΚΑΘΑΡΙΣΗ ΓΥΡΙΣΕ ΑΝΑΠΟΔΑ — το μέλος οφείλει στο σωματείο.
 *
 * Σπάνιο αλλά υπαρκτό: συμψηφισμός που δεν φαίνεται στο σύστημα, μετρητά
 * που είχαν δοθεί νωρίτερα. Το γράμμα κάνει ΔΥΟ πράγματα και τίποτα άλλο:
 * λέει ΓΙΑΤΙ (με τα λόγια του Ταμία — είναι η μόνη εξήγηση που υπάρχει) και
 * δίνει τον τρόπο να κλείσει, με τον ίδιο υπογεγραμμένο σύνδεσμο και το
 * ΥΠΟΧΡΕΩΤΙΚΟ αποδεικτικό που ήδη χρησιμοποιούν οι συνδρομές.
 *
 * Το αποδεικτικό δεν είναι τυπικότητα: το σκέτο κουμπί «πλήρωσα» πατήθηκε
 * καλόπιστα ενώ η τράπεζα είχε γυρίσει πίσω τα χρήματα.
 */
export function expenseClaimDueEmailHtml(opts: {
  firstName: string
  claimNumber: string
  /** Πόσα οφείλει, μορφοποιημένα με το € */
  due: string
  /** Τι ζητούσε το εξοδολόγιο, μορφοποιημένα */
  claimed: string
  /** Ο λόγος, όπως τον έγραψε ο/η Financer — ΥΠΟΧΡΕΩΤΙΚΟΣ στη διαδρομή */
  reason: string
  iban: string
  link: string
  financerName: string
  financerPhone?: string | null
}): { subject: string; html: string } {
  const phone = opts.financerPhone
    ? ` ή τηλεφωνικά στο <span style="white-space:nowrap;">${escapeHtml(opts.financerPhone)}</span>`
    : ''
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>Εκκρεμεί ποσό από το εξοδολόγιό σου</title>
<style>
  :root{color-scheme:light only;supported-color-schemes:light only;}
  @media only screen and (max-width:620px){ .px{padding-left:24px !important;padding-right:24px !important;} }
  @media (prefers-color-scheme: dark){
    .paper{background-color:#FFFFFF !important;}
    .ground{background-color:#F5F0EB !important;}
    .ink, .ink *{color:#2D2D2D !important;}
    .panel{background-color:#F5F0EB !important;}
  }
</style>
</head>
<body class="ground" style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;max-height:0;overflow:hidden;">${escapeHtml(opts.due)} — δες τον λόγο και τον τρόπο μέσα.</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ground" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="paper" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE</div>
      <div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:34px;color:#2D2D2D;font-weight:bold;">ΕΚΚΡΕΜΕΙ ΕΝΑ ΠΟΣΟ</div>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${escapeHtml(greetingName(opts.firstName))},</p>
      <p style="margin:0 0 20px 0;">Το εξοδολόγιο
      <span style="color:#C9552F;font-weight:bold;">${escapeHtml(opts.claimNumber)}</span> εκκαθαρίστηκε και,
      μετά τον υπολογισμό, <strong>δεν προκύπτει ποσό προς εσένα</strong> — αντίθετα, εκκρεμεί ποσό <strong>προς το σωματείο</strong>.</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="panel" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:22px 24px;font-family:Arial,Helvetica,sans-serif;">
          <div style="font-size:12px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;">ΠΟΣΟ ΠΟΥ ΕΚΚΡΕΜΕΙ</div>
          <div style="font-size:26px;line-height:34px;color:#2D2D2D;font-weight:bold;">${escapeHtml(opts.due)}</div>
          <div style="font-size:14px;line-height:22px;color:#5A5A5A;margin-top:6px;">το εξοδολόγιο ζητούσε ${escapeHtml(opts.claimed)}</div>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:24px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 6px 0;font-weight:bold;">Γιατί</p>
      <p style="margin:0 0 20px 0;">${escapeHtml(opts.reason)}</p>
      <p style="margin:0 0 6px 0;font-weight:bold;">Πώς κλείνει</p>
      <p style="margin:0 0 14px 0;">Κατάθεσε το ποσό στον λογαριασμό του σωματείου και ανέβασε το αποδεικτικό από τον παρακάτω σύνδεσμο.</p>
      <p style="margin:0 0 20px 0;font-family:'Courier New',Courier,monospace;font-size:15px;">${escapeHtml(opts.iban)}</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:8px 48px 24px 48px;" align="center">
      <a href="${escapeHtml(opts.link)}" style="display:inline-block;background-color:#FF8B6A;color:#2D2D2D;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;text-decoration:none;padding:16px 32px;border-radius:999px;">Ανέβασε το αποδεικτικό</a>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:0 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Αν νομίζεις ότι έγινε λάθος στον υπολογισμό, μην καταθέσεις τίποτα — γράψε πρώτα στην ${escapeHtml(opts.financerName)} στο <a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a>${phone}, για να το δούμε μαζί.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 36px 48px;font-family:Arial,Helvetica,sans-serif;">
      <div style="height:1px;background-color:#E5E7EB;">&nbsp;</div>
      <div style="height:18px;font-size:0;">&nbsp;</div>
      <div style="font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;">${escapeHtml(opts.financerName)}</div>
      <div style="font-size:15px;line-height:22px;color:#5A5A5A;">Οικονομικά — Culture for Change</div>
      <div style="font-size:15px;line-height:22px;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></div>
    </td>
  </tr>
${confidentialityBubbleBand('light')}
</table>
</td></tr>
</table>
</body>
</html>`
  return { subject: `Εκκρεμεί ${opts.due} από το εξοδολόγιο ${opts.claimNumber}`, html }
}

/**
 * ΔΙΟΡΘΩΣΗ ΤΟΥ ΠΟΣΟΥ ΠΟΥ ΕΚΚΡΕΜΕΙ.
 *
 * Το μέλος έχει ήδη ένα γράμμα με λάθος νούμερο. Το δεύτερο γράμμα πρέπει
 * να το ΑΚΥΡΩΣΕΙ ρητά — όχι να σταλεί σαν νέα απαίτηση, γιατί τότε ο
 * παραλήπτης δεν ξέρει ποιο από τα δύο ισχύει και πόσα να καταθέσει.
 * Γι' αυτό λέει ΚΑΙ τα δύο ποσά, με το παλιό διαγραμμένο.
 *
 * `due: null` σημαίνει ότι η οφειλή ΧΑΘΗΚΕ εντελώς — εκεί το γράμμα δεν
 * ζητά τίποτα και δεν δείχνει IBAN ούτε σύνδεσμο: θα ήταν πρόσκληση να
 * πληρώσει κάποιος που δεν χρωστά.
 */
export function expenseClaimDueCorrectedEmailHtml(opts: {
  firstName: string
  claimNumber: string
  /** Το ΛΑΘΟΣ ποσό που είχε σταλεί */
  previousDue: string
  /** Το σωστό ποσό — null όταν δεν οφείλεται πλέον τίποτα */
  due: string | null
  reason: string
  iban: string
  link: string
  financerName: string
}): { subject: string; html: string } {
  const cleared = !opts.due
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>Διόρθωση — εξοδολόγιο ${escapeHtml(opts.claimNumber)}</title>
<style>
  :root{color-scheme:light only;supported-color-schemes:light only;}
  @media only screen and (max-width:620px){ .px{padding-left:24px !important;padding-right:24px !important;} }
  @media (prefers-color-scheme: dark){
    .paper{background-color:#FFFFFF !important;}
    .ground{background-color:#F5F0EB !important;}
    .ink, .ink *{color:#2D2D2D !important;}
    .panel{background-color:#F5F0EB !important;}
  }
</style>
</head>
<body class="ground" style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;max-height:0;overflow:hidden;">${cleared ? 'Δεν εκκρεμεί πλέον ποσό — αγνόησε το προηγούμενο.' : `Το σωστό ποσό είναι ${escapeHtml(opts.due as string)}.`}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ground" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="paper" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE</div>
      <div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:34px;color:#2D2D2D;font-weight:bold;">${cleared ? 'ΔΕΝ ΕΚΚΡΕΜΕΙ ΠΛΕΟΝ ΤΙΠΟΤΑ' : 'ΔΙΟΡΘΩΣΗ ΤΟΥ ΠΟΣΟΥ'}</div>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${escapeHtml(greetingName(opts.firstName))},</p>
      <p style="margin:0 0 20px 0;">Σου στείλαμε νωρίτερα γράμμα για το εξοδολόγιο
      <span style="color:#C9552F;font-weight:bold;">${escapeHtml(opts.claimNumber)}</span> με ποσό
      <span style="text-decoration:line-through;">${escapeHtml(opts.previousDue)}</span>.
      <strong>Το ποσό εκείνο ήταν λάθος — αγνόησέ το.</strong></p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="panel" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:22px 24px;font-family:Arial,Helvetica,sans-serif;">
          <div style="font-size:12px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;">${cleared ? 'ΤΟ ΣΩΣΤΟ' : 'ΤΟ ΣΩΣΤΟ ΠΟΣΟ'}</div>
          <div style="font-size:26px;line-height:34px;color:#2D2D2D;font-weight:bold;">${cleared ? 'Δεν οφείλεις τίποτα' : escapeHtml(opts.due as string)}</div>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:24px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 6px 0;font-weight:bold;">Γιατί</p>
      <p style="margin:0 0 20px 0;">${escapeHtml(opts.reason)}</p>
      ${cleared ? `<p style="margin:0 0 20px 0;">Δεν χρειάζεται να κάνεις τίποτα. Αν είχες ήδη καταθέσει κάτι, γράψε μας και θα το τακτοποιήσουμε.</p>` : `<p style="margin:0 0 6px 0;font-weight:bold;">Πώς κλείνει</p>
      <p style="margin:0 0 14px 0;">Κατάθεσε το σωστό ποσό στον λογαριασμό του σωματείου και ανέβασε το αποδεικτικό.</p>
      <p style="margin:0 0 20px 0;font-family:'Courier New',Courier,monospace;font-size:15px;">${escapeHtml(opts.iban)}</p>`}
    </td>
  </tr>
  ${cleared ? '' : `<tr>
    <td class="px" style="padding:8px 48px 24px 48px;" align="center">
      <a href="${escapeHtml(opts.link)}" style="display:inline-block;background-color:#FF8B6A;color:#2D2D2D;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:bold;text-decoration:none;padding:16px 32px;border-radius:999px;">Ανέβασε το αποδεικτικό</a>
    </td>
  </tr>`}
  <tr>
    <td class="px ink" style="padding:0 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Συγγνώμη για τη σύγχυση. Αν κάτι δεν βγάζει νόημα, γράψε στο <a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a>.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 36px 48px;font-family:Arial,Helvetica,sans-serif;">
      <div style="height:1px;background-color:#E5E7EB;">&nbsp;</div>
      <div style="height:18px;font-size:0;">&nbsp;</div>
      <div style="font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;">${escapeHtml(opts.financerName)}</div>
      <div style="font-size:15px;line-height:22px;color:#5A5A5A;">Οικονομικά — Culture for Change</div>
    </td>
  </tr>
${confidentialityBubbleBand('light')}
</table>
</td></tr>
</table>
</body>
</html>`
  return {
    subject: cleared
      ? `Διόρθωση: δεν εκκρεμεί ποσό για το εξοδολόγιο ${opts.claimNumber}`
      : `Διόρθωση: το σωστό ποσό είναι ${opts.due} — εξοδολόγιο ${opts.claimNumber}`,
    html,
  }
}

/** Ο σύνδεσμος «πλήρωσα ό,τι οφείλω από το εξοδολόγιο» */
export function expenseClaimDueUrl(token: string): string {
  return `${SITE_URL}/claim-due/${encodeURIComponent(token)}`
}

export function expenseClaimPaidEmailHtml(opts: {
  firstName: string
  claimNumber: string
  /** Το ποσό που ΚΑΤΑΤΕΘΗΚΕ — όχι απαραίτητα όσο ζητούσε το εξοδολόγιο */
  payable: string
  /** Το ποσό του εξοδολογίου, ΜΟΝΟ όταν κατατέθηκε άλλο ποσό (λιγότερο Ή περισσότερο) */
  claimed?: string | null
  /** true όταν κατατέθηκε ΠΕΡΙΣΣΟΤΕΡΟ από το εξοδολόγιο — αλλάζει τη φράση, όχι τη δομή */
  overpaid?: boolean
  /**
   * true όταν το εξοδολόγιο έκλεισε ΧΩΡΙΣ να φύγουν χρήματα (ποσό 0).
   *
   * Δεν είναι καλλωπισμός: το κανονικό γράμμα λέει «τσέκαρε τον λογαριασμό
   * σου» και «δύο εργάσιμες είναι το ανώτατο». Σε κατάθεση που δεν έγινε
   * ποτέ, αυτό στέλνει τον άνθρωπο να κοιτάζει τράπεζα και μετά να
   * τηλεφωνεί για λάθος που δεν υπάρχει — δικό μας λάθος, χρεωμένο σε
   * εκείνον. Ίδιο πρότυπο, άλλη μεσαία ενότητα.
   */
  noPayment?: boolean
  /** Γιατί η διαφορά — όπως το έγραψε ο/η Financer, προαιρετικό */
  differenceNote?: string | null
  accountHolder: string
  bankName: string | null
  ibanTail: string
  financerName: string
  financerPhone?: string | null
}): { subject: string; html: string } {
  const phone = opts.financerPhone
    ? ` ή τηλεφωνικά στο <span style="white-space:nowrap;">${escapeHtml(opts.financerPhone)}</span>`
    : ''
  // Διαφορά από το εξοδολόγιο: το email λέει ΤΙ μπήκε και ΤΙ ζητήθηκε, ώστε
  // το μέλος να μη νομίσει ότι η τράπεζα κράτησε — ή χάρισε — τη διαφορά.
  // Η φράση ακολουθεί την ΚΑΤΕΥΘΥΝΣΗ: «μικρότερο» σε μερική πληρωμή,
  // «μεγαλύτερο» στη σπάνια υπερπληρωμή. Ένα email που λέει «μικρότερο» για
  // ποσό που είναι μεγαλύτερο στέλνει το μέλος να ψάξει λάθος που δεν έγινε.
  // Όταν ΔΕΝ έγινε κατάθεση, η σύγκριση ποσών δεν λέει τίποτα χρήσιμο: το
  // μέλος δεν θέλει να μάθει πόσο λιγότερο πήρε, θέλει να μάθει ΓΙΑΤΙ δεν
  // πήρε. Τη θέση της παίρνει η αιτιολόγηση του Ταμία — ο ίδιος ήδη
  // υπάρχων «λόγος», ανεβασμένος σε δική του ενότητα με τίτλο.
  const difference = opts.noPayment
    ? `<p style="margin:0 0 6px 0;font-weight:bold;">Γιατί δεν έγινε κατάθεση</p>
      <p style="margin:0 0 20px 0;">${
        opts.differenceNote
          ? escapeHtml(opts.differenceNote)
          : `Ο λόγος δεν καταγράφηκε. Γράψε στο <a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a> και θα σου εξηγηθεί.`
      }</p>`
    : opts.claimed
      ? `<p style="margin:0 0 14px 0;"><strong>Το ποσό που κατατέθηκε είναι ${
          opts.overpaid ? 'μεγαλύτερο' : 'μικρότερο'
        }</strong> από το ποσό του εξοδολογίου (${escapeHtml(opts.claimed)}).${
          opts.differenceNote ? ` ${escapeHtml(opts.differenceNote)}` : ''
        }</p>`
      : ''
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Η πληρωμή του εξοδολογίου σου στάλθηκε</title>
<style>
  :root{color-scheme:light only;supported-color-schemes:light only;}
  @media only screen and (max-width:620px){ .px{padding-left:24px !important;padding-right:24px !important;} }
  @media (prefers-color-scheme: dark){
    .paper{background-color:#FFFFFF !important;}
    .ground{background-color:#F5F0EB !important;}
    .ink, .ink *{color:#2D2D2D !important;}
    .panel{background-color:#F5F0EB !important;}
  }
</style>
</head>
<body class="ground" style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;max-height:0;overflow:hidden;">${opts.noPayment ? 'Δεν έγινε κατάθεση — δες τον λόγο μέσα.' : `${escapeHtml(opts.payable)} — έλεγξε τον λογαριασμό σου.`}</span>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="ground" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="paper" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;">CULTURE FOR CHANGE</div>
      <div style="height:20px;line-height:20px;font-size:0;">&nbsp;</div>
      <div style="font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:34px;color:#2D2D2D;font-weight:bold;">${opts.noPayment ? 'ΤΟ ΕΞΟΔΟΛΟΓΙΟ ΣΟΥ ΕΚΛΕΙΣΕ' : 'Η ΠΛΗΡΩΜΗ ΣΟΥ ΣΤΑΛΘΗΚΕ'}</div>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${escapeHtml(greetingName(opts.firstName))},</p>
      <p style="margin:0 0 20px 0;">${opts.noPayment ? 'Το εξοδολόγιο' : 'Η κατάθεση για το εξοδολόγιο'}
      <span style="color:#C9552F;font-weight:bold;">${escapeHtml(opts.claimNumber)}</span> ${opts.noPayment ? 'έκλεισε <strong>χωρίς να γίνει κατάθεση</strong>.' : 'έγινε.'}</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="panel" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:22px 24px;font-family:Arial,Helvetica,sans-serif;">
          <div style="font-size:12px;letter-spacing:1.2px;color:#FF8B6A;font-weight:bold;">ΠΟΣΟ</div>
          <div style="font-size:26px;line-height:34px;color:#2D2D2D;font-weight:bold;">${escapeHtml(opts.payable)}</div>
          ${opts.claimed && !opts.noPayment ? `<div style="font-size:14px;line-height:22px;color:#C9552F;font-weight:bold;margin-top:2px;">αντί για ${escapeHtml(opts.claimed)} του εξοδολογίου</div>` : ''}
          ${opts.noPayment ? '' : `<div style="font-size:14px;line-height:22px;color:#5A5A5A;margin-top:6px;">
            προς ${escapeHtml(opts.accountHolder)}${opts.bankName ? ` · ${escapeHtml(opts.bankName)}` : ''} · λογαριασμός που λήγει σε ${escapeHtml(opts.ibanTail)}
          </div>`}
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px ink" style="padding:24px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      ${difference}
      ${opts.noPayment ? `<p style="margin:0 0 14px 0;font-weight:bold;">Τι σημαίνει αυτό</p>
      <p style="margin:0 0 14px 0;"><strong>Δεν χρειάζεται να κάνεις κάτι</strong> και δεν χρειάζεται να περιμένεις κατάθεση — δεν θα φανεί τίποτα στον λογαριασμό σου.</p>
      <p style="margin:0 0 20px 0;">Το εξοδολόγιο θεωρείται κλειστό και δεν θα λάβεις άλλες υπενθυμίσεις γι' αυτό.</p>
      <p style="margin:0 0 20px 0;">Αν νομίζεις ότι έγινε λάθος, επικοινώνησε με` : `<p style="margin:0 0 14px 0;font-weight:bold;">Τι να περιμένεις</p>
      <p style="margin:0 0 14px 0;">Συνήθως τα χρήματα φαίνονται στον λογαριασμό σου <strong>σχεδόν αμέσως</strong>.</p>
      <p style="margin:0 0 14px 0;">Αν η κατάθεση έγινε <strong>Σαββατοκύριακο ή αργία</strong>, οι τράπεζες την επεξεργάζονται την επόμενη εργάσιμη — περίμενε ως τη Δευτέρα ή την Τρίτη.</p>
      <p style="margin:0 0 20px 0;">Σε κάθε περίπτωση, <strong>δύο εργάσιμες ημέρες είναι το ανώτατο</strong>.</p>
      <p style="margin:0 0 20px 0;">Παρακαλούμε τσέκαρε τον λογαριασμό σου και, αν το ποσό δεν έχει φτάσει μέσα σε αυτό το διάστημα, επικοινώνησε με`}
      ${escapeHtml(opts.financerName)} στο <a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a>${phone}, για να δούμε τι συμβαίνει.</p>
      <p style="margin:0 0 20px 0;">Ευχαριστούμε που κάλυψες αυτά τα έξοδα για το δίκτυο.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 36px 48px;font-family:Arial,Helvetica,sans-serif;">
      <div style="height:1px;background-color:#E5E7EB;">&nbsp;</div>
      <div style="height:18px;font-size:0;">&nbsp;</div>
      <div style="font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;">${escapeHtml(opts.financerName)}</div>
      <div style="font-size:15px;line-height:22px;color:#5A5A5A;">Οικονομικά — Culture for Change</div>
      <div style="font-size:15px;line-height:22px;"><a href="mailto:finance@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">finance@cultureforchange.net</a></div>
    </td>
  </tr>
  <tr>
    <td class="px" align="center" style="background-color:#2D2D2D;padding:24px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;">
      Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή υπέβαλες εξοδολόγιο.<div style="height:14px;line-height:14px;font-size:0;">&nbsp;</div>${confidentialityBubble('dark')}
    </td>
  </tr>
</table>
</td></tr>
</table>
</body>
</html>`
  return {
    subject: opts.noPayment
      ? `Το εξοδολόγιο ${opts.claimNumber} έκλεισε χωρίς πληρωμή`
      : `Η πληρωμή του εξοδολογίου ${opts.claimNumber} στάλθηκε — ${opts.payable}`,
    html,
  }
}

/**
 * Υπενθύμιση πληρωμής εγγραφής, σε δύο εντάσεις.
 *
 * Χτίζεται ΠΑΝΩ στο reminderEmailHtml ώστε τα τραπεζικά στοιχεία, το κουμπί
 * δήλωσης και η υπογραφή να μένουν ένα κείμενο — αλλάζει ο τόνος, όχι τα
 * δεδομένα. Μέχρι τώρα οι δύο υπενθυμίσεις ήταν ΤΟ ΙΔΙΟ γράμμα με άλλο
 * θέμα: το μέλος έπαιρνε στις 28 ημέρες ένα επείγον subject πάνω σε κείμενο
 * που δεν ανέφερε καμία επείγουσα προθεσμία.
 *
 *  stage 15 → «απομένουν 15 ημέρες», πορτοκαλί πλαίσιο
 *  stage 28 → «ΤΕΛΕΥΤΑΙΑ ΕΙΔΟΠΟΙΗΣΗ», κόκκινο πλαίσιο, 2 ημέρες
 *
 * Και στις δύο εντάσεις ο λόγος διατυπώνεται ρητά: η διαγραφή δεν είναι
 * τιμωρία αλλά υποχρέωση του GDPR — χωρίς ιδιότητα μέλους δεν υπάρχει
 * νόμιμη βάση να κρατάμε τα δεδομένα.
 */
export function paymentReminderEmailHtml(
  stage: 15 | 28,
  firstName: string,
  claimUrl: string,
  signerName = 'Culture for Change — Community',
): { subject: string; html: string } {
  const base = reminderEmailHtml(firstName, claimUrl, signerName)

  const box = stage === 28
    ? `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 22px 0;background-color:#FDECEA;border:2px solid #D93025;border-radius:16px;">
        <tr><td style="padding:20px 22px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">
          <span style="font-size:17px;font-weight:bold;color:#B3261E;">⚠ Απομένουν 2 ημέρες</span><br><br>
          Αν η κατάθεση δεν γίνει μέσα στις επόμενες δύο ημέρες, με τη συμπλήρωση των 30 ημερών από την έγκριση:
          <br><br>
          • η <strong>έγκριση της αίτησής σου ακυρώνεται</strong>·<br>
          • <strong>όλα τα προσωπικά σου στοιχεία διαγράφονται οριστικά</strong> από τα αρχεία μας, όπως
            επιβάλλει ο Γενικός Κανονισμός Προστασίας Δεδομένων (GDPR) — χωρίς ενεργή ιδιότητα μέλους δεν
            έχουμε νόμιμο λόγο να τα διατηρούμε·<br>
          • για να γίνεις μέλος αργότερα θα χρειαστεί <strong>νέα αίτηση από την αρχή και νέα έγκριση από το ΔΣ</strong>.
          <br><br>
          Αν έχεις ήδη καταθέσει, αγνόησε αυτό το μήνυμα ή πάτησε το κουμπί πιο κάτω για να μας ενημερώσεις.
        </td></tr>
      </table>`
    : `
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 22px 0;background-color:#FFF4E5;border:2px solid #E8A33D;border-radius:16px;">
        <tr><td style="padding:20px 22px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;">
          <span style="font-size:16px;font-weight:bold;color:#9A6700;">Απομένουν 15 ημέρες</span><br><br>
          Αν η συνδρομή δεν καταβληθεί μέσα σε αυτό το διάστημα, η <strong>αίτησή σου ακυρώνεται</strong> και
          <strong>τα προσωπικά σου δεδομένα διαγράφονται</strong>, όπως ορίζει ο Γενικός Κανονισμός
          Προστασίας Δεδομένων (GDPR). Για να γίνεις μέλος θα χρειαστεί νέα αίτηση από την αρχή.
        </td></tr>
      </table>`

  // Το πλαίσιο μπαίνει αμέσως μετά τον χαιρετισμό, πριν από τα ποσά
  const anchor = '<p style="margin:0 0 20px 0;">Μια φιλική υπενθύμιση από το Culture for Change'
  let html = base.html.replace(anchor, `${box}\n      ${anchor}`)

  if (stage === 28) {
    html = html
      .replace('>ΥΠΕΝΘΥΜΙΣΗ ΣΥΝΔΡΟΜΗΣ<', '>⚠ ΤΕΛΕΥΤΑΙΑ ΕΙΔΟΠΟΙΗΣΗ<')
      .replace('<title>Υπενθύμιση συνδρομής — Culture for Change</title>',
               '<title>Τελευταία ειδοποίηση — Culture for Change</title>')
      .replace('Μια φιλική υπενθύμιση από το Culture for Change: το αίτημα εγγραφής σου έχει εγκριθεί και το μόνο που απομένει για να ολοκληρωθεί η εγγραφή σου είναι η καταβολή της εγγραφής και της ετήσιας συνδρομής σου.',
               'Αυτή είναι η τελευταία ειδοποίηση πριν λήξει η προθεσμία των 30 ημερών από την έγκριση της αίτησής σου. Το μόνο που απομένει για να ολοκληρωθεί η εγγραφή σου είναι η καταβολή της εγγραφής και της ετήσιας συνδρομής.')
  }

  const subject = stage === 28
    ? '⚠ Τελευταία ειδοποίηση — 2 ημέρες για την ολοκλήρωση της εγγραφής σου'
    : 'Απομένουν 15 ημέρες για την ολοκλήρωση της εγγραφής σου — Culture for Change'

  return { subject, html }
}

/**
 * Διαγραφή εγκεκριμένης αίτησης που δεν πληρώθηκε μέσα στην προθεσμία (§4α).
 *
 * Προς hello@, community@, finance@ — ΟΧΙ προς τον/την αιτούντα/ούσα: του/της
 * το είχαμε ήδη πει στα γράμματα των 15 και των 28 ημερών, και ένα τελευταίο
 * «σε διαγράψαμε» δεν προσθέτει τίποτα παρά μόνο πίκρα.
 *
 * Το γράμμα ΕΙΝΑΙ το αρχείο. Μετά τη διαγραφή δεν μένει άλλη εγγραφή, οπότε
 * εδώ μέσα πρέπει να υπάρχει ό,τι χρειάζεται για να τεκμηριωθεί η ενέργεια:
 * ποιος/α, πότε εγκρίθηκε, πόσες μέρες πέρασαν, τι διαγράφηκε και τι όχι.
 * Τα `pending` είναι τα σημεία που ΔΕΝ καθάρισε ο αυτοματισμός και θέλουν
 * χέρι — αν λείψουν από το γράμμα, δεν θα τα θυμηθεί κανείς.
 */
/**
 * Υπενθύμιση προς hello@: τηλεφώνησε να δεις αν έφτασε το email έγκρισης.
 *
 * Επτά ημέρες μετά το γράμμα έγκρισης από την community@. Ο λόγος δεν είναι η
 * πληρωμή — είναι ότι το email μπορεί να κάθεται στα ανεπιθύμητα και ο
 * άνθρωπος να μην ξέρει καν ότι εγκρίθηκε. Γι' αυτό φεύγει ΜΕΣΑ στην
 * προθεσμία των 30 ημερών και όχι μετά: αν το ανακαλύψουμε στο τέλος, η
 * προθεσμία έχει ήδη φάει τρεις εβδομάδες.
 *
 * Πάει ΜΟΝΟ στο hello@ — δεν είναι ανακοίνωση, είναι υπενθύμιση εργασίας.
 */
export function spamCheckCallEmailHtml(opts: {
  name: string
  email: string
  phone: string | null
  decisionDate: string | null
  days: number
}): { subject: string; html: string } {
  const { name, email, phone, decisionDate, days } = opts
  const dateLabel = decisionDate
    ? new Date(decisionDate).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '—'
  const row = (k: string, v: string) => `
      <tr>
        <td style="padding:6px 16px 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#6B6B6B;white-space:nowrap;vertical-align:top;">${k}</td>
        <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;">${v}</td>
      </tr>`
  const body = `
  <tr>
    <td class="px" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Πέρασαν <strong>${days} ημέρες</strong> από το email έγκρισης προς τον/την <strong>${escapeHtml(name)}</strong> και δεν έχει δηλωθεί πληρωμή.</p>
      <p style="margin:0 0 20px 0;">Πάρ' τον/την <strong>τηλέφωνο</strong> για να επιβεβαιώσεις ότι το γράμμα έφτασε στα εισερχόμενα και δεν κάθεται στα ανεπιθύμητα. Αν δεν το έχει δει, η προθεσμία τρέχει χωρίς εκείνος/εκείνη να το ξέρει.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 20px 0;">
        ${row('Ονοματεπώνυμο', escapeHtml(name))}
        ${row('Τηλέφωνο', phone ? `<a href="tel:${escapeHtml(phone.replace(/\s+/g, ''))}" style="color:#FF8B6A;text-decoration:none;font-weight:bold;">${escapeHtml(phone)}</a>` : '— δεν έχει δηλωθεί')}
        ${row('Email', escapeHtml(email))}
        ${row('Έγκριση ΟΣ', dateLabel)}
        ${row('Απομένουν', `${Math.max(0, 30 - days)} ημέρες από τις 30`)}
      </table>
    </td>
  </tr>`
  return {
    subject: `Τηλεφώνησε — ${name} (${days} ημέρες από την έγκριση, χωρίς πληρωμή)`,
    html: shell('Τηλεφώνησε', 'ΕΛΕΓΧΟΣ ΑΝΕΠΙΘΥΜΗΤΩΝ',
      `${name}: επιβεβαίωσε τηλεφωνικά ότι το email έγκρισης δεν έπεσε στα ανεπιθύμητα.`,
      body, `${SITE_URL}/oc`, 'Άνοιγμα OC',
      'Στέλνεται μία φορά, την 7η ημέρα από την έγκριση, μόνο εφόσον δεν έχει δηλωθεί πληρωμή.'),
  }
}

/**
 * ΑΙΤΗΜΑ χειροκίνητης διαγραφής προς την community@.
 *
 * Απόφαση ΟΣ 29/9/2026: το υποψήφιο μέλος ΔΕΝ διαγράφεται ποτέ αυτόματα. Όταν
 * λήξει άπρακτη η προθεσμία, το σύστημα γράφει τη μη-προσωπική απόδειξη και
 * ΖΗΤΑΕΙ από άνθρωπο να σβήσει — δεν σβήνει μόνο του.
 *
 * Το γράμμα απαριθμεί ΟΛΑ τα σημεία: μια διαγραφή που αφήνει τη γραμμή στο
 * φύλλο ή τη φωτογραφία στη Βιβλιοθήκη Πολυμέσων δεν είναι διαγραφή.
 */
export function applicationDeletionDueEmailHtml(opts: {
  name: string
  email: string
  decisionDate: string | null
  days: number
}): { subject: string; html: string } {
  const { name, email, decisionDate, days } = opts
  const dateLabel = decisionDate
    ? new Date(decisionDate).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '—'
  const row = (k: string, v: string) => `
      <tr>
        <td style="padding:6px 16px 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#6B6B6B;white-space:nowrap;vertical-align:top;">${k}</td>
        <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;">${v}</td>
      </tr>`
  const body = `
  <tr>
    <td class="px" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Η αίτηση του/της <strong>${escapeHtml(name)}</strong> εγκρίθηκε από την ΟΣ, αλλά η συνδρομή <strong>δεν πληρώθηκε</strong> μέσα στην προθεσμία των 30 ημερών.</p>
      <p style="margin:0 0 20px 0;">Είχαν σταλεί οι υπενθυμίσεις της 15ης και της 28ης ημέρας, που ανήγγειλαν ρητά τη διαγραφή. <strong>Η διαγραφή γίνεται με το χέρι</strong> — το σύστημα δεν σβήνει μόνο του.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 20px 0;">
        ${row('Ονοματεπώνυμο', escapeHtml(name))}
        ${row('Email', escapeHtml(email))}
        ${row('Έγκριση ΟΣ', dateLabel)}
        ${row('Ημέρες από την έγκριση', String(days))}
      </table>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:4px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;background:#FFF4E5;border-left:4px solid #E8912D;border-radius:6px;">
        <tr>
          <td style="padding:16px 20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#6B4A15;">
            <strong style="display:block;margin-bottom:6px;">Τι πρέπει να σβηστεί — και τα τρία</strong>
            • Η αίτηση στο Strapi (Membership Applications)<br>
            • Η φωτογραφία στη Βιβλιοθήκη Πολυμέσων του Strapi — δεν φεύγει μαζί με την αίτηση<br>
            • Η γραμμή στα ΕΓΚΕΚΡΙΜΕΝΑ του Google Sheet
          </td>
        </tr>
      </table>
    </td>
  </tr>`
  return {
    subject: `Χρειάζεται διαγραφή — ${name} (άπρακτη προθεσμία 30 ημερών)`,
    html: shell('Χρειάζεται διαγραφή', 'ΧΕΙΡΟΚΙΝΗΤΗ ΔΙΑΓΡΑΦΗ',
      `${name}: η προθεσμία πληρωμής πέρασε άπρακτη — τα στοιχεία θέλουν διαγραφή.`,
      body, `${SITE_URL}/oc`, 'Άνοιγμα OC',
      'Η απόδειξη ότι τηρήθηκε η διαδικασία έχει ήδη καταγραφεί χωρίς προσωπικά δεδομένα και μένει μετά τη διαγραφή.'),
  }
}

export function applicationDeletedEmailHtml(opts: {
  name: string
  email: string
  decisionDate: string | null
  days: number
  pending: string[]
}): { subject: string; html: string } {
  const { name, email, decisionDate, days, pending } = opts
  const dateLabel = decisionDate
    ? new Date(decisionDate).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' })
    : '—'
  const row = (k: string, v: string) => `
      <tr>
        <td style="padding:6px 16px 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#6B6B6B;white-space:nowrap;vertical-align:top;">${k}</td>
        <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;">${v}</td>
      </tr>`
  const pendingBlock = pending.length === 0 ? '' : `
  <tr>
    <td class="px" style="padding:4px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;background:#FFF4E5;border-left:4px solid #E8912D;border-radius:6px;">
        <tr>
          <td style="padding:16px 20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#6B4A15;">
            <strong style="display:block;margin-bottom:6px;">Θέλει χέρι</strong>
            ${pending.map(p => `• ${escapeHtml(p)}`).join('<br>')}
          </td>
        </tr>
      </table>
    </td>
  </tr>`
  const body = `
  <tr>
    <td class="px" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Η αίτηση του/της <strong>${escapeHtml(name)}</strong> διαγράφηκε αυτόματα: εγκρίθηκε από το ΔΣ, αλλά η συνδρομή δεν πληρώθηκε μέσα στην προθεσμία των 30 ημερών.</p>
      <p style="margin:0 0 20px 0;">Είχαν σταλεί οι υπενθυμίσεις της 15ης και της 28ης ημέρας, που ανήγγειλαν ρητά τη διαγραφή. Αν θελήσει να γίνει μέλος, ξεκινά νέα αίτηση από την αρχή.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 20px 0;">
        ${row('Ονοματεπώνυμο', escapeHtml(name))}
        ${row('Email', escapeHtml(email))}
        ${row('Έγκριση ΔΣ', dateLabel)}
        ${row('Ημέρες από την έγκριση', String(days))}
        ${row('Διαγραφή', new Date().toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' }))}
      </table>
    </td>
  </tr>
${pendingBlock}`
  return {
    subject: `Διαγραφή αίτησης — ${name} (άπρακτη προθεσμία 30 ημερών)`,
    html: shell('Διαγραφή αίτησης', 'ΔΙΑΓΡΑΦΗ ΑΙΤΗΣΗΣ',
      `${name}: η προθεσμία πληρωμής πέρασε άπρακτη και τα στοιχεία διαγράφηκαν.`,
      body, `${SITE_URL}/oc`, 'Άνοιγμα OC',
      'Αυτό το μήνυμα είναι το μόνο αρχείο της ενέργειας — τα στοιχεία της αίτησης δεν υπάρχουν πια.'),
  }
}

/**
 * Λήξη εγκεκριμένης αίτησης που δεν πληρώθηκε — προς τον/την αιτούντα/ούσα.
 *
 * Φεύγει ΜΟΝΟ με το χέρι, από τον/την Financer («Λήξη αίτησης» στην
 * Επισκόπηση), αφού περάσουν οι 30 ημέρες που υπόσχονται τα γράμματα των 15
 * και 28 ημερών. Από την Community, όπως το email έγκρισης: είναι το τέλος
 * της ίδιας συζήτησης, όχι θέμα πληρωμής.
 *
 * Το «παρά τις υπενθυμίσεις μας» μπαίνει ΜΟΝΟ αν έφυγε όντως υπενθύμιση —
 * ένα γράμμα που επικαλείται υπενθυμίσεις που δεν στάλθηκαν ποτέ είναι
 * άδικο προς τον άνθρωπο που το διαβάζει.
 */
export function applicationExpiredEmailHtml(opts: {
  firstName: string
  decisionDate: string | null
  remindersSent: boolean
  signerName?: string
}): { subject: string; html: string } {
  const { firstName, decisionDate, remindersSent } = opts
  const signerName = opts.signerName || 'Culture for Change — Community'
  const dateLabel = decisionDate
    ? new Date(decisionDate).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' })
    : null
  const approvedWhen = dateLabel ? ` στις ${dateLabel}` : ''
  const despite = remindersSent ? ', παρά τις υπενθυμίσεις που σου στείλαμε' : ''
  const applyUrl = `${SITE_URL}/apply`
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Λήξη αίτησης εγγραφής — Culture for Change</title>
<!--[if mso]>
<style>body,table,td,a{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .btn a{display:block !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Η αίτηση εγγραφής σου στο Culture for Change έληξε, επειδή δεν ολοκληρώθηκε η πληρωμή. Μπορείς να υποβάλεις νέα αίτηση όποτε θέλεις.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΛΗΞΗ ΑΙΤΗΣΗΣ ΕΓΓΡΑΦΗΣ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Aγαπητή/αγαπητέ ${escapeHtml(greetingName(firstName))},</p>
      <p style="margin:0 0 20px 0;">Η αίτησή σου για εγγραφή στο Culture for Change εγκρίθηκε από το ΔΣ${approvedWhen}. Για να ολοκληρωθεί η εγγραφή χρειαζόταν η καταβολή της εγγραφής και της ετήσιας συνδρομής μέσα σε 30 ημέρες από την έγκριση.</p>
      <p style="margin:0 0 20px 0;">Η προθεσμία αυτή πέρασε χωρίς να λάβουμε την πληρωμή${despite}, και έτσι <strong>η αίτησή σου έληξε</strong>: η έγκριση δεν ισχύει πια και όποιος σύνδεσμος πληρωμής σου είχε σταλεί δεν ισχύει. Αν στο μεταξύ έκανες την κατάθεση, απάντησε σε αυτό το email για να το ελέγξουμε.</p>
      <p style="margin:0 0 20px 0;">Σύμφωνα με τον Γενικό Κανονισμό Προστασίας Δεδομένων (GDPR), έχουμε την υποχρέωση να διαγράφουμε τα στοιχεία των αιτήσεων που δεν ολοκληρώνονται με πληρωμή μέσα σε 30 ημέρες από την έγκριση. Τα προσωπικά στοιχεία που μας έδωσες με την αίτησή σου θα διαγραφούν από τα αρχεία μας.</p>
      <p style="margin:0 0 20px 0;">Αν εξακολουθείς να θέλεις να γίνεις μέλος, είσαι ευπρόσδεκτη/ος να υποβάλεις <strong>νέα αίτηση</strong> από την ιστοσελίδα μας. Η νέα αίτηση θα περάσει ξανά από ολόκληρη τη διαδικασία, όπως κάθε αίτηση.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${applyUrl}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Νέα αίτηση εγγραφής</a>
          </td>
        </tr>
        <tr><td height="24" style="height:24px;line-height:24px;font-size:0;">&nbsp;</td></tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:16px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε για το ενδιαφέρον σου για το Δίκτυο και είμαστε στη διάθεσή σου για οτιδήποτε.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${escapeHtml(signerName)}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Secretary General<br>Community - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:community@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">community@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή υπέβαλες αίτημα εγγραφής μέλους.</td></tr>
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
  return { subject: 'Η αίτηση εγγραφής σου έληξε — Culture for Change', html }
}

/**
 * Απόρριψη αιτήματος εγγραφής από το ΔΣ (ψηφοφορία ή καθολική απόφαση IT/Admin).
 *
 * ΔΕΝ είναι το ίδιο με το applicationExpiredEmailHtml: εκείνο αφορά αίτηση που
 * ΕΓΚΡΙΘΗΚΕ και δεν πληρώθηκε. Αυτό αφορά αίτηση που δεν πέρασε την ψηφοφορία.
 * Η κατάσταση «rejected» στα δεδομένα σημαίνει και τα δύο — τα ξεχωρίζει το
 * DecisionNote, που υπάρχει μόνο στη λήξη πληρωμής (24/12/2026).
 *
 * Ο λόγος λέγεται ΡΗΤΑ και είναι ένας, με τα λόγια της Γεν. Γραμματέως
 * (25/12/2026): «είμαστε ένα δίκτυο επαγγελματιών του πολιτισμού για την
 * κοινωνική καινοτομία και με βάση αυτό τίθενται τα κριτήρια υποδοχής νέων
 * μελών». Ένα γράμμα που λέει μόνο «δεν προχώρησε» αφήνει τον άνθρωπο να
 * συμπληρώσει μόνος του τον χειρότερο λόγο.
 *
 * ΔΕΝ ΑΠΟΛΟΓΕΙΤΑΙ. Η πρώτη γραφή εξηγούσε σε τρεις παραγράφους τι ΔΕΝ είναι η
 * απόφαση (προσόντα, εμπειρία, ποιότητα δουλειάς) και ζητούσε κατανόηση· η
 * κρίση της Γεν. Γραμματέως ήταν «έχει πολλή ανάλυση» και «δεν είναι λίγο σαν
 * να απολογούμαστε;». Το κριτήριο δηλώνεται θετικά και μία φορά — αυτό από
 * μόνο του λέει ότι δεν κρίνεται η αξία της δουλειάς. Κάθε μελλοντική
 * προσθήκη εξήγησης σε αυτό το γράμμα περνά από την ίδια ερώτηση.
 *
 * Από την Community, όπως η έγκριση και η λήξη: είναι η ίδια συζήτηση.
 */
export function applicationRejectedEmailHtml(opts: {
  firstName: string
  decisionDate: string | null
  signerName?: string
}): { subject: string; html: string } {
  const { firstName, decisionDate } = opts
  const signerName = opts.signerName || 'Culture for Change — Community'
  const dateLabel = decisionDate
    ? new Date(decisionDate).toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric' })
    : null
  const examinedWhen = dateLabel ? ` στις ${dateLabel}` : ''
  // Ο σύνδεσμος βγαίνει από το φυλαγμένο PUBLIC_SITE_URL (SITE_URL) — ποτέ
  // localhost σε γράμμα που διαβάζεται σε άλλο μηχάνημα.
  const newsletterUrl = `${SITE_URL}/#newsletter`
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Για το αίτημα εγγραφής σου — Culture for Change</title>
<!--[if mso]>
<style>body,table,td,a{font-family:Arial,Helvetica,sans-serif !important;}</style>
<![endif]-->
<style>
  @media only screen and (max-width:620px){
    .px{padding-left:24px !important;padding-right:24px !important;}
    .btn a{display:block !important;}
    .h1{font-size:26px !important;line-height:32px !important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:#F5F0EB;">
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Το αίτημα εγγραφής σου δεν προχώρησε. Είμαστε δίκτυο επαγγελματιών του πολιτισμού για την κοινωνική καινοτομία και τα κριτήρια υποδοχής ορίζονται με βάση αυτό.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΓΙΑ ΤΟ ΑΙΤΗΜΑ ΕΓΓΡΑΦΗΣ ΣΟΥ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${escapeHtml(greetingName(firstName))},</p>
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε για το αίτημα εγγραφής σου στο Culture for Change. Το ΔΣ το εξέτασε${examinedWhen} και η απόφαση ήταν <strong>να μην προχωρήσει</strong>.</p>
      <p style="margin:0 0 20px 0;">Το Culture for Change είναι ένα δίκτυο επαγγελματιών του πολιτισμού για την κοινωνική καινοτομία, και με βάση αυτό τίθενται τα κριτήρια υποδοχής νέων μελών. Η απόφαση αφορά αυτά τα κριτήρια και όχι την αξία της δουλειάς σου.</p>
      <p style="margin:0 0 20px 0;">Αν η δουλειά σου συναντηθεί με αυτή την κατεύθυνση, μπορείς να υποβάλεις νέα αίτηση όποτε το κρίνεις — θα τη δούμε από την αρχή.</p>
      <p style="margin:0 0 24px 0;">Οι δράσεις, τα κείμενα και αρκετές από τις εκδηλώσεις του δικτύου είναι ανοιχτές για όλες και όλους. Ο πιο απλός τρόπος να μαθαίνεις τι κάνουμε είναι το newsletter μας — ανοιχτό σε όλες και όλους, με απεγγραφή όποτε θέλεις.</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${newsletterUrl}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Γράψου στο newsletter</a>
          </td>
        </tr>
        <tr><td height="24" style="height:24px;line-height:24px;font-size:0;">&nbsp;</td></tr>
      </table>
      <p style="margin:0 0 20px 0;font-size:15px;line-height:24px;color:#5A5A5A;">Σύμφωνα με τον Γενικό Κανονισμό Προστασίας Δεδομένων (GDPR), τα προσωπικά στοιχεία που μας έδωσες με την αίτησή σου διαγράφονται από τα αρχεία μας μέσα σε 30 ημέρες από την απόφαση.</p>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:16px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Σε ευχαριστούμε για το ενδιαφέρον σου και σου ευχόμαστε καλή συνέχεια στη δουλειά σου.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${escapeHtml(signerName)}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">Secretary General<br>Community - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:community@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">community@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή υπέβαλες αίτημα εγγραφής μέλους.</td></tr>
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
  return { subject: 'Για το αίτημα εγγραφής σου — Culture for Change', html }
}

/**
 * Τελευταία ειδοποίηση πληρωμής για ΗΔΗ εγκεκριμένα μέλη που δεν πλήρωσαν.
 *
 * ΔΕΝ είναι το email έγκρισης: αυτοί το έχουν ήδη λάβει (από το community@,
 * εκτός συστήματος). Είναι η συνέχεια εκείνης της επικοινωνίας, με μία
 * συγκεκριμένη ημερομηνία αντί για την προθεσμία των 30 ημερών — γι' αυτούς
 * η προθεσμία δεν τρέχει από κάπου, την ορίζει το ΔΣ.
 *
 * Χτίζεται πάνω στο approvedLegacyEmailHtml ώστε να κρατά ό,τι ήδη δουλεύει
 * (ποσά, IBAN, κουμπί δήλωσης, το μπλοκ με φωτογραφία/βιογραφικό/ΑΦΜ) και
 * ΔΕΝ το αλλάζει: εκείνο μένει ως έχει για τις νέες εγκρίσεις.
 *
 * Κάθε αντικατάθεση ελέγχεται. Αν το βασικό κείμενο αλλάξει και μια
 * αντικατάσταση δεν βρει τι να πιάσει, η συνάρτηση ΠΕΤΑΕΙ — γιατί το σιωπηλό
 * αποτέλεσμα θα ήταν ένα γράμμα που υπόσχεται «30 ημέρες» ενώ ανακοινώνει
 * διορία Τρίτης.
 */
export function finalPaymentNoticeEmailHtml(
  firstName: string,
  claimUrl: string,
  deadlineLabel: string,
  signerName = 'Culture for Change — Community',
): { subject: string; html: string } {
  const base = approvedLegacyEmailHtml(firstName, claimUrl, signerName)
  const year = new Date().getFullYear()
  let html = base.html

  const swap = (needle: string, replacement: string, what: string) => {
    if (!html.includes(needle)) {
      throw new Error(`finalPaymentNoticeEmailHtml: δεν βρέθηκε «${what}» στο βασικό πρότυπο`)
    }
    html = html.replace(needle, replacement)
  }

  // 1) Τίτλος: δεν ανακοινώνουμε έγκριση, υπενθυμίζουμε εκκρεμότητα
  swap('ΤΟ ΑΙΤΗΜΑ ΕΓΓΡΑΦΗΣ ΣΟΥ ΕΓΚΡΙΘΗΚΕ', 'ΕΚΚΡΕΜΕΙ Η ΕΓΓΡΑΦΗ ΣΟΥ', 'επικεφαλίδα')
  swap('<title>Έγκριση αιτήματος εγγραφής — Culture for Change</title>',
    '<title>Εκκρεμεί η εγγραφή σου — Culture for Change</title>', 'title')

  // 2) Εισαγωγή: συνέχεια της προηγούμενης επικοινωνίας, όχι νέα είδηση
  swap(
    '<p style="margin:0 0 20px 0;">Θα θέλαμε να σε ενημερώσουμε ότι το αίτημα εγγραφής μέλους που υπέβαλες στο Culture for Change έχει εγκριθεί!</p>',
    '<p style="margin:0 0 20px 0;">Σε συνέχεια της προηγούμενης επικοινωνίας μας, σου υπενθυμίζουμε ότι το αίτημα εγγραφής σου στο Culture for Change <strong>έχει εγκριθεί</strong> — η εγγραφή σου όμως δεν έχει ολοκληρωθεί, γιατί δεν έχει καταβληθεί ακόμη το κόστος εγγραφής και η ετήσια συνδρομή.</p>',
    'εισαγωγή')

  // 3) Η πρόταση των «30 ημερών» φεύγει· μένουν τα ποσά
  swap(
    `<p style="margin:0 0 20px 0;">Για να ολοκληρωθεί η διαδικασία της εγγραφής σου στο δίκτυο θα χρειαστεί, εντός 30 ημερών, να καταθέσεις το κόστος της εγγραφής που ανέρχεται στα 10€ (εφάπαξ ποσό) και την ετήσια συνδρομή σου για το οικονομικό έτος ${year} που ανέρχεται στα 35€ (ανανεώνεται κάθε έτος).</p>`,
    `<p style="margin:0 0 20px 0;">Για να ολοκληρωθεί η εγγραφή σου στο δίκτυο χρειάζεται να καταθέσεις το κόστος της εγγραφής που ανέρχεται στα 10€ (εφάπαξ ποσό) και την ετήσια συνδρομή σου για το οικονομικό έτος ${year} που ανέρχεται στα 35€ (ανανεώνεται κάθε έτος).</p>`,
    'πρόταση 30 ημερών')

  // 4) Το κουτί «Γιατί υπάρχει προθεσμία 30 ημερών» γίνεται η διορία της Τρίτης
  const oldBox = `          <strong>Γιατί υπάρχει προθεσμία 30 ημερών</strong><br>
          Αν η εγγραφή δεν ολοκληρωθεί μέσα σε αυτό το διάστημα, η αίτησή σου ακυρώνεται και
          <strong>διαγράφουμε όλα τα προσωπικά σου στοιχεία</strong> από τα αρχεία μας, όπως επιβάλλει ο
          Γενικός Κανονισμός Προστασίας Δεδομένων (GDPR): χωρίς ενεργή ιδιότητα μέλους δεν έχουμε νόμιμο
          λόγο να τα κρατάμε. Αν θελήσεις αργότερα να γίνεις μέλος, θα χρειαστεί να υποβάλεις
          <strong>νέα αίτηση από την αρχή</strong>, με νέα έγκριση από το ΔΣ.`
  const newBox = `          <strong>Προθεσμία: ${escapeHtml(deadlineLabel)}</strong><br>
          Αν η κατάθεση δεν γίνει μέχρι και την <strong>${escapeHtml(deadlineLabel)}</strong>, η αίτησή σου
          ακυρώνεται και <strong>διαγράφουμε όλα τα προσωπικά σου στοιχεία</strong> από τα αρχεία μας, όπως
          επιβάλλει ο Γενικός Κανονισμός Προστασίας Δεδομένων (GDPR): χωρίς ενεργή ιδιότητα μέλους δεν
          έχουμε νόμιμο λόγο να τα κρατάμε. Αν θελήσεις αργότερα να γίνεις μέλος, θα χρειαστεί να
          υποβάλεις <strong>νέα αίτηση από την αρχή</strong>, με νέα έγκριση από το ΔΣ.`
  swap(oldBox, newBox, 'κουτί προθεσμίας')

  // Το κόκκινο περίγραμμα ΜΟΝΟ σε αυτό το κουτί: το βασικό έχει ουδέτερο #E0D8D0
  swap('style="margin:0 0 20px 0;border:1px solid #E0D8D0;border-radius:16px;"',
    'style="margin:0 0 20px 0;border:2px solid #C9552F;border-radius:16px;background-color:#FDF3F0;"',
    'πλαίσιο κουτιού')

  if (html.includes('30 ημερ')) {
    throw new Error('finalPaymentNoticeEmailHtml: έμεινε αναφορά σε «30 ημέρες»')
  }

  return { subject: `Εκκρεμεί η εγγραφή σου — προθεσμία ${deadlineLabel}`, html }
}

/**
 * ΠΡΟΤΑΣΗ ΝΕΑΣ ΟΜΑΔΑΣ ΕΡΓΑΣΙΑΣ — η ειδοποίηση που αντικαθιστά το
 * «νέα απάντηση στη φόρμα» του Google.
 *
 * Πάει σε hello@ με κοινοποίηση σε it@ και στον ίδιο τον προτείνοντα: το
 * αντίγραφό του είναι η απόδειξη παραλαβής — η φόρμα Google δεν έδινε καμία.
 */
export function workingGroupProposalEmailHtml(opts: {
  title: string
  theme: string
  goal: string
  moreInfo?: string
  contactPerson: string
  proposerName: string
  proposerEmail: string
  phone: string
  facebook?: string
  links?: string[]
  memberAm?: number | null
}): { subject: string; html: string } {
  const { title, theme, goal, moreInfo, contactPerson, proposerName, proposerEmail, phone, facebook, links, memberAm } = opts
  const row = (k: string, v: string) => `
      <tr>
        <td style="padding:6px 16px 6px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#6B6B6B;white-space:nowrap;vertical-align:top;">${k}</td>
        <td style="padding:6px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#2D2D2D;">${v}</td>
      </tr>`
  const link = (url: string) =>
    `<a href="${escapeHtml(url)}" style="color:#FF8B6A;text-decoration:none;">${escapeHtml(url)}</a>`
  const para = (label: string, text: string) => `
      <p style="margin:0 0 6px 0;font-size:14px;color:#6B6B6B;">${label}</p>
      <p style="margin:0 0 20px 0;white-space:pre-line;">${escapeHtml(text)}</p>`
  const allLinks = (links || []).filter(Boolean)
  const body = `
  <tr>
    <td class="px" style="padding:36px 48px 8px 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;">
      <p style="margin:0 0 20px 0;">Νέα πρόταση Ομάδας Εργασίας από <strong>${escapeHtml(proposerName)}</strong>.</p>
      ${para('Θεματική', theme)}
      ${para('Στόχος', goal)}
      ${moreInfo ? para('Μοιράστηκε επιπλέον', moreInfo) : ''}
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 20px 0;">
        ${row('Τίτλος', escapeHtml(title))}
        ${row('Άτομο επικοινωνίας', escapeHtml(contactPerson))}
        ${row('Προτείνων/ουσα', escapeHtml(proposerName) + (memberAm ? ` <span style="color:#6B6B6B;">(ΑΜ ${memberAm})</span>` : ''))}
        ${row('Email', `<a href="mailto:${escapeHtml(proposerEmail)}" style="color:#FF8B6A;text-decoration:none;">${escapeHtml(proposerEmail)}</a>`)}
        ${row('Τηλέφωνο', `<a href="tel:${escapeHtml(phone.replace(/\s+/g, ''))}" style="color:#FF8B6A;text-decoration:none;">${escapeHtml(phone)}</a>`)}
        ${facebook ? row('Facebook', link(facebook)) : ''}
        ${allLinks.length ? row(allLinks.length === 1 ? 'Σύνδεσμος' : 'Σύνδεσμοι', allLinks.map(link).join('<br>')) : ''}
      </table>
    </td>
  </tr>`
  return {
    subject: `Πρόταση Ομάδας Εργασίας: ${title} — ${proposerName}`,
    html: shell('Πρόταση Ομάδας Εργασίας', 'ΟΜΑΔΕΣ ΕΡΓΑΣΙΑΣ',
      `${proposerName}: ${title}`,
      body, `${SITE_URL}/oc`, 'Άνοιγμα OC',
      'Η πρόταση καταγράφηκε και στο OC → Προτάσεις. Αυτό το μήνυμα είναι και η απόδειξη παραλαβής για τον/την προτείνοντα/ουσα.'),
  }
}

/**
 * Email-changed notice — φεύγει από it@ όταν η θέση IT αλλάζει το email ενός
 * μέλους από το OC (Ασφάλεια++ → «Αλλαγή email μέλους»). Πάει στο ΝΕΟ email
 * με κοινοποίηση στο ΠΑΛΙΟ: και οι δύο θυρίδες ανήκουν στο ίδιο άτομο, και
 * αν την αλλαγή δεν τη ζήτησε εκείνο, το παλιό γραμματοκιβώτιο είναι το μόνο
 * που θα το μάθει. Ίδιο κέλυφος με το welcome (υπογραφή IT).
 */
export interface EmailChangedOwed {
  years: number[]          // εκκρεμή έτη, π.χ. [2025, 2026]
  amount: number           // σύνολο σε €
  memberFullName: string   // για την αιτιολογία κατάθεσης
  claimUrl: string         // «Έκανα την κατάθεση» (ίδιος σύνδεσμος με την υπενθύμιση συνδρομής)
}

export function emailChangedEmailHtml(
  firstName: string, oldEmail: string, newEmail: string, signerName = 'Culture for Change — IT',
  owed?: EmailChangedOwed | null,
): { subject: string; html: string } {
  const esc = (s: string) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  // Με την ευκαιρία της αλλαγής: αν εκκρεμούν συνδρομές, μια ευγενική
  // υπενθύμιση με τα ίδια στοιχεία πληρωμής και το ίδιο κουμπί που στέλνει
  // το Finance — όχι δεύτερο «μήνυμα πίεσης», ένα απλό σημείωμα.
  const owedSection = owed && owed.years.length ? `
<tr><td class="px" style="padding:28px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΜΕ ΤΗΝ ΕΥΚΑΙΡΙΑ</td></tr>
  <tr>
    <td class="px" style="padding:12px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 16px 0;">Αφού ενημερώναμε τα στοιχεία σου, είδαμε ότι στο Μητρώο εκκρεμεί η συνδρομή σου για ${owed.years.length > 1 ? `τα έτη ${esc(owed.years.join(' και '))}` : `το έτος ${esc(String(owed.years[0]))}`}. Η ετήσια συνδρομή είναι το πιο άμεσο στήριγμα της δράσης του δικτύου — αν μπορείς να την τακτοποιήσεις, θα το εκτιμήσουμε πολύ. Αν έχεις ήδη πληρώσει, αγνόησε αυτή την παράγραφο ή απάντησέ μας για να το ελέγξουμε.</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:0 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:16px 20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#2D2D2D;mso-line-height-rule:exactly;">
          <p style="margin:0 0 6px 0;"><strong>Ποσό:</strong> ${esc(String(owed.amount))},00 €</p>
          <p style="margin:0 0 6px 0;"><strong>Τράπεζα:</strong> ALPHA BANK</p>
          <p style="margin:0 0 6px 0;"><strong>IBAN:</strong> <span style="white-space:nowrap;">GR71 0140 1420 1420 0232 0005 140</span></p>
          <p style="margin:0 0 6px 0;"><strong>Δικαιούχος:</strong> Culture for Change — Σωματείο</p>
          <p style="margin:0;"><strong>Αιτιολογία:</strong> ${esc(owed.memberFullName)} — Συνδρομή</p>
        </td></tr>
      </table>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td class="btn" align="center" bgcolor="#FF8B6A" style="background-color:#FF8B6A;border-radius:999px;">
            <a href="${owed.claimUrl}" style="display:block;padding:16px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:20px;font-weight:bold;color:#2D2D2D;text-decoration:none;border-radius:999px;mso-line-height-rule:exactly;">Έκανα την κατάθεση — ανέβασε το αποδεικτικό ✓</a>
          </td>
        </tr>
      </table>
      <p style="margin:12px 0 0 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:#8A8A8A;">Μόλις καταχωρηθεί η πληρωμή σου θα λάβεις την απόδειξή σου με email, στο νέο σου email.</p>
    </td>
  </tr>
` : ''
  const html = `<!DOCTYPE html>
<html lang="el">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>Το email σου άλλαξε — Culture for Change</title>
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
<span style="display:none;font-size:1px;color:#F5F0EB;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">Το email του λογαριασμού σου στο Culture for Change άλλαξε σε ${esc(newEmail)}.</span>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;">
<tr><td align="center" style="padding:32px 12px 48px 12px;">

<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:600px;max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E5E7EB;">

  <!-- Header -->
  <tr>
    <td class="px" style="background-color:#FF8B6A;padding:36px 48px 32px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr>
          <td style="font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:16px;letter-spacing:1.6px;color:#FFFFFF;font-weight:bold;mso-line-height-rule:exactly;">CULTURE FOR CHANGE</td>
        </tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr>
          <td class="h1" style="font-family:Arial,Helvetica,sans-serif;font-size:30px;line-height:36px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">ΤΟ EMAIL ΣΟΥ ΑΛΛΑΞΕ</td>
        </tr>
      </table>
    </td>
  </tr>

  <!-- Body -->
  <tr>
    <td class="px" style="padding:40px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Αγαπητή/αγαπητέ ${esc(greetingName(firstName))},</p>
      <p style="margin:0 0 20px 0;">Το email του λογαριασμού σου ως μέλος του <strong>Culture For Change</strong> άλλαξε. Το στέλνουμε και στις δύο διευθύνσεις, για να το ξέρεις όπου κι αν διαβάζεις.</p>
    </td>
  </tr>

  <tr>
    <td class="px" style="padding:8px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:16px 20px 4px 20px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΠΑΛΙΟ</td></tr>
        <tr><td style="padding:0 20px 12px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;text-decoration:line-through;mso-line-height-rule:exactly;">${esc(oldEmail)}</td></tr>
        <tr><td style="padding:0 20px 4px 20px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΝΕΟ</td></tr>
        <tr><td style="padding:0 20px 16px 20px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${esc(newEmail)}</td></tr>
      </table>
    </td>
  </tr>

<tr><td class="px" style="padding:28px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΤΙ ΑΛΛΑΖΕΙ ΓΙΑ ΣΕΝΑ</td></tr>
  <tr>
    <td class="px" style="padding:12px 48px 0 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Συνδέεσαι πλέον με το <strong>νέο</strong> email στο <a href="https://cultureforchange.net/login" style="color:#C9552F;text-decoration:underline;">cultureforchange.net/login</a> — ο κωδικός σου μένει ίδιος. Το παλιό δεν συνδέεται πια.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Ο σύνδεσμος «Πρώτη Σύνδεση» / επαναφοράς κωδικού πάει στο νέο email.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Το newsletter των μελών και οι ενημερώσεις του δικτύου έρχονται στο νέο email.</td></tr>
<tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:#2D2D2D;padding:0 0 10px 0;">•&nbsp;&nbsp;Οι αποδείξεις που έχεις ήδη λάβει μένουν ως έχουν — ιστορικά έγγραφα.</td></tr>
      </table>
    </td>
  </tr>

${owedSection}
<tr><td class="px" style="padding:28px 48px 4px 48px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:16px;letter-spacing:1.4px;color:#FF8B6A;font-weight:bold;mso-line-height-rule:exactly;">ΔΕΝ ΤΟ ΖΗΤΗΣΕΣ ΕΣΥ;</td></tr>
  <tr>
    <td class="px" style="padding:12px 48px 8px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#F5F0EB;border-radius:16px;">
        <tr><td style="padding:16px 20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:#2D2D2D;mso-line-height-rule:exactly;">⚠️ Αν δεν ζήτησες εσύ αυτή την αλλαγή, απάντησε σε αυτό το email <strong>αμέσως</strong> — θα την αναιρέσουμε και θα ελέγξουμε τον λογαριασμό σου.</td></tr>
      </table>
    </td>
  </tr>

  <!-- Signature -->
  <tr>
    <td class="px" style="padding:32px 48px 0 48px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:26px;color:#2D2D2D;mso-line-height-rule:exactly;">
      <p style="margin:0 0 20px 0;">Είμαστε στη διάθεσή σου για οτιδήποτε χρειαστείς — απάντησε σε αυτό το email αν έχεις ερωτήσεις.</p>
      <p style="margin:0;">Φιλικά,</p>
    </td>
  </tr>
  <tr>
    <td class="px" style="padding:16px 48px 40px 48px;">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
        <tr><td height="1" style="height:1px;line-height:1px;font-size:0;background-color:#E5E7EB;">&nbsp;</td></tr>
        <tr><td height="20" style="height:20px;line-height:20px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:24px;color:#2D2D2D;font-weight:bold;mso-line-height-rule:exactly;">${esc(signerName)}</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#5A5A5A;mso-line-height-rule:exactly;">IT - Culture for Change</td></tr>
        <tr><td height="6" style="height:6px;line-height:6px;font-size:0;">&nbsp;</td></tr>
        <tr><td style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;mso-line-height-rule:exactly;"><a href="mailto:it@cultureforchange.net" style="color:#C9552F;text-decoration:underline;">it@cultureforchange.net</a></td></tr>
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
        <tr><td align="center" style="font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#A0A0A0;mso-line-height-rule:exactly;">Δίκτυο Culture for Change — Αθήνα, Ελλάδα<br>Λαμβάνεις αυτό το email επειδή άλλαξε το email του λογαριασμού σου ως μέλος.</td></tr>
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
  return { subject: 'Το email του λογαριασμού σου στο Culture for Change άλλαξε', html }
}
