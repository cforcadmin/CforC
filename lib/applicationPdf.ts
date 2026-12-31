import { PDFDocument, rgb, degrees, PDFFont, PDFPage } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { readFile } from 'fs/promises'
import path from 'path'

/**
 * Η αίτηση εγγραφής σε PDF — ό,τι βλέπει το ΔΣ στην οθόνη της αίτησης,
 * σε ένα αρχείο που φεύγει από την οθόνη: για τον φάκελο του μέλους, για
 * συζήτηση εκτός OC, για το αρχείο του Σωματείου.
 *
 * Τυπογραφία, παλέτα και λογότυπο: ίδια με lib/receiptPdf.ts — ένα χέρι
 * γράφει όλα τα έντυπα του δικτύου.
 *
 * Η ΨΗΦΟΦΟΡΙΑ ΕΙΝΑΙ ΤΥΦΛΗ. Στο PDF μπαίνει μόνο το ΑΠΟΤΕΛΕΣΜΑ — κατάσταση,
 * ημερομηνία, ποιος αποφάσισε. Ποτέ η ψήφος κάθε έδρας, ούτε καν συγκεντρωτικά:
 * ίδιος κανόνας με την οθόνη, που δείχνει ποιοι ψήφισαν και όχι τι
 * (απόφαση Yoryos 29/12/2026).
 */

// Παλέτα design: όχι καθαρό μαύρο — μελάνι/γραφίτης + απαλά γκρι
const CORAL = rgb(1, 0.545, 0.416)
const INK = rgb(0.137, 0.122, 0.125)
const VALUE = rgb(0.263, 0.263, 0.263)
const MUTED = rgb(0.502, 0.502, 0.502)
const FAINT = rgb(0.62, 0.62, 0.62)
const BORDER = rgb(0.886, 0.894, 0.906)

const W = 595, H = 842, M = 48, RIGHT = W - M, COLW = W - 2 * M

const STATE_LABELS: Record<string, string> = {
  submitted: 'Εκκρεμεί ψήφιση',
  approved: 'Εγκρίθηκε',
  rejected: 'Απορρίφθηκε',
  completed: 'Ολοκληρώθηκε',
  expired: 'Έληξε',
}

/** Ό,τι χρειάζεται το PDF· ό,τι άλλο φέρνει η αίτηση αγνοείται. */
export interface ApplicationPdfData {
  id?: number | string
  FirstName?: string | null
  LastName?: string | null
  NameLatin?: string | null
  Profession?: string | null
  AgeRange?: string | null
  Gender?: string | null
  Disability?: string | null
  Education?: string | null
  EmploymentStatus?: string[] | null
  EmploymentDetails?: string | null
  Email?: string | null
  Phone?: string | null
  Address?: string | null
  ResidenceCity?: string | null
  ResidenceRegion?: string | null
  ActivityCityA?: string | null
  ActivityCityB?: string | null
  Website?: string | null
  Facebook?: string | null
  LinkedIn?: string | null
  Instagram?: string | null
  BoschProfile?: string | null
  Bio?: string | null
  BioEn?: string | null
  Experience?: string | null
  FieldsOfActivity?: string[] | null
  ActionFormats?: string[] | null
  AudienceGroups?: string[] | null
  Themes?: string[] | null
  Challenges?: string[] | null
  ProposedSolutions?: string | null
  NetworkContribution?: string | null
  PublishConsent?: string[] | null
  NewsletterOptIn?: boolean | null
  AcceptStatute?: boolean | null
  AcceptRegulation?: boolean | null
  AcceptPrivacy?: boolean | null
  ReceiptType?: string | null
  BoschAlumni?: string | null
  StartFellow?: string | null
  ApplicationState?: string | null
  SubmittedAt?: string | null
  DecisionDate?: string | null
  DecisionBy?: string | null
  DecisionNote?: string | null
  AssignedAM?: string | number | null
  Photo?: { url?: string; ext?: string; formats?: Record<string, { url?: string; ext?: string }> } | null
}

