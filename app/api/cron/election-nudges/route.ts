import { NextRequest, NextResponse } from 'next/server'
import { recordRun, cronAuthorized, triggerOf, type RunNote } from '@/lib/ocRunLog'
import { deliverDueNudges } from '@/lib/electionNudgeDelivery'

export const maxDuration = 300

/**
 * Η ημερήσια παράδοση των μηνυμάτων «θα ήθελα να σε δω στο ΔΣ». 10:00 UTC.
 *
 * ΓΡΑΦΤΗΚΕ ΠΡΩΤΑ ΩΡΙΑΙΟ ΚΑΙ ΗΤΑΝ ΛΑΘΟΣ: το πακέτο είναι Hobby, όπου ένα
 * ωριαίο cron ΡΙΧΝΕΙ το deployment — στις 27/9/2026 μπλόκαρε κάθε build για
 * επτά ώρες. Το έπιασε το __tests__/unit/cronSchedule.test.ts, που διαβάζει
 * το πραγματικό vercel.json.
 *
 * ΚΑΙ ΤΕΛΙΚΑ ΕΙΝΑΙ ΚΑΛΥΤΕΡΟ ΕΤΣΙ: όταν όλα τα γράμματα φεύγουν την ΙΔΙΑ ώρα
 * της ημέρας, η ώρα άφιξης δεν λέει απολύτως τίποτα για τη στιγμή που
 * γράφτηκε το μήνυμα. Το παράθυρο των 3-18 ωρών κρατά τον ρόλο του: εγγυάται
 * ότι ένα μήνυμα δεν προλαβαίνει την ΑΜΕΣΩΣ επόμενη εκτέλεση, άρα δεν
 * φτάνει λίγες ώρες μετά τη γραφή του.
 *
 * Το τίμημα, ρητά: η παράδοση αργεί ως μιάμιση μέρα αντί για ως 18 ώρες.
 *
 * Όλη η λογική ζει στο lib ώστε να μπορεί να κληθεί και με το χέρι.
 */

const CRON_SECRET = process.env.CRON_SECRET

async function runJob(request: NextRequest, log: RunNote) {
  // Το `!CRON_SECRET` ΔΕΝ είναι περιττό: χωρίς τη μεταβλητή η σύγκριση γίνεται
  // με «Bearer undefined» και περνά όποιος το στείλει.
  if (!CRON_SECRET || request.headers.get('authorization') !== `Bearer ${CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const started = Date.now()
    const r = await deliverDueNudges()
    if (r.sent) log.note(`${r.sent} ${r.sent === 1 ? 'μήνυμα παραδόθηκε' : 'μηνύματα παραδόθηκαν'}`)
    if (r.failed) log.note(`${r.failed} δεν στάλθηκαν — δες [EMAIL-FAIL]`)
    if (r.noAddress) log.note(`${r.noAddress} μέλη χωρίς διεύθυνση email`)
    if (r.remaining) log.note(`${r.remaining} περιμένουν την επόμενη εκτέλεση`)
    if (!r.sent && !r.failed && !r.noAddress) log.note('κανένα μήνυμα προς παράδοση')
    return NextResponse.json({ success: true, ...r, seconds: Math.round((Date.now() - started) / 1000) })
  } catch (err) {
    console.error('[ELECTION-NUDGES] error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function GET(request: NextRequest) {
  if (!cronAuthorized(request)) return runJob(request, { note: () => {} })
  return recordRun('/api/cron/election-nudges', log => runJob(request, log), { trigger: triggerOf(request) })
}
