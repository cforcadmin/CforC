'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NETWORKS, networkOf, cleanNewsletterUrl, validateExternalNewsletter } from '@/lib/externalNewsletters'
import PillTabs from '@/components/shared/PillTabs'
import OcCollapseHeader from '@/components/oc/OcCollapseHeader'
import { CARD, FIELD } from '@/components/oc/OcCampaigns'

/**
 * Τεύχη ΑΛΛΩΝ δικτύων — καταχώρηση με το χέρι από το OC.
 *
 * Δεν είναι δικά μας γράμματα: είναι σύνδεσμοι σε δημόσια τεύχη τρίτων, που
 * εμφανίζονται στο αρχείο του μέλους κάτω από την καρτέλα του δικτύου τους.
 * Η εικόνα ανεβαίνει στην ΥΠΑΡΧΟΥΣΑ διαδρομή `/api/oc/campaigns/image` — ίδιο
 * φράγμα πρόσβασης, ίδια Βιβλιοθήκη Πολυμέσων, κανένα δεύτερο endpoint.
 */

/**
 * ΤΟ OC ΕΧΕΙ ΗΔΗ ΛΕΞΙΛΟΓΙΟ — ΔΕΝ ΓΡΑΦΕΤΑΙ ΔΕΥΤΕΡΟ.
 *
 * `CARD`, `FIELD` και `CONTROL` έρχονται από το OcCampaigns, που κάθεται
 * ΑΚΡΙΒΩΣ κάτω από αυτή την ενότητα στα Μέλη. Η πρώτη εκδοχή είχε δικές της
 * κλάσεις: το select έβγαινε κοντό και με άλλη στρογγυλότητα από το πεδίο
 * ημερομηνίας, γιατί χωρίς `appearance:none` το Safari δίνει στο καθένα δικό
 * του φόντο — ακριβώς αυτό που λέει το σχόλιο του `.glass-control` στο
 * globals.css, γραμμένο πριν από εμένα. Το `FIELD` κλειδώνει `min-h-11`.
 */
const labelCls = 'block text-sm font-bold text-charcoal dark:text-gray-100 mb-1'


/** Πόσα δείχνει η λίστα πριν ζητηθούν κι άλλα */
const PAGE = 5

interface Item {
  id: number
  documentId: string
  Network: string
  Title: string
  Date: string
  Url: string
}

