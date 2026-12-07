'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import LoadingIndicator from '@/components/LoadingIndicator'
import {
  ASSEMBLY_DATE_TEXT, TERM_TEXT, MOTIVATION_MAX, SUBSCRIPTION_NOTICE,
  BODIES, BOARD_COMMON, BOARD_ROLES, BOARD_VOICES,
  deadlineLabel, isCandidacyOpen, type ElectionBody,
} from '@/lib/elections'
import { useNudges, NudgeInbox, NudgeCompose, NudgeReplies } from '@/components/ElectionNudges'
import { CARD, imageUrl } from '@/components/elections/shared'

/**
 * ΕΚΛΟΓΕΣ 27 — η ενότητα του προφίλ.
 *
 * Α  κεφαλίδα: πόσος χρόνος μένει, πότε είναι η ΓΣ, τι ΔΕΝ είναι αυτή η σελίδα
 * Γ  η δική σου υποψηφιότητα
 * Δ  ποιοι έχουν δηλώσει, και τι έγραψαν
 * Ζ  τι σημαίνει να είσαι στο ΔΣ
 *
 * Τα Β, Ε, ΣΤ (μηνύματα από μέλη, πρόταση, απαντήσεις) έρχονται στο
 * επόμενο βήμα — θέλουν το σφραγισμένο κουτί και το γράμμα.
 *
 * ΔΕΝ ΕΙΝΑΙ ΨΗΦΟΦΟΡΙΑ, και το λέει δυνατά: αν κάποιος νομίσει ότι ψήφισε
 * από εδώ, δεν θα έρθει στη Γενική Συνέλευση.
 */

interface Candidate {
  documentId: string
  body: ElectionBody[]
  motivation: string
  declaredAt: string | null
  member: { name: string; slug: string | null; image: string | null } | null
  isMe: boolean
}

interface Mine {
  documentId: string
  status: 'active' | 'withdrawn' | 'declined'
  body: ElectionBody[]
  motivation: string
}

