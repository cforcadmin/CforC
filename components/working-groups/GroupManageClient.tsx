'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'

/**
 * ΔΙΑΧΕΙΡΙΣΗ ΟΜΑΔΑΣ — ΑΙΤΗΜΑΤΑ, ΜΕΛΗ, ΣΤΟΙΧΕΙΑ.
 *
 * Κάθε ενέργεια γράφει το αποτέλεσμά της ΔΙΠΛΑ ΤΗΣ, όχι σε μπάνερ στην
 * κορυφή: ένα κουμπί που για τον χρήστη αποτυγχάνει σιωπηλά είναι χαλασμένο
 * κουμπί, όσο σωστό κι αν είναι το μήνυμα τριακόσια pixel πιο πάνω.
 *
 * Και κάθε ενέργεια που στέλνει γράμμα το ΛΕΕΙ πριν πατηθεί — η αφαίρεση
 * μέλους ειδοποιεί το μέλος («with an email — transparency», 2/12/2026).
 */

type Req = {
  documentId: string
  Status: string
  Message?: string | null
  RequestedAt?: string | null
  DecidedAt?: string | null
  Member?: { documentId: string; Name?: string | null; AM?: number | null } | null
  DecidedBy?: { Name?: string | null } | null
}

type Group = {
  documentId: string
  Name: string
  EngName?: string | null
  Description: string
  EngDescription?: string | null
  MaterialUrl?: string | null
  ImageAltText?: string | null
  Slug: string
  imageUrl?: string | null
  coordinatorName?: string | null
}

type Payload = {
  group: Group
  members: Array<{ documentId: string; Name?: string | null; AM?: number | null }>
  requests: Req[]
  requestsUnavailable?: boolean
  isIt?: boolean
  amCoordinator?: boolean
}

const CARD = 'bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-6 mb-6'
const LABEL = 'block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1'
const INPUT = 'w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-charcoal dark:text-gray-100'
const BTN = 'px-4 py-2 rounded-full text-xs font-bold transition-colors disabled:opacity-50'
const PRIMARY = `${BTN} bg-coral text-charcoal hover:bg-coral/90`
const GHOST = `${BTN} border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:border-coral`

const grDate = (iso?: string | null) => {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('el-GR', {
      day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Athens',
    }).format(new Date(iso))
  } catch { return '—' }
}