const grDate = (d: string) =>
  d ? new Date(d).toLocaleDateString('el-GR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

/**
 * `canWrite`: ΤΟ ΚΟΥΜΠΙ ΠΟΥ ΦΑΙΝΕΤΑΙ ΚΑΙ ΓΥΡΙΖΕΙ 403 ΕΙΝΑΙ ΧΑΛΑΣΜΕΝΟ ΚΟΥΜΠΙ.
 * Μόνο η `media` έχει περιορισμένες ενότητες (OC_SECTION_ACCESS), άρα κάθε
 * άλλη έδρα — ταμίας, συντονισμός — φτάνει εδώ και θα έβλεπε φόρμα που η
 * διαδρομή θα απέρριπτε. Η λίστα μένει ορατή σε όλο το ΔΣ.
 */
export default function OcExternalNewsletters({ canWrite = true }: { canWrite?: boolean }) {
  const [open, setOpen] = useState(false)
  /** 'list' = προβολή και διόρθωση (προεπιλογή) · 'form' = καταχώρηση/διόρθωση */
  const [pane, setPane] = useState<'list' | 'form'>('list')

  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [activeNetwork, setActiveNetwork] = useState<string>('all')
  const [activeYear, setActiveYear] = useState<string>('all')
  const [showAll, setShowAll] = useState(false)

  const [network, setNetwork] = useState<string>('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)

  /** Σε διόρθωση κρατάμε ΟΛΗ την εγγραφή, όχι μόνο το documentId: η λίστα
   *  δείχνει ποια γραμμή επεξεργάζεται κανείς αυτή τη στιγμή. */
  const [editing, setEditing] = useState<Item | null>(null)
  /** Ποια γραμμή ρωτά «σίγουρα;» — ΜΙΑ τη φορά */
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const paneRef = useRef<HTMLDivElement | null>(null)

  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/oc/external-newsletters', { cache: 'no-store' })
      const json = await res.json().catch(() => null)
      if (!res.ok) { setLoadError(json?.error || 'Δεν ήταν δυνατή η ανάγνωση'); setItems([]) }
      else { setLoadError(null); setItems(Array.isArray(json?.items) ? json.items : []) }
    } catch {
      setLoadError('Δεν ήταν δυνατή η ανάγνωση')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  /** Ο καθαρισμός φαίνεται ΤΗ ΣΤΙΓΜΗ της επικόλλησης, όχι μόνο στον server:
   *  αλλιώς η οθόνη δείχνει τον δείκτη παραλήπτη και μοιάζει να αποθηκεύτηκε. */
  const onUrlBlur = () => setUrl(u => cleanNewsletterUrl(u))

  // ── Φίλτρα ────────────────────────────────────────────────────────────
  const byNetwork = useMemo(
    () => activeNetwork === 'all' ? items : items.filter(i => i.Network === activeNetwork),
    [items, activeNetwork])

  /** Οι χρονιές είναι του ΕΝΕΡΓΟΥ δικτύου: αλλιώς διαλέγεις χρονιά που δεν
   *  υπάρχει εκεί και η λίστα αδειάζει με επιλεγμένο φίλτρο. */
  const years = useMemo(() => {
    const set = new Set<number>()
    byNetwork.forEach(i => { if (i.Date) set.add(new Date(i.Date).getFullYear()) })
    return Array.from(set).sort((a, b) => b - a)
  }, [byNetwork])

  useEffect(() => {
    if (activeYear !== 'all' && !years.includes(Number(activeYear))) setActiveYear('all')
  }, [years, activeYear])

  const filtered = useMemo(() => activeYear === 'all'
    ? byNetwork
    : byNetwork.filter(i => i.Date && String(new Date(i.Date).getFullYear()) === activeYear),
    [byNetwork, activeYear])

  const visible = showAll ? filtered : filtered.slice(0, PAGE)
  const hidden = filtered.length - visible.length

  useEffect(() => { setShowAll(false) }, [activeNetwork, activeYear])

  // ── Φόρμα ─────────────────────────────────────────────────────────────
  const clearForm = () => {
    setEditing(null)
    setNetwork(''); setTitle(''); setDate(''); setUrl(''); setFile(null)
    setFormError(null); setDone(null)
  }

  const startNew = () => { clearForm(); setPane('form') }

  /** Η διόρθωση γεμίζει ΤΗΝ ΙΔΙΑ φόρμα — δεύτερη φόρμα θα απέκλινε στην
   *  πρώτη αλλαγή, και οι έλεγχοι θα έπρεπε να γραφτούν δύο φορές. */
  const startEdit = (it: Item) => {
    setEditing(it)
    setNetwork(it.Network); setTitle(it.Title); setDate((it.Date || '').slice(0, 10))
    setUrl(it.Url); setFile(null)
    setFormError(null); setDone(null)
    setConfirmingDelete(null)
    setPane('form')
    paneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const cancelForm = () => { clearForm(); setPane('list') }

  const submit = async () => {
    setFormError(null); setDone(null)
    const check = validateExternalNewsletter({ Network: network, Title: title, Date: date, Url: url })
    if (!check.ok) { setFormError(check.errors.join(' · ')); return }

    setSaving(true)
    try {
      let imageId: number | undefined
      if (file) {
        const fd = new FormData()
        fd.append('file', file)
        const up = await fetch('/api/oc/campaigns/image', { method: 'POST', body: fd })
        const upJson = await up.json().catch(() => null)
        if (!up.ok) { setFormError(upJson?.error || 'Η εικόνα δεν ανέβηκε'); setSaving(false); return }
        imageId = Number(upJson?.id)
      }

      const res = await fetch('/api/oc/external-newsletters', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editing ? { documentId: editing.documentId } : {}),
          Network: network, Title: title, Date: date, Url: url, ImageId: imageId,
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        setFormError(json?.error || (editing ? 'Αποτυχία ενημέρωσης' : 'Αποτυχία καταχώρησης'))
        return
      }

      const msg = editing ? 'Ενημερώθηκε' : 'Καταχωρήθηκε'
      clearForm()
      setDone(msg)
      setPane('list')
      await load()
    } catch {
      setFormError(editing ? 'Αποτυχία ενημέρωσης' : 'Αποτυχία καταχώρησης')
    } finally {
      setSaving(false)
    }
  }

  /**
   * ΔΙΑΓΡΑΦΗ ΣΕ ΔΥΟ ΧΡΟΝΟΥΣ, ΜΕΣΑ ΣΤΗ ΓΡΑΜΜΗ.
   *
   * Το πρώτο πάτημα ΔΕΝ σβήνει τίποτα: ανοίγει την ερώτηση πάνω στην ίδια
   * γραμμή, με το όνομα του τεύχους μπροστά στα μάτια. Η διαγραφή είναι
   * ΟΡΙΣΤΙΚΗ — το Strapi δεν κρατά κάδο — και αυτό γράφεται, δεν υπονοείται.
   * Παράθυρο `confirm()` του browser δεν μπαίνει: μπλοκάρει τη σελίδα και
   * το μήνυμα ζει μακριά από την ενέργεια.
   */
  const remove = async (it: Item) => {
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/oc/external-newsletters?documentId=${encodeURIComponent(it.documentId)}`,
        { method: 'DELETE' })
      if (res.ok) { setConfirmingDelete(null); setDone('Διαγράφηκε'); await load() }
      else {
        const json = await res.json().catch(() => null)
        setLoadError(json?.error || 'Αποτυχία διαγραφής')
      }
    } finally {
      setDeleting(false)
    }
  }

  // ── Όψεις ─────────────────────────────────────────────────────────────
  const yearTabs = [
    { id: 'all', label: 'Όλα' },
    ...years.map(y => ({ id: String(y), label: y, notranslate: true })),
  ]
  const networkTabs = [
    { id: 'all', label: 'Όλα' },
    ...NETWORKS.map(n => ({ id: n.id, label: n.label, title: n.name, notranslate: true })),
  ]

  const listPane = (
    <>
      {/* Έτος και δίκτυο ισχύουν ΜΑΖΙ: καθένα σε δική του αυλάκα, ώστε να
          φαίνεται ότι είναι δύο επιλογές και όχι μία αντιφατική. Η ίδια
          φόρμα με τον διακόπτη «Προβολή & διόρθωση / Νέα καταχώρηση» λίγο
          πιο πάνω — μία γλώσσα σε ολόκληρη την ενότητα. */}
      <div className="flex flex-wrap items-center gap-3 mb-5">
        <PillTabs label="Έτος" items={yearTabs} active={activeYear}
          onChange={setActiveYear} track />
        <PillTabs label="Δίκτυο" items={networkTabs} active={activeNetwork}
          onChange={setActiveNetwork} track />
      </div>

      {loading && <p className="text-sm text-gray-500 dark:text-gray-400">Φόρτωση…</p>}
      {loadError && !loading && (
        <p className="text-sm font-medium text-orange-600 dark:text-orange-400">{loadError}</p>
      )}
      {!loading && !loadError && filtered.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {items.length === 0 ? 'Κανένα τεύχος ακόμη.' : 'Κανένα τεύχος με αυτά τα φίλτρα.'}
        </p>
      )}

      {!loading && !loadError && visible.length > 0 && (
        <ul className="divide-y divide-gray-200 dark:divide-gray-700">
          {visible.map(it => (
            <li key={it.documentId} className="py-2">
              <div className="flex items-center gap-3">
                <span className="notranslate text-xs font-bold tracking-wide text-coral dark:text-coral-light w-16 shrink-0">
                  {networkOf(it.Network)?.label || it.Network}
                </span>
                <a href={it.Url} target="_blank" rel="noopener noreferrer"
                  className="flex-1 min-w-0 text-sm text-charcoal dark:text-gray-100 hover:underline truncate">
                  {it.Title}
                </a>
                <span className="notranslate text-xs text-gray-500 dark:text-gray-400 shrink-0">{grDate(it.Date)}</span>
                {canWrite && confirmingDelete !== it.documentId && (
                  <>
                    <button type="button" onClick={() => startEdit(it)}
                      className="text-xs font-bold text-coral dark:text-coral-light hover:underline shrink-0">
                      Επεξεργασία
                    </button>
                    <button type="button" onClick={() => { setConfirmingDelete(it.documentId); setDone(null) }}
                      className="text-xs font-bold text-gray-500 hover:text-orange-600 dark:text-gray-400 dark:hover:text-orange-400 shrink-0">
                      Διαγραφή
                    </button>
                  </>
                )}
              </div>

              {canWrite && confirmingDelete === it.documentId && (
                <div role="alert"
                  className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900 px-3 py-2">
                  <span className="text-sm text-orange-800 dark:text-orange-200">
                    Οριστική διαγραφή του τεύχους «{it.Title}». Δεν αναιρείται και δεν κρατιέται αντίγραφο.
                  </span>
                  <div className="ml-auto flex items-center gap-2">
                    <button type="button" onClick={() => remove(it)} disabled={deleting}
                      className="rounded-xl bg-orange-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50">
                      {deleting ? 'Διαγραφή…' : 'Ναι, διαγραφή οριστικά'}
                    </button>
                    <button type="button" onClick={() => setConfirmingDelete(null)} disabled={deleting}
                      className="rounded-xl border border-gray-300 dark:border-gray-600 px-3 py-1.5 text-xs font-bold text-charcoal dark:text-gray-200 hover:bg-white dark:hover:bg-gray-700 disabled:opacity-50">
                      Άκυρο
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {!loading && !loadError && (hidden > 0 || showAll) && filtered.length > PAGE && (
        <button type="button" onClick={() => setShowAll(v => !v)}
          className="mt-3 text-xs font-bold text-coral dark:text-coral-light hover:underline">
          {showAll ? 'Λιγότερα' : `Περισσότερα (${hidden})`}
        </button>
      )}
    </>
  )

  const formPane = (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
        <div>
          <label className={labelCls} htmlFor="xn-network">Δίκτυο</label>
          <select id="xn-network" className={`${FIELD} oc-field`} value={network} onChange={e => setNetwork(e.target.value)}>
            <option value="">— επίλεξε δίκτυο —</option>
            {NETWORKS.map(n => (
              <option key={n.id} value={n.id}>{n.label} — {n.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="xn-date">Ημερομηνία τεύχους</label>
          <input id="xn-date" type="date" className={`${FIELD} oc-field`} value={date} onChange={e => setDate(e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xn-title">Τίτλος</label>
          <input id="xn-title" className={FIELD} value={title} onChange={e => setTitle(e.target.value)}
            maxLength={200} placeholder="π.χ. The ENCC Newsletter — July" />
        </div>
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xn-url">Σύνδεσμος</label>
          <input id="xn-url" className={FIELD} value={url} inputMode="url"
            onChange={e => setUrl(e.target.value)} onBlur={onUrlBlur}
            placeholder="https://mailchi.mp/encc/..." />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Ό,τι ακολουθεί το «?» κόβεται: στο προωθημένο γράμμα είναι ο δείκτης του
            παραλήπτη, και θα μετρούσε κάθε μέλος ως εκείνον τον άνθρωπο.
          </p>
        </div>
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xn-image">
            Εικόνα (προαιρετική){editing ? ' — άδειο σημαίνει «κράτα τη σημερινή»' : ''}
          </label>
          <input id="xn-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif"
            className="text-sm text-charcoal dark:text-gray-100"
            onChange={e => setFile(e.target.files?.[0] || null)} />
        </div>
      </div>

      {formError && <p className="mt-4 text-sm font-medium text-orange-600 dark:text-orange-400">{formError}</p>}

      <div className="mt-5 flex items-center gap-3">
        <button type="button" onClick={submit} disabled={saving}
          className="inline-flex items-center rounded-2xl bg-coral px-5 py-2.5 text-white font-bold hover:bg-coral/90 disabled:opacity-50">
          {saving
            ? (editing ? 'Ενημέρωση…' : 'Καταχώρηση…')
            : (editing ? 'Ενημέρωση' : 'Καταχώρηση')}
        </button>
        <button type="button" onClick={cancelForm} disabled={saving}
          className="inline-flex items-center rounded-2xl border border-gray-300 dark:border-gray-600 px-5 py-2.5 font-bold text-charcoal dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50">
          Άκυρο
        </button>
      </div>
    </>
  )

  const switchCls = (on: boolean) =>
    `min-h-10 px-4 rounded-full text-sm font-bold transition-colors ${
      on ? 'bg-charcoal dark:bg-gray-100 text-white dark:text-gray-900'
         : 'text-charcoal dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'}`

  /**
   * Η ΔΙΟΡΘΩΣΗ ΕΙΝΑΙ ΜΕΡΟΣ ΤΗΣ «ΠΡΟΒΟΛΗΣ & ΔΙΟΡΘΩΣΗΣ», ΟΧΙ ΝΕΑ ΚΑΤΑΧΩΡΗΣΗ.
   * Ο διακόπτης έδειχνε το ΠΑΝΕΛ (`pane === 'form'`), οπότε πατώντας
   * «Επεξεργασία» πηδούσε στο «Νέα καταχώρηση» — έλεγε ότι φτιάχνεις
   * καινούργιο ενώ διόρθωνες υπάρχον. Δείχνει πλέον την ΠΡΟΘΕΣΗ.
   */
  const onView = pane === 'list' || editing !== null

  return (
    <div className={CARD}>
      <OcCollapseHeader
        open={open}
        onToggle={() => setOpen(v => !v)}
        title="Newsletters άλλων δικτύων"
        count={items.length}
        hint="CAE · ENCC · ALF · BAN · RESET!"
      />

      {open && (
        <div ref={paneRef} className="mt-5">
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-5">
            Σύνδεσμοι σε δημόσια τεύχη των δικτύων. Εμφανίζονται στα μέλη, στην ενότητα
            Newsletters του προφίλ, κάτω από την καρτέλα του δικτύου τους.
          </p>

          {canWrite && (
            <div className="inline-flex items-center gap-1 p-1 mb-5 rounded-full bg-gray-50 dark:bg-gray-900/40"
              role="tablist" aria-label="Τι κάνω εδώ">
              <button type="button" role="tab" aria-selected={onView}
                onClick={() => { clearForm(); setPane('list') }} className={switchCls(onView)}>
                Προβολή & διόρθωση
              </button>
              <button type="button" role="tab" aria-selected={!onView}
                onClick={startNew} className={switchCls(!onView)}>
                Νέα καταχώρηση
              </button>
            </div>
          )}

          {done && <p className="mb-4 text-sm font-medium text-green-700 dark:text-green-400">{done}</p>}

          {pane === 'form' && canWrite ? formPane : listPane}
        </div>
      )}
    </div>
  )
}
