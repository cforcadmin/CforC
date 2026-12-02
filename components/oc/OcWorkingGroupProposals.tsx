'use client'

/**
 * ΠΡΟΤΑΣΕΙΣ ΝΕΩΝ ΟΜΑΔΩΝ ΕΡΓΑΣΙΑΣ — ό,τι έστειλε μέλος από τη φόρμα του site.
 *
 * Ίδια γλώσσα με τα «Αιτήματα ιστότοπου» (φίλτρα-chips, άνοιγμα γραμμής,
 * αρχείο, εξαγωγή με τον κοινό επιλογέα στηλών) γιατί είναι το ίδιο είδος
 * δουλειάς. Η διαφορά είναι ΠΟΙΟΣ αποφασίζει: εδώ Συντονισμός, Κοινότητα
 * και IT — μια ομάδα εργασίας είναι απόφαση δικτύου, όχι τεχνική εκκρεμότητα.
 */

import { useEffect, useMemo, useState } from 'react'
import { grDate } from '@/lib/events'
import { buildCsv, downloadCsv, datedFilename } from '@/lib/csv'
import OcCsvPicker from '@/components/oc/OcCsvPicker'
import {
  PROPOSAL_STATUSES, PROPOSAL_STATUS_LABELS, canArchive, type ProposalStatus,
} from '@/lib/workingGroupProposals'

type Proposal = {
  documentId: string
  Title: string
  Theme: string
  Goal: string
  MoreInfo?: string | null
  ContactPerson: string
  ProposerName: string
  ProposerEmail: string
  Phone: string
  Facebook?: string | null
  Links?: string[] | null
  MemberAm?: number | null
  Status: ProposalStatus
  Notes?: string | null
  Archived?: boolean
  ArchivedAt?: string | null
  DecidedAt?: string | null
  SubmittedAt?: string | null
  /** Πότε ειδοποιήθηκε ότι ΠΑΡΑΛΑΒΑΜΕ την πρόταση (γράφεται στην υποβολή) */
  NotifiedAt?: string | null
  /** Πότε έφυγε το γράμμα ΤΗΣ ΚΡΙΣΗΣ — η σφραγίδα του «μία φορά» */
  DecisionNotifiedAt?: string | null
  createdAt?: string
  /** Η ομάδα που γεννήθηκε από την πρόταση — null όσο δεν έχει γεννηθεί */
  CreatedGroup?: { documentId: string; Name?: string | null; Slug?: string | null } | null
}

const STATUS_CLS: Record<ProposalStatus, string> = {
  'new': 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200',
  'under-review': 'bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100',
  'approved': 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200',
  'rejected': 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
}

const CHIP = 'px-4 py-1.5 rounded-full text-xs font-bold transition-colors'
const GHOST = 'border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:border-coral'

