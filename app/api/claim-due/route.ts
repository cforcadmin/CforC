import { NextRequest, NextResponse } from 'next/server'
import { verifyToken } from '@/lib/auth'
import { sendOcEmail, FINANCE_FROM, FINANCE_EMAIL } from '@/lib/ocEmails'
import { strapiFetch } from '@/lib/strapiFetch'

/**
 * «Κατέθεσα ό,τι όφειλα από το εξοδολόγιο» — από τον σύνδεσμο του email.
 *
 * Σημειώνει DueClaimedAt, αποθηκεύει το ΥΠΟΧΡΕΩΤΙΚΟ αποδεικτικό (DueReceipt)
 * και ειδοποιεί το finance@ ώστε να το επιβεβαιώσει ο Ταμίας — η είσπραξη
 * γίνεται ΕΣΟΔΟ μόνο μετά από ανθρώπινη επιβεβαίωση, όχι με το που πατηθεί
 * ένα κουμπί.
 *
 * Auth: το signed claim-due token. Δεν απαιτεί λογαριασμό.
 * Body: multipart FormData { token, receipt }.
 */

const STRAPI_URL = process.env.STRAPI_URL || process.env.NEXT_PUBLIC_STRAPI_URL
const STRAPI_API_TOKEN = process.env.STRAPI_API_TOKEN
const MAX_RECEIPT_BYTES = 10 * 1024 * 1024
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

const eur = (n: number) => `${n.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`

export async function POST(request: NextRequest) {
  if (!STRAPI_URL || !STRAPI_API_TOKEN) {
    return NextResponse.json({ ok: false, error: 'not configured' }, { status: 500 })
  }

  let token = ''
  let receipt: File | null = null
  try {
    const fd = await request.formData()
    token = String(fd.get('token') || '')
    const f = fd.get('receipt')
    receipt = f instanceof File && f.size > 0 ? f : null
  } catch {
    return NextResponse.json({ ok: false, error: 'bad request' }, { status: 400 })
  }

  const decoded = verifyToken(token)
  if (!decoded || decoded.type !== 'claim-due') {
    return NextResponse.json({ ok: false, error: 'invalid token' }, { status: 401 })
  }
  // Υποχρεωτικό, με ΜΗΝΥΜΑ: το «422» μόνο του στέλνει τον άνθρωπο να μαντέψει
  if (!receipt) {
    return NextResponse.json(
      { ok: false, error: 'receipt required', message: 'Χρειάζεται το αποδεικτικό της κατάθεσης' },
      { status: 422 })
  }
  if (!ALLOWED_TYPES.includes(receipt.type)) {
    return NextResponse.json(
      { ok: false, error: 'bad type', message: 'Επιτρέπονται PDF ή εικόνες (JPG/PNG/WebP)' },
      { status: 422 })
  }
  if (receipt.size > MAX_RECEIPT_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'too large', message: 'Το αρχείο ξεπερνά τα 10MB' },
      { status: 422 })
  }

  try {
    const res = await strapiFetch(`${STRAPI_URL}/api/expense-claims/${decoded.claimId}`,
      { headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` }, cache: 'no-store' })
    const claim = res.ok ? (await res.json())?.data : null
    if (!claim) return NextResponse.json({ ok: false, error: 'not found' }, { status: 404 })

    const due = Number(claim.DueFromMember) || 0
    if (due <= 0) {
      return NextResponse.json(
        { ok: false, error: 'nothing due', message: 'Δεν εκκρεμεί ποσό για αυτό το εξοδολόγιο' },
        { status: 409 })
    }
    if (claim.DueSettledAt) {
      // Ήδη κλεισμένο: δεν είναι σφάλμα του ανθρώπου, δεν το λέμε σαν σφάλμα
      return NextResponse.json({ ok: true, alreadySettled: true })
    }

    const ext = receipt.type === 'application/pdf' ? 'pdf'
      : receipt.type === 'image/png' ? 'png'
      : receipt.type === 'image/webp' ? 'webp' : 'jpg'
    const uploadForm = new FormData()
    uploadForm.append('files', receipt, `apodeiksi_${claim.ClaimNumber}_${Date.now()}.${ext}`)
    const up = await strapiFetch(`${STRAPI_URL}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${STRAPI_API_TOKEN}` },
      body: uploadForm,
    })
    if (!up.ok) {
      // ΔΕΝ σημειώνουμε «δήλωσε» χωρίς το αποδεικτικό: θα έμοιαζε τακτοποιημένο
      console.error('claim-due: upload failed', up.status)
      return NextResponse.json(
        { ok: false, error: 'upload failed', message: 'Το αρχείο δεν ανέβηκε. Δοκίμασε ξανά.' },
        { status: 502 })
    }
    const uploaded = await up.json()
    const receiptId = uploaded?.[0]?.id ?? null

    const put = await strapiFetch(`${STRAPI_URL}/api/expense-claims/${claim.documentId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${STRAPI_API_TOKEN}` },
      body: JSON.stringify({ data: { DueClaimedAt: new Date().toISOString(), ...(receiptId && { DueReceipt: receiptId }) } }),
    })
    if (!put.ok) {
      console.error('claim-due: store failed', put.status)
      return NextResponse.json(
        { ok: false, error: 'store failed', message: 'Δεν αποθηκεύτηκε η δήλωση. Δοκίμασε ξανά.' },
        { status: 502 })
    }

    // Ειδοποίηση — best effort: η δήλωση έχει ήδη καταγραφεί και δεν
    // ξεγράφεται επειδή έπεσε ο πάροχος email.
    try {
      const notified = await sendOcEmail(
        FINANCE_EMAIL,
        `Αποδεικτικό για το εξοδολόγιο ${claim.ClaimNumber} — ${eur(due)}`,
        `<p>Το μέλος <strong>${String(claim.MemberName || '')}</strong> δήλωσε ότι κατέθεσε <strong>${eur(due)}</strong> για το εξοδολόγιο <strong>${String(claim.ClaimNumber || '')}</strong> και ανέβασε αποδεικτικό.</p>
         <p>Επιβεβαίωσέ το από το OC → Εξοδολόγια ώστε να καταχωρηθεί ως έσοδο.</p>`,
        { from: FINANCE_FROM, replyTo: FINANCE_EMAIL },
      )
      // Το `sendOcEmail` γυρίζει false αντί να ρίξει: μια σιωπηλή αποτυχία
      // εδώ σημαίνει ότι το αποδεικτικό κάθεται και κανείς δεν το ξέρει.
      if (!notified) console.error('claim-due: finance notice not sent', claim.ClaimNumber)
    } catch (e) {
      console.error('claim-due: finance notice failed', e)
    }

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('claim-due: failed', e)
    return NextResponse.json(
      { ok: false, error: 'server error', message: 'Κάτι πήγε στραβά. Δοκίμασε ξανά.' },
      { status: 500 })
  }
}