/** Ελληνικά κεφαλαία → λατινικά, για όνομα αρχείου. Τα ψηφιογράμματα πρώτα. */
const GR2LAT: [string, string][] = [
  ['ΝΤΖ', 'NTZ'], ['ΤΖ', 'TZ'], ['ΜΠ', 'MP'], ['ΝΤ', 'NT'], ['ΓΚ', 'GK'], ['ΓΓ', 'NG'], ['ΤΣ', 'TS'],
  ['ΟΥ', 'OY'], ['ΑΙ', 'AI'], ['ΕΙ', 'EI'], ['ΟΙ', 'OI'], ['ΕΥ', 'EF'], ['ΑΥ', 'AV'],
  ['Χ', 'CH'], ['Θ', 'TH'], ['Ψ', 'PS'],
  ['Α', 'A'], ['Β', 'V'], ['Γ', 'G'], ['Δ', 'D'], ['Ε', 'E'], ['Ζ', 'Z'], ['Η', 'I'], ['Ι', 'I'],
  ['Κ', 'K'], ['Λ', 'L'], ['Μ', 'M'], ['Ν', 'N'], ['Ξ', 'X'], ['Ο', 'O'], ['Π', 'P'], ['Ρ', 'R'],
  ['Σ', 'S'], ['Τ', 'T'], ['Υ', 'Y'], ['Φ', 'F'], ['Ω', 'O'],
]

/** Όνομα αρχείου: λατινικό, χωρίς κενά — το κατεβάζουν σε Windows και Mac.
 *  Το NameLatin της αίτησης ΔΕΝ είναι αξιόπιστα λατινικό (συμπληρώνεται από
 *  τον αιτούντα· στην αίτηση #179 ήταν ελληνικό), οπότε μεταγράφεται πάντα. */
export function applicationPdfFilename(a: ApplicationPdfData): string {
  const raw = [a.LastName, a.FirstName].filter(Boolean).join(' ')
  let out = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('el')
  for (const [g, l] of GR2LAT) out = out.split(g).join(l)
  const stem = out.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'aitisi'
  return `CforC-aitisi-${a.id ?? ''}-${stem}.pdf`.replace('--', '-')
}

