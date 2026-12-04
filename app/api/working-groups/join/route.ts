import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { verifyToken } from '@/lib/auth'
import { workingGroupJoinLimiter, getRateLimitErrorMessage } from '@/lib/rateLimiter'
import { checkCsrf } from '@/lib/csrf'
import { strapiFetch } from '@/lib/strapiFetch'
import { confidentialityBubble } from '@/lib/emailDisclaimer'

const RESEND_API_KEY = process.env.RESEND_API_KEY
const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN

async function strapi(path: string, method: string = 'GET', data?: any) {
  const res = await strapiFetch(`${STRAPI_URL}/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${STRAPI_API_TOKEN}`,
      ...(data !== undefined && { 'Content-Type': 'application/json' }),
    },
    ...(data !== undefined && { body: JSON.stringify({ data }) }),
    cache: 'no-store',
  })
  let json: any = null
  try { json = await res.json() } catch { /* 204 */ }
  return { ok: res.ok, status: res.status, json }
}

/**
 * ΤΟ ΑΙΤΗΜΑ ΓΙΝΕΤΑΙ ΕΓΓΡΑΦΗ, ΚΑΙ ΜΕΤΑ ΓΡΑΜΜΑ.
 *
 * Ως τις 2/12/2026 το «Αίτημα Συμμετοχής» έστελνε email στον συντονιστή και
 * τελείωνε: το αίτημα ζούσε σε ΕΝΑ inbox, κανείς δεν έβλεπε τι εκκρεμεί και
 * τίποτα δεν κατέγραφε ποιος αποφάσισε.
 *
 * Η ΣΕΙΡΑ: πρώτα η εγγραφή. Αν πέσει το γράμμα, το αίτημα φαίνεται στη
 * σελίδα διαχείρισης της ομάδας· αν γινόταν το αντίστροφο, ένα γράμμα που
 * έφυγε χωρίς εγγραφή θα ήταν αίτημα που δεν υπάρχει πουθενά.
 *
 * ΕΝΑ ΕΚΚΡΕΜΕΣ ΑΝΑ ΜΕΛΟΣ ΑΝΑ ΟΜΑΔΑ: σύνθετος μοναδικός περιορισμός δεν
 * εκφράζεται σε schema.json του Strapi, άρα ο έλεγχος ζει εδώ.
 */
