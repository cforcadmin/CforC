'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { usePreviewPane, OcPreviewPane, previewTrack } from './OcPreviewPane'
import { BlockEditor, PreviewFrame, ImageField, PositionRail, CONTROL, CARD, EYEBROW, type EditorBlock } from '@/components/oc/OcCampaigns'
import { useBlockHistory } from './useBlockHistory'
import { CONTENT_TYPES, type ContentTypeKey, type ContentField } from '@/lib/ocContent'
import { extractTextFromBlocks } from '@/lib/renderBlocks'
import { TRACK, trackTabCls } from '@/components/shared/controlTokens'

/**
 * ΤΟ ΠΕΡΙΕΧΟΜΕΝΟ ΤΟΥ SITE, ΓΡΑΜΜΕΝΟ ΕΔΩ — Νέα, Έργα, Καταχωρήσεις.
 *
 * Μέχρι σήμερα άνοιγε κανείς το Strapi. Εδώ γράφονται με τα ΙΔΙΑ μπλοκ που
 * φτιάχνουν το newsletter, ώστε ένα άρθρο να μοιάζει με το γράμμα που το
 * ανήγγειλε.
 *
 * ΓΙΑΤΙ ΔΑΝΕΙΖΕΤΑΙ ΤΟΝ ΣΥΝΘΕΤΗ ΑΝΤΙ ΝΑ ΤΟΝ ΞΑΝΑΓΡΑΨΕΙ: ο BlockEditor, η
 * PreviewFrame και το ImageField είναι ΟΙ ΙΔΙΕΣ οθόνες που χρησιμοποιεί το
 * newsletter. Ένα δεύτερο αντίγραφο θα απέκλινε στην πρώτη διόρθωση, και θα
 * ξανάρχιζε το «η προεπισκόπηση δείχνει άλλο από το δημοσιευμένο».
 */

interface Meta {
  blockLabels: Record<string, string>
  blockVariants: Record<string, { key: string; options: Array<{ value: string; label: string }> }>
  presets: Array<{ id: string; label: string; hint: string; blocks: EditorBlock[] }>
  mergeFields: Array<{ token: string; label: string; sample: string }>
  tocDefaultTitle?: string
}

type Notice = { kind: 'ok' | 'err'; text: string } | null
type SortKey = 'recent' | 'oldest' | 'title'

const TABS: ContentTypeKey[] = ['news', 'projects', 'entries', 'openCalls']

/** Πόσα δείχνει η λίστα πριν ζητηθούν κι άλλα */
const PAGE = 5

interface Draft {
  id: string | null
  fields: Record<string, any>
  blocks: EditorBlock[]
  headerStyle: 'none' | 'coral'
}

const emptyDraft = (): Draft => ({ id: null, fields: {}, blocks: [], headerStyle: 'none' })

/** Η ημερομηνία με την οποία ταξινομείται ένα στοιχείο, όποιο κι αν είναι */
const dateOf = (it: any): number => {
  const v = it.Date || it.publication_date || it.updatedAt || it.createdAt
  const t = v ? new Date(v).getTime() : NaN
  return Number.isNaN(t) ? 0 : t
}

