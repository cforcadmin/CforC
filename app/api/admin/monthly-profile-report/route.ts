import { NextRequest, NextResponse } from 'next/server'
import { recordRun, cronAuthorized, triggerOf, type RunNote } from '@/lib/ocRunLog'
import { getSeatHolder } from '@/lib/ocRoles'
import { sendOcEmail, treasuryReminderEmailHtml, FINANCE_FROM, FINANCE_EMAIL } from '@/lib/ocEmails'
import { ocUrl } from '@/lib/siteUrl'
import { strapiFetch } from '@/lib/strapiFetch'
import { formatDateOnly } from '@/lib/dateOnly'
import { confidentialityBubble } from '@/lib/emailDisclaimer'

export const maxDuration = 60

/**
 * Μηνιαίο στιγμιότυπο μεγεθών λιστών.
 *
 * Το Sender επιστρέφει ΜΟΝΟ τον σημερινό αριθμό συνδρομητών — δεν κρατά
 * ιστορικό. Χωρίς αυτή την εγγραφή, καμία καμπύλη ανάπτυξης δεν μπορεί να
 * ανασυντεθεί αργότερα: κάθε μήνας που περνά χωρίς στιγμιότυπο χάνεται
 * οριστικά. Γι' αυτό τρέχει από την πρώτη μέρα, πριν χρειαστεί.
 */
