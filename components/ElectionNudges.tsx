'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { NUDGE_MAX, REPLY_MAX, NUDGE_DELAY_MIN_HOURS, NUDGE_DELAY_MAX_HOURS } from '@/lib/elections'
import { CARD, imageUrl, initials } from '@/components/elections/shared'
import { normaliseGreek } from '@/lib/greekText'

/**
 * ΤΑ ΜΗΝΥΜΑΤΑ ΤΩΝ ΕΚΛΟΓΩΝ — Β (τι σου έγραψαν), Ε (πρότεινε), ΣΤ (απαντήσεις).
 *
 * ΓΙΑΤΙ ΤΡΙΑ ΚΟΜΜΑΤΙΑ ΚΑΙ ΟΧΙ ΕΝΑ: η διάταξη Α→Ζ τα θέλει ΧΩΡΙΣΤΑ και σε
 * συγκεκριμένες θέσεις — το «τι σου έγραψαν» αμέσως μετά την κεφαλίδα, το
 * «πρότεινε» μετά τον κατάλογο. Τα δεδομένα όμως είναι ΕΝΑ αίτημα: γι' αυτό
 * ο hook ζει εδώ και καλείται ΜΙΑ φορά από τον γονέα.
 *
 * ΤΙ ΔΕΝ ΜΑΘΑΙΝΕΙ ΚΑΝΕΙΣ ΑΠΟ ΑΥΤΗ ΤΗΝ ΟΘΟΝΗ: ποιος έγραψε. Ούτε αριθμό
 * μηνυμάτων «καθ' οδόν» — μια ένδειξη «1 ακόμη έρχεται» θα έδειχνε τη
 * στιγμή της γραφής και θα ακύρωνε την καθυστέρηση.
 */

export interface NudgeIn {
  documentId: string
  message: string
  readAt: string | null
  reply: string | null
  repliedAt: string | null
}

export interface NudgeOut {
  documentId: string
  recipientId: string | null
  recipientName: string
  message: string
  delivered: boolean
  reply: string | null
  repliedAt: string | null
  replySeen: boolean
}

export interface Person {
  documentId: string
  name: string
  image: string | null
  isCandidate: boolean
  alreadyWritten: boolean
}

export interface NudgeState {
  ready: boolean
  open: boolean
  error: string | null
  inbox: NudgeIn[]
  sent: NudgeOut[]
  people: Person[]
  reload: () => Promise<void>
  post: (payload: Record<string, unknown>) => Promise<void>
}