export default function OcContent() {
  const [type, setType] = useState<ContentTypeKey>('news')
  const [meta, setMeta] = useState<Meta | null>(null)
  const [items, setItems] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [draft, setDraft] = useState<Draft | null>(null)
  /**
   * Ίδια αναίρεση με τον συνθέτη email — ο BlockEditor είναι ο ΙΔΙΟΣ.
   *
   * Εδώ τα μπλοκ δεν έχουν δικό τους useState: ζουν μέσα στο `draft`. Γι'
   * αυτό το hook ΤΥΛΙΓΕΙ ένα ζεύγος (τιμή, εφαρμογή) αντί να κατέχει
   * κατάσταση — αλλιώς θα χρειαζόταν αναδιάρθρωση της μίας από τις δύο
   * οθόνες για μια προσθήκη.
   */
  const applyBlocks = useCallback(
    (b: EditorBlock[]) => setDraft(d => (d ? { ...d, blocks: b } : d)), [])
  const history = useBlockHistory<EditorBlock>(draft?.blocks ?? [], applyBlocks)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const [preview, setPreview] = useState('')
  /** Οι επιλογές των πεδίων σχέσης — σήμερα μόνο το «Έργο» των Καταχωρήσεων */
  const [relations, setRelations] = useState<Record<string, Array<{ value: string; label: string }>>>({})
  const [goTo, setGoTo] = useState<{ i: number; n: number } | null>(null)
  const [cursor, setCursor] = useState(0)

  const t = CONTENT_TYPES[type]

  /**
   * Μέγεθος, σύρσιμο, μεγέθυνση: ο ΙΔΙΟΣ μηχανισμός με την προεπισκόπηση του
   * email. Δική μου υλοποίηση εδώ θα απέκλινε στην πρώτη διόρθωση — και
   * απέκλινε ήδη μία φορά, σε τέσσερις γύρους σχολίων.
   */
  const gridRef = useRef<HTMLElement>(null)
  const pane = usePreviewPane({ defaultH: 520, sectionRef: gridRef })
  const [copied, setCopied] = useState<'ok' | 'err' | null>(null)

  /**
   * ΤΟ ΘΕΜΑ ΤΗΣ ΠΡΟΕΠΙΣΚΟΠΗΣΗΣ ΑΚΟΛΟΥΘΕΙ ΤΟ OC, ΖΩΝΤΑΝΑ.
   *
   * Το πλαίσιο είναι ΑΛΛΟ έγγραφο: δεν βλέπει ούτε το globals.css ούτε την
   * κλάση `.dark`. Το θέμα πάει ρητά στον server — οπότε χρειάζεται και
   * παρατηρητής, αλλιώς η προεπισκόπηση μένει στο θέμα που ίσχυε όταν
   * αποδόθηκε και δεν αλλάζει ποτέ.
   *
   * ΔΕΝ αφορά το δημοσιευμένο άρθρο: εκεί αποθηκεύονται μεταβλητές
   * (`var(--cfc-ink,…)`) και το θέμα το δίνει η σελίδα του ΕΠΙΣΚΕΠΤΗ.
   */
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const read = () => setDark(document.documentElement.classList.contains('dark'))
    read()
    const mo = new MutationObserver(read)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => mo.disconnect()
  }, [])

  /**
   * ΚΛΙΚ ΣΤΗΝ ΠΡΟΕΠΙΣΚΟΠΗΣΗ → Ο ΣΥΝΤΑΚΤΗΣ ΠΑΕΙ ΕΚΕΙ.
   *
   * Η σύντομη λάμψη δεν είναι στολίδι: σε μεγάλο άρθρο, χωρίς αυτήν δεν
   * καταλαβαίνεις πού σε πήγε.
   */
  const focusBlock = useCallback((i: number) => {
    setCursor(i)
    const el = document.getElementById(`oc-block-${i}`)
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    el.classList.add('oc-flash')
    window.setTimeout(() => el.classList.remove('oc-flash'), 1400)
    const field = el.querySelector<HTMLElement>('input, textarea, [contenteditable="true"]')
    field?.focus({ preventScroll: true })
  }, [])

  /**
   * Ο ΟΛΙΣΘΗΤΗΡΑΣ ΑΚΟΛΟΥΘΕΙ ΤΟΝ ΣΥΝΤΑΚΤΗ.
   *
   * Χωρίς αυτόν τον παρατηρητή ο δείκτης κουνιόταν μόνο όταν τον έσερνε
   * κανείς: κυλούσες τα μπλοκ και η ένδειξη έμενε στο «1/8». Το κάτω
   * περιθώριο κρατά ως «τρέχον» το μπλοκ στο πάνω μισό της οθόνης.
   */
  const seen = useRef<Set<number>>(new Set())
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !draft) return
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        const i = Number((e.target as HTMLElement).dataset.blockIndex)
        if (!Number.isInteger(i)) continue
        if (e.isIntersecting) seen.current.add(i)
        else seen.current.delete(i)
      }
      if (seen.current.size) setCursor(Math.min(...seen.current))
    }, { rootMargin: '-110px 0px -55% 0px' })
    for (let i = 0; i < draft.blocks.length; i++) {
      const el = document.getElementById(`oc-block-${i}`)
      if (el) io.observe(el)
    }
    return () => { io.disconnect(); seen.current.clear() }
  }, [draft?.blocks.length, !!draft])

  /** Ο ολισθητήρας κινεί ΚΑΙ τα στοιχεία ΚΑΙ την προεπισκόπηση */
  const goToPosition = useCallback((i: number) => {
    const blocks = draft?.blocks ?? []
    const at = Math.max(0, Math.min(i, blocks.length - 1))
    setCursor(at)
    const el = document.getElementById(`oc-block-${at}`)
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 110 })
    setGoTo(g => ({ i: at, n: (g?.n ?? 0) + 1 }))
  }, [draft])

  /** Σε ποια ενότητα βρισκόμαστε — η τελευταία επικεφαλίδα πριν τον δείκτη */
  const hereSection = useMemo(() => {
    const blocks = draft?.blocks ?? []
    for (let i = Math.min(cursor, blocks.length - 1); i >= 0; i--) {
      const b = blocks[i]
      if (b?.type === 'section' && b.title) return String(b.title)
    }
    return ''
  }, [cursor, draft])

  /** Το HTML του άρθρου στο πρόχειρο — για επικόλληση όπου χρειαστεί */
  const copyHtml = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(preview)
      setCopied('ok')
    } catch { setCopied('err') }
    window.setTimeout(() => setCopied(null), 2200)
  }, [preview])

  const load = useCallback(async (which: ContentTypeKey) => {
    setLoading(true)
    try {
      const res = await fetch(`/api/oc/content?type=${which}`)
      const d = await res.json()
      if (!res.ok) throw new Error(d?.error || 'Αποτυχία')
      setItems(d.items || [])
      if (d.meta) setMeta(d.meta)
      setRelations(d.relations || {})
    } catch (e: any) {
      setNotice({ kind: 'err', text: e?.message || 'Αποτυχία φόρτωσης' })
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { load(type) }, [type, load])

  /**
   * Η προεπισκόπηση αποδίδεται στον SERVER, με τον ίδιο κώδικα που γράφει και
   * η αποθήκευση — ποτέ με δεύτερη υλοποίηση στον browser.
   *
   * Με καθυστέρηση: χωρίς αυτήν κάθε πληκτρολόγηση θα ήταν μία κλήση.
   */
  const previewTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    if (!draft) return
    window.clearTimeout(previewTimer.current)
    previewTimer.current = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/oc/content', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'preview', type,
            fields: draft.fields, blocks: draft.blocks, headerStyle: draft.headerStyle,
            /* Το πλαίσιο είναι ξεχωριστό έγγραφο και δεν ξέρει το θέμα του OC */
            theme: dark ? 'dark' : 'light',
          }),
        })
        const d = await res.json()
        if (res.ok) setPreview(d.html || '')
      } catch { /* η προεπισκόπηση δεν σταματά τη δουλειά */ }
    }, 400)
    return () => window.clearTimeout(previewTimer.current)
  }, [draft, type, dark])

  /**
   * ΕΝΑΛΛΑΓΗ: δεύτερο πάτημα κλείνει ό,τι άνοιξε το πρώτο.
   *
   * Η ετικέτα αλλάζει μαζί. Ένα κουμπί που λέει «Νέα καταχώρηση» και στην
   * πραγματικότητα κλείνει τον συνθέτη είναι χειρότερο από το να μην
   * κλείνει καθόλου.
   */
  const toggleComposer = () => {
    setNotice(null)
    if (draft) { setDraft(null); history.reset(); setPreview(''); return }
    setDraft(emptyDraft()); setPreview('')
  }

  const openItem = async (id: string) => {
    setBusy(true); setNotice(null)
    try {
      const res = await fetch(`/api/oc/content?type=${type}&id=${encodeURIComponent(id)}`)
      const d = await res.json()
      if (!res.ok) throw new Error(d?.error || 'Δεν βρέθηκε')
      const item = d.item || {}
      const stored = item.Blocks || {}
      const blocks: EditorBlock[] = Array.isArray(stored.blocks) ? stored.blocks : []

      const fields: Record<string, any> = {}
      for (const f of t.fields) {
        const v = item[f.name]
        if (f.kind === 'media') {
          const m = Array.isArray(v) ? v[0] : v
          /* ΟΛΟ το άλμπουμ ταξιδεύει, όχι μόνο η εικόνα που δείχνεται:
             αλλιώς η πρώτη αποθήκευση ενός παλιού άρθρου θα έσβηνε τις
             υπόλοιπες φωτογραφίες του καρουζέλ. */
          const all = Array.isArray(v) ? v.map((x: any) => x?.id).filter(Number.isInteger) : []
          fields[f.name] = m
            ? { mediaId: m.id, src: m.url, alt: '', ...(all.length > 1 ? { mediaIds: all } : {}) }
            : undefined
        } else if (f.kind === 'relation') {
          /* Το Strapi γυρίζει ολόκληρη τη συνδεδεμένη εγγραφή· η οθόνη
             κρατά μόνο το αναγνωριστικό, που είναι και η τιμή του μενού. */
          fields[f.name] = (v && typeof v === 'object' ? (v as any).documentId : v) ?? ''
        } else if (t.plainBody && f.name === t.bodyField) {
          /* Το σώμα γυρίζει από το Strapi ως πίνακας παραγράφων, αλλά η
             οθόνη το δείχνει σε πλαίσιο κειμένου: χωρίς ισοπέδωση γράφει
             «[object Object]». Ο γύρος είναι συμμετρικός — το
             extractTextFromBlocks ενώνει με κενή γραμμή, το textBodyBlocks
             ξανασπάει στην ίδια. */
          fields[f.name] = extractTextFromBlocks(v)
        } else fields[f.name] = v ?? ''
      }

      setDraft({ id, fields, blocks, headerStyle: stored.headerStyle === 'coral' ? 'coral' : 'none' })
      history.reset()

      /* ΣΥΜΒΑΤΟΤΗΤΑ: ό,τι γράφτηκε πριν από αυτή την οθόνη δεν έχει μπλοκ.
         Ανοίγει με άδειο συνθέτη και μια σημείωση, αντί να σβήσει ό,τι υπάρχει. */
      if (!blocks.length && !t.plainBody) {
        setNotice({ kind: 'ok', text:
          `${t.forms.demonstrative} γράφτηκε στο Strapi, όχι εδώ — το κείμενό του δεν έχει μπλοκ. `
          + 'Όσο ο συνθέτης μένει άδειος, η σελίδα συνεχίζει να δείχνει το παλιό κείμενο.' })
      }
    } catch (e: any) {
      setNotice({ kind: 'err', text: e?.message || 'Αποτυχία' })
    } finally { setBusy(false) }
  }

  const setField = (name: string, value: any) =>
    setDraft(d => d ? { ...d, fields: { ...d.fields, [name]: value } } : d)

  const save = async () => {
    if (!draft) return
    setBusy(true); setNotice(null)
    try {
      const res = await fetch('/api/oc/content', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save', type, id: draft.id || undefined,
          fields: draft.fields, blocks: draft.blocks, headerStyle: draft.headerStyle,
        }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d?.error || 'Αποτυχία αποθήκευσης')
      setNotice({ kind: 'ok', text: `${t.forms.nominative} αποθηκεύτηκε και είναι ζωντανό στο site.` })
      setDraft(dr => dr ? { ...dr, id: d.id } : dr)
      await load(type)
    } catch (e: any) {
      setNotice({ kind: 'err', text: e?.message || 'Αποτυχία' })
    } finally { setBusy(false) }
  }

  const missing = useMemo(() => {
    if (!draft) return []
    return t.fields
      .filter(f => f.required)
      .filter(f => f.kind === 'media'
        ? !Number.isInteger(draft.fields[f.name]?.mediaId)
        : String(draft.fields[f.name] ?? '').trim() === '')
      .map(f => f.label)
  }, [draft, t])

  return (
    <div className="space-y-5">
      {/* Ίδια μπάρα με τις καρτέλες του μηνύματος: ένα γυάλινο ενιαίο πλαίσιο
          με κοραλί το ενεργό. Τα χειριστήρια του OC είναι ένα λεξιλόγιο —
          δεν αποκτά κάθε οθόνη δικό της. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className={TRACK} role="tablist">
          {TABS.map(k => (
            <button key={k} type="button" role="tab" aria-selected={type === k}
              onClick={() => { setType(k); setDraft(null); history.reset(); setNotice(null) }}
              className={trackTabCls(type === k)}>
              {CONTENT_TYPES[k].label}
            </button>
          ))}
        </div>
        <button type="button" onClick={toggleComposer} aria-expanded={!!draft}
          className="ml-auto px-5 min-h-11 rounded-full bg-coral text-white text-sm font-bold hover:bg-coral-dark">
          {draft ? 'Κλείσιμο' : '+ Νέα καταχώρηση'}
        </button>
      </div>

      {notice && (
        <div role={notice.kind === 'err' ? 'alert' : 'status'}
          className={`rounded-2xl px-4 py-3 text-sm ${
            notice.kind === 'err'
              ? 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950 dark:text-red-200 dark:border-red-800'
              : 'bg-green-50 text-green-800 border border-green-200 dark:bg-green-950 dark:text-green-200 dark:border-green-800'
          }`}>
          {notice.text}
        </div>
      )}

      {!draft && (
        <ContentList items={items} type={type} loading={loading} onOpen={openItem} busy={busy} />
      )}

      {draft && meta && (
        /**
         * Η ΠΡΟΕΠΙΣΚΟΠΗΣΗ ΔΙΠΛΑ, ΟΧΙ ΑΠΟ ΚΑΤΩ.
         *
         * Στο `lg` (1024px) η οθόνη χωρίζεται ήδη στα δύο: αριστερά στοιχεία
         * και συνθέτης, δεξιά η προεπισκόπηση — κολλημένη, ώστε να μένει
         * ορατή όσο κατεβαίνει κανείς στα μπλοκ. Στο `2xl` ανοίγει σε τρεις
         * στήλες. Με όριο μόνο στο `xl` η προεπισκόπηση έπεφτε κάτω από τα
         * πάντα σε κανονικό παράθυρο, που είναι σαν να μην υπάρχει.
         */
        /**
         * ΙΔΙΑ ΔΟΜΗ ΜΕ ΤΟΝ ΣΥΝΘΕΤΗ EMAIL: ΜΙΑ στήλη με ό,τι γράφεται, και η
         * προεπισκόπηση σε κολλημένο <aside> στα δεξιά.
         *
         * Η προηγούμενη εκδοχή είχε τρεις στήλες με `2xl:contents` — δικιά μου
         * επινόηση που χρειαζόταν 1536px για να ανοίξει, και σε μη
         * μεγιστοποιημένο παράθυρο τα πάντα στοιβάζονταν: η προεπισκόπηση
         * κατέληγε ΚΑΤΩ από τον συνθέτη, δηλαδή άχρηστη.
         *
         * Χωρίζει από τις 768px, νωρίτερα κι από το email, γιατί εδώ η
         * αριστερή στήλη είναι φόρμα και χωράει στενότερη.
         */
        <section
          ref={gridRef}
          style={pane.twoCol && (pane.pv.l || pane.pv.w) ? {
            /* ΑΡΙΣΤΕΡΑ μεγαλώνει σπρώχνοντας ΟΛΟΚΛΗΡΟ τον συνθέτη στο
               αχρησιμοποίητο περιθώριο — τα μπλοκ ΜΕΤΑΚΙΝΟΥΝΤΑΙ, δεν
               στενεύουν. Η γραμμή του πλέγματος μεγαλώνει μαζί. */
            marginLeft: pane.pv.l ? -pane.pv.l : undefined,
            gridTemplateColumns: `minmax(0,1fr) auto ${previewTrack(pane)}`,
          } : undefined}
          className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,22rem)] xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,30rem)] items-start">
          <div className="space-y-5 min-w-0">
            <section className={CARD}>
              <h3 className={`${EYEBROW} mb-3`}>ΣΤΟΙΧΕΙΑ ΚΑΡΤΑΣ</h3>
              <div className="space-y-3">
                {t.fields.map(f => (
                  <Field key={f.name} field={f} value={draft.fields[f.name]}
                    options={relations[f.name]}
                    onChange={v => setField(f.name, v)} />
                ))}
              </div>
            </section>

            {/* Η πρόσκληση δεν έχει σελίδα να δείξει μπλοκ: ό,τι γραφόταν εδώ
                θα κατέληγε κομμένο σε τρεις γραμμές κειμένου στην κάρτα. Το
                σώμα της είναι το πεδίο «Περιγραφή» παραπάνω. */}
            {!t.plainBody && (
            <section className="space-y-4 min-w-0">
              <BlockEditor
                blocks={draft.blocks}
                setBlocks={history.set}
                history={history}
                meta={meta as any}
                kind="page"
                onReveal={i => { setCursor(i); setGoTo(g => ({ i, n: (g?.n ?? 0) + 1 })) }}
              />
              <div className={CARD}>
                <label className="text-sm text-charcoal dark:text-gray-200 flex items-center gap-2">
                  <input type="checkbox" checked={draft.headerStyle === 'coral'}
                    onChange={e => setDraft(d => d ? { ...d, headerStyle: e.target.checked ? 'coral' : 'none' } : d)} />
                  Κοραλί ζώνη με τον τίτλο μέσα στο άρθρο
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  Η σελίδα δείχνει ήδη τον τίτλο στην κορυφή — άφησέ το κλειστό εκτός αν τον θες και δεύτερη φορά.
                </p>
              </div>
            </section>
            )}
          </div>

          <PositionRail count={draft.blocks.length} cursor={cursor}
            here={hereSection} onGo={goToPosition} />

          <OcPreviewPane
              pane={pane} withLeftHandle
              empty="Συμπλήρωσε τίτλο και πρόσθεσε ένα μπλοκ"
              caption="Έτσι θα φαίνεται στο site. Το δημοσιευμένο άρθρο ακολουθεί το θέμα του ΕΠΙΣΚΕΠΤΗ — εδώ δείχνει το δικό σου."
              history={history}
              actions={
                <button type="button" onClick={copyHtml} disabled={!preview}
                  title="Αντιγράφει το HTML του άρθρου όπως φαίνεται"
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    copied === 'ok'
                      ? 'border-green-600 bg-green-50 text-green-800 dark:bg-green-900/30 dark:text-green-200'
                      : copied === 'err'
                        ? 'border-red-600 bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-200'
                        : 'border-gray-300 dark:border-gray-500 text-charcoal dark:text-white hover:border-coral hover:text-coral'
                  }`}>
                  {copied === 'ok' ? 'Αντιγράφηκε ✓' : copied === 'err' ? 'Δεν αντιγράφηκε' : 'Αντιγραφή HTML'}
                </button>
            }
            after={
              <div className={`${CARD} space-y-3`}>
                {missing.length > 0 && (
                  <p className="text-xs text-coral-dark dark:text-coral-light">Λείπουν: {missing.join(' · ')}</p>
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={save} disabled={busy || missing.length > 0}
                    className="flex-1 px-5 min-h-11 rounded-full bg-coral text-white text-sm font-bold hover:bg-coral-dark disabled:opacity-40">
                    {busy ? 'Αποθήκευση…' : draft.id ? 'Αποθήκευση' : `Δημοσίευση ${t.forms.genitive}`}
                  </button>
                  <button type="button" onClick={() => { setDraft(null); history.reset(); setNotice(null) }}
                    className={`${CONTROL} font-semibold`}>
                    Κλείσιμο
                  </button>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Η διαγραφή γίνεται από το Strapi — το διακριτικό του site δεν τη δικαιούται.
                </p>
              </div>
            }>
              {preview ? (
                <PreviewFrame html={preview} onPick={focusBlock} goTo={goTo} height={pane.pv.h}
                  maximized={pane.maximized} onToggleMaximize={pane.toggleMaximize} />
              ) : null}
            </OcPreviewPane>
        </section>
      )}
    </div>
  )
}

/**
 * Η ΛΙΣΤΑ: ΤΑ ΠΕΝΤΕ ΠΙΟ ΠΡΟΣΦΑΤΑ, ΚΑΙ ΜΕΤΑ ΟΣΑ ΖΗΤΗΘΟΥΝ.
 *
 * Σχεδόν πάντα η δουλειά αφορά κάτι που μόλις γράφτηκε. Σαράντα οκτώ άρθρα
 * σε μια στήλη κρύβουν ακριβώς αυτά. Η αναζήτηση και τα φίλτρα δουλεύουν
 * πάνω σε ΟΛΑ, όχι μόνο στα ορατά — αλλιώς «δεν βρέθηκε» θα σήμαινε «δεν
 * φαινόταν».
 */
function ContentList({ items, type, loading, onOpen, busy }: {
  items: any[]; type: ContentTypeKey; loading: boolean
  onOpen: (id: string) => void; busy: boolean
}) {
  const t = CONTENT_TYPES[type]
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState<SortKey>('recent')
  const [shown, setShown] = useState(PAGE)

  useEffect(() => { setShown(PAGE) }, [q, filter, sort, type])

  /** Οι τιμές του φίλτρου βγαίνουν από τα ΙΔΙΑ τα δεδομένα */
  const options = useMemo(() => {
    const f = t.filterField
    if (!f) return []
    const seen = new Map<string, string>()
    for (const it of items) {
      for (const raw of String(it[f.name] ?? '').split(',')) {
        const v = raw.trim()
        if (v) seen.set(v, labelFor(type, f.name, v))
      }
    }
    return [...seen.entries()].sort((a, b) => a[1].localeCompare(b[1], 'el'))
  }, [items, t, type])

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase()
    const out = items.filter(it => {
      if (needle && !String(it[t.titleField] ?? '').toLowerCase().includes(needle)) return false
      if (filter && t.filterField) {
        const vals = String(it[t.filterField.name] ?? '').split(',').map(x => x.trim())
        if (!vals.includes(filter)) return false
      }
      return true
    })
    out.sort((a, b) => sort === 'title'
      ? String(a[t.titleField] ?? '').localeCompare(String(b[t.titleField] ?? ''), 'el')
      : sort === 'oldest' ? dateOf(a) - dateOf(b) : dateOf(b) - dateOf(a))
    return out
  }, [items, q, filter, sort, t])

  if (loading) return <p className="text-sm text-gray-500 dark:text-gray-400">Φόρτωση…</p>

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={q} onChange={e => setQ(e.target.value)}
          placeholder={`Αναζήτηση σε ${items.length}…`} className={`${CONTROL} flex-1 min-w-52`} />
        {t.filterField && options.length > 0 && (
          <select value={filter} onChange={e => setFilter(e.target.value)} className={CONTROL}>
            <option value="">Όλα — {t.filterField.label}</option>
            {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        )}
        <select value={sort} onChange={e => setSort(e.target.value as SortKey)} className={CONTROL}>
          <option value="recent">Πιο πρόσφατα πρώτα</option>
          <option value="oldest">Παλαιότερα πρώτα</option>
          <option value="title">Αλφαβητικά</option>
        </select>
      </div>

      {!visible.length ? (
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {items.length ? 'Κανένα αποτέλεσμα με αυτά τα φίλτρα.' : `${t.forms.none} ακόμη.`}
        </p>
      ) : (
        <>
          <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-700">
            {visible.slice(0, shown).map(it => (
              <button key={it.documentId} type="button" disabled={busy}
                onClick={() => onOpen(it.documentId)}
                className="w-full text-left px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-center gap-3 disabled:opacity-50">
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-semibold text-charcoal dark:text-gray-100 truncate">
                    {it[t.titleField] || '(χωρίς τίτλο)'}
                  </span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400 truncate">
                    {/* Το slug φορτώνεται (το θέλει το άνοιγμα) αλλά ΔΕΝ δείχνεται:
                        είναι μια γραμμή greeklish που πνίγει ημερομηνία και
                        κατηγορία, δηλαδή ακριβώς ό,τι ψάχνει το μάτι. */}
                    {t.listFields
                      .filter(f => f !== t.titleField && f !== t.slugField)
                      .map(f => labelFor(type, f, it[f]))
                      .filter(Boolean).join(' · ')}
                  </span>
                </span>
                <span className="text-xs text-gray-400">Άνοιγμα</span>
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {Math.min(shown, visible.length)} από {visible.length}
            </span>
            {shown < visible.length && (
              <button type="button" onClick={() => setShown(s => s + PAGE * 3)}
                className={`${CONTROL} font-semibold`}>
                Δες περισσότερα
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Οι κωδικοί του Strapi γίνονται λέξεις — «in_progress» δεν λέει τίποτα */
function labelFor(type: ContentTypeKey, field: string, value: any): string {
  if (value === null || value === undefined || value === '') return ''
  if (value === true) return 'Προβεβλημένο'
  if (value === false) return ''
  const opt = CONTENT_TYPES[type].fields.find(f => f.name === field)
    ?.options?.find(o => o.value === value)
  if (opt) return opt.label
  /* Ίδια παγίδα με την προεπισκόπηση: ημερομηνία χωρίς ώρα δεν περνά ποτέ
     από new Date(), αλλιώς γυρίζει μια μέρα πίσω σε ζώνη πίσω από το UTC. */
  const ymd = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (ymd) return `${Number(ymd[3])}/${Number(ymd[2])}/${ymd[1]}`
  return String(value)
}

/** Ένα πεδίο — η μορφή του βγαίνει από το είδος, όχι από αντιγραμμένο JSX */
function Field({ field: f, value, onChange, options }: {
  field: ContentField; value: any; onChange: (v: any) => void
  /** Οι επιλογές ενός πεδίου σχέσης — έρχονται από το Strapi, όχι από τον κώδικα */
  options?: Array<{ value: string; label: string }>
}) {
  const label = (
    <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
      {f.label}{f.required && <span className="text-coral-dark dark:text-coral-light"> *</span>}
    </label>
  )
  const cls = 'w-full text-sm px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-charcoal dark:text-gray-100'
  const hint = f.hint && <p className="text-[11px] text-gray-400 dark:text-gray-500 mt-1 leading-snug">{f.hint}</p>

  if (f.kind === 'media') {
    return (
      <div>
        {label}
        <ImageField src={value?.src || ''} alt={value?.alt || ''} mediaId={value?.mediaId}
          /* Αντικατάσταση εικόνας = νέο άλμπουμ. Χωρίς αυτό το παλιό
             `mediaIds` θα επέζησε και θα ξανάφερνε τη σβησμένη εικόνα. */
          onChange={p => onChange(p.mediaId !== undefined && p.mediaId !== value?.mediaId
            ? { ...(value || {}), ...p, mediaIds: undefined }
            : { ...(value || {}), ...p })} />
        {hint}
      </div>
    )
  }

  if (f.kind === 'relation') {
    const list = options || []
    return (
      <div>
        {label}
        <select className={cls} value={value ?? ''} onChange={e => onChange(e.target.value)}>
          <option value="">— διάλεξε —</option>
          {list.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {/* Άδειο μενού σημαίνει ότι δεν διαβάστηκαν τα έργα, όχι ότι δεν
            υπάρχουν — αλλιώς ο συντάκτης ψάχνει λάθος πράγμα. */}
        {!list.length && (
          <p className="text-[11px] text-coral-dark dark:text-coral-light mt-1 leading-snug">
            Δεν διαβάστηκαν τα έργα. Ανανέωσε τη σελίδα.
          </p>
        )}
        {hint}
      </div>
    )
  }

  if (f.kind === 'boolean') {
    return (
      <div>
        <label className="flex items-center gap-2 text-sm text-charcoal dark:text-gray-200">
          <input type="checkbox" checked={!!value} onChange={e => onChange(e.target.checked)} />
          {f.label}
        </label>
        {hint}
      </div>
    )
  }

  if (f.chips) {
    return <div>{label}<ChipsInput value={value ?? ''} onChange={onChange} />{hint}</div>
  }

  return (
    <div>
      {label}
      {f.kind === 'textarea' ? (
        <textarea rows={3} className={cls} value={value ?? ''} onChange={e => onChange(e.target.value)} />
      ) : f.kind === 'select' ? (
        <select className={cls} value={value ?? ''} onChange={e => onChange(e.target.value)}>
          <option value="">—</option>
          {f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input
          type={f.kind === 'date' ? 'date' : f.kind === 'datetime' ? 'datetime-local' : f.kind === 'number' ? 'number' : 'text'}
          className={cls}
          value={f.kind === 'datetime' ? String(value ?? '').slice(0, 16) : (value ?? '')}
          onChange={e => onChange(e.target.value)} />
      )}
      {hint}
    </div>
  )
}

/**
 * ΕΤΙΚΕΤΕΣ ΩΣ ΦΥΣΑΛΙΔΕΣ. Enter ή κόμμα κλείνει την τρέχουσα και περιμένει την
 * επόμενη.
 *
 * Το πεδίο στο Strapi παραμένει ΚΕΙΜΕΝΟ χωρισμένο με κόμματα — έτσι το
 * διαβάζουν ήδη οι κάρτες και τα φίλτρα του site. Αλλάζει μόνο το πώς
 * γράφεται: σε ένα ενιαίο κουτί κανείς δεν ξέρει αν το κενό μετά το κόμμα
 * μετράει, και οι ετικέτες κατέληγαν με κενά μπροστά.
 */
function ChipsInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState('')
  const chips = useMemo(
    () => String(value ?? '').split(',').map(x => x.trim()).filter(Boolean), [value])

  const commit = (raw: string) => {
    const next = raw.trim()
    if (!next) return
    /* Χωρίς διπλά: η ίδια ετικέτα δύο φορές φτιάχνει δύο πανομοιότυπα
       φίλτρα στη σελίδα. Η σύγκριση αγνοεί πεζά/κεφαλαία. */
    if (!chips.some(c => c.toLowerCase() === next.toLowerCase())) {
      onChange([...chips, next].join(', '))
    }
    setText('')
  }

  const remove = (i: number) => onChange(chips.filter((_, x) => x !== i).join(', '))

  return (
    <div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {chips.map((c, i) => (
            <span key={`${c}-${i}`}
              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-cream dark:bg-gray-700 text-charcoal dark:text-gray-100 border border-gray-200 dark:border-gray-600">
              {c}
              <button type="button" onClick={() => remove(i)}
                aria-label={`Αφαίρεση ${c}`}
                className="text-gray-400 hover:text-coral-dark dark:hover:text-coral-light leading-none">×</button>
            </span>
          ))}
        </div>
      )}
      <input
        type="text" value={text}
        className="w-full text-sm px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-900 text-charcoal dark:text-gray-100"
        placeholder={chips.length ? 'κι άλλη…' : 'γράψε και πάτα Enter'}
        onChange={e => {
          /* Το κόμμα κλείνει την ετικέτα τη στιγμή που γράφεται — και όταν
             κολληθεί ολόκληρη λίστα, μπαίνουν όλες μαζί. */
          if (e.target.value.includes(',')) {
            const parts = e.target.value.split(',')
            const rest = parts.pop() ?? ''
            let acc = chips
            for (const p of parts) {
              const n = p.trim()
              if (n && !acc.some(c => c.toLowerCase() === n.toLowerCase())) acc = [...acc, n]
            }
            onChange(acc.join(', '))
            setText(rest)
          } else setText(e.target.value)
        }}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); commit(text) }
          /* Backspace σε άδειο κουτί σβήνει την τελευταία — η συνήθεια από
             κάθε άλλο πεδίο ετικετών. */
          else if (e.key === 'Backspace' && !text && chips.length) remove(chips.length - 1)
        }}
        onBlur={() => commit(text)}
      />
    </div>
  )
}
