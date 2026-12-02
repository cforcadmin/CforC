'use client'

import { useCallback, useEffect, useState } from 'react'
import ConfirmationModal from '@/components/ConfirmationModal'
import { monthLabel, monthNameAcc as monthName, shiftMonth, currentMonthAthens } from '@/lib/ocMonths'

/**
 * Εξοδολόγια που περιμένουν πληρωμή — πλακίδιο δίπλα στο Ταμείο.
 *
 * Δείχνει ΤΟ ΠΟΣΟ πρώτα: αυτό είναι που πρέπει να φύγει από τον λογαριασμό.
 * Μέσα στο popup υπάρχουν τα στοιχεία κατάθεσης (δικαιούχος, IBAN) ώστε ο/η
 * Financer να ανοίξει το e-banking χωρίς να ψάξει πουθενά αλλού, και το
 * κουμπί «Επιβεβαίωση κατάθεσης →» που ανοίγει ποσό + αιτιολόγηση και,
 * με το δεύτερο κλικ, σημειώνει την πληρωμή και σταματά τις υπενθυμίσεις.
 */

interface PaidClaim {
  id: string
  claimNumber: string
  memberName: string
  payable: number
  /** Τι κατατέθηκε — < payable σε μερική πληρωμή, > payable σε υπερπληρωμή */
  paidAmount: number
  paymentNote: string | null
  paidAt: string
  paidBy: string | null
  /** Οφειλή του μέλους προς το σωματείο, όταν η εκκαθάριση γύρισε ανάποδα */
  due?: number | null
  dueClaimedAt?: string | null
  dueSettledAt?: string | null
  dueReceiptUrl?: string | null
  pdfUrl: string | null
  folderUrl: string | null
}

/** Σύντομη μορφή για τις λίστες μήνα (υποβλήθηκαν / πληρώθηκαν) */
interface BriefClaim {
  id: string
  claimNumber: string
  memberName: string
  payable: number
  submittedAt: string
  paidAt: string | null
  state: 'submitted' | 'paid' | 'cancelled'
  pdfUrl: string | null
  folderUrl: string | null
}

interface PendingClaim {
  id: string
  claimNumber: string
  memberName: string
  memberEmail: string | null
  payable: number
  submittedAt: string
  waitingDays: number | null
  eventLabel: string
  accountHolder: string
  bankName: string | null
  iban: string
  folderUrl: string | null
  pdfUrl: string | null
  remindersSent: number
}

const money = (n: number) => n.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const age = (d: number | null) => (d === null ? '—' : d === 0 ? 'σήμερα' : d === 1 ? 'χθες' : `${d} ημέρες`)
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' })

/**
 * Τιμή που αντιγράφεται με ένα κλικ — δικαιούχος και IBAN.
 *
 * Ο/η Financer έχει ανοιχτό το e-banking δίπλα: η αντιγραφή με το χέρι από
 * ένα IBAN 27 χαρακτήρων είναι ακριβώς το σημείο όπου γίνονται τα λάθη.
 * Αντιγράφουμε ΧΩΡΙΣ κενά, όπως το θέλει η τράπεζα.
 */
function CopyValue({ value, label, mono, display, valueClass }: {
  value: string; label: string; mono?: boolean; display?: string; valueClass?: string
}) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Σε browser χωρίς δικαίωμα clipboard το κείμενο μένει επιλέξιμο με το χέρι
    }
  }
  return (
    <button type="button" onClick={copy}
      title={`Αντιγραφή — ${label}`}
      aria-label={`Αντιγραφή ${label}: ${value}`}
      className={`group inline-flex items-center gap-1.5 text-left rounded-lg px-1.5 -mx-1.5 py-0.5 hover:bg-coral/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-coral transition-colors ${
        mono ? 'font-mono break-all' : ''
      }`}>
      <span className={`notranslate ${valueClass || 'text-charcoal dark:text-gray-100'}`}>{display || value}</span>
      <span className={`text-xs whitespace-nowrap ${copied ? 'text-green-700 dark:text-green-300 font-bold' : 'text-coral dark:text-coral-light opacity-0 group-hover:opacity-100 group-focus:opacity-100'}`}>
        {copied ? '✓ αντιγράφηκε' : 'αντιγραφή'}
      </span>
    </button>
  )
}