async function recordRequest(groupSlug: string, memberDocId: string, message: string) {
  if (!STRAPI_URL || !STRAPI_API_TOKEN || !groupSlug) {
    return { recorded: false as const, reason: 'χωρίς ομάδα' }
  }
  const g = await strapi(
    `/working-groups?filters[Slug][$eq]=${encodeURIComponent(groupSlug)}&pagination[limit]=1&fields[0]=Slug`)
  const groupDocId = g.json?.data?.[0]?.documentId
  if (!groupDocId) return { recorded: false as const, reason: 'η ομάδα δεν βρέθηκε' }

  const dup = await strapi(
    `/working-group-join-requests?filters[Group][documentId][$eq]=${encodeURIComponent(groupDocId)}`
    + `&filters[Member][documentId][$eq]=${encodeURIComponent(memberDocId)}`
    + '&filters[Status][$eq]=pending&pagination[limit]=1&fields[0]=Status')
  if (dup.ok && (dup.json?.data || []).length > 0) {
    return { recorded: false as const, duplicate: true as const, reason: 'υπάρχει ήδη εκκρεμές αίτημα' }
  }

  const created = await strapi('/working-group-join-requests', 'POST', {
    Group: { connect: [groupDocId] },
    Member: { connect: [memberDocId] },
    Status: 'pending',
    Message: message.slice(0, 4000),
    RequestedAt: new Date().toISOString(),
  })
  return created.ok
    ? { recorded: true as const }
    : { recorded: false as const, reason: `HTTP ${created.status}` }
}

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
    const rateLimitResult = workingGroupJoinLimiter.check(ip)
    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { error: getRateLimitErrorMessage(rateLimitResult.resetTime) },
        { status: 429 }
      )
    }

    // Verify session
    const cookieStore = await cookies()
    const sessionCookie = cookieStore.get('session')

    if (!sessionCookie) {
      return NextResponse.json(
        { error: 'Πρέπει να είσαι συνδεδεμένος/η' },
        { status: 401 }
      )
    }

    const decoded = verifyToken(sessionCookie.value)
    if (!decoded || decoded.type !== 'session') {
      return NextResponse.json(
        { error: 'Μη έγκυρη συνεδρία' },
        { status: 401 }
      )
    }

    if (!RESEND_API_KEY) {
      console.error('RESEND_API_KEY is not set')
      return NextResponse.json(
        { error: 'Η υπηρεσία email δεν είναι διαμορφωμένη' },
        { status: 500 }
      )
    }

    const { coordinatorEmail, groupName, messageBody, userName, userEmail, userProfileUrl, groupSlug } = await request.json()

    // Validate required fields
    if (!coordinatorEmail || !groupName || !messageBody || !userName || !userEmail) {
      return NextResponse.json(
        { error: 'Λείπουν απαραίτητα πεδία' },
        { status: 400 }
      )
    }

    /* Η εγγραφή ΠΡΙΝ το γράμμα — και η αποτυχία της δεν ακυρώνει το γράμμα:
       ο συντονιστής ειδοποιείται έτσι κι αλλιώς, όπως πριν. */
    const record = await recordRequest(String(groupSlug || ''), decoded.memberId, String(messageBody || ''))
    if ('duplicate' in record && record.duplicate) {
      return NextResponse.json(
        { error: 'Έχεις ήδη ένα αίτημα σε αναμονή για αυτή την ομάδα.' },
        { status: 409 }
      )
    }

    // Send email via Resend
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'Culture for Change <noreply@cultureforchange.net>',
        reply_to: userEmail,
        to: [coordinatorEmail],
        cc: ['hello@cultureforchange.net', userEmail],
        // ΤΟ ΘΕΜΑ ΕΙΝΑΙ ΑΠΛΟ ΚΕΙΜΕΝΟ, ΟΧΙ HTML.
        // Το escapeHtml ανήκει στο σώμα· εδώ έστελνε «Digital Transformation
        // &amp; AI» στην οθόνη του παραλήπτη (αναφορά μέλους 2/12/2026).
        subject: `Αίτημα Συμμετοχής στην Ομάδα Εργασίας: ${groupName} — ${userName}`,
        html: `
          <!DOCTYPE html>
          <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width, initial-scale=1.0">
            </head>
            <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f7fafc;">
              <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff;">
                <!-- Header -->
                <div style="background-color: #FF8B6A; padding: 30px 20px; text-align: center; border-radius: 24px 24px 0 0;">
                  <div style="background-color: white; display: inline-block; padding: 15px 30px; border-radius: 16px;">
                    <h1 style="color: #2d3748; margin: 0; font-size: 20px;">CULTURE FOR CHANGE</h1>
                  </div>
                </div>

                <!-- Content -->
                <div style="padding: 40px 30px;">
                  <h2 style="color: #2d3748; font-size: 22px; margin-bottom: 10px;">
                    Αίτημα Συμμετοχής
                  </h2>
                  <p style="color: #718096; font-size: 14px; margin-bottom: 25px;">
                    Ομάδα Εργασίας: <strong>${escapeHtml(groupName)}</strong>
                  </p>

                  <div style="background-color: #f7fafc; padding: 20px; border-radius: 12px; margin-bottom: 25px; border-left: 4px solid #FF8B6A;">
                    <p style="color: #2d3748; font-size: 15px; line-height: 1.7; margin: 0; white-space: pre-line;">${escapeHtml(messageBody)}</p>
                  </div>

                  ${userProfileUrl ? `
                  <div style="text-align: center; margin: 30px 0;">
                    <a href="${escapeHtml(userProfileUrl)}"
                       style="display: inline-block; background-color: #FF8B6A; color: #ffffff; text-decoration: none; padding: 12px 30px; border-radius: 50px; font-size: 14px; font-weight: 600;">
                      Προβολή Προφίλ
                    </a>
                  </div>
                  ` : ''}
                </div>

                <!-- Footer -->
                <div style="background-color: #f7fafc; padding: 20px; text-align: center; border-radius: 0 0 24px 24px;">
                  <p style="color: #718096; font-size: 12px; margin: 0;">
                    Αυτό το email στάλθηκε μέσω της πλατφόρμας Culture for Change
                  </p>
                  <p style="color: #718096; font-size: 12px; margin: 8px 0 0 0;">
                    <a href="https://cultureforchange.net" style="color: #FF8B6A; text-decoration: none;">cultureforchange.net</a>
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
      console.error('Failed to send join request email:', errorText)
      return NextResponse.json(
        { error: 'Αποτυχία αποστολής email. Παρακαλώ δοκίμασε ξανά.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      /* Αν η εγγραφή δεν γράφτηκε, το λέει: το γράμμα έφυγε, αλλά το αίτημα
         ΔΕΝ θα φαίνεται στη σελίδα της ομάδας. */
      recorded: record.recorded,
      recordNote: record.recorded ? null : record.reason,
    })
  } catch (error) {
    console.error('Working group join request error:', error)
    return NextResponse.json(
      { error: 'Σφάλμα κατά την αποστολή. Παρακαλώ δοκίμασε ξανά.' },
      { status: 500 }
    )
  }
}