export default function OcWorkingGroupProposals() {
  const [rows, setRows] = useState<Proposal[]>([])
  const [canManage, setCanManage] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [unavailable, setUnavailable] = useState(false)
  const [filter, setFilter] = useState<ProposalStatus | 'all' | 'archived'>('all')
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const [draftNote, setDraftNote] = useState<string>('')
  const [exportOpen, setExportOpen] = useState(false)
  /* Το αποτέλεσμα της δημιουργίας ζει ΣΤΗ ΓΡΑΜΜΗ, όχι σε μπάνερ στην κορυφή:
     ένα κουμπί που αποτυγχάνει σιωπηλά είναι χαλασμένο κουμπί. */
  const [groupMsg, setGroupMsg] = useState<Record<string, string>>({})

  useEffect(() => {
    let alive = true
    fetch('/api/oc/working-group-proposals', { cache: 'no-store' })
      .then(async r => {
        const j = await r.json()
        if (!r.ok) throw new Error(j?.error || 'Αποτυχία')
        if (!alive) return
        setRows(j.proposals || [])
        setCanManage(!!j.canManage)
        setUnavailable(!!j.unavailable)
      })
      .catch(err => { if (alive) setError(err?.message || 'Κάτι πήγε στραβά') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  // Το αρχείο δεν μετράει στις κανονικές καρτέλες: μια κριθείσα πρόταση που
  // αρχειοθετήθηκε θα φαινόταν δύο φορές.
  const live = rows.filter(r => !r.Archived)
  const counts = useMemo(() => {
    const c: Record<string, number> = {
      all: live.length, archived: rows.filter(r => r.Archived).length,
    }
    for (const s of PROPOSAL_STATUSES) c[s] = 0
    for (const r of live) c[r.Status] = (c[r.Status] || 0) + 1
    return c
  }, [rows, live])

  const shown = filter === 'archived' ? rows.filter(r => r.Archived)
    : filter === 'all' ? live
      : live.filter(r => r.Status === filter)

  async function patch(id: string, body: Record<string, unknown>, okMsg: string) {
    setBusy(id); setError(null); setNote(null)
    const before = rows
    try {
      const res = await fetch('/api/oc/working-group-proposals', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ documentId: id, ...body }),
      })
      const j = await res.json().catch(() => null)
      if (!res.ok || !j?.ok) { setRows(before); setError(j?.error || 'Αποτυχία'); return }
      setRows(rs => rs.map(r => (r.documentId === id ? { ...r, ...(j.proposal || {}) } : r)))
      setNote(okMsg)
      /* Η έγκριση προσπαθεί ΚΑΙ να γεννήσει την ομάδα. Αν δεν τα κατάφερε,
         το λέει εδώ — η έγκριση όμως ΕΓΙΝΕ και δεν ακυρώνεται. */
      if (j.group) {
        setGroupMsg(m => ({
          ...m,
          [id]: j.group.created
            ? `Η ομάδα δημιουργήθηκε: ${j.group.name}${j.group.coordinatorSet === false ? ' — χωρίς συντονιστή, το μέλος δεν βρέθηκε' : ''}`
            : `Η ομάδα ΔΕΝ δημιουργήθηκε — ${j.group.error}`,
        }))
        if (j.group.created && j.group.slug) {
          setRows(rs => rs.map(r => (r.documentId === id
            ? { ...r, CreatedGroup: { documentId: '—', Name: j.group.name, Slug: j.group.slug } }
            : r)))
        }
      }
      /* Η έγκριση στέλνει ΜΟΝΗ ΤΗΣ το γράμμα. Αν δεν έφυγε, το λέει εδώ και
         το κουμπί εφεδρείας μένει — χωρίς DecisionNotifiedAt δεν σφραγίστηκε. */
      if (j.notified) {
        setGroupMsg(m => ({
          ...m,
          [`mail-${id}`]: j.notified.sent
            ? `Το γράμμα έγκρισης στάλθηκε στον/στην προτείνοντα/ουσα`
            : `ΤΟ ΓΡΑΜΜΑ ΔΕΝ ΣΤΑΛΘΗΚΕ — ${j.notified.error}`,
        }))
      }
    } catch {
      setRows(before); setError('Δεν ολοκληρώθηκε η κλήση')
    } finally {
      setBusy(null)
    }
  }

  async function createGroup(id: string) {
    setBusy(id); setError(null); setNote(null)
    setGroupMsg(m => ({ ...m, [id]: '' }))
    try {
      const res = await fetch('/api/oc/working-group-proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'create-group', documentId: id }),
      })
      const j = await res.json().catch(() => null)
      if (!res.ok || !j?.ok) {
        setGroupMsg(m => ({ ...m, [id]: j?.error || `Αποτυχία (HTTP ${res.status})` }))
        return
      }
      setRows(rs => rs.map(r => (r.documentId === id
        ? { ...r, CreatedGroup: { documentId: '—', Name: j.name, Slug: j.slug } }
        : r)))
      const gaps = [
        j.reused ? 'συνδέθηκε υπάρχουσα ομάδα με το ίδιο όνομα' : null,
        j.coordinatorSet === false ? 'ΧΩΡΙΣ συντονιστή — το μέλος που πρότεινε δεν βρέθηκε' : null,
        j.proposalLinked === false ? 'η πρόταση ΔΕΝ συνδέθηκε με την ομάδα' : null,
      ].filter(Boolean)
      setGroupMsg(m => ({
        ...m,
        [id]: `Η ομάδα «${j.name}» είναι στη λίστα${gaps.length ? ' — προσοχή: ' + gaps.join(' · ') : ''}`,
      }))
    } catch {
      setGroupMsg(m => ({ ...m, [id]: 'Δεν ολοκληρώθηκε η κλήση — τίποτα δεν δημιουργήθηκε' }))
    } finally {
      setBusy(null)
    }
  }

  async function notifyProposer(id: string) {
    const key = `mail-${id}`
    setBusy(id); setError(null); setNote(null)
    setGroupMsg(m => ({ ...m, [key]: '' }))
    try {
      const res = await fetch('/api/oc/working-group-proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'notify-proposer', documentId: id }),
      })
      const j = await res.json().catch(() => null)
      if (!res.ok || !j?.ok) {
        setGroupMsg(m => ({ ...m, [key]: j?.error || `Αποτυχία (HTTP ${res.status})` }))
        return
      }
      setRows(rs => rs.map(r => (r.documentId === id ? { ...r, DecisionNotifiedAt: j.notifiedAt } : r)))
      setGroupMsg(m => ({
        ...m,
        [key]: `Στάλθηκε${j.stamped === false ? ' — ΠΡΟΣΟΧΗ: η σφραγίδα δεν γράφτηκε, μην ξαναπατήσεις' : ''}`,
      }))
    } catch {
      setGroupMsg(m => ({ ...m, [key]: 'Δεν ολοκληρώθηκε η κλήση' }))
    } finally {
      setBusy(null)
    }
  }

  const EXPORT_COLUMNS = [
    { key: 'date', label: 'Ημερομηνία' },
    { key: 'status', label: 'Κατάσταση' },
    { key: 'archived', label: 'Αρχειοθετημένη' },
    { key: 'title', label: 'Τίτλος' },
    { key: 'theme', label: 'Θεματική' },
    { key: 'goal', label: 'Στόχος' },
    { key: 'moreInfo', label: 'Περισσότερα' },
    { key: 'contact', label: 'Άτομο επικοινωνίας' },
    { key: 'proposer', label: 'Προτείνων/ουσα' },
    { key: 'am', label: 'ΑΜ' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Τηλέφωνο' },
    { key: 'links', label: 'Σύνδεσμοι' },
    { key: 'notes', label: 'Σημειώσεις' },
  ]

  const cellValue = (r: Proposal, key: string): string => {
    const flat = (v: unknown) => String(v ?? '').replace(/\s*\n+\s*/g, ' ').trim()
    switch (key) {
      case 'date': return r.SubmittedAt || r.createdAt ? grDate(String(r.SubmittedAt || r.createdAt)) : ''
      case 'status': return PROPOSAL_STATUS_LABELS[r.Status] || r.Status
      case 'archived': return r.Archived ? 'Ναι' : 'Όχι'
      case 'title': return flat(r.Title)
      case 'theme': return flat(r.Theme)
      case 'goal': return flat(r.Goal)
      case 'moreInfo': return flat(r.MoreInfo)
      case 'contact': return flat(r.ContactPerson)
      case 'proposer': return flat(r.ProposerName)
      case 'am': return r.MemberAm ? String(r.MemberAm) : ''
      case 'email': return flat(r.ProposerEmail)
      case 'phone': return flat(r.Phone)
      case 'links': return [r.Facebook, ...(r.Links || [])].filter(Boolean).join(' · ')
      case 'notes': return flat(r.Notes)
      default: return ''
    }
  }

  function exportCsv(keys: string[]) {
    const label = Object.fromEntries(EXPORT_COLUMNS.map(c => [c.key, c.label]))
    const csv = buildCsv(shown, keys.map(k => ({
      header: label[k] || k, value: (r: Proposal) => cellValue(r, k),
    })))
    downloadCsv(csv, datedFilename('CforC-προτάσεις-ομάδων'))
  }

  if (loading) return <p className="text-sm text-gray-500">Φορτώνει…</p>

  if (unavailable) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-gray-300 dark:border-gray-600 p-5">
        <p className="text-sm font-bold text-charcoal dark:text-gray-100 mb-1">Η συλλογή δεν είναι ακόμη διαθέσιμη</p>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Ο τύπος «Working Group Proposal» πρέπει να δημιουργηθεί στο Strapi Cloud και να του
          δοθούν δικαιώματα. Μέχρι τότε οι προτάσεις φτάνουν κανονικά με email στο hello@ και it@.
        </p>
      </div>
    )
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {([['all', 'Όλες'], ...PROPOSAL_STATUSES.map(s => [s, PROPOSAL_STATUS_LABELS[s]] as const),
          ['archived', 'Αρχείο']] as Array<readonly [string, string]>).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setFilter(k as any)}
            aria-pressed={filter === k}
            className={`${CHIP} ${filter === k ? 'bg-coral text-charcoal' : GHOST}`}>
            {label}
            <span className="ml-1.5 tabular-nums opacity-70">{counts[k] ?? 0}</span>
          </button>
        ))}
        {shown.length > 0 && (
          <button type="button" onClick={() => setExportOpen(true)}
            className={`ml-auto text-xs font-bold px-3 py-1.5 rounded-full ${GHOST}`}>
            Εξαγωγή CSV
          </button>
        )}
      </div>

      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300 mb-3">{error}</p>}
      {note && <p className="text-sm text-green-700 dark:text-green-300 mb-3">{note}</p>}

      {shown.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {filter === 'archived' ? 'Καμία αρχειοθετημένη πρόταση.' : 'Καμία πρόταση σε αυτό το φίλτρο.'}
        </p>
      ) : (
        <div className="grid gap-2 min-w-0">
          {shown.map(r => {
            const when = r.SubmittedAt || r.createdAt
            const isOpen = open === r.documentId
            const links = [...(r.Facebook ? [r.Facebook] : []), ...(r.Links || [])]
            return (
              <div key={r.documentId} className="rounded-2xl border border-gray-200 dark:border-gray-600 min-w-0">
                <button type="button"
                  onClick={() => { setOpen(isOpen ? null : r.documentId); setDraftNote(r.Notes || '') }}
                  aria-expanded={isOpen}
                  className="w-full text-left px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors rounded-t-2xl">
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${STATUS_CLS[r.Status]}`}>
                    {PROPOSAL_STATUS_LABELS[r.Status]}
                  </span>
                  <span className="font-medium text-charcoal dark:text-gray-100">{r.Title}</span>
                  <span className="ml-auto flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                    {r.ProposerName}
                    {when && <span className="tabular-nums">{grDate(String(when))}</span>}
                    <span aria-hidden="true" className={`transition-transform ${isOpen ? 'rotate-180' : ''}`}>▾</span>
                  </span>
                </button>

                {isOpen && (
                  <div className="border-t border-gray-200 dark:border-gray-600 p-4 space-y-4">
                    <div className="space-y-3 text-sm">
                      <div>
                        <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mb-0.5">Θεματική</p>
                        <p className="text-charcoal dark:text-gray-200 whitespace-pre-line">{r.Theme}</p>
                      </div>
                      <div>
                        <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mb-0.5">Στόχος</p>
                        <p className="text-charcoal dark:text-gray-200 whitespace-pre-line">{r.Goal}</p>
                      </div>
                      {r.MoreInfo && (
                        <div>
                          <p className="text-xs font-bold text-gray-500 dark:text-gray-400 mb-0.5">Μοιράστηκε επιπλέον</p>
                          <p className="text-charcoal dark:text-gray-200 whitespace-pre-line">{r.MoreInfo}</p>
                        </div>
                      )}
                    </div>

                    <div className="text-xs text-gray-500 dark:text-gray-400 space-y-0.5">
                      <p>Άτομο επικοινωνίας: <span className="text-charcoal dark:text-gray-200">{r.ContactPerson}</span></p>
                      <p>
                        Προτείνων/ουσα: <span className="text-charcoal dark:text-gray-200">{r.ProposerName}</span>
                        {r.MemberAm ? <span className="notranslate"> · ΑΜ {r.MemberAm}</span> : null}
                      </p>
                      <p>
                        <a href={`mailto:${r.ProposerEmail}`} className="text-coral hover:underline">{r.ProposerEmail}</a>
                        {' · '}
                        <a href={`tel:${String(r.Phone).replace(/\s+/g, '')}`} className="text-coral hover:underline">{r.Phone}</a>
                      </p>
                      {links.length > 0 && (
                        <p className="break-all">
                          {links.length === 1 ? 'Σύνδεσμος: ' : 'Σύνδεσμοι: '}
                          {links.map((l, i) => (
                            <span key={l}>
                              {i > 0 && ' · '}
                              <a href={l} target="_blank" rel="noopener noreferrer" className="text-coral hover:underline">{l}</a>
                            </span>
                          ))}
                        </p>
                      )}
                      {r.DecidedAt && <p>Κρίθηκε: {grDate(String(r.DecidedAt))}</p>}
                      {r.ArchivedAt && <p>Αρχειοθετήθηκε: {grDate(String(r.ArchivedAt))}</p>}
                    </div>

                    {canManage ? (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          {PROPOSAL_STATUSES.map(s => (
                            <button key={s} type="button" disabled={busy === r.documentId || r.Status === s}
                              onClick={() => patch(r.documentId, { status: s }, `Κατάσταση: ${PROPOSAL_STATUS_LABELS[s]}`)}
                              className={`${CHIP} ${r.Status === s ? 'bg-coral text-charcoal' : GHOST} disabled:opacity-50`}>
                              {PROPOSAL_STATUS_LABELS[s]}
                            </button>
                          ))}
                          {r.Archived ? (
                            <button type="button" disabled={busy === r.documentId}
                              onClick={() => patch(r.documentId, { archived: false }, 'Βγήκε από το αρχείο')}
                              className={`${CHIP} ${GHOST} disabled:opacity-50`}>
                              Επαναφορά
                            </button>
                          ) : (
                            <button type="button" disabled={busy === r.documentId || !canArchive(r.Status)}
                              title={canArchive(r.Status) ? 'Αρχειοθέτηση' : 'Αρχειοθετείται μόνο πρόταση που κρίθηκε'}
                              onClick={() => patch(r.documentId, { archived: true }, 'Αρχειοθετήθηκε')}
                              className={`${CHIP} ${GHOST} disabled:opacity-40`}>
                              Αρχειοθέτηση
                            </button>
                          )}
                        </div>

                        <div>
                          <label htmlFor={`note-${r.documentId}`} className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
                            Σημειώσεις ΔΣ
                          </label>
                          <textarea id={`note-${r.documentId}`} rows={2} value={draftNote}
                            onChange={e => setDraftNote(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-charcoal dark:text-gray-100" />
                          <button type="button" disabled={busy === r.documentId || draftNote === (r.Notes || '')}
                            onClick={() => patch(r.documentId, { notes: draftNote }, 'Η σημείωση αποθηκεύτηκε')}
                            className={`${CHIP} ${GHOST} mt-2 disabled:opacity-40`}>
                            Αποθήκευση σημείωσης
                          </button>
                        </div>

                        {/* Η ΟΜΑΔΑ. Μια εγκεκριμένη πρόταση χωρίς ομάδα είναι
                            ημιτελής κατάσταση — και φαίνεται ως τέτοια. */}
                        {r.Status === 'approved' && (
                          <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                            {r.CreatedGroup ? (
                              <p className="text-xs text-charcoal dark:text-gray-200">
                                Ομάδα:{' '}
                                <span className="font-bold">{r.CreatedGroup.Name || '—'}</span>
                                {r.CreatedGroup.Slug && (
                                  <span className="text-gray-500 dark:text-gray-400"> · {r.CreatedGroup.Slug}</span>
                                )}
                                {' · '}
                                <a href="/profile#working-groups" className="text-coral hover:underline">
                                  στη λίστα ↗
                                </a>
                              </p>
                            ) : (
                              <>
                                <p className="text-xs text-gray-600 dark:text-gray-300 mb-2">
                                  Η πρόταση εγκρίθηκε αλλά ομάδα δεν υπάρχει. Η δημιουργία τη δημοσιεύει
                                  αμέσως στη λίστα των μελών, με συντονιστή το μέλος που την πρότεινε.
                                  Email ΔΕΝ στέλνεται σε κανέναν.
                                </p>
                                <button type="button" disabled={busy === r.documentId}
                                  onClick={() => createGroup(r.documentId)}
                                  className={`${CHIP} bg-coral text-charcoal disabled:opacity-50`}>
                                  {busy === r.documentId ? 'Δημιουργία…' : 'Δημιουργία ομάδας'}
                                </button>
                              </>
                            )}
                            {groupMsg[r.documentId] && (
                              <p className="mt-2 text-xs font-bold text-charcoal dark:text-gray-100">
                                {groupMsg[r.documentId]}
                              </p>
                            )}
                          </div>
                        )}

                        {/* ΤΟ ΓΡΑΜΜΑ ΠΡΟΣ ΤΟΝ ΠΡΟΤΕΙΝΟΝΤΑ. Η έγκριση φεύγει μόνη
                            της· η απόρριψη περιμένει άνθρωπο — και τηλέφωνο. */}
                        {(r.Status === 'approved' || r.Status === 'rejected') && (
                          <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                            {r.DecisionNotifiedAt ? (
                              <p className="text-xs text-charcoal dark:text-gray-200">
                                Γράμμα: <span className="font-bold">στάλθηκε</span> {grDate(String(r.DecisionNotifiedAt))}
                                <span className="block text-gray-500 dark:text-gray-400">
                                  Δεύτερο γράμμα δεν στέλνεται — η σφραγίδα το φράζει.
                                </span>
                              </p>
                            ) : (
                              <>
                                <p className="text-xs text-gray-600 dark:text-gray-300 mb-2">
                                  {r.Status === 'approved'
                                    ? 'Η έγκριση στέλνει το γράμμα μόνη της. Αν βλέπεις αυτό το κουμπί, δεν έφυγε — ή η πρόταση εγκρίθηκε πριν υπάρξει αυτός ο μηχανισμός.'
                                    : 'Η απόρριψη ΔΕΝ στέλνει τίποτα μόνη της. Πάρε πρώτα τηλέφωνο, και μετά στείλε το γράμμα.'}
                                </p>
                                <button type="button" disabled={busy === r.documentId}
                                  onClick={() => notifyProposer(r.documentId)}
                                  className={`${CHIP} ${r.Status === 'approved' ? GHOST : 'bg-coral text-charcoal'} disabled:opacity-50`}>
                                  {busy === r.documentId ? 'Αποστολή…'
                                    : r.Status === 'approved' ? 'Αποστολή γράμματος έγκρισης' : 'Αποστολή γράμματος απόρριψης'}
                                </button>
                              </>
                            )}
                            {groupMsg[`mail-${r.documentId}`] && (
                              <p className="mt-2 text-xs font-bold text-charcoal dark:text-gray-100">
                                {groupMsg[`mail-${r.documentId}`]}
                              </p>
                            )}
                          </div>
                        )}

                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Έγκριση: το γράμμα φεύγει αυτόματα. Απόρριψη: φεύγει μόνο με το κουμπί, μετά από τηλέφωνο.
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        Την πρόταση κρίνουν Συντονισμός, Κοινότητα ή IT.
                        {r.Notes && <span className="block mt-1">Σημειώσεις: {r.Notes}</span>}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {exportOpen && (
        <OcCsvPicker
          isOpen onClose={() => setExportOpen(false)}
          title="Εξαγωγή προτάσεων"
          columns={EXPORT_COLUMNS}
          defaultKeys={['date', 'status', 'title', 'theme', 'goal', 'proposer', 'email']}
          storageKey="oc-export-wg-proposals"
          rowCount={shown.length} rowNoun={['πρόταση', 'προτάσεις']}
          scopeNote="Εξάγονται όσες δείχνουν τα φίλτρα που έχεις επιλέξει."
          onDownload={exportCsv}
        />
      )}
    </div>
  )
}