export async function generateApplicationPdf(a: ApplicationPdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const fontDir = path.join(process.cwd(), 'assets', 'fonts')
  const reg = await doc.embedFont(await readFile(path.join(fontDir, 'LiberationSans-Regular.ttf')))
  const bold = await doc.embedFont(await readFile(path.join(fontDir, 'LiberationSans-Bold.ttf')))
  const logo = await doc.embedPng(await readFile(path.join(process.cwd(), 'assets', 'cforc-logo.png')))

  const pages: PDFPage[] = []
  let page: PDFPage
  let y = 0

  const newPage = () => { page = doc.addPage([W, H]); pages.push(page); y = H - M }
  const text = (t: string, x: number, yy: number, size: number, font: PDFFont, color = VALUE) =>
    page.drawText(t, { x, y: yy, size, font, color })
  const textR = (t: string, xr: number, yy: number, size: number, font: PDFFont, color = VALUE) =>
    page.drawText(t, { x: xr - font.widthOfTextAtSize(t, size), y: yy, size, font, color })
  /** Ετικέτες ενοτήτων με tracking, όπως στην απόδειξη */
  const tracked = (t: string, x: number, yy: number, size: number, font: PDFFont, color = MUTED, sp = 0.9) => {
    let cx = x
    for (const ch of t) { page.drawText(ch, { x: cx, y: yy, size, font, color }); cx += font.widthOfTextAtSize(ch, size) + sp }
  }
  const wrap = (t: string, font: PDFFont, size: number, maxW: number): string[] => {
    const out: string[] = []
    for (const para of String(t).split('\n')) {
      let line = ''
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const probe = line ? `${line} ${word}` : word
        if (font.widthOfTextAtSize(probe, size) <= maxW) line = probe
        else { if (line) out.push(line); line = word }
      }
      out.push(line)
    }
    return out
  }
  const need = (h: number) => { if (y - h < M + 28) newPage() }

  /** keepWith: ύψος του πρώτου πράγματος που ακολουθεί, ώστε η επικεφαλίδα
   *  να μη μένει ορφανή στο τέλος της σελίδας. */
  const section = (title: string, keepWith = 0) => {
    need(44 + keepWith); y -= 18
    tracked(title, M, y, 7.8, bold, INK, 1.1)
    y -= 7
    page.drawRectangle({ x: M, y, width: COLW, height: 0.8, color: BORDER })
    y -= 14
  }
  const LABELW = 150
  const row = (label: string, value: unknown) => {
    const v = value === null || value === undefined || value === '' ? '—' : String(value)
    const lines = wrap(v, reg, 9.6, COLW - LABELW)
    need(lines.length * 13 + 6)
    text(label, M, y, 8.8, reg, MUTED)
    lines.forEach((ln, i) => text(ln, M + LABELW, y - i * 13, 9.6, reg, VALUE))
    y -= Math.max(lines.length * 13, 13) + 4
  }
  const para = (label: string, value: unknown) => {
    const v = value === null || value === undefined || value === '' ? '—' : String(value)
    need(26)
    text(label, M, y, 8.8, reg, MUTED); y -= 15
    for (const ln of wrap(v, reg, 9.6, COLW)) { need(14); text(ln, M, y, 9.6, reg, VALUE); y -= 13.6 }
    y -= 6
  }
  const list = (v: string[] | null | undefined) => (Array.isArray(v) ? (v.length ? v.join(' · ') : '—') : '—')
  const dt = (s?: string | null) => s
    ? new Date(s).toLocaleString('el-GR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Athens' })
    : '—'
  const d = (s?: string | null) => s
    ? new Date(s).toLocaleDateString('el-GR', { timeZone: 'Europe/Athens' })
    : '—'
  const yesNo = (b?: boolean | null) => (b === true ? 'Ναι' : b === false ? 'Όχι' : '—')

  // ── Κεφαλίδα ──
  newPage()
  const logoW = 118, logoH = (logo.height / logo.width) * logoW
  page!.drawImage(logo, { x: M, y: y - logoH, width: logoW, height: logoH })
  let ly = y - logoH - 20
  text('Σωματείο Κοινωνικής και Πολιτισμικής Καινοτομίας', M, ly, 8.6, bold, VALUE); ly -= 14
  text('Λεωφόρος Αλεξάνδρας 48, ΤΚ 11473, Αθήνα', M, ly, 8.6, reg, MUTED); ly -= 14
  text('cultureforchange.net · hello@cultureforchange.net', M, ly, 8.6, reg, MUTED)

  const badge = 'ΑΙΤΗΣΗ ΕΓΓΡΑΦΗΣ'
  const bw = bold.widthOfTextAtSize(badge, 10.5) + badge.length * 0.8 + 30
  page!.drawRectangle({ x: RIGHT - bw, y: y - 27, width: bw, height: 27, color: CORAL })
  tracked(badge, RIGHT - bw + 15, y - 18, 10.5, bold, INK, 0.8)
  let ry = y - 44
  const meta: [string, string][] = [
    ['Αρ. αίτησης', String(a.id ?? '—')],
    ['Υποβολή', d(a.SubmittedAt)],
    ['Κατάσταση', STATE_LABELS[a.ApplicationState || ''] ?? (a.ApplicationState || '—')],
  ]
  const valColW = Math.max(...meta.map(([, v]) => bold.widthOfTextAtSize(v, 9.2)))
  const valX = RIGHT - valColW
  for (const [l, v] of meta) {
    text(v, valX, ry, 9.2, bold, INK); textR(l, valX - 14, ry, 8.8, reg, MUTED); ry -= 17
  }

  y = Math.min(ly, ry) - 18
  page!.drawRectangle({ x: M, y, width: COLW, height: 1.4, color: INK })
  y -= 8

  const fullName = [a.FirstName, a.LastName].filter(Boolean).join(' ')
  need(40); y -= 20
  text(fullName || '—', M, y, 17, bold, INK); y -= 16
  text(a.Profession || '—', M, y, 10, reg, MUTED); y -= 6

  // ── Ενότητες: ίδια σειρά με την οθόνη της αίτησης ──
  section('ΣΤΟΙΧΕΙΑ ΑΙΤΟΥΝΤΟΣ')
  row('Ονοματεπώνυμο', fullName)
  row('Όνομα (λατινικά)', a.NameLatin)
  row('Επάγγελμα', a.Profession)
  row('Ηλικιακή ομάδα', a.AgeRange)
  row('Φύλο', a.Gender)
  row('Αναπηρία', a.Disability)
  row('Εκπαίδευση', a.Education)
  row('Εργασιακή κατάσταση', list(a.EmploymentStatus))
  row('Λεπτομέρειες απασχόλησης', a.EmploymentDetails)

  section('ΕΠΙΚΟΙΝΩΝΙΑ ΚΑΙ ΤΟΠΟΣ')
  row('Email', a.Email)
  row('Τηλέφωνο', a.Phone)
  row('Διεύθυνση', a.Address)
  row('Πόλη διαμονής', a.ResidenceCity)
  row('Περιφέρεια', a.ResidenceRegion)
  row('Πόλη/εις δραστηριότητας', [a.ActivityCityA, a.ActivityCityB].filter(Boolean).join(' · '))
  row('Ιστοσελίδα', a.Website)
  row('Facebook', a.Facebook)
  row('LinkedIn', a.LinkedIn)
  row('Instagram', a.Instagram)
  row('Bosch Alumni profile', a.BoschProfile)

  section('ΠΡΟΦΙΛ')
  para('Βιογραφικό', a.Bio)
  para('Βιογραφικό (αγγλικά)', a.BioEn)
  para('Εμπειρία συνεργασίας', a.Experience)

  section('ΠΕΔΙΑ ΚΑΙ ΕΝΔΙΑΦΕΡΟΝΤΑ')
  row('Πεδία δραστηριότητας', list(a.FieldsOfActivity))
  row('Μορφές δράσεων', list(a.ActionFormats))
  row('Ομάδες κοινού', list(a.AudienceGroups))
  row('Θεματικές', list(a.Themes))
  row('Προκλήσεις', list(a.Challenges))
  para('Προτεινόμενες λύσεις', a.ProposedSolutions)
  row('Συνεισφορά στο δίκτυο', a.NetworkContribution)

  section('ΔΗΛΩΣΕΙΣ ΚΑΙ ΣΥΝΑΙΝΕΣΕΙΣ')
  row('Δημοσίευση στοιχείων', list(a.PublishConsent))
  row('Newsletter', yesNo(a.NewsletterOptIn))
  row('Αποδοχή καταστατικού', yesNo(a.AcceptStatute))
  row('Αποδοχή κανονισμού', yesNo(a.AcceptRegulation))
  row('Αποδοχή πολιτικής απορρήτου', yesNo(a.AcceptPrivacy))
  row('Τύπος απόδειξης', a.ReceiptType)
  row('Bosch Alumni', a.BoschAlumni)
  row('START Fellow', a.StartFellow)

  // Μόνο το αποτέλεσμα — δες τη σημείωση στην κορυφή του αρχείου.
  section('ΠΟΡΕΙΑ ΤΗΣ ΑΙΤΗΣΗΣ')
  row('Υποβλήθηκε', dt(a.SubmittedAt))
  row('Κατάσταση', STATE_LABELS[a.ApplicationState || ''] ?? (a.ApplicationState || '—'))
  row('Ημερομηνία απόφασης', dt(a.DecisionDate))
  row('Απόφαση από', a.DecisionBy)
  row('Σημείωση απόφασης', a.DecisionNote)
  row('Αριθμός μέλους (ΑΜ)', a.AssignedAM)

  // ── Φωτογραφία ──
  const fmt = a.Photo?.formats?.medium || a.Photo?.formats?.small || (a.Photo?.url ? a.Photo : null)
  if (fmt?.url) {
    let drawn = false
    try {
      const resp = await fetch(fmt.url)
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`)
      const bytes = new Uint8Array(await resp.arrayBuffer())
      const img = /png$/i.test(fmt.ext || '') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes)
      // Οριζόντια φωτογραφία με το πρόσωπο στο πλάι: γυρίζει όρθια εδώ, το
      // αρχείο στο Strapi δεν αλλάζει. (Δεν υπάρχει EXIF Orientation να
      // διαβαστεί — ελέγχθηκε στην αίτηση #179, 29/12/2026.)
      if (img.width > img.height) {
        const dispW = 300, dispH = (img.width / img.height) * dispW
        section('ΦΩΤΟΓΡΑΦΙΑ', dispH + 10)
        page!.drawImage(img, { x: M, y, width: dispH, height: dispW, rotate: degrees(-90) })
        y -= dispH + 8
      } else {
        const iw = Math.min(COLW, 320), ih = (img.height / img.width) * iw
        section('ΦΩΤΟΓΡΑΦΙΑ', ih + 10)
        page!.drawImage(img, { x: M, y: y - ih, width: iw, height: ih })
        y -= ih + 8
      }
      drawn = true
    } catch (err) {
      console.error('application pdf: photo failed', err)
    }
    // Μια αποτυχία κατεβάσματος δεν επιτρέπεται να μοιάζει με «δεν είχε
    // φωτογραφία»: το γράφει, δεν το σιωπά.
    if (!drawn) {
      section('ΦΩΤΟΓΡΑΦΙΑ')
      text('Η φωτογραφία υπάρχει στην αίτηση αλλά δεν κατέβηκε τη στιγμή της εξαγωγής.', M, y, 9.6, reg, MUTED)
      y -= 16
    }
  }

  // ── Υποσέλιδα ──
  const stamp = new Date().toLocaleString('el-GR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Athens' })
  pages.forEach((p, i) => {
    p.drawText(`Culture for Change · Αίτηση #${a.id ?? ''} · ${fullName}`, { x: M, y: 30, size: 7.6, font: reg, color: FAINT })
    const t = `Σελίδα ${i + 1} από ${pages.length} · Εξαγωγή ${stamp}`
    p.drawText(t, { x: RIGHT - reg.widthOfTextAtSize(t, 7.6), y: 30, size: 7.6, font: reg, color: FAINT })
  })

  return doc.save()
}
