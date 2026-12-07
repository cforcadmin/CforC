'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import MemberFlipCard from '@/components/shared/MemberFlipCard'
import LoadingIndicator from '@/components/LoadingIndicator'
import PillTabs from '@/components/shared/PillTabs'
import ExternalNetworksPanel from '@/components/profile/ExternalNetworksPanel'
import { getMembers } from '@/lib/strapi'
import {
  buildMatchIndex,
  countDomains,
  findByDomain,
  findBySubcategory,
  unmatchedValues,
  type Match,
  type MatchableMember,
  type MatchReason,
} from '@/lib/memberMatch'

/**
 * ΠΙΘΑΝΟΙ ΣΥΝΕΡΓΑΤΕΣ — ΟΧΙ «ΟΜΟΙΑ ΜΕΛΗ».
 *
 * Η λογική ζει ΟΛΗ στο `lib/memberMatch.ts` (με δικά του τεστ). Εδώ μένει
 * μόνο η οθόνη, και η οθόνη έχει ΕΝΑ καθήκον πέρα από το να δείξει κάρτες:
 * να λέει ΓΙΑΤΙ. Μια λίστα προσώπων χωρίς αιτιολογία είναι μαντεία — ο
 * άνθρωπος δεν μπορεί να κρίνει ούτε να διορθώσει τίποτα. Με τους λόγους
 * ορατούς, η πρόταση γίνεται ελέγξιμη: «κοινός τομέας οι Χωρικές
 * Πρακτικές, εσύ placemaking, αυτή κληρονομιά».
 *
 * ΚΑΝΕΝΑ ΠΟΣΟΣΤΟ. Η βαθμολογία καθορίζει ΣΕΙΡΑ και μένει εσωτερική: ένα
 * «87% ταίριασμα» είναι ψευδοακρίβεια που κανείς δεν μπορεί να ελέγξει.
 *
 * ΟΙ ΕΤΙΚΕΤΕΣ ΕΙΝΑΙ ΣΥΝΔΕΣΜΟΙ. Κάθε πεδίο οδηγεί στο `/members?field=…`,
 * που η σελίδα μελών ΗΔΗ διαβάζει — καμία νέα διαδρομή, καμία νέα οθόνη.
 */

/** Πόσες προτάσεις ΑΝΑ ΔΗΛΩΜΕΝΟ ΠΕΔΙΟ — πέντε πεδία δίνουν έως 15 */
const PER_FIELD = 3

const fieldHref = (value: string) => `/members?field=${encodeURIComponent(value)}`

function ReasonChips({ reason }: { reason: MatchReason }) {
  return (
    <div className="mt-3 space-y-1.5">
      {/* Ο τομέας ΔΕΝ επαναλαμβάνεται εδώ: είναι ο τίτλος της ομάδας, λίγα
          pixel πιο πάνω. Η κάρτα δείχνει μόνο τι ΔΙΑΦΕΡΕΙ μέσα του. */}
      {reason.shared.length > 0 && (
        <p className="text-xs text-charcoal dark:text-white">
          <span className="font-bold">Κοινή πρακτική:</span> {reason.shared.slice(0, 2).join(' · ')}
        </p>
      )}
      {reason.proven ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {reason.mine.slice(0, 2).map(f => (
            <Link key={`m-${f}`} href={fieldHref(f)}
              className="inline-flex items-center min-h-7 px-2.5 rounded-full bg-gray-100 dark:bg-gray-700 text-charcoal dark:text-white hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
              {f}
            </Link>
          ))}
          <span aria-hidden="true" className="text-charcoal dark:text-white font-bold">←→</span>
          {reason.theirs.slice(0, 2).map(f => (
            <Link key={`t-${f}`} href={fieldHref(f)}
              className="inline-flex items-center min-h-7 px-2.5 rounded-full bg-coral/15 dark:bg-coral/25 text-charcoal dark:text-white hover:bg-coral/30 transition-colors">
              {f}
            </Link>
          ))}
        </div>
      ) : (
        /* ΧΩΡΙΣ ΑΠΟΔΕΙΞΗ, ΧΩΡΙΣ ΙΣΧΥΡΙΣΜΟ. Κάποιος από τους δύο δήλωσε
           σκέτο τομέα: δεν ξέρουμε ότι οι τέχνες διαφέρουν, και η οθόνη
           δεν το λέει. */
        <p className="text-xs text-gray-600 dark:text-gray-300">
          Δεν έχουν δηλωθεί συγκεκριμένες πρακτικές μέσα στον τομέα
        </p>
      )}
    </div>
  )
}

interface Props {
  /** Το συνδεδεμένο μέλος όπως είναι ΑΠΟΘΗΚΕΥΜΕΝΟ — όχι η φόρμα */
  me: MatchableMember | null
  /** Πηγαίνει στην επεξεργασία των πεδίων, για το κενό μήνυμα */
  onEditFields?: () => void
  cool?: boolean
}

