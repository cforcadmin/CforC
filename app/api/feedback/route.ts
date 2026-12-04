import { NextResponse } from 'next/server'
import { feedbackLimiter, getRateLimitErrorMessage } from '@/lib/rateLimiter'
import { checkCsrf } from '@/lib/csrf'
import { isRequestKind, isRequestCategory, guessCategory } from '@/lib/siteRequests'
import { strapiFetch } from '@/lib/strapiFetch'
import { confidentialityBubble } from '@/lib/emailDisclaimer'

const RESEND_API_KEY = process.env.RESEND_API_KEY

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

export async function POST(request: Request) {
  try {
    const csrfError = checkCsrf(request)
    if (csrfError) return NextResponse.json({ error: csrfError }, { status: 403 })

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] ||
               request.headers.get('x-real-ip') || 'unknown'
    const rateLimitResult = feedbackLimiter.check(ip)
    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { error: getRateLimitErrorMessage(rateLimitResult.resetTime) },
        { status: 429 }
      )
    }

    if (!RESEND_API_KEY) {
      console.error('RESEND_API_KEY is not set')
      return NextResponse.json(
        { error: 'Η υπηρεσία email δεν είναι διαμορφωμένη' },
        { status: 500 }
      )
    }

    const { message, senderName, senderEmail, pageUrl, kind, category } = await request.json()

    if (!message || !message.trim()) {
      return NextResponse.json(
        { error: 'Το μήνυμα είναι υποχρεωτικό' },
        { status: 400 }
      )
    }

    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'Culture for Change <noreply@cultureforchange.net>',
        reply_to: senderEmail || undefined,
        to: ['it@cultureforchange.net'],
        // Απλό κείμενο — δες working-groups/join: το escapeHtml μένει στο σώμα.
        subject: `Αναφορά / Πρόταση — ${senderName || 'Ανώνυμος επισκέπτης'}`,
        html: `
          <!DOCTYPE html>
          <html>
            <head><meta charset="utf-8"></head>
            <body style="margin:0;padding:0;font-family:Arial,sans-serif;background-color:#f7fafc;">
              <div style="max-width:600px;margin:0 auto;background-color:#ffffff;">
                <div style="background-color:#FF8B6A;padding:24px 20px;text-align:center;border-radius:24px 24px 0 0;">
                  <div style="background-color:white;display:inline-block;padding:12px 24px;border-radius:16px;">
                    <h1 style="color:#2d3748;margin:0;font-size:18px;">CULTURE FOR CHANGE</h1>
                  </div>
                </div>
                <div style="padding:30px;">
                  <h2 style="color:#2d3748;font-size:20px;margin-bottom:8px;">Αναφορά / Πρόταση Βελτίωσης</h2>
                  <p style="color:#718096;font-size:13px;margin-bottom:20px;">
                    ${senderName ? `Από: <strong>${escapeHtml(senderName)}</strong>` : 'Ανώνυμος επισκέπτης'}
                    ${senderEmail ? ` &lt;${escapeHtml(senderEmail)}&gt;` : ''}
                    ${pageUrl ? `<br>Σελίδα: <a href="${escapeHtml(pageUrl)}" style="color:#FF8B6A;">${escapeHtml(pageUrl)}</a>` : ''}
                  </p>
                  <div style="background-color:#f7fafc;padding:20px;border-radius:12px;border-left:4px solid #FF8B6A;">
                    <p style="color:#2d3748;font-size:15px;line-height:1.7;margin:0;white-space:pre-line;">${escapeHtml(message)}</p>
                  </div>
                </div>
                <div style="background-color:#f7fafc;padding:16px;text-align:center;border-radius:0 0 24px 24px;">
                  <p style="color:#718096;font-size:12px;margin:0;">
                    Αυτό το email στάλθηκε μέσω του feedback widget — <a href="https://cultureforchange.net" style="color:#FF8B6A;text-decoration:none;">cultureforchange.net</a>
                  </p>
                <div style="height:16px;line-height:16px;font-size:0;">&nbsp;</div>
                ${confidentialityBubble('cream')}
                </div>
              </div>
            </body>
          </html>
        `,
      }),
    })

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text()
      console.error('Failed to send feedback email:', errorText)
      return NextResponse.json(
        { error: 'Αποτυχία αποστολής. Δοκίμασε ξανά.' },
        { status: 500 }
      )
    }

    /**
     * ΚΑΙ ΣΤΟ ΜΗΤΡΩΟ, ΟΧΙ ΜΟΝΟ ΣΤΟ ΓΡΑΜΜΑΤΟΚΙΒΩΤΙΟ.
     *
     * Το email στο it@ μένει ακριβώς όπως ήταν — είναι η ειδοποίηση. Η
     * εγγραφή είναι η ΕΚΚΡΕΜΟΤΗΤΑ, που αποκτά κατάσταση και κλείνει από το OC.
     *
     * ΜΕΤΑ την αποστολή και ΠΟΤΕ μπλοκάροντάς την: αν το Strapi κοιμάται ή
     * απαντήσει 500, ο επισκέπτης δεν φταίει σε τίποτα και το μήνυμά του έχει
     * ήδη φύγει. Αποτυχία εδώ γράφεται στα logs και τελειώνει.
     */
    try {
      const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
      const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
      if (STRAPI_URL && STRAPI_API_TOKEN) {
        const res = await strapiFetch(`${STRAPI_URL}/api/site-requests`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${STRAPI_API_TOKEN}` },
          body: JSON.stringify({
            data: {
              Message: String(message).trim(),
              SenderName: String(senderName || '').trim() || null,
              SenderEmail: String(senderEmail || '').trim() || null,
              PageUrl: String(pageUrl || '').trim() || null,
              Source: 'feedback',
              // Ό,τι δεν αναγνωρίζεται πέφτει σε ασφαλή προεπιλογή: μια
              // αναφορά δεν χάνεται επειδή ήρθε άγνωστη τιμή από τη φόρμα.
              Kind: isRequestKind(kind) ? kind : 'bug',
              Category: isRequestCategory(category) ? category : guessCategory(pageUrl),
              Status: 'not-started',
              Archived: false,
              SubmittedAt: new Date().toISOString(),
            },
          }),
        })
        if (!res.ok) console.error('feedback: δεν καταγράφηκε στο Strapi —', res.status)
      }
    } catch (e) {
      console.error('feedback: δεν καταγράφηκε στο Strapi —', e instanceof Error ? e.message : e)
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Feedback submission error:', error)
    return NextResponse.json(
      { error: 'Σφάλμα κατά την αποστολή.' },
      { status: 500 }
    )
  }
}