export function useNudges(): NudgeState {
  const [ready, setReady] = useState(false)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [inbox, setInbox] = useState<NudgeIn[]>([])
  const [sent, setSent] = useState<NudgeOut[]>([])
  const [people, setPeople] = useState<Person[]>([])

  const reload = async () => {
    try {
      const r = await fetch('/api/elections/nudge', { cache: 'no-store' })
      const j = await r.json()
      if (!r.ok) throw new Error(j?.error || 'Κάτι πήγε στραβά.')
      setReady(!!j.ready)
      setOpen(!!j.open)
      setInbox(j.inbox || [])
      setSent(j.sent || [])
      setPeople(j.people || [])
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Κάτι πήγε στραβά.')
    }
  }

  /** Ρίχνει αν αποτύχει: ο καλών δείχνει το μήνυμα ΔΙΠΛΑ στο κουμπί του. */
  const post = async (payload: Record<string, unknown>) => {
    const r = await fetch('/api/elections/nudge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const j = await r.json().catch(() => null)
    if (!r.ok) throw new Error(j?.error || 'Δεν ολοκληρώθηκε.')
  }

  useEffect(() => { reload() }, [])

  return { ready, open, error, inbox, sent, people, reload, post }
}

/* ═════════════════ Β · ΤΙ ΣΟΥ ΕΓΡΑΨΑΝ ═════════════════ */

export function NudgeInbox({ s }: { s: NudgeState }) {
  const [replyTo, setReplyTo] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const marked = useRef(false)

  /* ΤΟ «ΔΙΑΒΑΣΤΗΚΕ» ΜΠΑΙΝΕΙ ΜΙΑ ΦΟΡΑ. Ο ref δεν είναι μικροβελτίωση: χωρίς
     αυτόν κάθε render ξαναστέλνει, και το reload μετά το POST γεννά βρόχο. */
  useEffect(() => {
    if (marked.current) return
    const unread = s.inbox.filter(n => !n.readAt)
    if (!unread.length) return
    marked.current = true
    ;(async () => {
      for (const n of unread) {
        try { await s.post({ action: 'read', id: n.documentId }) } catch { /* το σήμα δεν αξίζει οθόνη λάθους */ }
      }
      await s.reload()
    })()
  }, [s])

  if (!s.inbox.length) return null

  const submit = async (id: string) => {
    setBusy(true)
    setErr(null)
    try {
      await s.post({ action: 'reply', id, text: text.trim() })
      setReplyTo(null)
      setText('')
      await s.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Η απάντηση δεν στάλθηκε.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={CARD}>
      <h3 className="text-xl font-bold text-charcoal dark:text-gray-100">
        {s.inbox.length === 1 ? 'Κάποιος σε σκέφτηκε' : 'Σε σκέφτηκαν'}
      </h3>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
        {s.inbox.length === 1
          ? 'Ένα μέλος του δικτύου άφησε ένα μήνυμα για σένα. Ποιο, δεν το ξέρουμε ούτε εμείς.'
          : `${s.inbox.length} μέλη του δικτύου άφησαν μήνυμα για σένα. Ποια, δεν το ξέρουμε ούτε εμείς.`}
      </p>

      <div className="mt-6 space-y-5">
        {s.inbox.map(n => (
          <div key={n.documentId} id={`m-${n.documentId}`} className="border-l-4 border-coral pl-4 py-1">
            <p className="text-charcoal dark:text-gray-200 whitespace-pre-wrap">{n.message}</p>

            {n.reply ? (
              <div className="mt-3 text-sm">
                <p className="text-gray-500 dark:text-gray-400 font-medium">Η απάντησή σου</p>
                <p className="text-gray-700 dark:text-gray-300 whitespace-pre-wrap mt-1">{n.reply}</p>
              </div>
            ) : replyTo === n.documentId ? (
              <div className="mt-3">
                <textarea
                  value={text}
                  onChange={e => setText(e.target.value.slice(0, REPLY_MAX))}
                  rows={3}
                  autoFocus
                  placeholder="Μια απάντηση, αν θέλεις να πεις κάτι."
                  className="w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3 text-charcoal dark:text-gray-100"
                />
                <div className="flex flex-wrap items-center gap-3 mt-2">
                  <button
                    onClick={() => submit(n.documentId)}
                    disabled={busy || text.trim().length < 2}
                    className="px-5 py-2 rounded-full bg-coral text-charcoal font-medium disabled:opacity-50"
                  >
                    {busy ? 'Στέλνεται…' : 'Στείλε την απάντηση'}
                  </button>
                  <button
                    onClick={() => { setReplyTo(null); setText(''); setErr(null) }}
                    className="text-sm text-gray-500 dark:text-gray-400 underline"
                  >
                    Άκυρο
                  </button>
                  <span className="text-xs text-gray-400 ml-auto">{text.length}/{REPLY_MAX}</span>
                </div>
                {/* Το σφάλμα ΔΙΠΛΑ στο κουμπί — όχι σε μπάνερ στην κορυφή. */}
                {err && <p className="text-sm text-coral mt-2">{err}</p>}
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
                  Απαντάς μία φορά. Εκείνος ξέρει σε ποιον έγραψε, άρα θα καταλάβει ότι η απάντηση είναι δική σου —
                  εσύ δεν θα μάθεις ποιος είναι.
                </p>
              </div>
            ) : (
              <button
                onClick={() => { setReplyTo(n.documentId); setText(''); setErr(null) }}
                className="mt-3 text-sm font-medium text-coral hover:underline"
              >
                Απάντησε
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ═════════════════ Ε · ΠΡΟΤΕΙΝΕ ΕΝΑ ΜΕΛΟΣ ═════════════════ */

export function NudgeCompose({ s }: { s: NudgeState }) {
  const [q, setQ] = useState('')
  const [chosen, setChosen] = useState<Person | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  /* Η ΑΝΑΖΗΤΗΣΗ ΑΓΝΟΕΙ ΤΟΝΟΥΣ — ΚΑΙ ΤΟ ΕΔΕΙΞΕ ΤΟ ΣΤΙΓΜΙΟΤΥΠΟ.
     Με σκέτο toLocaleLowerCase, το «Μα» έβρισκε τη «Μαρία» και ΟΧΙ τον
     «Μάρκο»: ο τόνος είναι άλλος χαρακτήρας. Ο χρήστης θα έβλεπε «κανένα
     μέλος με αυτό το όνομα» για μέλος που υπάρχει. Το normaliseGreek
     υπάρχει ήδη και το χρησιμοποιούν server και browser. */
  const matches = useMemo(() => {
    const needle = normaliseGreek(q)
    if (!needle) return []
    return s.people.filter(p => normaliseGreek(p.name).includes(needle)).slice(0, 8)
  }, [q, s.people])

  if (!s.open) return null

  const submit = async () => {
    if (!chosen) return
    setBusy(true)
    setErr(null)
    try {
      await s.post({ action: 'send', recipientId: chosen.documentId, message: text.trim() })
      setDone(chosen.name)
      setChosen(null)
      setText('')
      setQ('')
      await s.reload()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Το μήνυμα δεν στάλθηκε.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={CARD}>
      <h3 className="text-xl font-bold text-charcoal dark:text-gray-100">Πρότεινε ένα μέλος</h3>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
        Σκέφτεσαι κάποια ή κάποιον που θα ήθελες στο επόμενο ΔΣ; Γράψ' του δύο γραμμές. Φτάνει{' '}
        <strong>ανώνυμα</strong>: το όνομά σου κρυπτογραφείται πριν αποθηκευτεί και το κλειδί δεν βρίσκεται στο site.
      </p>

      {!s.ready ? (
        /* ΔΥΟ ΠΡΟΫΠΟΘΕΣΕΙΣ, ΤΕΣΣΕΡΙΣ ΚΑΤΑΣΤΑΣΕΙΣ: χωρίς κλειδί η φόρμα δεν
           εμφανίζεται ΚΑΘΟΛΟΥ, αντί να δέχεται κείμενο που θα απορριφθεί. */
        <p className="mt-4 text-sm text-charcoal dark:text-gray-200 bg-gray-50 dark:bg-gray-900 rounded-2xl p-4">
          Η ανώνυμη αποστολή δεν είναι ακόμη ενεργή. Θα ανοίξει μόλις μπει το κλειδί — τίποτα δεν χάνεται στο μεταξύ.
        </p>
      ) : (
        <>
          {done && (
            <p className="mt-4 text-sm text-charcoal dark:text-gray-200 bg-gray-50 dark:bg-gray-900 rounded-2xl p-4">
              Το μήνυμά σου προς <strong>{done}</strong> καταχωρήθηκε. Θα φτάσει μέσα στις επόμενες{' '}
              {NUDGE_DELAY_MIN_HOURS}–{NUDGE_DELAY_MAX_HOURS} ώρες — η καθυστέρηση είναι σκόπιμη, ώστε η ώρα άφιξης
              να μη λέει ποιος έγραψε.
            </p>
          )}

          {chosen ? (
            <div className="mt-5">
              <div className="flex items-center gap-3">
                <Avatar person={chosen} />
                <div>
                  <p className="font-medium text-charcoal dark:text-gray-100">{chosen.name}</p>
                  <button onClick={() => setChosen(null)} className="text-xs text-gray-500 dark:text-gray-400 underline">
                    άλλαξε μέλος
                  </button>
                </div>
              </div>
              <textarea
                value={text}
                onChange={e => setText(e.target.value.slice(0, NUDGE_MAX))}
                rows={4}
                autoFocus
                placeholder="Γιατί θα τον/την ήθελες στο ΔΣ; Δύο γραμμές αρκούν."
                className="mt-3 w-full rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 p-3 text-charcoal dark:text-gray-100"
              />
              <div className="flex flex-wrap items-center gap-3 mt-2">
                <button
                  onClick={submit}
                  disabled={busy || text.trim().length < 10}
                  className="px-5 py-2 rounded-full bg-coral text-charcoal font-medium disabled:opacity-50"
                >
                  {busy ? 'Στέλνεται…' : 'Στείλε το ανώνυμα'}
                </button>
                <span className="text-xs text-gray-400 ml-auto">{text.length}/{NUDGE_MAX}</span>
              </div>
              {err && <p className="text-sm text-coral mt-2">{err}</p>}
            </div>
          ) : (
            <div className="mt-5">
              <input
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="Γράψε ένα όνομα…"
                className="w-full rounded-full border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 px-5 py-3 text-charcoal dark:text-gray-100"
              />
              {q.trim() && !matches.length && (
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-3">Κανένα μέλος με αυτό το όνομα.</p>
              )}
              <div className="mt-3 space-y-1">
                {matches.map(p => (
                  <button
                    key={p.documentId}
                    disabled={p.alreadyWritten}
                    onClick={() => { setChosen(p); setErr(null); setDone(null) }}
                    className="w-full flex items-center gap-3 p-2 rounded-2xl text-left hover:bg-gray-50 dark:hover:bg-gray-900 disabled:opacity-50 disabled:hover:bg-transparent"
                  >
                    <Avatar person={p} />
                    <span className="font-medium text-charcoal dark:text-gray-100">{p.name}</span>
                    {p.isCandidate && (
                      <span className="text-xs text-gray-500 dark:text-gray-400">έχει ήδη δηλώσει</span>
                    )}
                    {p.alreadyWritten && (
                      <span className="text-xs text-gray-500 dark:text-gray-400 ml-auto">του έχεις γράψει</span>
                    )}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-4">
                Ένα μήνυμα ανά μέλος. Όποιος έχει πει «Όχι φέτος» δεν εμφανίζεται εδώ.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Avatar({ person }: { person: Person }) {
  const src = imageUrl(person.image)
  if (src) {
    return (
      <Image
        src={src}
        alt=""
        width={40}
        height={40}
        className="w-10 h-10 rounded-full object-cover flex-shrink-0"
        unoptimized
      />
    )
  }
  return (
    <span className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-700 text-charcoal dark:text-gray-200 flex items-center justify-center text-sm font-medium flex-shrink-0">
      {initials(person.name)}
    </span>
  )
}

/* ═════════════════ ΣΤ · ΤΙ ΑΠΑΝΤΗΣΑΝ ═════════════════ */

export function NudgeReplies({ s }: { s: NudgeState }) {
  const marked = useRef(false)

  /* «ΕΙΔΑ ΤΗΝ ΑΠΑΝΤΗΣΗ»: σβήνει το σήμα στο hero. Δεν φεύγει email για
     απάντηση — η διεύθυνση του συντάκτη είναι σφραγισμένη — άρα αυτό το
     σήμα είναι η ΜΟΝΗ ειδοποίηση, και σβήνει μόνο όταν το δει. */
  useEffect(() => {
    if (marked.current) return
    const fresh = s.sent.filter(n => n.reply && !n.replySeen)
    if (!fresh.length) return
    marked.current = true
    ;(async () => {
      for (const n of fresh) {
        try { await s.post({ action: 'seen', id: n.documentId }) } catch { /* σιωπηλά */ }
      }
      await s.reload()
    })()
  }, [s])

  if (!s.sent.length) return null

  return (
    <div className={CARD}>
      <h3 className="text-xl font-bold text-charcoal dark:text-gray-100">Σε ποιους έγραψες</h3>
      <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
        Το βλέπεις μόνο εσύ. Κανείς από αυτούς δεν ξέρει ότι ήσουν εσύ.
      </p>

      <div className="mt-5 space-y-4">
        {s.sent.map(n => (
          <div key={n.documentId} className="border-l-4 border-gray-200 dark:border-gray-700 pl-4 py-1">
            <p className="font-medium text-charcoal dark:text-gray-100">
              {n.recipientName}
              {!n.delivered && (
                <span className="ml-2 text-xs font-normal text-gray-500 dark:text-gray-400">καθ’ οδόν</span>
              )}
            </p>
            <p className="text-sm text-gray-600 dark:text-gray-400 whitespace-pre-wrap mt-1">{n.message}</p>
            {n.reply ? (
              <div className="mt-3 rounded-2xl bg-gray-50 dark:bg-gray-900 p-3">
                {/* ΟΧΙ «Απάντησε»: την ίδια λέξη τη χρησιμοποιεί το μπλοκ Β ως
                    ΚΟΥΜΠΙ («απάντησε εσύ»). Δύο σημασίες, δύο ενότητες απόσταση. */}
                <p className="text-xs font-medium text-coral">Σου απάντησε</p>
                <p className="text-charcoal dark:text-gray-200 whitespace-pre-wrap mt-1">{n.reply}</p>
              </div>
            ) : n.delivered ? (
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Χωρίς απάντηση — δεν είναι υποχρεωτική.</p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  )
}