/**
 * Η ΚΑΡΤΑ ΜΕ ΤΟ «ΓΙΑΤΙ;» — ΜΙΑ, ΓΙΑ ΚΑΙ ΤΙΣ ΔΥΟ ΕΝΟΤΗΤΕΣ.
 *
 * Τα κριτήρια ήταν μονίμως ανοιχτά και έπνιγαν την οθόνη: τρεις σειρές
 * ετικετών κάτω από κάθε πρόσωπο, ίδιες στις μισές κάρτες, με αποτέλεσμα
 * το μάτι να διαβάζει ταξινομία αντί για ανθρώπους. Η αιτιολόγηση ΔΕΝ
 * φεύγει — ζητιέται. Όποιος ρωτήσει «γιατί αυτός;» παίρνει ακριβή
 * απάντηση· όποιος σαρώνει, βλέπει πρόσωπα.
 *
 * Κάθε κάρτα κρατά ΔΙΚΗ της κατάσταση: άνοιγμα της μιας δεν ανοίγει τις
 * άλλες, και το κλείσιμο δεν χάνει τη θέση σάρωσης.
 */
function MatchCard({ match, cool }: { match: Match; cool?: boolean }) {
  const [open, setOpen] = useState(false)
  const reason = match.reasons[0]
  const explainable = Boolean(reason) || match.keywords.length > 0

  return (
    <div className="flex flex-col">
      <MemberFlipCard member={match.member as any} cool={cool} />
      {explainable && (
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          /* ΙΔΙΟ PILL ΜΕ ΤΟ ΥΠΟΛΟΙΠΟ ΠΡΟΦΙΛ (app/profile/page.tsx:990), στο
             ύψος των ετικετών που ανοίγει: στην ίδια στήλη δεν συνυπάρχουν
             δύο μεγέθη στρογγυλών στοιχείων. */
          className={`mt-2 self-start inline-flex items-center min-h-7 px-3 rounded-full text-xs font-bold transition-colors ${
            open
              ? 'bg-coral/20 dark:bg-coral/30 text-charcoal dark:text-white'
              : 'bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-charcoal dark:text-white'
          }`}
        >
          {open ? 'Απόκρυψη' : 'Γιατί;'}
        </button>
      )}
      {open && (
        <div>
          {reason && <ReasonChips reason={reason} />}
          {match.keywords.length > 0 && (
            <p className="mt-1.5 text-xs text-charcoal dark:text-white">
              <span className="font-bold">Κοινά θέματα:</span> {match.keywords.slice(0, 3).join(' · ')}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export default function CollaboratorsSection({ me, onEditFields, cool }: Props) {
  const [members, setMembers] = useState<MatchableMember[] | null>(null)
  const [failed, setFailed] = useState(false)
  /** Πού ψάχνει: στα μέλη του CforC (προεπιλογή) ή στα δίκτυα έξω. */
  const [scope, setScope] = useState<'cforc' | 'external'>('cforc')

  useEffect(() => {
    let alive = true
    getMembers()
      .then(res => { if (alive) setMembers((res?.data || []) as MatchableMember[]) })
      .catch(() => { if (alive) setFailed(true) })
    return () => { alive = false }
  }, [])

  const groups = useMemo(() => {
    if (!me || !members) return []
    return findByDomain(buildMatchIndex(members), me, PER_FIELD)
  }, [me, members])

  /* ΟΙ ΟΜΟΤΕΧΝΟΙ ΜΠΑΙΝΟΥΝ ΜΕΤΑ, ΚΑΙ ΠΑΙΡΝΟΥΝ ΟΣΟΥΣ ΠΕΡΙΣΣΕΨΑΝ. Η σειρά
     υπολογισμού είναι μέρος του νοήματος: η συμπληρωματικότητα είναι το
     ζητούμενο της οθόνης, η ομοτεχνία το συμπλήρωμα. Κανείς δύο φορές. */
  const peers = useMemo(() => {
    if (!me || !members) return []
    const shown = new Set(groups.flatMap(g => g.matches.map(m => m.member.id)))
    return findBySubcategory(buildMatchIndex(members), me, PER_FIELD, shown)
  }, [me, members, groups])

  const total = groups.reduce((n, g) => n + g.matches.length, 0)
  const unmatched = useMemo(() => (me ? unmatchedValues(me) : []), [me])

  const myDomains = me ? countDomains(me) : 0

  const wrapCls = `py-24 ${cool ? 'max-w-6xl mx-auto px-4' : 'max-w-7xl mx-auto px-4'}`

  const tabs = (
    <PillTabs
      items={[
        { id: 'cforc', label: 'Μέλη CforC', notranslate: true },
        { id: 'external', label: 'Εξωτερικά δίκτυα' },
      ]}
      active={scope}
      onChange={id => setScope(id as 'cforc' | 'external')}
      label="Πού ψάχνεις συνεργάτες"
      className="mb-8"
      /* Γυάλινη αυλάκα, το ίδιο χειριστήριο με τα μηνύματα του OC: δύο
         ξεχωριστά χάπια διαβάζονται ως δύο ενέργειες, ενώ η αυλάκα λέει
         «διάλεξε ΕΝΑ από αυτά». Η αυλάκα είναι μόνη της στη σειρά, άρα
         κανονικό μέγεθος καρτέλας (controlTokens: trackTabCls). */
      track
    />
  )

  /* ΜΙΑ ΚΕΦΑΛΙΔΑ, ΟΧΙ ΤΡΕΙΣ. Τίτλος και διακόπτης μαζί, σε σταθερή σειρά:
     ο διακόπτης ανήκει ΣΤΟΝ ΤΙΤΛΟ, όχι στο κείμενο κάτω του, και το κείμενο
     αλλάζει ανά καρτέλα ενώ η κεφαλίδα όχι. Όταν ο καθένας από τους τρεις
     κλάδους έστηνε μόνος του τον διακόπτη, ο ένας τον είχε κάτω από την
     παράγραφο και ο άλλος πάνω — το είδε ο Γιώργος, όχι εγώ. */
  const heading = (
    <>
      <h2 className="text-2xl md:text-3xl font-bold text-charcoal dark:text-white mb-4">Πιθανοί Συνεργάτες</h2>
      {tabs}
    </>
  )

  /* ΤΑ ΕΞΩΤΕΡΙΚΑ ΠΡΙΝ ΑΠΟ ΚΑΘΕ ΑΛΛΟΝ ΕΛΕΓΧΟ. Δεν χρειάζονται ούτε Πεδία
     Πρακτικής ούτε φορτωμένη λίστα μελών: είναι σύνδεσμοι. Αν έμπαιναν πιο
     κάτω, όποιος δεν έχει συμπληρώσει πεδία δεν θα τα έβλεπε ΠΟΤΕ — θα
     έπεφτε στην οθόνη «συμπλήρωσε τα πεδία σου» και θα κόλλαγε εκεί. */
  if (scope === 'external') {
    return (
      <div className={wrapCls}>
        {heading}
        <ExternalNetworksPanel />
      </div>
    )
  }

  /* ΤΟ ΚΕΝΟ ΔΕΝ ΕΙΝΑΙ ΣΦΑΛΜΑ — ΕΙΝΑΙ ΠΡΟΣΚΛΗΣΗ. Χωρίς δηλωμένα πεδία δεν
     υπάρχει τίποτα να ταιριάξει· η οθόνη λέει τι λείπει και πού πατάς. */
  if (me && myDomains === 0) {
    return (
      <div className="py-24 max-w-2xl mx-auto px-4 text-center">
        <div className="flex flex-col items-center">{heading}</div>
        <p className="text-charcoal dark:text-white mb-6">
          Για να βρεθούν μέλη που συμπληρώνουν τη δουλειά σου, χρειάζονται τα
          <strong> Πεδία Πρακτικής</strong> σου. Οι προτάσεις βγαίνουν από αυτά.
        </p>
        {onEditFields && (
          <button type="button" onClick={onEditFields}
            className="inline-flex items-center min-h-11 px-5 rounded-full bg-coral text-white font-bold hover:bg-coral-dark transition-colors">
            Συμπλήρωσε τα πεδία σου
          </button>
        )}
      </div>
    )
  }

  return (
    <div className={wrapCls}>
      {heading}
      <div className="max-w-3xl mb-8">
        <p className="text-charcoal dark:text-white">
          Μέλη που δουλεύουν στους <strong>ίδιους τομείς</strong> με εσένα, αλλά με
          <strong> άλλη πρακτική</strong> — εκεί γεννιούνται οι συνεργασίες. Έως {PER_FIELD}{' '}
          προτάσεις για κάθε Πεδίο Πρακτικής σου· πρώτα οι σπανιότεροι τομείς, και
          μέσα σε καθέναν όσοι φέρνουν τις πιο ασυνήθιστες πρακτικές.
        </p>
      </div>

      {/* ΤΟ ΠΕΔΙΟ ΠΟΥ ΔΕΝ ΜΕΤΡΑΕΙ ΠΡΕΠΕΙ ΝΑ ΤΟ ΞΕΡΕΙ. Το προφίλ δέχεται δικό
          του κείμενο· η μηχανή ταιριάζει μόνο την ταξινομία. Χωρίς αυτή τη
          γραμμή, ο άνθρωπος βλέπει πέντε πεδία και λιγότερες ομάδες και δεν
          μπορεί να καταλάβει γιατί. */}
      {unmatched.length > 0 && (
        <p className="mb-6 text-sm text-charcoal dark:text-white">
          <span className="font-bold">Εκτός ταξινομίας:</span>{' '}
          {unmatched.map(v => `«${v}»`).join(', ')} — {unmatched.length === 1 ? 'δικό σου κείμενο, δεν' : 'δικά σου κείμενα, δεν'}{' '}
          συμμετέχ{unmatched.length === 1 ? 'ει' : 'ουν'} στο ταίριασμα.
          {onEditFields && (
            <>{' '}
              <button type="button" onClick={onEditFields} className="underline hover:text-coral">
                Διάλεξε αντίστοιχο πεδίο από τη λίστα
              </button>
            </>
          )}
        </p>
      )}

      {failed && (
        <p className="text-sm text-charcoal dark:text-white mb-6">
          Δεν φορτώθηκε η λίστα μελών. Δοκίμασε ανανέωση της σελίδας.
        </p>
      )}

      {!members && !failed && <LoadingIndicator />}

      {members && total === 0 && (
        <p className="text-charcoal dark:text-white">
          Δεν βρέθηκαν μέλη με κοινό τομέα — πρόσθεσε κι άλλα Πεδία Πρακτικής για
          περισσότερες προτάσεις.
        </p>
      )}

      {total > 0 && (
        <>
          {groups.map(group => (
            <section key={group.domain} className="mb-14 last:mb-0">
              {/* Ο ΤΙΤΛΟΣ ΕΙΝΑΙ Ο ΛΟΓΟΣ. Με τις κάρτες κάτω από το πεδίο που
                  τις γέννησε, η αιτιολογία δεν χρειάζεται να επαναληφθεί σε
                  κάθε κάρτα — μένουν μόνο οι τέχνες που διαφέρουν. */}
              <div className="mb-4 pb-2 border-b border-gray-200 dark:border-gray-700">
                <h3 className="text-lg font-bold text-charcoal dark:text-white">
                  <Link href={fieldHref(group.domain)} className="hover:text-coral transition-colors">
                    {group.domain}
                  </Link>
                </h3>
                {group.myFields.length > 0 && (
                  <p className="text-xs text-charcoal dark:text-white mt-0.5">
                    τα πεδία σου εδώ: {group.myFields.join(' · ')}
                  </p>
                )}
              </div>
              {/* ΜΙΚΡΟΤΕΡΕΣ ΚΑΡΤΕΣ ΑΠΟ ΤΗ ΣΕΛΙΔΑ ΜΕΛΩΝ. Η κάρτα δεν έχει δικό
                  της πλάτος — γεμίζει το κελί· οι διπλάσιες στήλες τη
                  μικραίνουν στο μισό. Εδώ η κάρτα είναι ΠΡΟΤΑΣΗ προς
                  σάρωση, όχι προορισμός προς περιήγηση. */}
              <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {group.matches.map(match => (
                  <MatchCard key={match.member.id} match={match} cool={cool} />
                ))}
              </div>
            </section>
          ))}
          {peers.length > 0 && (
            <div className="mt-4 pt-10 border-t-2 border-gray-200 dark:border-gray-700">
              <h3 className="text-xl font-bold text-charcoal dark:text-white mb-1">Ίδια πρακτική με εσένα</h3>
              <p className="text-sm text-charcoal dark:text-white mb-8 max-w-3xl">
                Όχι συμπληρωματικοί — <strong>ομότεχνοι</strong>. Μία γραμμή για κάθε
                δική σου πρακτική: ανταλλαγή τεχνικής, κοινά εργαλεία, από κοινού αιτήματα.
              </p>
              {peers.map(row => (
                <section key={`${row.domain}:${row.sub}`} className="mb-10 last:mb-0">
                  <div className="mb-4 pb-2 border-b border-gray-200 dark:border-gray-700">
                    <h4 className="text-base font-bold text-charcoal dark:text-white">
                      <Link href={fieldHref(row.sub)} className="hover:text-coral transition-colors">{row.sub}</Link>
                    </h4>
                    <p className="text-xs text-charcoal dark:text-white mt-0.5">{row.domain}</p>
                  </div>
                  <div className="grid gap-4 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                    {row.matches.map(match => (
                      <MatchCard key={match.member.id} match={match} cool={cool} />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          <p className="mt-8 text-sm text-gray-600 dark:text-gray-300">
            Οι προτάσεις αλλάζουν όταν αλλάξεις τα Πεδία Πρακτικής σου.{' '}
            <Link href="/members" className="underline hover:text-coral">Δες όλα τα μέλη</Link>
          </p>
        </>
      )}
    </div>
  )
}