export default function ElectionsContent() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [mine, setMine] = useState<Mine | null>(null)

  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<ElectionBody[]>([])
  const [motivation, setMotivation] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  /* ΤΟ ΜΗΝΥΜΑ ΛΑΘΟΥΣ ΖΕΙ ΔΙΠΛΑ ΣΤΗΝ ΕΝΕΡΓΕΙΑ, όχι σε μπάνερ στην κορυφή:
     ένα κουμπί που αποτυγχάνει σιωπηλά είναι χαλασμένο κουμπί, όσο σωστό
     κι αν είναι το μήνυμα τριακόσια pixel πιο πάνω. */
  const [formError, setFormError] = useState<string | null>(null)

  const open = isCandidacyOpen()
  /* ΕΝΑ αίτημα για τα μηνύματα, τρεις θέσεις στην οθόνη. */
  const nudges = useNudges()

  const load = async () => {
    try {
      const r = await fetch('/api/elections/candidacy', { cache: 'no-store' })
      const j = await r.json()
      if (!r.ok) throw new Error(j?.error || 'Κάτι πήγε στραβά.')
      setCandidates(j.candidates || [])
      setMine(j.mine || null)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Κάτι πήγε στραβά.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const startEditing = () => {
    setPicked(mine?.status === 'active' ? mine.body : [])
    setMotivation(mine?.status === 'active' ? mine.motivation : '')
    setFormError(null)
    setConfirming(false)
    setEditing(true)
  }

  const send = async (payload: Record<string, unknown>) => {
    setSaving(true)
    setFormError(null)
    try {
      const r = await fetch('/api/elections/candidacy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const j = await r.json()
      if (!r.ok) throw new Error(j?.error || 'Η αποθήκευση απέτυχε.')
      setEditing(false)
      setConfirming(false)
      await load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Η αποθήκευση απέτυχε.')
    } finally {
      setSaving(false)
    }
  }

  const toggleBody = (key: ElectionBody) =>
    setPicked(p => (p.includes(key) ? p.filter(x => x !== key) : [...p, key]))

  if (loading) return <LoadingIndicator />

  const byBody = (key: ElectionBody) => candidates.filter(c => c.body.includes(key))

  return (
    /* ΤΟ ΙΔΙΟ ΠΕΡΙΒΛΗΜΑ ΜΕ ΤΙΣ ΑΔΕΛΦΕΣ ΕΝΟΤΗΤΕΣ, ΟΧΙ ΔΙΚΟ ΜΟΥ ΜΕΤΡΟ.
       Το `pt-20` εδώ μέσα είναι ο λόγος που οι άλλες ενότητες αναπνέουν κάτω
       από το πλήρες hero — και το μηδενίζει το `html.nav-cool .cool-flush > .pt-20`
       όταν το hero μαζεύεται, ώστε να κολλάει ξανά. Χωρίς αυτό η ενότητα είχε
       ΜΟΝΟ το padding της σελίδας και ακουμπούσε στο hero (αναφορά 7/12/2026). */
    <div className="pt-20">
    <div className="max-w-5xl mx-auto px-4 pb-24 space-y-8">

      {/* ───────────────────────── Α · κεφαλίδα ───────────────────────── */}
      <div className="relative overflow-hidden rounded-3xl p-6 md:p-8" style={{ backgroundColor: '#1B2438' }}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-white">Εκλογές 27</h2>
            <p className="text-white/70 mt-1">Θητεία {TERM_TEXT}</p>
          </div>
          <div className="text-right">
            <div className="notranslate text-xl md:text-2xl font-bold text-coral">{deadlineLabel()}</div>
            <div className="text-white/60 text-sm">ως την προθεσμία υποψηφιοτήτων</div>
          </div>
        </div>
        <div className="mt-6 pt-6 border-t border-white/15 text-white/80 text-sm leading-relaxed space-y-1">
          <p>Η εκλογή γίνεται στη Γενική Συνέλευση, {ASSEMBLY_DATE_TEXT} — η ημερομηνία οριστικοποιείται σύντομα.</p>
          <p className="text-white font-medium">Εδώ δηλώνεις ενδιαφέρον. Δεν εκλέγεις από αυτή τη σελίδα.</p>
        </div>
      </div>

      {/* ───────────────── Β · τι σου έγραψαν ───────────────── */}
      {nudges.error ? (
        /* ΙΔΙΟΣ ΚΑΝΟΝΑΣ ΜΕ ΤΙΣ ΥΠΟΨΗΦΙΟΤΗΤΕΣ: η αποτυχία ΔΕΝ γράφεται σαν
           «δεν έχεις μηνύματα». Είναι άλλο να μην σου έγραψε κανείς και
           άλλο να μην μπορέσαμε να ρωτήσουμε. */
        <div className={`${CARD} border-l-4 border-coral`}>
          <p className="font-medium text-charcoal dark:text-white">{nudges.error}</p>
          <p className="mt-2 text-sm text-charcoal/60 dark:text-gray-400">
            Δεν ξέρουμε αν σου έχει γράψει κάποιος — δεν μπορέσαμε να ρωτήσουμε.
          </p>
          <button onClick={() => nudges.reload()}
            className="mt-4 px-5 py-2 rounded-full glass-control text-sm font-medium">
            Δοκίμασε ξανά
          </button>
        </div>
      ) : (
        <NudgeInbox s={nudges} />
      )}

      {/* ΟΤΑΝ Η ΦΟΡΤΩΣΗ ΑΠΟΤΥΧΕΙ, ΤΑ ΥΠΟΛΟΙΠΑ ΜΠΛΟΚ ΔΕΝ ΜΠΑΙΝΟΥΝ ΚΑΘΟΛΟΥ.
          Μετρημένο 7/12/2026 με στιγμιότυπο: με το Strapi να γυρίζει 502, η
          οθόνη έγραφε «Δεν έχεις δηλώσει υποψηφιότητα» και «0 υποψηφιότητες»
          — δύο ισχυρισμοί που ΚΑΝΕΙΣ δεν ήξερε. Η άδεια λίστα και η
          αποτυχημένη λίστα γράφονταν ΙΔΙΑ. Το μόνο που μένει είναι το Ζ,
          που δεν εξαρτάται από τη βάση. */}
      {error ? (
        <div className={`${CARD} border-l-4 border-coral`}>
          <p className="font-medium text-charcoal dark:text-white">{error}</p>
          <p className="mt-2 text-sm text-charcoal/60 dark:text-gray-400">
            Δεν μπορούμε να δείξουμε τις υποψηφιότητες ούτε τη δική σου κατάσταση
            — όχι επειδή δεν υπάρχουν, αλλά επειδή δεν τις φτάσαμε.
          </p>
          <button onClick={() => { setLoading(true); load() }}
            className="mt-4 px-5 py-2 rounded-full glass-control text-sm font-medium">
            Δοκίμασε ξανά
          </button>
        </div>
      ) : (
      <>

      {/* ──────────────────── Γ · η δική σου υποψηφιότητα ──────────────── */}
      <div className={CARD}>
        <h3 className="text-xl font-bold text-charcoal dark:text-white mb-4">Η υποψηφιότητά μου</h3>

        {!editing && mine?.status === 'active' && (
          <div>
            <div className="flex flex-wrap gap-2 mb-3">
              {mine.body.map(b => (
                <span key={b} className="notranslate px-3 py-1 rounded-full bg-coral/15 text-coral text-sm font-medium">
                  {BODIES.find(x => x.key === b)?.short}
                </span>
              ))}
            </div>
            <p className="text-charcoal dark:text-gray-200 whitespace-pre-wrap leading-relaxed">{mine.motivation}</p>
            <div className="flex flex-wrap gap-3 mt-6">
              {open && (
                <button onClick={startEditing}
                  className="px-5 py-2 rounded-full glass-control text-sm font-medium">
                  Επεξεργασία
                </button>
              )}
              <button onClick={() => send({ action: 'withdraw' })} disabled={saving}
                className="px-5 py-2 rounded-full text-sm font-medium text-charcoal/60 dark:text-gray-400 hover:text-coral transition-colors disabled:opacity-50">
                Απόσυρση
              </button>
            </div>
            {formError && <p className="mt-3 text-sm text-coral">{formError}</p>}
          </div>
        )}

        {!editing && mine?.status !== 'active' && (
          <div>
            <p className="text-charcoal/70 dark:text-gray-300 leading-relaxed">
              {mine?.status === 'withdrawn'
                ? 'Απέσυρες την υποψηφιότητά σου. Μπορείς να δηλώσεις ξανά όσο η προθεσμία είναι ανοιχτή.'
                : mine?.status === 'declined'
                  ? 'Είπες «όχι φέτος». Αν αλλάξεις γνώμη, η πόρτα είναι ανοιχτή ως την προθεσμία.'
                  : 'Δεν έχεις δηλώσει υποψηφιότητα.'}
            </p>
            {open ? (
              <button onClick={startEditing}
                className="mt-5 px-6 py-3 rounded-full bg-coral text-white font-medium hover:bg-coral/90 transition-colors">
                Θέλω να θέσω υποψηφιότητα
              </button>
            ) : (
              <p className="mt-4 text-sm text-charcoal/50 dark:text-gray-400">
                Η προθεσμία υποβολής υποψηφιοτήτων έχει κλείσει.
              </p>
            )}
            {formError && <p className="mt-3 text-sm text-coral">{formError}</p>}
          </div>
        )}

        {editing && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-charcoal dark:text-white mb-2">
                Για ποιο όργανο; <span className="text-coral">*</span>
              </label>
              <div className="flex flex-wrap gap-2">
                {BODIES.map(b => (
                  <button key={b.key} type="button" onClick={() => toggleBody(b.key)}
                    className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                      picked.includes(b.key)
                        ? 'bg-coral text-white'
                        : 'glass-control text-charcoal dark:text-gray-200'
                    }`}>
                    {b.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-charcoal/50 dark:text-gray-400">
                Μπορείς να δηλώσεις και για τα δύο.
              </p>
            </div>

            <div>
              <label className="block text-sm font-medium text-charcoal dark:text-white mb-2">
                Γιατί θέλεις να συμμετέχεις; <span className="text-coral">*</span>
              </label>
              <textarea
                value={motivation}
                onChange={e => setMotivation(e.target.value.slice(0, MOTIVATION_MAX))}
                rows={7}
                placeholder="Λίγα λόγια για το τι σε κινεί και τι θα ήθελες να αλλάξει — αυτό θα διαβάσουν τα μέλη."
                className="w-full px-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-charcoal dark:text-white focus:outline-none focus:ring-2 focus:ring-coral"
              />
              <div className="flex justify-between mt-1 text-xs text-charcoal/50 dark:text-gray-400">
                <span>Το κείμενο αυτό το διαβάζουν όλα τα μέλη.</span>
                <span className="notranslate">{motivation.length}/{MOTIVATION_MAX}</span>
              </div>
            </div>

            {/* ΤΟ ΚΕΙΜΕΝΟ ΠΡΙΝ ΤΗΝ ΥΠΟΒΟΛΗ — αντί για έλεγχο ταμειακής
                ενημερότητας. Απόφαση 7/12/2026: κανένα μέλος δεν
                μπλοκάρεται, μόνο ειδοποιείται· ο έλεγχος γίνεται στη ΓΣ. */}
            {confirming && (
              <div className="rounded-2xl border-2 border-coral/40 bg-coral/5 p-5">
                <p className="text-xs font-bold uppercase tracking-wide text-coral mb-2">Πριν υποβάλεις</p>
                <p className="text-charcoal dark:text-gray-100 leading-relaxed">{SUBSCRIPTION_NOTICE}</p>
              </div>
            )}

            {formError && <p className="text-sm text-coral">{formError}</p>}

            <div className="flex flex-wrap gap-3">
              {!confirming ? (
                <button type="button" onClick={() => setConfirming(true)}
                  className="px-6 py-3 rounded-full bg-coral text-white font-medium hover:bg-coral/90 transition-colors">
                  Συνέχεια
                </button>
              ) : (
                <button type="button" disabled={saving}
                  onClick={() => send({ action: 'declare', body: picked, motivation })}
                  className="px-6 py-3 rounded-full bg-coral text-white font-medium hover:bg-coral/90 transition-colors disabled:opacity-50">
                  {saving ? 'Υποβολή…' : 'Υποβολή υποψηφιότητας'}
                </button>
              )}
              <button type="button" onClick={() => { setEditing(false); setConfirming(false); setFormError(null) }}
                className="px-6 py-3 rounded-full glass-control text-sm font-medium">
                {confirming ? 'Πίσω' : 'Άκυρο'}
              </button>
              {!mine && !confirming && (
                <button type="button" onClick={() => send({ action: 'decline' })} disabled={saving}
                  className="px-6 py-3 rounded-full text-sm font-medium text-charcoal/50 dark:text-gray-400 hover:text-charcoal dark:hover:text-white transition-colors disabled:opacity-50">
                  Όχι φέτος
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* ───────────────── Ε · πρότεινε ένα μέλος ───────────────── */}
      {!nudges.error && <NudgeCompose s={nudges} />}

      {/* ───────────────── Δ · ποιοι έχουν δηλώσει ως τώρα ───────────────── */}
      {!error && (
      <>
      {BODIES.map(b => {
        const list = byBody(b.key)
        return (
          <div key={b.key} className={CARD}>
            <div className="flex items-baseline justify-between mb-5">
              <h3 className="text-xl font-bold text-charcoal dark:text-white">{b.label}</h3>
              <span className="notranslate text-sm text-charcoal/50 dark:text-gray-400">
                {list.length} {list.length === 1 ? 'υποψηφιότητα' : 'υποψηφιότητες'}
              </span>
            </div>

            {list.length === 0 ? (
              <p className="text-charcoal/60 dark:text-gray-400 leading-relaxed">
                Καμία υποψηφιότητα ακόμη. Κάποιος πρέπει να είναι ο πρώτος.
              </p>
            ) : (
              <div className="space-y-4">
                {list.map(c => {
                  const src = imageUrl(c.member?.image ?? null)
                  return (
                    <div key={c.documentId}
                      className={`flex gap-4 p-4 rounded-2xl ${c.isMe ? 'bg-coral/5 border border-coral/30' : 'bg-gray-50 dark:bg-gray-700/40'}`}>
                      <div className="shrink-0 w-14 h-14 rounded-full overflow-hidden bg-gray-200 dark:bg-gray-600 relative">
                        {src ? (
                          <Image src={src} alt={c.member?.name || ''} fill sizes="56px" className="object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-charcoal/30 dark:text-gray-400 text-lg font-bold">
                            {(c.member?.name || '?').trim().charAt(0)}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          {c.member?.slug ? (
                            <Link href={`/members/${c.member.slug}`}
                              className="font-bold text-charcoal dark:text-white hover:text-coral transition-colors">
                              {c.member.name}
                            </Link>
                          ) : (
                            <span className="font-bold text-charcoal dark:text-white">{c.member?.name || '—'}</span>
                          )}
                          {c.isMe && <span className="text-xs px-2 py-0.5 rounded-full bg-coral text-white">εσύ</span>}
                        </div>
                        {/* Το κείμενο κόβεται με ΑΠΟΣΙΩΠΗΤΙΚΑ, ποτέ απότομα. */}
                        <p className="mt-1 text-sm text-charcoal/80 dark:text-gray-300 leading-relaxed line-clamp-4">
                          {c.motivation}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}

      </>
      )}

      {/* ──────────────── ΣΤ · τι απάντησαν ──────────────── */}
      {!nudges.error && <NudgeReplies s={nudges} />}

      {/* ──────────── Ζ · τι σημαίνει να είσαι στο ΔΣ ──────────── */}
      <div className={CARD}>
        <h3 className="text-xl font-bold text-charcoal dark:text-white mb-2">Τι σημαίνει να είσαι στο ΔΣ</h3>
        <p className="text-charcoal/60 dark:text-gray-400 text-sm mb-6">
          Ο συνηθέστερος λόγος που κάποιος δεν δηλώνει δεν είναι η έλλειψη ενδιαφέροντος — είναι ότι δεν ξέρει τι αναλαμβάνει.
        </p>

        <h4 className="font-bold text-charcoal dark:text-white mb-3">Για όλες και όλους</h4>
        <ul className="space-y-2 mb-8">
          {BOARD_COMMON.map((item, i) => (
            <li key={i} className="flex gap-3 text-charcoal/80 dark:text-gray-300 leading-relaxed">
              <span className="text-coral shrink-0">·</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <h4 className="font-bold text-charcoal dark:text-white mb-3">Ανά ρόλο</h4>
        <div className="space-y-4">
          {BOARD_ROLES.map(role => (
            <div key={role.key} className="pl-4 border-l-2 border-coral/30">
              <div className="font-semibold text-charcoal dark:text-white">{role.label}</div>
              <p className="text-sm text-charcoal/75 dark:text-gray-300 leading-relaxed mt-1">{role.duties}</p>
            </div>
          ))}
        </div>

        {/* Το μπλοκ λείπει ΟΛΟΚΛΗΡΟ όσο δεν υπάρχουν πραγματικές φράσεις —
            δεν μπαίνουν λόγια σε στόματα υπαρκτών ανθρώπων. */}
        {BOARD_VOICES.length > 0 && (
          <div className="mt-8 pt-6 border-t border-gray-200 dark:border-gray-700 space-y-4">
            {BOARD_VOICES.map((v, i) => (
              <blockquote key={i} className="text-charcoal/80 dark:text-gray-300 italic leading-relaxed">
                «{v.quote}»
                <footer className="not-italic text-sm text-charcoal/50 dark:text-gray-400 mt-1">— {v.author}</footer>
              </blockquote>
            ))}
          </div>
        )}
      </div>
    </div>
    </div>
  )
}