async function captureListSnapshot(): Promise<string> {
  const key = process.env.SENDER_API_KEY
  const STRAPI = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
  if (!key) return 'no sender key'
  try {
    const res = await fetch('https://api.sender.net/v2/groups', {
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, cache: 'no-store',
    })
    if (!res.ok) return `sender ${res.status}`
    const json: any = await res.json()
    const find = (t: string) => (json.data || []).find((g: any) => g.title === t)
    const count = (g: any) => Number(g?.recipient_count ?? g?.subscribers_count ?? 0)

    // Και το μέγεθος του μητρώου, για να συγκρίνεται η λίστα με τα μέλη
    let membersTotal: number | null = null
    try {
      const m = await strapiFetch(`${STRAPI}/api/members?pagination[limit]=1&fields[0]=AM`, {
        headers: { Authorization: `Bearer ${process.env.STRAPI_API_TOKEN}` }, cache: 'no-store',
      })
      if (m.ok) membersTotal = (await m.json())?.meta?.pagination?.total ?? null
    } catch { /* προαιρετικό */ }

    const now = new Date()
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const payload = {
      Month: month,
      Paid: count(find('Paid')),
      External: count(find('External')),
      Media: count(find('Media')),
      Members: membersTotal,
      CapturedAt: now.toISOString(),
    }
    const dup = await strapiFetch(`${STRAPI}/api/list-snapshots?filters[Month][$eq]=${month}&pagination[limit]=1`, {
      headers: { Authorization: `Bearer ${process.env.STRAPI_API_TOKEN}` }, cache: 'no-store',
    })
    const existing = dup.ok ? (await dup.json())?.data?.[0] : null
    const w = await strapiFetch(`${STRAPI}/api/list-snapshots${existing ? '/' + existing.documentId : ''}`,
      {
        method: existing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.STRAPI_API_TOKEN}` },
        body: JSON.stringify({ data: payload }),
      },
    )
    return w.ok ? `${month}: paid ${payload.Paid} · external ${payload.External} · media ${payload.Media}` : `write ${w.status}`
  } catch (err) {
    console.error('[MONTHLY-REPORT] list snapshot failed:', err)
    return 'error'
  }
}

/**
 * Υπενθύμιση ταμείου στον/στην τρέχοντα Financer — τρέχει μαζί με τη μηνιαία
 * αναφορά, ΟΧΙ σε δικό της cron: το Vercel περιορίζει τα προγραμματισμένα
 * jobs, και η ώρα («0 9 1 * *») είναι ήδη ακριβώς αυτή που θέλουμε.
 * Best-effort: αν αποτύχει, δεν ρίχνει τη μηνιαία αναφορά.
 */
async function sendTreasuryReminder(): Promise<string> {
  try {
    const financer = await getSeatHolder('financer')
    if (!financer?.email) return 'no financer seat'

    const STRAPI = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
    let last: { amount: string; date: string } | null = null
    try {
      const r = await strapiFetch(`${STRAPI}/api/treasury-balances?sort=AsOf:desc&pagination[limit]=1`, {
        headers: { Authorization: `Bearer ${process.env.STRAPI_API_TOKEN}` }, cache: 'no-store',
      })
      const row = r.ok ? (await r.json())?.data?.[0] : null
      if (row) {
        last = {
          amount: Number(row.Bank).toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          date: formatDateOnly(row.AsOf),
        }
      }
    } catch { /* η συλλογή μπορεί να μην υπάρχει ακόμη */ }

    const now = new Date()
    const monthLabel = `${GREEK_MONTHS[now.getMonth()]} ${now.getFullYear()}`
    const firstName = (financer.name || '').trim().split(' ')[0] || ''
    const tpl = treasuryReminderEmailHtml(
      firstName, monthLabel, last,
      ocUrl('members'),
    )
    // ΣΤΗ ΘΥΡΙΔΑ ΤΗΣ ΕΔΡΑΣ, ΟΧΙ στο προσωπικό email του ανθρώπου.
    //
    // Ως την 1/10/2026 πήγαινε στο `financer.email`. Μια υπενθύμιση της
    // ΘΕΣΗΣ που φτάνει σε προσωπικό γραμματοκιβώτιο χάνεται μόλις αλλάξει
    // ο κάτοχος, και κανείς άλλος δεν μπορεί να την πιάσει. Το όνομα μένει
    // στον χαιρετισμό — η θυρίδα είναι ούτως ή άλλως δική του/της.
    const sent = await sendOcEmail(FINANCE_EMAIL, tpl.subject, tpl.html, {
      from: FINANCE_FROM, replyTo: FINANCE_EMAIL,
    })
    return sent ? `sent to ${FINANCE_EMAIL}` : 'send failed'
  } catch (err) {
    console.error('[MONTHLY-REPORT] treasury reminder failed:', err)
    return 'error'
  }
}

const STRAPI_URL = process.env.STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
const RESEND_API_KEY = process.env.RESEND_API_KEY
const CRON_SECRET = process.env.CRON_SECRET

// Greek month names for the email subject
const GREEK_MONTHS = [
  'Ιανουάριος', 'Φεβρουάριος', 'Μάρτιος', 'Απρίλιος', 'Μάιος', 'Ιούνιος',
  'Ιούλιος', 'Αύγουστος', 'Σεπτέμβριος', 'Οκτώβριος', 'Νοέμβριος', 'Δεκέμβριος',
]

async function runJob(request: NextRequest, log: RunNote) {
  try {
    // Verify cron secret. Without the `!CRON_SECRET` guard a missing env var
    // turns the check into `Bearer undefined` — which anyone can send.
    const authHeader = request.headers.get('authorization')
    if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    if (!STRAPI_URL || !STRAPI_API_TOKEN || !RESEND_API_KEY) {
      console.error('[MONTHLY-REPORT] Missing environment variables')
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }

    // Calculate previous month's date range
    const now = new Date()
    const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)

    const startISO = prevMonthStart.toISOString()
    const endISO = prevMonthEnd.toISOString()

    const monthName = GREEK_MONTHS[prevMonthStart.getMonth()]
    const year = prevMonthStart.getFullYear()

    // Query Strapi for change logs in the previous month
    const logsUrl = `${STRAPI_URL}/api/profile-change-logs?filters[changedAt][$gte]=${encodeURIComponent(startISO)}&filters[changedAt][$lte]=${encodeURIComponent(endISO)}&pagination[pageSize]=100&sort=changedAt:asc`

    const logsResponse = await fetch(logsUrl, {
      headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` },
    })

    if (!logsResponse.ok) {
      const errorText = await logsResponse.text()
      console.error('[MONTHLY-REPORT] Failed to fetch logs:', errorText)
      return NextResponse.json({ error: 'Failed to fetch change logs' }, { status: 500 })
    }

    const logsData = await logsResponse.json()
    const logs = logsData.data || []

    // Query Strapi for new newsletter subscribers in the previous month
    const subsUrl = `${STRAPI_URL}/api/newsletter-subscribers?filters[ConfirmedAt][$gte]=${encodeURIComponent(startISO)}&filters[ConfirmedAt][$lte]=${encodeURIComponent(endISO)}&pagination[pageSize]=100&sort=ConfirmedAt:asc`

    const subsResponse = await fetch(subsUrl, {
      headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` },
    })

    let newSubscribers: any[] = []
    if (subsResponse.ok) {
      const subsData = await subsResponse.json()
      newSubscribers = subsData.data || []
    } else {
      console.error('[MONTHLY-REPORT] Failed to fetch subscribers:', await subsResponse.text())
    }

    if (logs.length === 0 && newSubscribers.length === 0) {
      console.log('[MONTHLY-REPORT] No profile changes or new subscribers in previous month')
      log.note(`${monthName} ${year}: καμία αλλαγή προφίλ`)
      return NextResponse.json({ message: 'No changes to report', month: `${monthName} ${year}` })
    }

    // Each log entry is already one-per-member-per-month (merged on update)
    // Build summary lines directly
    const summaryLines: string[] = []

    for (const log of logs) {
      const name = log.memberName || 'Άγνωστο μέλος'
      const fields = (log.changedFields || '').trim()
      const d = new Date(log.changedAt)
      const lastUpdated = `${d.getDate()}/${d.getMonth() + 1}`
      summaryLines.push(`${name} — ${fields} (τελευταία ενημέρωση: ${lastUpdated})`)
    }

    // Build HTML email
    const profileListItems = summaryLines.map(line => {
      const escaped = line
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      return `<li style="margin-bottom: 8px; color: #2d3748;">${escaped}</li>`
    }).join('\n')

    const subscriberListItems = newSubscribers.map(sub => {
      const email = (sub.Email || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const first = (sub.FirstName || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const last = (sub.LastName || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      const fullName = [first, last].filter(Boolean).join(' ')
      const d = new Date(sub.ConfirmedAt)
      const date = `${d.getDate()}/${d.getMonth() + 1}`
      return `<li style="margin-bottom: 8px; color: #2d3748;">${email}${fullName ? ` — ${fullName}` : ''} (${date})</li>`
    }).join('\n')

    const profileSection = logs.length > 0 ? `
              <p style="color: #4a5568; font-size: 16px; line-height: 1.6; margin-bottom: 20px;">
                Κατά τη διάρκεια του μήνα <strong>${monthName} ${year}</strong>, τα παρακάτω μέλη ενημέρωσαν το προφίλ τους:
              </p>

              <ul style="list-style: disc; padding-left: 20px; font-size: 15px; line-height: 1.8;">
                ${profileListItems}
              </ul>

              <div style="background-color: #f7fafc; padding: 16px; border-radius: 8px; margin-top: 24px;">
                <p style="margin: 0; color: #2d3748; font-size: 15px;">
                  <strong>Σύνολο αλλαγών προφίλ:</strong> ${logs.length} μέλη
                </p>
              </div>
    ` : `
              <p style="color: #718096; font-size: 15px; margin-bottom: 20px;">
                Δεν υπήρξαν αλλαγές προφίλ τον ${monthName} ${year}.
              </p>
    `

    const subscriberSection = newSubscribers.length > 0 ? `
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 30px 0;">

              <h2 style="color: #2d3748; font-size: 18px; margin-bottom: 16px;">Νέοι Συνδρομητές Newsletter</h2>
              <p style="color: #4a5568; font-size: 15px; line-height: 1.6; margin-bottom: 16px;">
                Τον ${monthName} ${year} εγγράφηκαν <strong>${newSubscribers.length}</strong> νέοι συνδρομητές:
              </p>

              <ul style="list-style: disc; padding-left: 20px; font-size: 15px; line-height: 1.8;">
                ${subscriberListItems}
              </ul>
    ` : ''

    const htmlBody = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f7fafc;">
          <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff;">
            <div style="background-color: #FF6B4A; padding: 30px 20px; text-align: center; border-radius: 24px 24px 0 0;">
              <h1 style="color: #ffffff; margin: 0; font-size: 20px;">Μηνιαία Αναφορά</h1>
              <p style="color: #ffffff; margin: 8px 0 0; font-size: 16px; opacity: 0.9;">${monthName} ${year}</p>
            </div>

            <div style="padding: 30px;">
              <h2 style="color: #2d3748; font-size: 18px; margin-bottom: 16px;">Αλλαγές Προφίλ Μελών</h2>
              ${profileSection}
              ${subscriberSection}
            </div>

            <div style="background-color: #f7fafc; padding: 20px; text-align: center; border-radius: 0 0 24px 24px;">
              <p style="color: #718096; font-size: 13px; margin: 0;">
                Αυτόματη αναφορά από το Culture for Change
              </p>
            <div style="height:16px;line-height:16px;font-size:0;">&nbsp;</div>
            ${confidentialityBubble('cream')}
            </div>
          </div>
        </body>
      </html>
    `

    // Build CSV attachments
    const attachments: { filename: string; content: string }[] = []

    if (logs.length > 0) {
      const csvHeader = 'Μέλος,Email,Αλλαγμένα Πεδία,Τελευταία Ενημέρωση'
      const csvRows = logs.map((log: any) => {
        const name = (log.memberName || '').replace(/"/g, '""')
        const email = (log.memberEmail || '').replace(/"/g, '""')
        const fields = (log.changedFields || '').replace(/"/g, '""')
        const d = new Date(log.changedAt)
        const date = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
        return `"${name}","${email}","${fields}","${date}"`
      })
      const csvContent = [csvHeader, ...csvRows].join('\n')
      attachments.push({
        filename: `profile-changes-${monthName}-${year}.csv`,
        content: Buffer.from('\uFEFF' + csvContent, 'utf-8').toString('base64'),
      })
    }

    if (newSubscribers.length > 0) {
      const subsCsvHeader = 'Email,Όνομα,Επώνυμο,Ημερομηνία Εγγραφής'
      const subsCsvRows = newSubscribers.map((sub: any) => {
        const email = (sub.Email || '').replace(/"/g, '""')
        const first = (sub.FirstName || '').replace(/"/g, '""')
        const last = (sub.LastName || '').replace(/"/g, '""')
        const d = new Date(sub.ConfirmedAt)
        const date = `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`
        return `"${email}","${first}","${last}","${date}"`
      })
      const subsCsvContent = [subsCsvHeader, ...subsCsvRows].join('\n')
      attachments.push({
        filename: `new-subscribers-${monthName}-${year}.csv`,
        content: Buffer.from('\uFEFF' + subsCsvContent, 'utf-8').toString('base64'),
      })
    }

    // Send email via Resend
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: 'no-reply@cultureforchange.net',
        to: ['media@cultureforchange.net'],
        cc: ['it@cultureforchange.net', 'communication@cultureforchange.net'],
        subject: `Μηνιαία Αναφορά — ${monthName} ${year}`,
        html: htmlBody,
        attachments,
      }),
    })

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text()
      console.error('[MONTHLY-REPORT] Failed to send email:', errorText)
      return NextResponse.json({ error: 'Failed to send email' }, { status: 500 })
    }

    console.log(`[MONTHLY-REPORT] Sent report for ${monthName} ${year}: ${logs.length} profile changes, ${newSubscribers.length} new subscribers`)

    // Awaited: un-awaited side effects πεθαίνουν με το πάγωμα της συνάρτησης
    const treasury = await sendTreasuryReminder()
    console.log(`[MONTHLY-REPORT] treasury reminder: ${treasury}`)

    const snapshot = await captureListSnapshot()
    console.log(`[MONTHLY-REPORT] list snapshot: ${snapshot}`)

    log.note(`${monthName} ${year}: ${logs.length} αλλαγές, ${newSubscribers.length} νέοι συνδρομητές`)
    return NextResponse.json({
      success: true,
      month: `${monthName} ${year}`,
      profileChanges: logs.length,
      newSubscribers: newSubscribers.length,
      treasuryReminder: treasury,
      listSnapshot: snapshot,
    })
  } catch (error) {
    console.error('[MONTHLY-REPORT] Error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

/**
 * Το περίβλημα καταγραφής. Ο έλεγχος μυστικού γίνεται ΠΡΙΝ από αυτό ώστε μια
 * ανεπιτυχής κλήση να μη γράφει «εκτέλεση» στο ημερολόγιο.
 */
export async function GET(request: NextRequest) {
  if (!cronAuthorized(request)) return runJob(request, { note: () => {} })
  return recordRun('/api/admin/monthly-profile-report', log => runJob(request, log), { trigger: triggerOf(request) })
}