export default function GroupManageClient({ slug }: { slug: string }) {
  const [data, setData] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  /** Μήνυμα ανά ενέργεια — το κλειδί είναι το αντικείμενό της */
  const [msg, setMsg] = useState<Record<string, string>>({})

  // Στοιχεία
  const [form, setForm] = useState<Partial<Group>>({})
  // Προσθήκη μέλους
  const [roster, setRoster] = useState<Array<{ documentId: string; Name: string; AM?: number | null }>>([])
  const [search, setSearch] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const r = await fetch(`/api/working-groups/manage?slug=${encodeURIComponent(slug)}`, { cache: 'no-store' })
      const j = await r.json().catch(() => null)
      if (!r.ok) { setError(j?.error || `Αποτυχία (HTTP ${r.status})`); return }
      setData(j)
      setForm({
        Name: j.group.Name, EngName: j.group.EngName || '',
        Description: j.group.Description, EngDescription: j.group.EngDescription || '',
        MaterialUrl: j.group.MaterialUrl || '', ImageAltText: j.group.ImageAltText || '',
      })
    } catch {
      setError('Δεν ολοκληρώθηκε η κλήση')
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => { load() }, [load])

  async function act(key: string, body: Record<string, unknown>, done: (j: any) => string) {
    setBusy(key); setMsg(m => ({ ...m, [key]: '' }))
    try {
      const r = await fetch('/api/working-groups/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, ...body }),
      })
      const j = await r.json().catch(() => null)
      if (!r.ok || !j?.ok) {
        setMsg(m => ({ ...m, [key]: j?.error || `Αποτυχία (HTTP ${r.status})` }))
        return
      }
      setMsg(m => ({ ...m, [key]: done(j) }))
      await load()
    } catch {
      setMsg(m => ({ ...m, [key]: 'Δεν ολοκληρώθηκε η κλήση — τίποτα δεν άλλαξε' }))
    } finally {
      setBusy(null)
    }
  }

  /** «Στάλθηκε» ή «ΔΕΝ στάλθηκε»: το γράμμα που δεν έφυγε δεν σιωπά. */
  const mailNote = (sent: boolean | null | undefined) =>
    sent === false ? ' — ΤΟ EMAIL ΔΕΝ ΣΤΑΛΘΗΚΕ' : sent ? ' · το email στάλθηκε' : ''

  async function loadRoster() {
    if (roster.length) return
    try {
      /**
       * ΣΕΛΙΔΑ-ΣΕΛΙΔΑ. Το `limit=1000` ΕΔΕΙΧΝΕ ότι φέρνει όλο το μητρώο, αλλά
       * το Strapi κόβει στα 100 ό,τι κι αν ζητηθεί: μετρημένο 8/12/2026, 120
       * μέλη και η απάντηση 100. Είκοσι μέλη δεν εμφανίζονταν ΠΟΤΕ σε αυτή
       * την αναζήτηση, άρα δεν μπορούσαν να μπουν σε ομάδα εργασίας — χωρίς
       * κανένα μήνυμα, σαν να μην υπάρχουν.
       */
      const all: any[] = []
      for (let page = 1; page <= 20; page++) {
        const r = await fetch('/api/strapi/members?fields[0]=Name&fields[1]=AM&sort=Name:asc'
          + `&pagination[page]=${page}&pagination[pageSize]=100`,
          { cache: 'no-store' })
        const j = await r.json().catch(() => null)
        const batch: any[] = j?.data || []
        all.push(...batch)
        const pageCount = j?.meta?.pagination?.pageCount ?? 1
        if (page >= pageCount || batch.length === 0) break
      }
      setRoster(all.map((m: any) => ({ documentId: m.documentId, Name: m.Name, AM: m.AM })))
    } catch { /* η αναζήτηση μένει άδεια — το λέει η οθόνη */ }
  }

  async function uploadImage(file: File) {
    const key = 'image'
    setBusy(key); setMsg(m => ({ ...m, [key]: '' }))
    try {
      const fd = new FormData()
      fd.append('slug', slug)
      fd.append('file', file)
      const r = await fetch('/api/working-groups/manage/image', { method: 'POST', body: fd })
      const j = await r.json().catch(() => null)
      if (!r.ok || !j?.ok) {
        setMsg(m => ({ ...m, [key]: j?.error || `Αποτυχία (HTTP ${r.status})` }))
        return
      }
      setMsg(m => ({ ...m, [key]: 'Η εικόνα άλλαξε' }))
      await load()
    } catch {
      setMsg(m => ({ ...m, [key]: 'Δεν ολοκληρώθηκε το ανέβασμα' }))
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-sm text-gray-500 dark:text-gray-400">Φορτώνει…</div>
  }
  if (error || !data) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <p className="text-sm font-bold text-charcoal dark:text-gray-100">{error || 'Κάτι πήγε στραβά'}</p>
        <Link href="/profile#working-groups" className="text-coral hover:underline text-sm">← Οι Ομάδες Εργασίας</Link>
      </div>
    )
  }

  const pending = data.requests.filter(r => r.Status === 'pending')
  const decided = data.requests.filter(r => r.Status !== 'pending')
  const dirty = (['Name', 'EngName', 'Description', 'EngDescription', 'MaterialUrl', 'ImageAltText'] as const)
    .some(f => String(form[f] ?? '') !== String((data.group as any)[f] ?? ''))

  const roomFor = roster
    .filter(m => !data.members.some(x => x.documentId === m.documentId))
    .filter(m => search.trim().length >= 2 && String(m.Name || '').toLowerCase().includes(search.trim().toLowerCase()))
    .slice(0, 8)

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
      <Link href="/profile#working-groups"
        className="inline-flex items-center gap-2 text-sm font-medium text-charcoal dark:text-gray-200 hover:text-coral mb-6">
        ← Οι Ομάδες Εργασίας
      </Link>

      <div className={CARD}>
        <h1 className="text-2xl font-bold text-charcoal dark:text-white">{data.group.Name}</h1>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          Διαχείριση ομάδας · συντονισμός: {data.group.coordinatorName || '—'}
          {data.isIt && !data.amCoordinator && ' · βλέπεις ως IT'}
        </p>
      </div>

      {/* ── ΑΙΤΗΜΑΤΑ ─────────────────────────────────────────────── */}
      <section className={CARD}>
        <h2 className="text-lg font-bold text-charcoal dark:text-white mb-1">
          Αιτήματα συμμετοχής{pending.length > 0 && <span className="text-coral"> · {pending.length}</span>}
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Η αποδοχή βάζει το μέλος στην ομάδα και του στέλνει email. Η απόρριψη στέλνει επίσης email.
        </p>

        {data.requestsUnavailable ? (
          <p className="text-xs font-bold text-charcoal dark:text-gray-100">
            Τα αιτήματα δεν διαβάστηκαν — δεν σημαίνει ότι δεν υπάρχουν.
          </p>
        ) : pending.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">Κανένα εκκρεμές αίτημα.</p>
        ) : (
          <ul className="space-y-3">
            {pending.map(r => {
              const key = `req-${r.documentId}`
              return (
                <li key={r.documentId} className="rounded-2xl border border-gray-200 dark:border-gray-700 p-4">
                  <p className="text-sm font-bold text-charcoal dark:text-gray-100">
                    {r.Member?.Name || '—'}
                    {r.Member?.AM != null && (
                      <span className="font-normal text-gray-500 dark:text-gray-400 notranslate"> · ΑΜ {r.Member.AM}</span>
                    )}
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">Αίτημα: {grDate(r.RequestedAt)}</p>
                  {r.Message && (
                    <p className="mt-2 text-sm text-charcoal dark:text-gray-200 whitespace-pre-line">{r.Message}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-3">
                    <button type="button" className={PRIMARY} disabled={busy === key}
                      onClick={() => act(key, { action: 'accept', requestId: r.documentId },
                        j => `Μπήκε στην ομάδα: ${j.memberName || ''}${mailNote(j.emailSent)}${j.stamped === false ? ' — ΠΡΟΣΟΧΗ: το αίτημα δεν σφραγίστηκε' : ''}`)}>
                      {busy === key ? '…' : 'Αποδοχή'}
                    </button>
                    <button type="button" className={GHOST} disabled={busy === key}
                      onClick={() => act(key, { action: 'reject', requestId: r.documentId },
                        j => `Απορρίφθηκε${mailNote(j.emailSent)}`)}>
                      Απόρριψη
                    </button>
                  </div>
                  {msg[key] && <p className="mt-2 text-xs font-bold text-charcoal dark:text-gray-100">{msg[key]}</p>}
                </li>
              )
            })}
          </ul>
        )}

        {decided.length > 0 && (
          <details className="mt-4">
            <summary className="text-xs font-bold text-gray-500 dark:text-gray-400 cursor-pointer">
              Κριμένα αιτήματα ({decided.length})
            </summary>
            <ul className="mt-2 space-y-1">
              {decided.map(r => (
                <li key={r.documentId} className="text-xs text-gray-500 dark:text-gray-400">
                  {r.Member?.Name || '—'} · {r.Status === 'accepted' ? 'Αποδοχή' : r.Status === 'rejected' ? 'Απόρριψη' : r.Status}
                  {' · '}{grDate(r.DecidedAt)}{r.DecidedBy?.Name ? ` · ${r.DecidedBy.Name}` : ''}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* ── ΜΕΛΗ ─────────────────────────────────────────────────── */}
      <section className={CARD}>
        <h2 className="text-lg font-bold text-charcoal dark:text-white mb-1">
          Μέλη <span className="notranslate">({data.members.length})</span>
        </h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Η προσθήκη και η αφαίρεση στέλνουν email στο μέλος.
        </p>

        {data.members.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Η ομάδα δεν έχει ακόμη μέλη.</p>
        ) : (
          <ul className="space-y-2 mb-4">
            {data.members.map(m => {
              const key = `mem-${m.documentId}`
              return (
                <li key={m.documentId} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-200 dark:border-gray-700 px-4 py-2">
                  <span className="text-sm text-charcoal dark:text-gray-100">
                    {m.Name}
                    {m.AM != null && <span className="text-gray-500 dark:text-gray-400 notranslate"> · ΑΜ {m.AM}</span>}
                  </span>
                  <span className="flex items-center gap-2">
                    {msg[key] && <span className="text-xs font-bold text-charcoal dark:text-gray-100">{msg[key]}</span>}
                    <button type="button" className={GHOST} disabled={busy === key}
                      onClick={() => act(key, { action: 'remove-member', memberDocId: m.documentId },
                        j => `Αφαιρέθηκε${mailNote(j.emailSent)}`)}>
                      {busy === key ? '…' : 'Αφαίρεση'}
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
        )}

        <label className={LABEL} htmlFor="add-member">Προσθήκη μέλους</label>
        <input id="add-member" className={INPUT} value={search} placeholder="Όνομα μέλους — δύο γράμματα τουλάχιστον"
          onFocus={loadRoster} onChange={e => setSearch(e.target.value)} />
        {search.trim().length >= 2 && (
          roomFor.length === 0 ? (
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {roster.length === 0 ? 'Το μητρώο δεν φορτώθηκε.' : 'Κανένα μέλος εκτός ομάδας με αυτό το όνομα.'}
            </p>
          ) : (
            <ul className="mt-2 space-y-1">
              {roomFor.map(m => (
                <li key={m.documentId} className="flex items-center justify-between gap-2">
                  <span className="text-sm text-charcoal dark:text-gray-100">
                    {m.Name}{m.AM != null && <span className="text-gray-500 dark:text-gray-400 notranslate"> · ΑΜ {m.AM}</span>}
                  </span>
                  <button type="button" className={GHOST} disabled={busy === 'add'}
                    onClick={() => act('add', { action: 'add-member', memberDocId: m.documentId },
                      j => `Προστέθηκε: ${j.memberName || m.Name}${mailNote(j.emailSent)}`)}>
                    Προσθήκη
                  </button>
                </li>
              ))}
            </ul>
          )
        )}
        {msg['add'] && <p className="mt-2 text-xs font-bold text-charcoal dark:text-gray-100">{msg['add']}</p>}
      </section>

      {/* ── ΣΤΟΙΧΕΙΑ ─────────────────────────────────────────────── */}
      <section className={CARD}>
        <h2 className="text-lg font-bold text-charcoal dark:text-white mb-1">Στοιχεία ομάδας</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          Ό,τι βλέπουν τα μέλη στη λίστα των ομάδων. Ο συντονισμός, η σειρά και η διεύθυνση
          (slug) δεν αλλάζουν από εδώ — η διεύθυνση ζει μέσα σε συνδέσμους που έχουν σταλεί.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className={LABEL} htmlFor="f-name">Όνομα</label>
            <input id="f-name" className={INPUT} value={form.Name ?? ''}
              onChange={e => setForm(f => ({ ...f, Name: e.target.value }))} />
          </div>
          <div>
            <label className={LABEL} htmlFor="f-engname">Όνομα (EN)</label>
            <input id="f-engname" className={INPUT} value={form.EngName ?? ''}
              onChange={e => setForm(f => ({ ...f, EngName: e.target.value }))} />
          </div>
        </div>

        <div className="mt-4">
          <label className={LABEL} htmlFor="f-desc">Περιγραφή</label>
          <textarea id="f-desc" rows={6} className={INPUT} value={form.Description ?? ''}
            onChange={e => setForm(f => ({ ...f, Description: e.target.value }))} />
        </div>
        <div className="mt-4">
          <label className={LABEL} htmlFor="f-engdesc">Περιγραφή (EN)</label>
          <textarea id="f-engdesc" rows={4} className={INPUT} value={form.EngDescription ?? ''}
            onChange={e => setForm(f => ({ ...f, EngDescription: e.target.value }))} />
        </div>

        <div className="grid gap-4 md:grid-cols-2 mt-4">
          <div>
            <label className={LABEL} htmlFor="f-material">Σύνδεσμος υλικού</label>
            <input id="f-material" className={INPUT} value={form.MaterialUrl ?? ''} placeholder="https://…"
              onChange={e => setForm(f => ({ ...f, MaterialUrl: e.target.value }))} />
          </div>
          <div>
            <label className={LABEL} htmlFor="f-alt">Περιγραφή εικόνας (alt)</label>
            <input id="f-alt" className={INPUT} value={form.ImageAltText ?? ''}
              onChange={e => setForm(f => ({ ...f, ImageAltText: e.target.value }))} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-4">
          <button type="button" className={PRIMARY} disabled={busy === 'details' || !dirty}
            onClick={() => act('details', { action: 'update-details', ...form }, () => 'Τα στοιχεία αποθηκεύτηκαν')}>
            {busy === 'details' ? 'Αποθήκευση…' : 'Αποθήκευση στοιχείων'}
          </button>
          {!dirty && <span className="text-xs text-gray-500 dark:text-gray-400">Καμία αλλαγή</span>}
          {msg['details'] && <span className="text-xs font-bold text-charcoal dark:text-gray-100">{msg['details']}</span>}
        </div>
      </section>

      {/* ── ΕΙΚΟΝΑ ───────────────────────────────────────────────── */}
      <section className={CARD}>
        <h2 className="text-lg font-bold text-charcoal dark:text-white mb-1">Εικόνα</h2>
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
          JPG, PNG ή WebP — έως 5 MB. Η νέα εικόνα αντικαθιστά την προηγούμενη αμέσως.
        </p>
        {data.group.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.group.imageUrl} alt={data.group.ImageAltText || data.group.Name}
            className="w-40 h-40 object-cover rounded-2xl mb-3" />
        )}
        <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy === 'image'}
          onChange={e => { const f = e.target.files?.[0]; if (f) uploadImage(f) }}
          className="block text-sm text-charcoal dark:text-gray-200" />
        {msg['image'] && <p className="mt-2 text-xs font-bold text-charcoal dark:text-gray-100">{msg['image']}</p>}
      </section>
    </div>
  )
}