export default function OcExpenseClaims() {
  const [data, setData] = useState<{
    pending: PendingClaim[]; total: number; canPay: boolean
    paidThisMonth: PaidClaim[]; paidThisMonthTotal: number; month: string; isCurrentMonth: boolean
    thisMonthSubmitted: BriefClaim[]; lastMonth: string; lastMonthSubmitted: BriefClaim[]
  } | null>(null)
  // Ο μήνας των ΠΛΗΡΩΜΕΝΩΝ. Χωρίς αυτόν, τον Ιανουάριο δεν υπήρχε τρόπος να
  // δει κανείς τι πληρώθηκε τον Δεκέμβριο — και η μερική ή η υπερβάλλουσα
  // πληρωμή φαίνεται ΜΟΝΟ εδώ: το PDF στο Drive γράφει για πάντα το ζητούμενο.
  const [month, setMonth] = useState<string>(() => currentMonthAthens())
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /**
   * Το βήμα επιβεβαίωσης πριν το «Πληρώθηκε»: ποσό (προσυμπληρωμένο με
   * όσο ζητά το εξοδολόγιο, αλλάζει μόνο προς τα κάτω) και προαιρετική
   * αιτιολόγηση. Μέχρι τώρα ένα κλικ έστελνε email «ολόκληρο το ποσό» —
   * ακόμη κι όταν ο/η Financer είχε καταθέσει λιγότερα.
   */
  const [confirmPay, setConfirmPay] = useState<{ id: string; amount: string; note: string } | null>(null)
  // Δεύτερη πύλη: η υπερπληρωμή δεν μπλοκάρεται, αλλά δεν φεύγει ούτε με ένα
  // κλικ. Κρατάμε ΟΛΟΚΛΗΡΟ το εξοδολόγιο, όχι το id: το παράθυρο δείχνει και
  // τα δύο ποσά, και η πληρωμή φεύγει από εδώ χωρίς δεύτερη αναζήτηση.
  const [confirmOver, setConfirmOver] = useState<{ claim: PendingClaim; amount: number; note: string } | null>(null)
  // Διόρθωση οφειλής: η εκκαθάριση ήταν μονόδρομη και ένα λάθος ποσό
  // απαιτούσε επέμβαση στη βάση. Ανοίγει ΜΟΝΟ όσο το μέλος δεν έχει πληρώσει.
  const [fixDue, setFixDue] = useState<{ id: string; amount: string; note: string; notify: boolean } | null>(null)
  const [settle, setSettle] = useState<{ id: string; date: string } | null>(null)

  const load = useCallback(() => {
    fetch(`/api/oc/expense-claims?month=${encodeURIComponent(month)}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d) return
        setData({
          pending: d.pending || [], total: d.total || 0, canPay: !!d.canPay,
          paidThisMonth: d.paidThisMonth || [], paidThisMonthTotal: d.paidThisMonthTotal || 0,
          month: d.month || '', isCurrentMonth: !!d.isCurrentMonth,
          thisMonthSubmitted: d.thisMonthSubmitted || [],
          lastMonth: d.lastMonth || '', lastMonthSubmitted: d.lastMonthSubmitted || [],
        })
      })
      .catch(() => { /* σιωπηλά — το πλακίδιο απλώς δεν εμφανίζεται */ })
  }, [month])
  useEffect(() => { load() }, [load])

  /** «1.234,56» ή «1234.56» → 1234.56· NaN όταν δεν είναι ποσό */
  const parseAmount = (s: string) => Number(String(s).trim().replace(/\./g, '').replace(',', '.').replace(/[^\d.]/g, '') || 'x')
  const parseAmountLoose = (s: string) => {
    // Δέχεται και «120.50» (τελεία ως δεκαδικό) και «1.234,56» (ελληνική μορφή).
    // ΤΟ ΜΕΙΟΝ ΚΡΑΤΙΕΤΑΙ ΧΩΡΙΣΤΑ: το `[^\d.]` το έτρωγε, οπότε «-30» γινόταν
    // «30» — χρέωση 30 € θα καταχωρούνταν ως πληρωμή 30 €, στην ανάποδη
    // κατεύθυνση και χωρίς καμία ένδειξη.
    const t = String(s).trim()
    const neg = /^-/.test(t)
    const body = t.replace(/^-\s*/, '')
    const v = /,/.test(body) ? parseAmount(body) : Number(body.replace(/[^\d.]/g, '') || 'x')
    return Number.isFinite(v) ? (neg ? -v : v) : v
  }

  async function correctDue(c: PaidClaim, amount: number, note: string, notify: boolean) {
    setBusy(c.id)
    setError(null)
    try {
      const res = await fetch('/api/oc/expense-claims', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, action: 'correct-due', amount, note, notify }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Αποτυχία')
      setFixDue(null)
      // Η σιωπή δεν είναι επιβεβαίωση: λέμε ΑΝ έφυγε γράμμα και αν απέτυχε
      if (notify && json?.emailSent === false) {
        setError(`Το ποσό διορθώθηκε σε ${money(json.due)} €, αλλά το email ΔΕΝ στάλθηκε — το μέλος βλέπει ακόμη το παλιό.`)
      }
      load()
    } catch (err: any) {
      setError(err?.message || 'Κάτι πήγε στραβά')
    } finally {
      setBusy(null)
    }
  }

  /**
   * ΕΙΣΠΡΑΞΗ ΟΦΕΙΛΗΣ — εκδίδει παραστατικό, άρα ΚΑΙΕΙ αριθμό σειράς.
   *
   * Δεν ξεγίνεται: η ΑΠ. ΕΙΣ. είναι ενιαία σειρά. Γι' αυτό η οθόνη λέει
   * ΠΡΙΝ τι ακριβώς θα συμβεί, και μετά λέει τι ΕΓΙΝΕ — αριθμό απόδειξης,
   * αν γράφτηκε στο ΕΣΟΔΑ, αν έφυγε το γράμμα. Η σιωπή δεν είναι επιτυχία.
   */
  async function settleDue(c: PaidClaim, paymentDate: string) {
    setBusy(c.id)
    setError(null)
    try {
      const res = await fetch('/api/oc/expense-claims', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: c.id, action: 'settle-due', paymentDate }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Αποτυχία')
      setSettle(null)
      const gaps: string[] = []
      if (json?.sheetSynced === false) gaps.push('ΔΕΝ γράφτηκε στο ΕΣΟΔΑ (πορτοκαλί «χειροκίνητα»)')
      if (json?.emailSent === false) gaps.push('ΔΕΝ στάλθηκε το email με την απόδειξη')
      if (gaps.length) {
        setError(`Εκδόθηκε η ΑΠ. ΕΙΣ. ${json?.receiptNumber} για ${money(json?.due || 0)} €, αλλά: ${gaps.join(' · ')}.`)
      }
      load()
    } catch (err: any) {
      setError(err?.message || 'Κάτι πήγε στραβά')
    } finally {
      setBusy(null)
    }
  }

  async function markPaid(claim: PendingClaim, amount: number, note: string, gate: { allowOver?: boolean; allowDue?: boolean } = {}) {
    setBusy(claim.id)
    setError(null)
    setConfirmOver(null)
    try {
      const res = await fetch('/api/oc/expense-claims', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // Το `allowOver` ταξιδεύει ΜΟΝΟ από το παράθυρο επιβεβαίωσης: ο
        // server αρνείται ποσό πάνω από το εξοδολόγιο χωρίς αυτό.
        body: JSON.stringify({ id: claim.id, action: 'paid', amount, note: note.trim() || undefined, ...(gate.allowOver && { allowOver: true }), ...(gate.allowDue && { allowDue: true }) }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Αποτυχία')
      setConfirmPay(null)
      if (json?.emailSent === false) {
        setError(json?.due
          ? `Η χρέωση του ${json?.claimNumber || claim.claimNumber} καταχωρήθηκε, αλλά το email ΔΕΝ στάλθηκε — το μέλος δεν ξέρει ότι οφείλει.`
          : `Η πληρωμή του ${json?.claimNumber || claim.claimNumber} καταχωρήθηκε, αλλά το email στο μέλος ΔΕΝ στάλθηκε.`)
      } else if (json?.renameWarning) {
        setError(json.renameWarning)
      }
      load()
    } catch (err: any) {
      setError(err?.message || 'Κάτι πήγε στραβά')
    } finally {
      setBusy(null)
    }
  }

  /**
   * Επανάληψη αρχειοθέτησης στο Drive.
   *
   * Η αρχειοθέτηση στην υποβολή είναι best-effort: αν πέσει το Apps Script, το
   * εξοδολόγιο περνά αλλά τα παραστατικά δεν φτάνουν ποτέ — και το email προς
   * το finance@ φεύγει χωρίς τον σύνδεσμο. Τίποτα δεν χάνεται (τα συνημμένα
   * μένουν στη Βιβλιοθήκη), οπότε η επανάληψη είναι πλήρης.
   */
  async function reArchive(id: string) {
    setBusy(id)
    setError(null)
    try {
      const res = await fetch('/api/oc/expense-claims', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, action: 'archive' }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Αποτυχία')
      if (json?.missingAttachments) {
        setError(`Αρχειοθετήθηκε, αλλά ${json.missingAttachments} συνημμένο/α δεν κατέβηκαν.`)
      }
      load()
    } catch (err: any) {
      setError(err?.message || 'Κάτι πήγε στραβά')
    } finally {
      setBusy(null)
    }
  }

  // Το πλακίδιο μένει πάντα στη θέση του: το «κανένα αυτόν τον μήνα» είναι
  // κι αυτό απάντηση, και ο/η Financer δεν χρειάζεται να αναρωτιέται αν
  // χάθηκε κάτι. Μόνο όσο φορτώνει δεν υπάρχει.
  if (!data) return null
  const oldest = data.pending[0]
  const quiet = data.pending.length === 0
  const emptyMonth = data.thisMonthSubmitted.length === 0 && data.paidThisMonth.length === 0

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-coral rounded-2xl w-full sm:w-60"
        aria-haspopup="dialog"
      >
        <div className={`relative rounded-2xl shadow-sm p-5 flex flex-col h-full hover:shadow-md transition-shadow border ${
          quiet
            ? 'bg-white dark:bg-gray-800 border-transparent hover:border-coral/40'
            : 'bg-amber-50 dark:bg-amber-900/25 border-amber-300 dark:border-amber-700'
        }`}>
          {!quiet && (
            <span className="absolute -top-2 -right-2 min-w-6 h-6 px-1.5 rounded-full bg-amber-500 text-white text-xs font-bold flex items-center justify-center shadow">
              {data.pending.length}
            </span>
          )}
          <span className="text-3xl font-bold text-charcoal dark:text-gray-100 notranslate">
            {emptyMonth ? '—' : `${money(quiet ? data.paidThisMonthTotal : data.total)} €`}
          </span>
          <span className="text-sm text-gray-600 dark:text-gray-300 mt-1 leading-snug">
            {emptyMonth
              ? 'Εξοδολόγια'
              : quiet
                ? 'Εξοδολόγια που πληρώθηκαν'
                : data.pending.length === 1 ? 'Εξοδολόγιο προς πληρωμή' : 'Εξοδολόγια προς πληρωμή'}
          </span>
          <span className={`text-xs mt-0.5 font-medium ${quiet ? 'text-coral dark:text-coral-light' : 'text-amber-700 dark:text-amber-300'}`}>
            {emptyMonth
              ? `κανένα τον ${monthName(data.month)} →`
              : quiet
                ? `τον ${monthName(data.month)} · ${data.paidThisMonth.length} →`
                : `⚠ ${oldest.memberName.split(' ')[0]} περιμένει ${age(oldest.waitingDays)} →`}
          </span>
        </div>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" role="dialog" aria-modal="true">
          <div className="menu-glass rounded-3xl p-6 sm:p-8 w-full max-w-3xl max-h-[85vh] overflow-y-auto animate-flyIn">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <h3 className="text-xl font-bold text-charcoal dark:text-gray-100">Εξοδολόγια προς πληρωμή</h3>
                <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                  {data.pending.length > 0
                    ? <>Σύνολο <span className="font-bold notranslate">{money(data.total)} €</span> σε {data.pending.length}{' '}
                       {data.pending.length === 1 ? 'εξοδολόγιο' : 'εξοδολόγια'}.</>
                    : <>Κανένα εξοδολόγιο δεν περιμένει πληρωμή.</>}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)}
                className="text-sm font-bold text-charcoal dark:text-gray-200 hover:text-coral">Κλείσιμο</button>
            </div>

            {error && (
              <div className="rounded-2xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/20 p-4 mb-5">
                <p className="text-sm font-bold text-charcoal dark:text-gray-100">{error}</p>
              </div>
            )}

            <div className="space-y-4">
              {data.pending.map(c => (
                <div key={c.id} className="rounded-2xl border border-gray-200 dark:border-gray-600 bg-white/60 dark:bg-gray-800/60 p-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <span className="font-bold text-charcoal dark:text-gray-100">{c.memberName}</span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 ml-2 notranslate">{c.claimNumber}</span>
                    </div>
                    {/* Φαίνεται «1.234,56 €», αντιγράφεται «1234,56»: χωρίς
                        σύμβολο και χωρίς διαχωριστικό χιλιάδων, όπως το
                        δέχεται η φόρμα του e-banking */}
                    <CopyValue
                      value={c.payable.toFixed(2).replace('.', ',')}
                      display={`${money(c.payable)} €`}
                      label="ποσό"
                      valueClass="text-xl font-bold text-charcoal dark:text-gray-100"
                    />
                  </div>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">{c.eventLabel}</p>
                  <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                    Περιμένει {age(c.waitingDays)}
                    {c.remindersSent > 0 && ` · ${c.remindersSent} ${c.remindersSent === 1 ? 'υπενθύμιση' : 'υπενθυμίσεις'}`}
                  </p>

                  <div className="mt-3 rounded-xl bg-[#F5F0EB] dark:bg-gray-700 p-3">
                    <p className="text-xs font-bold tracking-wide text-gray-500 dark:text-gray-400">ΓΙΑ ΤΗΝ ΚΑΤΑΘΕΣΗ</p>
                    <div className="text-sm mt-1 flex flex-wrap items-center gap-x-2">
                      <CopyValue value={c.accountHolder} label="δικαιούχος" />
                      {c.bankName && <span className="text-gray-500 dark:text-gray-400">· {c.bankName}</span>}
                    </div>
                    <div className="text-sm">
                      {/* Διαβάζεται σε τετράδες, αντιγράφεται χωρίς κενά */}
                      <CopyValue value={c.iban} display={c.iban.replace(/(.{4})/g, '$1 ').trim()} label="IBAN" mono />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 mt-4">
                    {c.pdfUrl && (
                      <a href={c.pdfUrl} target="_blank" rel="noopener noreferrer"
                        className="text-sm font-bold text-coral dark:text-coral-light hover:underline">Το εξοδολόγιο ↗</a>
                    )}
                    {c.folderUrl ? (
                      <a href={c.folderUrl} target="_blank" rel="noopener noreferrer"
                        className="text-sm font-bold text-coral dark:text-coral-light hover:underline">Παραστατικά ↗</a>
                    ) : (
                      /* Χωρίς φάκελο σημαίνει ότι η αρχειοθέτηση ΑΠΕΤΥΧΕ στην
                         υποβολή — σιωπηλά. Χωρίς αυτή την ένδειξη, ο/η Financer
                         πληρώνει εξοδολόγιο του οποίου τα παραστατικά δεν
                         υπάρχουν πουθενά στο Drive. */
                      <span className="inline-flex items-center gap-2 text-sm text-amber-800 dark:text-amber-200">
                        <span title="Τα παραστατικά δεν ανέβηκαν στο Drive κατά την υποβολή">
                          Δεν αρχειοθετήθηκε
                        </span>
                        {data.canPay && (
                          <button type="button" onClick={() => reArchive(c.id)} disabled={busy === c.id}
                            className="rounded-full border border-amber-500 px-3 py-1 text-xs font-bold hover:bg-amber-500/10 disabled:opacity-50">
                            {busy === c.id ? 'Ανεβαίνει…' : 'Επανάληψη'}
                          </button>
                        )}
                      </span>
                    )}
                    {c.memberEmail && (
                      <a href={`mailto:${c.memberEmail}`}
                        className="text-sm text-gray-600 dark:text-gray-300 hover:underline">{c.memberEmail}</a>
                    )}
                    {data.canPay && confirmPay?.id !== c.id && (
                      <button type="button"
                        onClick={() => setConfirmPay({ id: c.id, amount: c.payable.toFixed(2).replace('.', ','), note: '' })}
                        disabled={busy === c.id}
                        className="ml-auto bg-coral text-white font-bold rounded-full px-5 py-2 text-sm hover:bg-coral/90 transition-colors disabled:opacity-50">
                        {busy === c.id ? 'Καταχώρηση…' : 'Επιβεβαίωση κατάθεσης →'}
                      </button>
                    )}
                  </div>
                  {data.canPay && confirmPay?.id !== c.id && (
                    <p className="mt-2 text-xs text-gray-500 dark:text-gray-400 text-right">
                      Δεν καταχωρεί τίποτα ακόμη: ανοίγει το ποσό (μπορείς να το μειώσεις) και προαιρετική αιτιολόγηση· η πληρωμή και το email φεύγουν με το επόμενο κουμπί.
                    </p>
                  )}

                  {data.canPay && confirmPay?.id === c.id && (() => {
                    const amt = parseAmountLoose(confirmPay.amount)
                    // Το πάνω όριο ΕΦΥΓΕ από το `valid`: η υπερπληρωμή είναι
                    // σπάνια αλλά υπαρκτή, και μπλοκαρισμένη θα σήμαινε ότι ο/η
                    // Financer καταχωρεί ψέματα για να περάσει η οθόνη.
                    // Το ΜΗΔΕΝ είναι έγκυρο: εξοδολόγιο που κλείνει χωρίς να
                    // φύγουν χρήματα. Μόνο το αρνητικό και το άδειο μένουν έξω.
                    // ΑΡΝΗΤΙΚΟ = το μέλος οφείλει. Δεν είναι πληρωμή με μείον:
                    // κλείνει στα 0 στα έξοδα και γεννά απαίτηση.
                    const amountOk = Number.isFinite(amt)
                    const due = amountOk && amt < -0.004
                    const partial = amountOk && !due && amt < c.payable - 0.004
                    const over = amountOk && amt > c.payable + 0.004
                    // Με ποσό 0 η αιτιολόγηση είναι ΥΠΟΧΡΕΩΤΙΚΗ: είναι η μόνη
                    // εξήγηση που θα πάρει το μέλος. Χωρίς αυτήν το γράμμα λέει
                    // «έκλεισε χωρίς κατάθεση» και σωπαίνει στο «γιατί».
                    const needsNote = amountOk && (amt === 0 || due) && !confirmPay.note.trim()
                    const valid = amountOk && !needsNote
                    return (
                      <div className="mt-4 rounded-xl border border-coral/40 bg-coral/5 dark:bg-coral/10 p-4">
                        <p className="text-sm font-bold text-charcoal dark:text-gray-100">Επιβεβαίωση κατάθεσης</p>
                        <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                          Το μέλος θα λάβει email με το ποσό που γράφεις εδώ. Άλλαξέ το αν κατέθεσες άλλο ποσό από όσο ζητά το εξοδολόγιο.
                        </p>
                        <div className="mt-3 flex flex-wrap items-end gap-3">
                          <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                            Ποσό που κατατέθηκε (€)
                            <input type="text" inputMode="decimal" value={confirmPay.amount}
                              onChange={e => setConfirmPay(p => p && ({ ...p, amount: e.target.value }))}
                              aria-invalid={!amountOk}
                              className={`mt-1 block w-36 rounded-lg border px-3 py-2 text-base font-bold text-charcoal dark:text-gray-100 bg-white dark:bg-gray-800 notranslate ${
                                amountOk ? 'border-gray-300 dark:border-gray-600' : 'border-red-500'
                              }`} />
                          </label>
                          <span className="text-xs text-gray-500 dark:text-gray-400 pb-2.5 notranslate">
                            εξοδολόγιο: {money(c.payable)} €
                          </span>
                        </div>
                        {!amountOk && (
                          <p className="text-xs text-red-600 dark:text-red-400 mt-1.5">
                            Γράψε ποσό — αριθμό. Αρνητικό σημαίνει ότι οφείλει το μέλος.
                          </p>
                        )}
                        {/* Υπερπληρωμή: ΠΡΟΕΙΔΟΠΟΙΗΣΗ, όχι φράγμα. Το κουμπί
                            μένει ενεργό και η δεύτερη πύλη είναι το παράθυρο. */}
                        {over && (
                          <p className="text-xs text-amber-800 dark:text-amber-200 mt-1.5 font-bold">
                            Πάνω από το εξοδολόγιο κατά {money(amt - c.payable)} € — το εξοδολόγιο ζητά {money(c.payable)} €. Θα ζητηθεί επιβεβαίωση.
                          </p>
                        )}
                        {/* Στο ΜΗΔΕΝ το email δεν συγκρίνει ποσά — λέει «δεν έγινε
                            κατάθεση» και δείχνει την αιτιολόγηση ως τη ΜΟΝΗ εξήγηση.
                            Χωρίς αυτήν, το μέλος μένει με ένα «γιατί» αναπάντητο. */}
                        {due && (
                          <p className={`text-xs mt-1.5 ${needsNote ? 'text-red-600 dark:text-red-400' : 'text-amber-800 dark:text-amber-200'}`}>
                            <strong>Αντίστροφη εκκαθάριση: το μέλος οφείλει {money(Math.abs(amt))} €.</strong>{' '}
                            Δεν φεύγουν χρήματα· το εξοδολόγιο κλείνει στα 0 και στέλνεται γράμμα με σύνδεσμο για κατάθεση και αποδεικτικό.{' '}
                            {needsNote && <strong>Η αιτιολόγηση είναι ΥΠΟΧΡΕΩΤΙΚΗ.</strong>}
                          </p>
                        )}
                        {partial && amt === 0 && (
                          <p className={`text-xs mt-1.5 ${needsNote ? 'text-red-600 dark:text-red-400' : 'text-amber-800 dark:text-amber-200'}`}>
                            Κλείσιμο χωρίς πληρωμή: το email θα λέει ότι δεν έγινε κατάθεση.{' '}
                            {needsNote
                              ? <strong>Η αιτιολόγηση είναι ΥΠΟΧΡΕΩΤΙΚΗ εδώ — είναι η μόνη εξήγηση που θα πάρει το μέλος.</strong>
                              : 'Η αιτιολόγησή σου μπαίνει αυτούσια, ως «Γιατί δεν έγινε κατάθεση».'}
                          </p>
                        )}
                        {partial && amt !== 0 && (
                          <p className="text-xs text-amber-800 dark:text-amber-200 mt-1.5">
                            Μερική πληρωμή: το email θα γράφει «{money(amt)} € αντί για {money(c.payable)} €». Ο λόγος, αν τον γράψεις, μπαίνει αυτούσιος στο email.
                          </p>
                        )}
                        <label className="block mt-3 text-xs font-bold text-gray-600 dark:text-gray-300">
                          Αιτιολόγηση {amt === 0 || due ? '(ΥΠΟΧΡΕΩΤΙΚΗ — φαίνεται στο email)' : partial || over ? '(προαιρετική — φαίνεται στο email)' : '(προαιρετική — εσωτερική σημείωση)'}
                          <textarea value={confirmPay.note} rows={2}
                            onChange={e => setConfirmPay(p => p && ({ ...p, note: e.target.value }))}
                            placeholder={due ? 'π.χ. Είχες λάβει 70 € μετρητά πριν τη δράση και τα έξοδα ήταν 40 €.' : amt === 0 ? 'π.χ. Η προκαταβολή κάλυψε εξ ολοκλήρου τα έξοδα, οπότε δεν προκύπτει υπόλοιπο.' : over ? 'π.χ. Συμπληρώνει τα τραπεζικά έξοδα που επιβάρυναν το μέλος.' : partial ? 'π.χ. Δεν καλύπτεται το γεύμα της 2ης ημέρας, σύμφωνα με τον κανονισμό εξόδων.' : ''}
                            aria-invalid={needsNote}
                            className={`mt-1 block w-full rounded-lg border px-3 py-2 text-sm text-charcoal dark:text-gray-100 bg-white dark:bg-gray-800 ${
                              needsNote ? 'border-red-500' : 'border-gray-300 dark:border-gray-600'
                            }`} />
                        </label>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button type="button"
                            onClick={() => {
                              const rounded = Math.round(amt * 100) / 100
                              if (over || due) setConfirmOver({ claim: c, amount: rounded, note: confirmPay.note })
                              else markPaid(c, rounded, confirmPay.note)
                            }}
                            disabled={!valid || busy === c.id}
                            className={`text-white font-bold rounded-full px-5 py-2 text-sm transition-colors disabled:opacity-50 ${
                              due ? 'bg-red-600 hover:bg-red-700' : over ? 'bg-amber-600 hover:bg-amber-700' : 'bg-coral hover:bg-coral/90'
                            }`}>
                            {busy === c.id ? 'Καταχώρηση…'
                              : due ? `Χρέωση ${money(Math.abs(amt))} € στο μέλος + email`
                              : amt === 0 ? 'Κλείσιμο χωρίς πληρωμή + email'
                                : partial || over ? `Πληρώθηκε ${money(amt)} € + email` : 'Πληρώθηκε ολόκληρο + email'}
                          </button>
                          <button type="button" onClick={() => setConfirmPay(null)} disabled={busy === c.id}
                            className="rounded-full border border-gray-300 dark:border-gray-600 px-4 py-2 text-sm text-charcoal dark:text-gray-200 disabled:opacity-50">
                            Άκυρο
                          </button>
                        </div>
                      </div>
                    )
                  })()}
                </div>
              ))}
            </div>

            {/* Άδειος μήνας: το λέμε καθαρά και δείχνουμε τον προηγούμενο,
                που είναι συνήθως αυτός που μόλις έκλεισε */}
            {emptyMonth && (
              <div className="rounded-2xl bg-[#F5F0EB] dark:bg-gray-700 p-5">
                <p className="text-sm text-charcoal dark:text-gray-200">
                  Δεν υποβλήθηκε κανένα εξοδολόγιο τον {monthName(data.month)}.
                </p>
                {data.lastMonthSubmitted.length > 0 ? (
                  <>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-3">
                      Τα εξοδολόγια του {monthName(data.lastMonth)}:
                    </p>
                    <ul className="space-y-2">
                      {data.lastMonthSubmitted.map(c => (
                        <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm rounded-xl bg-white/60 dark:bg-gray-800/60 px-4 py-2.5">
                          <span className="text-gray-500 dark:text-gray-400 notranslate">{dayOf(c.submittedAt)}</span>
                          <span className="text-charcoal dark:text-gray-200">{c.memberName}</span>
                          <span className="text-xs text-gray-500 dark:text-gray-400 notranslate">{c.claimNumber}</span>
                          <span className={`text-xs font-bold ${c.state === 'paid' ? 'text-green-700 dark:text-green-300' : 'text-amber-700 dark:text-amber-300'}`}>
                            {c.state === 'paid' ? 'πληρώθηκε' : c.state === 'cancelled' ? 'ακυρώθηκε' : 'εκκρεμεί'}
                          </span>
                          <span className="ml-auto font-bold text-charcoal dark:text-gray-100 notranslate">{money(c.payable)} €</span>
                          {c.pdfUrl && (
                            <a href={c.pdfUrl} target="_blank" rel="noopener noreferrer"
                              className="text-coral dark:text-coral-light font-bold hover:underline">↗</a>
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Ούτε τον {monthName(data.lastMonth)}.
                  </p>
                )}
              </div>
            )}

            {/* Πληρωμένα του μήνα: αυτά θα βρεθούν στις χρεώσεις της τράπεζας
                όταν κλείσει ο μήνας — η λίστα λέει τι να ψάξει ο/η Financer */}
            {(
              <div className="mt-8 pt-6 border-t border-gray-200 dark:border-gray-600">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => setMonth(m => shiftMonth(m, -1))}
                      aria-label="Προηγούμενος μήνας"
                      className="rounded-full w-7 h-7 leading-none border border-gray-300 dark:border-gray-600 text-charcoal dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700">‹</button>
                    <h4 className="font-bold text-charcoal dark:text-gray-100 min-w-[11rem] text-center">
                      Πληρώθηκαν τον {monthName(data.month)}
                    </h4>
                    <button type="button" onClick={() => setMonth(m => shiftMonth(m, 1))}
                      aria-label="Επόμενος μήνας"
                      className="rounded-full w-7 h-7 leading-none border border-gray-300 dark:border-gray-600 text-charcoal dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700">›</button>
                    {!data.isCurrentMonth && (
                      <button type="button" onClick={() => setMonth(currentMonthAthens())}
                        className="ml-1 text-xs font-bold text-coral dark:text-coral-light hover:underline">σήμερα</button>
                    )}
                  </div>
                  <span className="text-sm text-gray-600 dark:text-gray-300">
                    {data.paidThisMonth.length}{' '}
                    {data.paidThisMonth.length === 1 ? 'εξοδολόγιο' : 'εξοδολόγια'} ·{' '}
                    <span className="font-bold notranslate">{money(data.paidThisMonthTotal)} €</span>
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
                  Αυτά εμφανίζονται ως χρεώσεις στο κλείσιμο του μήνα — κάθε ένα με το δικό του παραστατικό.
                </p>
                {data.paidThisMonth.length === 0 && (
                  <p className="text-sm text-gray-500 dark:text-gray-400 py-3">
                    Κανένα εξοδολόγιο δεν πληρώθηκε τον {monthName(data.month)}.
                  </p>
                )}
                <ul className="space-y-2">
                  {data.paidThisMonth.map(c => (
                    <li key={c.id} className="text-sm rounded-xl bg-white/50 dark:bg-gray-800/50 px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-gray-500 dark:text-gray-400 notranslate">{dayOf(c.paidAt)}</span>
                      <span className="text-charcoal dark:text-gray-200">{c.memberName}</span>
                      <span className="text-xs text-gray-500 dark:text-gray-400 notranslate">{c.claimNumber}</span>
                      {/* Απόκλιση από το εξοδολόγιο: το ποσό που μπήκε, δίπλα το
                          ζητούμενο διαγραμμένο. «μερική» όταν μπήκαν λιγότερα,
                          «επιπλέον» όταν μπήκαν περισσότερα — η ίδια λέξη και για
                          τα δύο θα έκρυβε τη σπάνια περίπτωση. */}
                      <span className="ml-auto font-bold text-charcoal dark:text-gray-100 notranslate">
                        {money(c.paidAmount)} €
                        {c.paidAmount !== c.payable && (
                          <span className="ml-1.5 text-xs font-normal text-amber-700 dark:text-amber-300">
                            <span className="line-through text-gray-400">{money(c.payable)} €</span>{' '}
                            {c.paidAmount > c.payable ? 'επιπλέον' : 'μερική'}
                          </span>
                        )}
                      </span>
                      {c.pdfUrl && (
                        <a href={c.pdfUrl} target="_blank" rel="noopener noreferrer"
                          className="text-coral dark:text-coral-light font-bold hover:underline">↗</a>
                      )}
                      </div>
                      {/* Ο ΛΟΓΟΣ, ΓΡΑΜΜΕΝΟΣ — όχι σε tooltip.
                          Το `title` φαίνεται μόνο με ποντίκι: χάνεται σε κινητό,
                          σε εκτύπωση και σε screenshot, δηλαδή ακριβώς εκεί που
                          ελέγχεται ο μήνας. Το PDF στο Drive γράφει για πάντα το
                          ΖΗΤΟΥΜΕΝΟ ποσό, οπότε αυτή η γραμμή είναι η μόνη
                          καταγραφή του γιατί μπήκε άλλο. */}
                      {/* ΟΦΕΙΛΗ: ξεχωριστή γραμμή με δική της πορεία. Το «πληρώθηκε
                          0,00 €» από πάνω είναι αλήθεια αλλά όχι ΟΛΗ η αλήθεια —
                          χωρίς αυτό, η οφειλή δεν φαίνεται πουθενά στην οθόνη. */}
                      {!!c.due && c.due > 0 && (
                        <div className="mt-1.5 pl-1 border-l-2 border-red-400">
                          <p className="text-xs text-gray-600 dark:text-gray-300">
                            <span className="font-bold text-red-700 dark:text-red-300 notranslate">
                              Οφείλει {money(c.due)} €
                            </span>{' '}
                            {c.dueSettledAt ? '· εισπράχθηκε'
                              : c.dueClaimedAt ? '· δήλωσε κατάθεση, εκκρεμεί επιβεβαίωση'
                                : '· δεν έχει πληρώσει ακόμη'}
                            {/* Το αποδεικτικό που ανέβασε το μέλος: η επιβεβαίωση
                                γίνεται ΑΦΟΥ το δει κάποιος, όχι στα τυφλά. */}
                            {c.dueReceiptUrl && (
                              <a href={c.dueReceiptUrl} target="_blank" rel="noopener noreferrer"
                                className="ml-2 font-bold text-coral dark:text-coral-light hover:underline">
                                αποδεικτικό ↗
                              </a>
                            )}
                            {data.canPay && !c.dueSettledAt && !c.dueClaimedAt && fixDue?.id !== c.id && (
                              <button type="button"
                                onClick={() => setFixDue({ id: c.id, amount: String(c.due).replace('.', ','), note: '', notify: true })}
                                className="ml-2 font-bold text-coral dark:text-coral-light hover:underline">
                                Διόρθωση
                              </button>
                            )}
                            {data.canPay && !c.dueSettledAt && settle?.id !== c.id && (
                              <button type="button"
                                onClick={() => setSettle({ id: c.id, date: new Date().toISOString().slice(0, 10) })}
                                className="ml-2 font-bold text-emerald-700 dark:text-emerald-300 hover:underline">
                                Εισπράχθηκε
                              </button>
                            )}
                          </p>

                          {/* ΔΕΥΤΕΡΗ ΠΥΛΗ: το κουμπί καίει αριθμό από την ενιαία
                              σειρά ΑΠ. ΕΙΣ. και στέλνει γράμμα στο μέλος. Η οθόνη
                              το λέει ΠΡΙΝ, με νούμερα, όχι μετά. */}
                          {settle?.id === c.id && (
                            <div className="mt-2 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-300 dark:border-emerald-700">
                              <p className="text-xs font-bold text-emerald-900 dark:text-emerald-200 mb-2">
                                Είσπραξη {money(c.due || 0)} € — θα εκδοθεί «Απόδειξη έκτακτης συνδρομής»
                              </p>
                              <label className="block text-xs text-gray-700 dark:text-gray-200 mb-2">
                                Ημερομηνία κατάθεσης
                                <span className="text-gray-500 dark:text-gray-400"> (ορίζει τον μήνα στα ΕΣΟΔΑ)</span>
                                <input type="date" value={settle.date}
                                  onChange={e => setSettle(p => p && ({ ...p, date: e.target.value }))}
                                  className="mt-1 block w-44 px-2 py-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm" />
                              </label>
                              <p className="text-xs text-gray-600 dark:text-gray-300 mb-2">
                                Θα γίνουν <strong>τέσσερα</strong> πράγματα: απόδειξη με νέο αριθμό ΑΠ. ΕΙΣ.,
                                γραμμή στο ΕΣΟΔΑ, αρχειοθέτηση του PDF στον φάκελο του μήνα, και email με
                                την απόδειξη στο μέλος. <strong>Ο αριθμός απόδειξης δεν ξεγίνεται.</strong>
                              </p>
                              <div className="flex gap-2">
                                <button type="button" disabled={busy === c.id || !/^\d{4}-\d{2}-\d{2}$/.test(settle.date)}
                                  onClick={() => settleDue(c, settle.date)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50">
                                  {busy === c.id ? 'Εκδίδεται…' : `Έκδοση απόδειξης ${money(c.due || 0)} €`}
                                </button>
                                <button type="button" onClick={() => setSettle(null)} disabled={busy === c.id}
                                  className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-600 text-xs font-bold text-charcoal dark:text-gray-200">
                                  Άκυρο
                                </button>
                              </div>
                            </div>
                          )}
                          {fixDue?.id === c.id && (() => {
                            const v = parseAmountLoose(fixDue.amount)
                            const ok = Number.isFinite(v) && v >= 0
                            const same = ok && Math.abs(v - (c.due || 0)) < 0.005
                            const canSave = ok && !same && !!fixDue.note.trim()
                            return (
                              <div className="mt-2 rounded-lg border border-red-400/50 bg-red-500/5 p-3">
                                <p className="text-xs font-bold text-charcoal dark:text-gray-100">
                                  Διόρθωση οφειλής — το μέλος έχει ήδη λάβει γράμμα για {money(c.due || 0)} €
                                </p>
                                <div className="mt-2 flex flex-wrap items-end gap-2">
                                  <label className="text-xs text-gray-600 dark:text-gray-300">
                                    Σωστό ποσό (€)
                                    <input type="text" inputMode="decimal" value={fixDue.amount}
                                      onChange={e => setFixDue(p => p && ({ ...p, amount: e.target.value }))}
                                      className={`mt-1 block w-28 rounded-lg border px-2 py-1.5 text-sm font-bold text-charcoal dark:text-gray-100 bg-white dark:bg-gray-800 notranslate ${
                                        ok ? 'border-gray-300 dark:border-gray-600' : 'border-red-500'}`} />
                                  </label>
                                  <span className="text-xs text-gray-500 dark:text-gray-400 pb-2">
                                    0 = δεν οφείλει τίποτα
                                  </span>
                                </div>
                                <label className="block mt-2 text-xs text-gray-600 dark:text-gray-300">
                                  Νέα αιτιολόγηση (υποχρεωτική — αντικαθιστά την προηγούμενη)
                                  <textarea rows={2} value={fixDue.note}
                                    onChange={e => setFixDue(p => p && ({ ...p, note: e.target.value }))}
                                    placeholder="π.χ. Λάθος υπολογισμός διαμονής· το σωστό υπόλοιπο είναι 10 €."
                                    className={`mt-1 block w-full rounded-lg border px-2 py-1.5 text-sm text-charcoal dark:text-gray-100 bg-white dark:bg-gray-800 ${
                                      fixDue.note.trim() ? 'border-gray-300 dark:border-gray-600' : 'border-red-500'}`} />
                                </label>
                                <label className="flex items-center gap-2 mt-2 text-xs text-gray-600 dark:text-gray-300">
                                  <input type="checkbox" checked={fixDue.notify}
                                    onChange={e => setFixDue(p => p && ({ ...p, notify: e.target.checked }))} />
                                  Στείλε διορθωτικό email {fixDue.notify
                                    ? '(ακυρώνει ρητά το προηγούμενο ποσό)'
                                    : <strong>— ΧΩΡΙΣ email· το μέλος θα βλέπει ακόμη το παλιό ποσό μέχρι να του μιλήσεις</strong>}
                                </label>
                                <div className="mt-2 flex items-center gap-2">
                                  <button type="button" disabled={!canSave || busy === c.id}
                                    onClick={() => correctDue(c, Math.round(v * 100) / 100, fixDue.note, fixDue.notify)}
                                    className="rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-1.5 disabled:opacity-50">
                                    {busy === c.id ? 'Αποθήκευση…' : same ? 'Ίδιο ποσό' : `Διόρθωση σε ${ok ? money(v) : '—'} €`}
                                  </button>
                                  <button type="button" onClick={() => setFixDue(null)} disabled={busy === c.id}
                                    className="rounded-full border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs text-charcoal dark:text-gray-200">
                                    Άκυρο
                                  </button>
                                </div>
                              </div>
                            )
                          })()}
                        </div>
                      )}
                      {c.paidAmount !== c.payable && (
                        <p className="mt-1.5 pl-1 border-l-2 border-amber-400 text-xs text-gray-600 dark:text-gray-300">
                          <span className="font-bold text-amber-800 dark:text-amber-200 notranslate">
                            {c.paidAmount > c.payable ? 'Υπερπληρωμή' : c.paidAmount === 0 ? 'Χωρίς πληρωμή' : 'Μερική πληρωμή'}
                            {' '}({money(c.paidAmount)} € αντί {money(c.payable)} €):
                          </span>{' '}
                          {c.paymentNote || <span className="italic">χωρίς καταγεγραμμένη αιτιολόγηση</span>}
                          {c.paidBy && <span className="text-gray-400 dark:text-gray-500"> · {c.paidBy}</span>}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!data.canPay && (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-5">
                Η σήμανση πληρωμής γίνεται από τη θέση Οικονομικών.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ΔΕΥΤΕΡΗ ΠΥΛΗ. Το κοινό ConfirmationModal — όχι τρίτο αντίγραφο
          παραθύρου. Λέει και τα δύο ποσά ΚΑΙ τη διαφορά: «68,80 αντί 40,00»
          διαβάζεται λάθος στα γρήγορα, το «+28,80 €» όχι. */}
      <ConfirmationModal
        isOpen={confirmOver !== null}
        variant={confirmOver && confirmOver.amount < 0 ? 'danger' : 'warning'}
        title={confirmOver && confirmOver.amount < 0
          ? 'Χρεώνεις το μέλος — δεν το πληρώνεις'
          : 'Πληρώνεις περισσότερα από το εξοδολόγιο'}
        message={confirmOver
          ? confirmOver.amount < 0
            ? `Το ${confirmOver.claim.claimNumber} ζητούσε ${money(confirmOver.claim.payable)} €. Αντί να πληρωθεί, το μέλος θα κληθεί να καταθέσει ${money(Math.abs(confirmOver.amount))} €.`
            : `Το εξοδολόγιο ${confirmOver.claim.claimNumber} ζητά ${money(confirmOver.claim.payable)} €. Εσύ καταχωρείς ${money(confirmOver.amount)} €.`
          : ''}
        confirmText={confirmOver
          ? confirmOver.amount < 0 ? `Ναι, χρέωσε ${money(Math.abs(confirmOver.amount))} €` : `Ναι, ${money(confirmOver.amount)} €`
          : 'Ναι'}
        cancelText="Όχι, πίσω"
        onCancel={() => setConfirmOver(null)}
        onConfirm={() => confirmOver && markPaid(
          confirmOver.claim, confirmOver.amount, confirmOver.note,
          confirmOver.amount < 0 ? { allowDue: true } : { allowOver: true },
        )}
      >
        {confirmOver && confirmOver.amount < 0 && (
          <div className="rounded-xl bg-red-500/10 border border-red-500/40 px-4 py-3 text-sm text-charcoal dark:text-gray-100">
            <p className="font-bold text-red-700 dark:text-red-300 notranslate">
              Το μέλος οφείλει {money(Math.abs(confirmOver.amount))} €
            </p>
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
              Θα λάβει γράμμα με τον λόγο, το IBAN του σωματείου και σύνδεσμο για να ανεβάσει αποδεικτικό.
              Στα έξοδα του μήνα το εξοδολόγιο κλείνει στα 0,00 € — η οφειλή γίνεται ΕΣΟΔΟ όταν εισπραχθεί.
            </p>
          </div>
        )}
        {confirmOver && confirmOver.amount >= 0 && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/40 px-4 py-3 text-sm text-charcoal dark:text-gray-100 notranslate">
            <p className="font-bold text-amber-800 dark:text-amber-200">
              +{money(confirmOver.amount - confirmOver.claim.payable)} € πάνω από το εξοδολόγιο
            </p>
            <p className="mt-1 text-xs text-gray-600 dark:text-gray-300 notranslate">
              Το μέλος θα λάβει email που λέει ότι κατατέθηκε ΜΕΓΑΛΥΤΕΡΟ ποσό.{' '}
              {confirmOver.note.trim()
                ? 'Η αιτιολόγησή σου μπαίνει αυτούσια μέσα.'
                : 'Δεν έγραψες αιτιολόγηση — το email δεν θα εξηγεί γιατί.'}
            </p>
          </div>
        )}
      </ConfirmationModal>
    </>
  )
}
