'use client'

import { useCallback, useEffect, useState } from 'react'
import { NETWORKS, networkOf, cleanNewsletterUrl, validateExternalNewsletter } from '@/lib/externalNewsletters'

/**
 * Τεύχη ΑΛΛΩΝ δικτύων — καταχώρηση με το χέρι από την Επικοινωνία.
 *
 * Δεν είναι δικά μας γράμματα: είναι σύνδεσμοι σε δημόσια τεύχη τρίτων, που
 * εμφανίζονται στο αρχείο του μέλους κάτω από την καρτέλα του δικτύου τους.
 * Η εικόνα ανεβαίνει στην ΥΠΑΡΧΟΥΣΑ διαδρομή `/api/oc/campaigns/image` — ίδιο
 * φράγμα πρόσβασης, ίδια Βιβλιοθήκη Πολυμέσων, κανένα δεύτερο endpoint.
 */

const inputCls = 'w-full rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 px-3 py-2 text-base text-charcoal dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-coral'
const labelCls = 'block text-sm font-bold text-charcoal dark:text-gray-100 mb-1'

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

export default function OcExternalNewsletters() {
  const [items, setItems] = useState<Item[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [network, setNetwork] = useState<string>('')
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [url, setUrl] = useState('')
  const [file, setFile] = useState<File | null>(null)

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
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Network: network, Title: title, Date: date, Url: url, ImageId: imageId }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) { setFormError(json?.error || 'Αποτυχία καταχώρησης'); return }

      setDone('Καταχωρήθηκε')
      setNetwork(''); setTitle(''); setDate(''); setUrl(''); setFile(null)
      await load()
    } catch {
      setFormError('Αποτυχία καταχώρησης')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (it: Item) => {
    const res = await fetch(`/api/oc/external-newsletters?documentId=${encodeURIComponent(it.documentId)}`,
      { method: 'DELETE' })
    if (res.ok) await load()
    else {
      const json = await res.json().catch(() => null)
      setLoadError(json?.error || 'Αποτυχία διαγραφής')
    }
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-8">
      <h2 className="text-xl font-bold text-charcoal dark:text-gray-100">Newsletters άλλων δικτύων</h2>
      <p className="text-sm text-gray-600 dark:text-gray-300 mt-1 mb-6">
        Σύνδεσμοι σε δημόσια τεύχη των δικτύων. Εμφανίζονται στα μέλη, στην ενότητα
        Newsletters του προφίλ, κάτω από την καρτέλα του δικτύου τους.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
        <div>
          <label className={labelCls} htmlFor="xn-network">Δίκτυο</label>
          <select id="xn-network" className={inputCls} value={network} onChange={e => setNetwork(e.target.value)}>
            <option value="">— επίλεξε δίκτυο —</option>
            {NETWORKS.map(n => (
              <option key={n.id} value={n.id}>{n.label} — {n.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="xn-date">Ημερομηνία τεύχους</label>
          <input id="xn-date" type="date" className={inputCls} value={date} onChange={e => setDate(e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xn-title">Τίτλος</label>
          <input id="xn-title" className={inputCls} value={title} onChange={e => setTitle(e.target.value)}
            maxLength={200} placeholder="π.χ. The ENCC Newsletter — July" />
        </div>
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xn-url">Σύνδεσμος</label>
          <input id="xn-url" className={inputCls} value={url} inputMode="url"
            onChange={e => setUrl(e.target.value)} onBlur={onUrlBlur}
            placeholder="https://mailchi.mp/encc/..." />
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
            Ό,τι ακολουθεί το «?» κόβεται: στο προωθημένο γράμμα είναι ο δείκτης του
            παραλήπτη, και θα μετρούσε κάθε μέλος ως εκείνον τον άνθρωπο.
          </p>
        </div>
        <div className="md:col-span-2">
          <label className={labelCls} htmlFor="xn-image">Εικόνα (προαιρετική)</label>
          <input id="xn-image" type="file" accept="image/png,image/jpeg,image/webp,image/gif"
            className="text-sm text-charcoal dark:text-gray-100"
            onChange={e => setFile(e.target.files?.[0] || null)} />
        </div>
      </div>

      {formError && <p className="mt-4 text-sm font-medium text-orange-600 dark:text-orange-400">{formError}</p>}
      {done && <p className="mt-4 text-sm font-medium text-green-700 dark:text-green-400">{done}</p>}

      <button type="button" onClick={submit} disabled={saving}
        className="mt-5 inline-flex items-center rounded-2xl bg-coral px-5 py-2.5 text-white font-bold hover:bg-coral/90 disabled:opacity-50">
        {saving ? 'Καταχώρηση…' : 'Καταχώρηση'}
      </button>

      <div className="mt-8">
        <h3 className="font-bold text-charcoal dark:text-gray-100 mb-3">Καταχωρημένα</h3>
        {loading && <p className="text-sm text-gray-500 dark:text-gray-400">Φόρτωση…</p>}
        {loadError && !loading && (
          <p className="text-sm font-medium text-orange-600 dark:text-orange-400">{loadError}</p>
        )}
        {!loading && !loadError && items.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">Κανένα τεύχος ακόμη.</p>
        )}
        {!loading && !loadError && items.length > 0 && (
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {items.map(it => (
              <li key={it.documentId} className="flex items-center gap-3 py-2">
                <span className="text-xs font-bold tracking-wide text-coral dark:text-coral-light w-16 shrink-0">
                  {networkOf(it.Network)?.label || it.Network}
                </span>
                <a href={it.Url} target="_blank" rel="noopener noreferrer"
                  className="flex-1 min-w-0 text-sm text-charcoal dark:text-gray-100 hover:underline truncate">
                  {it.Title}
                </a>
                <span className="text-xs text-gray-500 dark:text-gray-400 shrink-0">{grDate(it.Date)}</span>
                <button type="button" onClick={() => remove(it)}
                  className="text-xs font-bold text-gray-500 hover:text-orange-600 dark:text-gray-400 dark:hover:text-orange-400 shrink-0">
                  Διαγραφή
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
