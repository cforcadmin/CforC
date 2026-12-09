'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import Navigation from '@/components/Navigation'
import { AccessibilityButton } from '@/components/AccessibilityMenu'
import { OC_SEAT_LABELS, OC_SEAT_SHORT, canSendEmailFrom, canSeeSection } from '@/components/oc/ocPrefs'
import OcSeatChoiceModal from '@/components/oc/OcSeatChoiceModal'
import OcOverview from '@/components/oc/OcOverview'
import OcFinances from '@/components/oc/OcFinances'
import OcMonthlyView from '@/components/oc/OcMonthlyView'
import OcComms from '@/components/oc/OcComms'
import OcExternalNewsletters from '@/components/oc/OcExternalNewsletters'
import OcCollapseHeader from '@/components/oc/OcCollapseHeader'
import { buildCsv, downloadCsv, datedFilename } from '@/lib/csv'
import { OC_EXPORT_BTN } from '@/components/shared/controlTokens'
import { EXTERNAL_NEWSLETTER_WRITER_SEATS } from '@/lib/externalNewsletters'
import OcContent from '@/components/oc/OcContent'
import OcAdmin from '@/components/oc/OcAdmin'
import OcCampaigns from '@/components/oc/OcCampaigns'
import OcIndicators from '@/components/oc/OcIndicators'
import OcSecurity from '@/components/oc/OcSecurity'
import OcCorrections from '@/components/oc/OcCorrections'
import type { OcOverviewData } from '@/lib/ocOverview'
import { useNavMode } from '@/components/nav/useNavMode'
import { useHeroController } from '@/components/HeroSmall'

// OC categories. Chip style: first letter in a filled block, remainder in a
// tinted panel — Inside Spaceman pattern, CforC identity (one hue per section).
const SECTIONS = [
  { key: 'overview', letter: 'Ε', rest: 'ΠΙΣΚΟΠΗΣΗ', hue: '#FF8B6A', title: 'Επισκόπηση' },
  { key: 'members', letter: 'Μ', rest: 'ΕΛΗ', hue: '#2A9D8F', title: 'Μέλη' },
  { key: 'finances', letter: 'Ο', rest: 'ΙΚΟΝΟΜΙΚΑ', hue: '#6A994E', title: 'Οικονομικά' },
  { key: 'admin', letter: 'Δ', rest: 'ΙΑΧΕΙΡΙΣΗ', hue: '#8E7CC3', title: 'Διαχείριση' },
  { key: 'projects', letter: 'Ε', rest: 'ΡΓΑ', hue: '#4A90D9', title: 'Έργα' },
  { key: 'comms', letter: 'Ε', rest: 'ΠΙΚΟΙΝΩΝΙΑ', hue: '#D96AA7', title: 'Επικοινωνία' },
  { key: 'reports', letter: 'Α', rest: 'ΝΑΦΟΡΕΣ', hue: '#E9A13B', title: 'Αναφορές' },
  { key: 'settings', letter: 'Ρ', rest: 'ΥΘΜΙΣΕΙΣ', hue: '#8A8FA3', title: 'Ρυθμίσεις' },
  // Μόνο για τη θέση IT — ένα κουτί ανά σελίδα, με δικό του πίνακα εκκρεμοτήτων
  { key: 'corrections', letter: 'Π', rest: 'ΡΟΤΑΣΕΙΣ', hue: '#B34426', title: 'Διορθώσεις / Προτάσεις', itOnly: true },
  // Υγεία συστήματος και προστασία δεδομένων — μόνο IT. Ψυχρή απόχρωση: η
  // υπόλοιπη παλέτα είναι θερμή και αυτή η ενότητα δεν είναι «δουλειά», είναι
  // παρατηρητήριο. Βλ. docs/OC-Asfaleia-Plus-Plus.md
  { key: 'security', letter: 'Α', rest: 'ΣΦΑΛΕΙΑ++', hue: '#3D7A8C', title: 'Ασφάλεια++', itOnly: true },
] as const

type SectionKey = (typeof SECTIONS)[number]['key']

/** Αρχική ενότητα ανά ρόλο — ο καθένας ανοίγει στο δικό του τραπέζι */
const SEAT_LANDING: Record<string, SectionKey> = {
  financer: 'finances',
  comms: 'comms',
  admin: 'admin',
  it: 'admin',
  media: 'comms',
}

export interface OcApplicationSummary {
  id: string
  name: string
  state: string
  submittedAt: string | null
}

interface OcShellProps {
  seats: string[]
  /** Η έδρα που «φοράει» το IT — null όταν δουλεύει στη δική του */
  wearingSeat?: string | null
  seatMode?: 'own' | 'view' | 'act'
  /** Μόνο το IT φοράει έδρες */
  canWear?: boolean
  /** Last-used seat from the server-stored cookie (null = none stored) */
  initialSeat: string | null
  /** Καρφιτσωμένο συμπαγές hero (από το httpOnly cookie) */
  initialHeroCompact?: boolean
  /** 'oc' | 'members' | 'ask' from the server-stored cookie */
  initialLandingPref: string
  /** Membership applications (server-fetched) */
  applications?: OcApplicationSummary[]
  /** Επισκόπηση data (server-fetched, board-gated) */
  overview?: OcOverviewData | null
  /** Μητρώο μελών table prefs (από τα httpOnly cookies) */
  tableCols?: string[]
  tableDensity?: 'comfortable' | 'compact'
  /** Φόρμες αποχώρησης (server-fetched) */
  exitSurveys?: any[]
  /** /oc?open=renewals — deep link από το finance@ notice: Επισκόπηση με
   *  ανοιχτό το popup «Δήλωσαν πληρωμή συνδρομής» */
  initialOpenRenewals?: boolean
}

const APP_STATE_LABELS: Record<string, { label: string; cls: string }> = {
  submitted: { label: 'Εκκρεμεί ψήφιση', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-900/50 dark:text-orange-200' },
  approved: { label: 'Εγκρίθηκε', cls: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-200' },
  rejected: { label: 'Απορρίφθηκε', cls: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200' },
  completed: { label: 'Ολοκληρώθηκε', cls: 'bg-coral/20 text-charcoal dark:bg-coral/30 dark:text-gray-100' },
}

function formatDate(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Intl.DateTimeFormat('el-GR', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso))
  } catch {
    return '—'
  }
}

/**
 * Στενή οθόνη; (Tailwind `md` = 768px)
 *
 * useSyncExternalStore και ΟΧΙ useEffect: ο server δεν ξέρει πλάτος, οπότε το
 * πρώτο render είναι πάντα «όχι» και το React το αντιμετωπίζει σαν κανονική
 * αλλαγή μετά την ενυδάτωση — χωρίς προειδοποίηση ασυμφωνίας.
 */
const NARROW_QUERY = '(max-width: 767px)'
function subscribeNarrow(onChange: () => void) {
  if (typeof window === 'undefined') return () => {}
  const mq = window.matchMedia(NARROW_QUERY)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
function useIsNarrow(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW_QUERY).matches,
    () => false,
  )
}

// Preferences persist via /api/oc/prefs (httpOnly cookies) — client web
// storage is unreliable under content blockers, so it is not used at all.
async function persistPrefs(prefs: { landing?: string; seat?: string; seatMode?: string | null; heroCompact?: boolean }): Promise<boolean> {
  try {
    const res = await fetch('/api/oc/prefs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prefs),
      keepalive: true,
    })
    return res.ok
  } catch {
    // Για landing/heroCompact είναι αθώο· για την ΕΔΡΑ όχι — βλ. applySeat
    return false
  }
}

export default function OcShell({ seats, initialSeat, wearingSeat = null, seatMode = 'own', canWear = false, initialHeroCompact = false, initialLandingPref, applications = [], overview = null, tableCols, tableDensity, exitSurveys = [], initialOpenRenewals = false }: OcShellProps) {
  const pending = applications.filter(a => a.state === 'submitted')
  // Κάθε ρόλος προσγειώνεται εκεί που δουλεύει — όχι σε γενική επισκόπηση
  /**
   * ΤΟ ΑΡΧΙΚΟ STATE ΕΙΝΑΙ ΙΔΙΟ ΣΕ SERVER ΚΑΙ CLIENT — ΑΛΛΙΩΣ ΣΠΑΕΙ Η ΕΝΥΔΑΤΩΣΗ.
   *
   * Το #hash ΔΕΝ διαβάζεται εδώ. Ο server δεν το βλέπει ποτέ (τα άγκιστρα δεν
   * ταξιδεύουν στο αίτημα), οπότε μια ανάγνωση του `window` στον αρχικοποιητή
   * έδινε άλλη ενότητα στον server και άλλη στον browser: «Hydration failed —
   * aria-current="page" vs undefined» πάνω στα chips (12/10/2026).
   * Το hash εφαρμόζεται ΜΕΤΑ την προσάρτηση, στο effect από κάτω.
   */
  const [activeSection, setActiveSection] = useState<SectionKey>(
    initialOpenRenewals ? 'overview' : SEAT_LANDING[initialSeat || ''] || 'overview'
  )
  /** Το αρχικό hash εφαρμόστηκε; Μέχρι τότε δεν γράφουμε διεύθυνση. */
  const hashApplied = useRef(false)
  const [landingPref, setLandingPref] = useState<string>(initialLandingPref)

  /**
   * ΤΟ #hash ΕΙΝΑΙ ΔΙΕΥΘΥΝΣΗ, ΟΧΙ ΠΡΟΤΙΜΗΣΗ: «/oc#admin» σημαίνει ότι κάποιος
   * — ένα email, ένα μήνυμα, ένας σελιδοδείκτης — έστειλε τον χρήστη ΕΚΕΙ.
   * Γι' αυτό υπερισχύει της προσγείωσης της έδρας — αλλά εφαρμόζεται μετά την
   * προσάρτηση, ώστε η πρώτη απόδοση να είναι ίδια με του server.
   */
  useEffect(() => {
    const h = window.location.hash.replace(/^#/, '')
    if (h && SECTIONS.some(s => s.key === h)) setActiveSection(h as SectionKey)
    hashApplied.current = true
  }, [])

  /**
   * Η γραμμή διευθύνσεων δείχνει ΠΑΝΤΑ πού είμαστε, ώστε να αντιγράφεται και
   * να στέλνεται. `replaceState` και όχι νέα εγγραφή ιστορικού: το «πίσω» του
   * browser πρέπει να βγάζει έξω από το OC, όχι να ξεφυλλίζει καρτέλες.
   */
  useEffect(() => {
    if (typeof window === 'undefined') return
    // Πριν εφαρμοστεί το αρχικό hash θα γράφαμε την ενότητα της έδρας ΠΑΝΩ
    // στη διεύθυνση που μόλις άνοιξε ο χρήστης — δηλαδή θα σβήναμε τον
    // προορισμό του συνδέσμου πριν προλάβει να τον διαβάσει η οθόνη.
    if (!hashApplied.current) return
    const want = `#${activeSection}`
    if (window.location.hash !== want) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${want}`)
    }
  }, [activeSection])

  /** Αλλαγή hash από έξω (πίσω/εμπρός, ή δεύτερος σύνδεσμος στην ίδια καρτέλα) */
  useEffect(() => {
    if (typeof window === 'undefined') return
    const onHash = () => {
      const h = window.location.hash.replace(/^#/, '')
      if (h && SECTIONS.some(s => s.key === h)) setActiveSection(h as SectionKey)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  // TEMPORARY: which seat a multi-seat member is acting as right now
  const [activeSeat, setActiveSeat] = useState<string | null>(
    initialSeat ?? (seats.length === 1 ? seats[0] : null)
  )
  // Direct entry without a stored seat and several seats held — ask in place
  const [showSeatModal, setShowSeatModal] = useState(!initialSeat && seats.length > 1)
  /** Η αλλαγή έδρας δεν έφτασε στον server — το λέμε αντί να το κρύψουμε */
  const [seatError, setSeatError] = useState<string | null>(null)
  const [showWearPanel, setShowWearPanel] = useState(false)
  /** Η «Έγκριση/Απόρριψη Μελών» ξεκινά κλειστή: στα Μέλη η καθημερινή δουλειά είναι
   *  τα τεύχη και το γράμμα — οι αιτήσεις ανοίγουν όταν τις ζητήσεις. */
  const [newMembersOpen, setNewMembersOpen] = useState(false)

  /** Εξαγωγή των αιτήσεων ΟΠΩΣ ΦΑΙΝΟΝΤΑΙ — ίδια σειρά, όλες, όχι οι ορατές. */
  const exportApplications = () => {
    downloadCsv(
      buildCsv(applications, [
        { header: 'Ονοματεπώνυμο', value: a => a.name || '' },
        { header: 'Ημ. υποβολής', value: a => (a.submittedAt ? formatDate(a.submittedAt) : '') },
        { header: 'Κατάσταση', value: a => (APP_STATE_LABELS[a.state] || APP_STATE_LABELS.submitted).label },
      ]),
      datedFilename('CforC-αιτήσεις-μελών'),
    )
  }
  // Καθολική επαναφορά διάταξης (Ρυθμίσεις): null → 'ask' → 'busy' → 'done'
  const [layoutReset, setLayoutReset] = useState<null | 'ask' | 'busy' | 'done'>(null)
  // Οι ενότητες που βλέπει η τρέχουσα θέση (η «Διορθώσεις / Προτάσεις» μόνο το IT)
  const visibleSections = SECTIONS.filter(s =>
    (!('itOnly' in s && s.itOnly) || activeSeat === 'it') && canSeeSection(s.key, activeSeat))
  useEffect(() => {
    if (activeSection === 'corrections' && activeSeat !== 'it') { setActiveSection('admin'); return }
    if (activeSection === 'security' && activeSeat !== 'it') { setActiveSection('admin'); return }
    // Αλλαγή ρόλου σε έδρα με περιορισμένη πρόσβαση: δεν μένουμε σε ενότητα
    // που δεν της ανήκει — ούτε σε λευκή οθόνη.
    if (!canSeeSection(activeSection, activeSeat)) {
      setActiveSection((visibleSections[0]?.key ?? 'comms') as SectionKey)
    }
  }, [activeSection, activeSeat, visibleSections])
  // Same threshold as Navigation (scrollY > 150): the glass strip below the
  // header copies the pill's geometry, and the hero's accessibility button
  // yields to the header's own
  const [isScrolled, setIsScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 150)
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // Όπως στο /profile: το hero κυλά ΕΞΩ από την οθόνη και τη θέση του
  // παίρνει η γυάλινη λωρίδα — όχι sticky συμπαγές κοραλί, που επιπλέον
  // καθόταν πίσω από το μενού και έκρυβε το υγρό γυαλί του (θόλωση πάνω σε
  // ενιαίο κοραλί = αόρατη).
  const [heroOut, setHeroOut] = useState(false)
  // Classic και Modern γίνονται πλωτό pill στο scroll — το Cool όχι
  const { mode: navMode } = useNavMode()
  // Στο Cool το OC hero δεν εμφανίζεται καθόλου: η φούσκα-λωρίδα με τα
  // chips είναι το μενού από την πρώτη στιγμή, και στο scroll χαμηλώνει 50%
  const coolMode = navMode === 'cool'
  // Καρφιτσωμένη συμπαγής εκδοχή: το hero κρύβεται και μένει μόνο η λωρίδα —
  // προτίμηση μέσω /api/oc/prefs (httpOnly cookie), όπως όλες οι OC ρυθμίσεις
  const [heroCompact, setHeroCompactState] = useState(initialHeroCompact)
  const heroRef = useRef<HTMLElement>(null)
  const setHeroCompact = (v: boolean) => {
    setHeroCompactState(v)
    persistPrefs({ heroCompact: v })
  }
  /**
   * Στο κινητό η συμπαγής προβολή είναι η ΜΟΝΗ προβολή.
   *
   * Το πλήρες hero απλώνει τα chips με flex-wrap· σε στενή οθόνη κάθε chip
   * στενεύει τόσο που η ελληνική λέξη σπάει σε ένα γράμμα ανά γραμμή και η
   * σελίδα γίνεται μια στήλη από χρωματιστές ράβδους. Η λωρίδα κυλά οριζόντια
   * και δουλεύει ήδη σωστά, οπότε εκεί μένουμε.
   *
   * ΔΕΝ γράφεται στην προτίμηση: το cookie ανήκει στην επιλογή του χρήστη για
   * υπολογιστή και δεν πρέπει να την πατήσει μια επίσκεψη από τηλέφωνο.
   */
  const isNarrow = useIsNarrow()
  const compact = heroCompact || isNarrow
  /* Ο διακόπτης δανείζεται στο πάνω μενού. ΟΧΙ σε στενή οθόνη: εκεί η
     συμπαγής προβολή είναι υποχρεωτική και το κουμπί δεν θα έκανε τίποτα —
     ακριβώς όπως κρύβεται και η επαναφορά μέσα στη λωρίδα. */
  useHeroController(heroCompact,
    v => setHeroCompact(v === undefined ? !heroCompact : v), !isNarrow && !coolMode)
  // Εξαρτάται από το compact: στο restore το hero ΞΑΝΑμπαίνει στο DOM
  // και ο observer πρέπει να ξαναδεθεί
  // Εξαρτάται ΚΑΙ από το coolMode: στο Cool το hero δεν υπάρχει στο DOM,
  // και χωρίς re-run ο παλιός observer έμενε καρφωμένος σε αποσυνδεμένο
  // στοιχείο με heroOut=true — γυρνώντας σε Classic εμφανίζονταν λωρίδα
  // ΚΑΙ hero μαζί (διπλό μενού).
  useEffect(() => {
    if (compact || coolMode) { setHeroOut(false); return }
    const el = heroRef.current
    if (!el) return
    const obs = new IntersectionObserver(([e]) => setHeroOut(!e.isIntersecting), { threshold: 0 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [compact, coolMode])

  useEffect(() => {
    // Single-seat members: make sure the cookie reflects their one seat
    if (!initialSeat && seats.length === 1) persistPrefs({ seat: seats[0] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * Αλλαγή ενεργής έδρας.
   *
   * Το cookie γράφεται ΠΡΩΤΑ και το περιμένουμε. Η έδρα δεν είναι διακοσμητική:
   * ο server τη διαβάζει από το httpOnly cookie για να βρει τη θυρίδα και το
   * γραφείο. Όσο το γράψιμο ταξίδευε ασύγχρονα, η οθόνη προλάβαινε να πει «IT»
   * ενώ ο server απαντούσε ακόμη ως Ταμίας — και ο συντάκτης έβλεπε τα
   * προσχέδια ΑΛΛΟΥ γραφείου, χωρίς τίποτα να δείχνει γιατί.
   *
   * Αν το γράψιμο αποτύχει, η οθόνη ΔΕΝ αλλάζει: μια ψεύτικη έδρα είναι
   * χειρότερη από μια έδρα που δεν άλλαξε.
   */
  /**
   * Φοράει άλλη έδρα — ή τη βγάζει.
   *
   * ΔΥΟ ΚΑΤΑΣΤΑΣΕΙΣ, χωριστά κουμπιά: «Προεπισκόπηση» αλλάζει μόνο την οθόνη,
   * «Ενεργώ ως» εκτελεί και καταγράφεται ονομαστικά. Δεν κρύβεται το δεύτερο
   * πίσω από το πρώτο.
   */
  async function wearSeat(seat: string | null, mode: 'view' | 'act' = 'view') {
    const value = seat ? `${seat}:${mode}` : null
    if (!(await persistPrefs({ seatMode: value }))) {
      setSeatError('Η αλλαγή δεν αποθηκεύτηκε. Δοκίμασε ξανά.')
      return
    }
    // Πλήρης επαναφόρτωση: οι ενότητες και τα δεδομένα έρχονται από τον server
    window.location.reload()
  }

  async function applySeat(seat: string) {
    if (!(await persistPrefs({ seat }))) {
      setSeatError('Η αλλαγή έδρας δεν αποθηκεύτηκε. Δοκίμασε ξανά.')
      return
    }
    setSeatError(null)
    setActiveSeat(seat)
    // Each seat lands on its most relevant section
    if (seat === 'financer') setActiveSection('finances')
  }

  function updateLandingPref(value: string) {
    setLandingPref(value)
    persistPrefs({ landing: value })
  }

  const current = SECTIONS.find(s => s.key === activeSection)!

  return (
    <div className="min-h-screen bg-[#F5F0EB] dark:bg-gray-900">
      <Navigation />
      <main id="main-content">
        {/* OC hero σε κανονική ροή (όπως στο /profile): κυλά έξω από την
            οθόνη και τα chips συνεχίζουν στη γυάλινη λωρίδα πιο κάτω.
            pt clears the fixed site navbar, which overlays the padding area. */}
        {/* Ο κενός χώρος κάτω από το σταθερό μενού. Στο κινητό χρειάζεται ΠΑΝΤΑ,
            γιατί εκεί το hero δεν εμφανίζεται ποτέ· στον υπολογιστή τον δίνει
            το ίδιο το hero με το pt-28 του. Το `md:hidden` τον κρατά και στο
            πρώτο render, πριν προλάβει να μετρηθεί το πλάτος. */}
        <div className={`h-28 ${compact || coolMode ? '' : 'md:hidden'}`} aria-hidden="true" />
        {!compact && !coolMode && (
        <section ref={heroRef} className="hidden md:block">
          <div className="bg-coral dark:bg-gradient-to-r dark:from-gray-800 dark:to-gray-900 rounded-b-3xl relative pt-28 pb-6">
            <div className="w-full px-6 lg:px-12">
              <div className="flex flex-wrap items-center gap-4">
                {/* Title + member-area switch */}
                <div className="flex items-center gap-4 min-w-0">
                  <h1 className="text-[clamp(1.1rem,2.5vw,2rem)] font-bold leading-none whitespace-nowrap dark:text-coral notranslate">
                    <span className="sr-only">Operational Center</span>
                    <span aria-hidden="true">OC</span>
                  </h1>
                  {activeSeat && (
                    <button
                      type="button"
                      onClick={() => {
                        // Multi-seat: clicking the bubble switches straight to the next seat
                        if (seats.length > 1) {
                          const i = seats.indexOf(activeSeat)
                          applySeat(seats[(i + 1) % seats.length])
                        }
                      }}
                      title={
                        seats.length > 1
                          ? `${OC_SEAT_LABELS[activeSeat] || activeSeat} — πάτησε για εναλλαγή ρόλου`
                          : OC_SEAT_LABELS[activeSeat] || activeSeat
                      }
                      aria-label={
                        seats.length > 1
                          ? `Ενεργός ρόλος: ${OC_SEAT_LABELS[activeSeat] || activeSeat}. Πάτησε για εναλλαγή ρόλου.`
                          : `Ενεργός ρόλος: ${OC_SEAT_LABELS[activeSeat] || activeSeat}`
                      }
                      className={`notranslate bg-white/20 text-white dark:text-gray-200 border border-white/50 dark:border-gray-500 min-w-[2.25rem] px-2.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap text-center ${
                        seats.length > 1 ? 'hover:bg-white/30 cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      {OC_SEAT_SHORT[activeSeat] || activeSeat}
                    </button>
                  )}
                  {/* ΚΑΙ στην πλήρη κεφαλίδα, όχι μόνο στη συμπτυγμένη: το
                      κουμπί υπήρχε σε ένα από τα δύο σημεία που δείχνουν την
                      έδρα, και στην πλήρη προβολή έλειπε. */}
                  {canWear && (
                    <button type="button" onClick={() => setShowWearPanel(true)}
                      title="Δες το OC ως άλλη έδρα"
                      aria-label="Δες το OC ως άλλη έδρα"
                      className="notranslate flex-shrink-0 px-3 py-2 rounded-full text-sm font-medium whitespace-nowrap bg-charcoal/60 dark:bg-white/10 text-white dark:text-gray-300 hover:bg-charcoal/80 dark:hover:bg-white/20 transition-colors">
                      έδρες
                    </button>
                  )}
                  <Link
                    href="/profile"
                    className="bg-charcoal/60 dark:bg-white/10 text-white dark:text-gray-300 hover:bg-charcoal/80 dark:hover:bg-white/20 px-4 py-2 rounded-full text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    Ο Χώρος μου
                  </Link>
                  {/* Ελαχιστοποίηση: βέλη ΠΡΟΣ το κέντρο (μαζεύει)· η
                      επαναφορά στη λωρίδα έχει βέλη προς τα έξω (απλώνει) */}
                  <button
                    type="button"
                    onClick={() => setHeroCompact(true)}
                    aria-label="Συμπαγής προβολή — μόνο η λωρίδα ενοτήτων"
                    title="Συμπαγής προβολή"
                    className="w-9 h-9 flex items-center justify-center rounded-full bg-white/85 dark:bg-white/10 text-charcoal dark:text-gray-200 hover:bg-white dark:hover:bg-white/20 transition-colors flex-shrink-0"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
                    </svg>
                  </button>
                </div>

                {/* Category chips */}
                <nav aria-label="Ενότητες OC" className="flex-1 flex flex-wrap gap-2.5 items-center justify-center pr-4 lg:pr-10">
                  {visibleSections.map(section => {
                    const active = section.key === activeSection
                    return (
                      <button
                        key={section.key}
                        type="button"
                        onClick={() => setActiveSection(section.key)}
                        aria-current={active ? 'page' : undefined}
                        className={`inline-flex items-stretch rounded-lg overflow-hidden text-xs font-bold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
                          active ? 'shadow-md scale-105' : 'opacity-85 hover:opacity-100'
                        }`}
                      >
                        <span
                          className="px-2 py-1.5 text-white flex items-center flex-shrink-0"
                          style={{ backgroundColor: section.hue }}
                          aria-hidden="true"
                        >
                          {section.letter}
                        </span>
                        <span
                          className={`flex-1 pl-1.5 pr-2.5 py-1.5 text-left ${active ? 'text-charcoal dark:text-white' : 'text-charcoal/80 dark:text-gray-200'}`}
                          style={{
                            backgroundColor: active ? `${section.hue}55` : `${section.hue}26`,
                          }}
                        >
                          {section.rest}
                        </span>
                        <span className="sr-only">{section.title}</span>
                      </button>
                    )
                  })}
                </nav>

                {/* Accessibility Menu Trigger — in-flow so it aligns with the row.
                    Hidden while scrolled: the header pill shows its own. */}
                <div className={`hero-a11y flex-shrink-0 transition-all duration-300 ${
                  isScrolled ? 'opacity-0 scale-0 w-0 overflow-hidden' : 'opacity-100 scale-100'
                }`}>
                  <AccessibilityButton />
                </div>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* Γυάλινη λωρίδα (ίδια γραμματική με το /profile): εμφανίζεται όταν
            το hero βγει από το οπτικό πεδίο, δένει με το κύριο μενού και
            κάθεται λίγο πίσω του — ίδιες πλευρές, γωνίες μόνο κάτω, z-40
            κάτω από το z-50 του μενού. Το μενού έχει δύο καταστάσεις (πλήρες
            πλάτος στην κορυφή · πλωτό pill 90% όταν κυλήσει), οπότε η
            λωρίδα ακολουθεί: πλήρες πλάτος ή (100%−2rem)×0.9 αντίστοιχα. */}
        {/* Η κίνηση εμφάνισης ζει στο ΕΣΩΤΕΡΙΚΟ στοιχείο: το εξωτερικό
            κεντράρεται με inline transform (translateX), που θα πατούσε
            κάθε translate-y class στο ίδιο property — η λωρίδα γλιστρά
            από πίσω από το πλωτό μενού προς τα κάτω, με fade μαζί. */}
        <div
          className={`fixed z-40 transition-all duration-300 ${(heroOut || compact || coolMode) ? '' : 'pointer-events-none'}`}
          style={navMode === 'cool'
            ? { top: '0.75rem', left: '50%', transform: 'translateX(-50%)', maxWidth: '46vw' }
            : isScrolled
              ? { top: '5.1rem', left: '50%', transform: 'translateX(-50%)', width: 'calc((100% - 2rem) * 0.9)' }
              : { top: '4.5rem', left: 0, right: 0, width: '100%' }}
          aria-hidden={!(heroOut || compact || coolMode)}
        >
          <div className={`flex items-center gap-2.5 overflow-x-auto menu-glass glass-rim strip-slide ${navMode === 'cool' ? 'rounded-full px-4 py-2' : 'rounded-b-2xl px-3 pt-3 pb-2'} ${coolMode && isScrolled ? 'cool-dim' : ''} ${(heroOut || compact || coolMode) ? 'strip-shown' : 'strip-hidden'}`}
            style={{ scrollbarWidth: 'none', ...(navMode === 'cool' ? { borderRadius: '9999px' } : { borderTopLeftRadius: 0, borderTopRightRadius: 0 }) }}>
            <span className="text-sm font-bold text-charcoal dark:text-gray-100 whitespace-nowrap pl-1 notranslate">OC</span>
            {/* Cool: το hero δεν υπάρχει, άρα η φυσαλίδα ρόλου (και η εναλλαγή
                IT ⇄ F) ζει εδώ — ανάμεσα στο «OC» και τις ενότητες */}
            {coolMode && activeSeat && (
              <button
                type="button"
                onClick={() => {
                  if (seats.length > 1) {
                    const i = seats.indexOf(activeSeat)
                    applySeat(seats[(i + 1) % seats.length])
                  }
                }}
                title={seats.length > 1
                  ? `${OC_SEAT_LABELS[activeSeat] || activeSeat} — πάτησε για εναλλαγή ρόλου`
                  : OC_SEAT_LABELS[activeSeat] || activeSeat}
                aria-label={seats.length > 1
                  ? `Ενεργός ρόλος: ${OC_SEAT_LABELS[activeSeat] || activeSeat}. Πάτησε για εναλλαγή ρόλου.`
                  : `Ενεργός ρόλος: ${OC_SEAT_LABELS[activeSeat] || activeSeat}`}
                className={`notranslate flex-shrink-0 min-w-[2.25rem] px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap text-center border border-black/15 dark:border-white/25 bg-black/5 dark:bg-white/10 text-charcoal dark:text-gray-100 ${
                  seats.length > 1 ? 'hover:bg-coral/20 hover:border-coral/50 cursor-pointer' : 'cursor-default'
                }`}
              >
                {OC_SEAT_SHORT[activeSeat] || activeSeat}
              </button>
            )}
            {/* Το IT βλέπει τα πάντα — αλλά όχι με τα ΜΑΤΙΑ της κάθε έδρας.
                Από εδώ τα φοράει. */}
            {canWear && (
              <button type="button" onClick={() => setShowWearPanel(true)}
                title="Δες το OC ως άλλη έδρα"
                aria-label="Δες το OC ως άλλη έδρα"
                className="flex-shrink-0 px-2.5 py-1 rounded-full text-xs font-bold border border-black/15 dark:border-white/25 bg-black/5 dark:bg-white/10 text-charcoal dark:text-gray-100 hover:bg-coral/20 hover:border-coral/50">
                έδρες
              </button>
            )}
            {/* Χωρίς διακόπτη στο κινητό: δεν υπάρχει πλήρης προβολή να
                επαναφέρεις, και ένα κουμπί που δεν κάνει τίποτα είναι χειρότερο
                από κανένα κουμπί. */}
            {compact && !isNarrow && (
              <button
                type="button"
                onClick={() => { setHeroCompact(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                aria-label="Επαναφορά πλήρους προβολής"
                title="Επαναφορά πλήρους προβολής"
                className="p-1 rounded-full text-gray-400 hover:text-coral dark:hover:text-coral-light transition-colors flex-shrink-0"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 9l6-6m0 0v4m0-4h-4M9 15l-6 6m0 0v-4m0 4h4m8-6l6 6m0 0v-4m0 4h-4M9 9L3 3m0 0v4m0-4h4" />
                </svg>
              </button>
            )}
            {visibleSections.map(section => {
              const active = section.key === activeSection
              return (
                <button
                  key={section.key}
                  type="button"
                  onClick={() => { setActiveSection(section.key); window.scrollTo({ top: 0, behavior: 'smooth' }) }}
                  tabIndex={(heroOut || compact || coolMode) ? 0 : -1}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-stretch rounded-lg overflow-hidden text-xs font-bold flex-shrink-0 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-coral ${
                    active ? 'shadow-md' : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <span
                    className="px-2 py-1.5 text-white flex items-center flex-shrink-0"
                    style={{ backgroundColor: section.hue }}
                    aria-hidden="true"
                  >
                    {section.letter}
                  </span>
                  <span
                    className={`flex-1 pl-1.5 pr-2.5 py-1.5 text-left ${active ? 'text-charcoal dark:text-white' : 'text-charcoal/80 dark:text-gray-200'}`}
                    style={{
                      backgroundColor: active ? `${section.hue}55` : `${section.hue}26`,
                    }}
                  >
                    {section.rest}
                  </span>
                  <span className="sr-only">{section.title}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Section content
            key στην ΕΔΡΑ: κάθε ενότητα φέρνει δεδομένα δεμένα με την έδρα
            (θυρίδα, γραφείο, δικαιώματα). Χωρίς αυτό, η αλλαγή έδρας άλλαζε
            μόνο το σήμα πάνω αριστερά και οι οθόνες κρατούσαν ό,τι είχαν
            φέρει με την ΠΡΟΗΓΟΥΜΕΝΗ έδρα. */}
        {/* Όσο φοριέται άλλη έδρα, ΔΕΝ ξεχνιέται: η μπάρα μένει στην κορυφή
            και λέει ποια κατάσταση ισχύει. Μια προεπισκόπηση που μοιάζει με
            κανονική συνεδρία είναι ο τρόπος να νομίσεις ότι κάτι χάλασε. */}
        {wearingSeat && (
          <div className={`sticky top-0 z-40 px-4 py-2.5 text-sm font-bold flex flex-wrap items-center gap-x-3 gap-y-1 ${
            seatMode === 'act'
              ? 'bg-red-600 text-white'
              : 'bg-amber-400 text-amber-950'}`}>
            <span>
              {seatMode === 'act' ? '● ΕΝΕΡΓΕΙΣ ΩΣ' : '◍ ΠΡΟΕΠΙΣΚΟΠΗΣΗ ΩΣ'}{' '}
              {OC_SEAT_LABELS[wearingSeat] || wearingSeat}
            </span>
            <span className="font-normal">
              {seatMode === 'act'
                ? 'Ό,τι κάνεις καταγράφεται στο όνομά σου ως IT.'
                : 'Οι ενέργειες αυτής της έδρας είναι απενεργοποιημένες.'}
            </span>
            <span className="ml-auto flex gap-2">
              <button type="button"
                onClick={() => wearSeat(wearingSeat, seatMode === 'act' ? 'view' : 'act')}
                className="px-3 py-1 rounded-full bg-white/25 hover:bg-white/40 transition-colors">
                {seatMode === 'act' ? 'Μόνο προεπισκόπηση' : 'Ενεργώ ως'}
              </button>
              <button type="button" onClick={() => wearSeat(null)}
                className="px-3 py-1 rounded-full bg-white/25 hover:bg-white/40 transition-colors">
                Έξοδος
              </button>
            </span>
          </div>
        )}

        <div key={activeSeat || 'no-seat'} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          {activeSection === 'overview' && (
            overview ? (
              <OcOverview
                data={overview}
                applications={applications}
                canDeleteMembers={activeSeat === 'it' || activeSeat === 'admin'}
                // Δράσεις: γράφουν Admin και IT — ίδιο φράγμα με τη διαδρομή
                canEditEvents={activeSeat === 'it' || activeSeat === 'admin'}
                canRecordPayments={activeSeat === 'financer'}
                canRemind={activeSeat === 'financer' || activeSeat === 'community'}
                initialShowRenewals={initialOpenRenewals}
                tableCols={tableCols}
                tableDensity={tableDensity}
              />
            ) : (
              <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-8">
                <h2 className="text-2xl font-bold text-charcoal dark:text-gray-100 mb-2">Επισκόπηση</h2>
                <p className="text-gray-500 dark:text-gray-400">
                  Δεν ήταν δυνατή η φόρτωση των δεδομένων επισκόπησης. Δοκίμασε ανανέωση.
                </p>
              </div>
            )
          )}

          {activeSection === 'members' && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-8">
              <OcCollapseHeader
                open={newMembersOpen}
                onToggle={() => setNewMembersOpen(v => !v)}
                title="Έγκριση/Απόρριψη Μελών"
                count={applications.length}
              />

              <div className={newMembersOpen ? 'mt-6' : 'hidden'}>
              {applications.length > 0 && (
                <div className="flex justify-end mb-3">
                  {/* Ίδιος εξαγωγέας με το Μητρώο: `lib/csv` — διαχωριστής «;»
                      και BOM, αλλιώς το ελληνικό Excel σπάει τα ονόματα.
                      Η ημερομηνία βγαίνει ΙSO: σε φύλλο ταξινομείται σωστά,
                      ενώ το «04/12/2026» γίνεται κείμενο ή λάθος μήνας. */}
                  <button type="button" onClick={exportApplications}
                    title="Κατέβασε όλες τις αιτήσεις σε CSV"
                    className={OC_EXPORT_BTN}>
                    Εξαγωγή CSV ({applications.length})
                  </button>
                </div>
              )}
              {applications.length === 0 ? (
                <p className="text-gray-400 dark:text-gray-500">Καμία αίτηση ακόμη.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-600">
                        <th className="py-2 pr-4 font-medium">Ονοματεπώνυμο</th>
                        <th className="py-2 pr-4 font-medium">Ημ. υποβολής</th>
                        <th className="py-2 pr-4 font-medium">Κατάσταση</th>
                        <th className="py-2 font-medium sr-only">Ενέργειες</th>
                      </tr>
                    </thead>
                    <tbody>
                      {applications.map(app => {
                        const st = APP_STATE_LABELS[app.state] || APP_STATE_LABELS.submitted
                        return (
                          <tr key={app.id} className="border-b border-gray-100 dark:border-gray-700">
                            <td className="py-3 pr-4 text-charcoal dark:text-gray-200 font-medium">{app.name || '—'}</td>
                            <td className="py-3 pr-4 text-gray-600 dark:text-gray-400">{formatDate(app.submittedAt)}</td>
                            <td className="py-3 pr-4">
                              <span className={`px-3 py-1 rounded-full text-xs font-bold ${st.cls}`}>{st.label}</span>
                            </td>
                            <td className="py-3">
                              <Link href={`/oc/applications/${app.id}`} className="text-coral dark:text-coral-light hover:underline whitespace-nowrap">
                                Άνοιγμα →
                              </Link>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-5">
                Τα «Τακτικά μέλη» (μητρώο με πληρωμές ανά έτος) έρχονται με τη φάση των Οικονομικών.
              </p>
              </div>

              {/* Φόρμες αποχώρησης */}
              <div className="border-t border-gray-200 dark:border-gray-700 mt-8 pt-6">
                <h3 className="font-bold text-charcoal dark:text-gray-100 mb-4">
                  Φόρμες αποχώρησης
                  <span className="ml-2 text-sm font-normal text-gray-400 dark:text-gray-500">({exitSurveys.length})</span>
                </h3>
                {exitSurveys.length === 0 ? (
                  <p className="text-gray-400 dark:text-gray-500 text-sm">Καμία φόρμα αποχώρησης ακόμη.</p>
                ) : (
                  <div className="space-y-2">
                    {exitSurveys.map((sv: any) => (
                      <details key={sv.documentId} className="rounded-2xl border border-gray-200 dark:border-gray-600 group">
                        <summary className="flex flex-wrap items-center gap-3 p-4 cursor-pointer list-none">
                          <span className="font-medium text-sm text-charcoal dark:text-gray-200">
                            {sv.Anonymous ? 'Ανώνυμο μέλος' : (sv.MemberName || '—')}
                          </span>
                          {sv.Satisfaction != null && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-coral/15 text-coral dark:text-coral-light font-bold">
                              Ικανοποίηση {sv.Satisfaction}/5
                            </span>
                          )}
                          {sv.AllowFollowUp && (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 dark:bg-teal-900/50 dark:text-teal-200">δέχεται follow-up</span>
                          )}
                          <span className="text-xs text-gray-400 dark:text-gray-500 ml-auto notranslate">{formatDate(sv.SubmittedAt)}</span>
                          <span className="text-coral dark:text-coral-light text-xs select-none group-open:rotate-180 transition-transform" aria-hidden="true">▼</span>
                        </summary>
                        <div className="px-4 pb-4 text-sm text-gray-700 dark:text-gray-300 space-y-2">
                          {Array.isArray(sv.Reasons) && sv.Reasons.length > 0 && (
                            <p><span className="text-gray-400">Λόγοι:</span> {sv.Reasons.join(' · ')}{sv.ReasonOther ? ` · ${sv.ReasonOther}` : ''}</p>
                          )}
                          {Array.isArray(sv.MostUseful) && sv.MostUseful.length > 0 && (
                            <p><span className="text-gray-400">Πιο χρήσιμα:</span> {sv.MostUseful.join(' · ')}</p>
                          )}
                          {Array.isArray(sv.Barriers) && sv.Barriers.length > 0 && (
                            <p><span className="text-gray-400">Εμπόδια:</span> {sv.Barriers.join(' · ')}</p>
                          )}
                          {sv.WouldChange && <p><span className="text-gray-400">Τι θα άλλαζε:</span> {sv.WouldChange}</p>}
                          {Array.isArray(sv.WouldReturn) && sv.WouldReturn.length > 0 && (
                            <p><span className="text-gray-400">Θα επέστρεφε αν:</span> {sv.WouldReturn.join(' · ')}</p>
                          )}
                          {sv.KeepNewsletter != null && (
                            <p><span className="text-gray-400">Newsletter:</span> {sv.KeepNewsletter ? 'παραμένει' : 'όχι'}</p>
                          )}
                          {sv.FinalComment && <p><span className="text-gray-400">Σχόλιο:</span> {sv.FinalComment}</p>}
                        </div>
                      </details>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeSection === 'settings' && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-8">
              <h2 className="text-2xl font-bold text-charcoal dark:text-gray-100 mb-6">
                Ρυθμίσεις
              </h2>
              {/* Καθολική επαναφορά — η ΑΛΛΑΓΗ της διάταξης γίνεται επιτόπου,
                  σε κάθε ενότητα· εδώ μένει μόνο το «σβήσ' τα όλα», που είναι
                  σπάνιο και θέλει να το ψάξεις. */}
              <div className="max-w-xl mb-8 pb-8 border-b border-gray-200 dark:border-gray-700">
                <h3 className="font-bold text-charcoal dark:text-gray-100 mb-1">Διάταξη καρτών</h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-3">
                  Τη σειρά των καρτών τη ρυθμίζεις μέσα σε κάθε ενότητα, με το κουμπί «Διάταξη».
                  Εδώ μπορείς να τα επαναφέρεις όλα μαζί — σε κάθε ενότητα και για κάθε ρόλο σου,
                  μαζί με τα πλάτη των στηλών.
                </p>
                {layoutReset === 'ask' ? (
                  <span className="flex items-center gap-2">
                    <span className="text-sm text-charcoal dark:text-gray-200">Σίγουρα;</span>
                    <button type="button"
                      onClick={async () => {
                        setLayoutReset('busy')
                        try {
                          await fetch('/api/oc/ui-prefs', {
                            method: 'PUT', headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ reset: 'all' }),
                          })
                          setLayoutReset('done')
                        } catch { setLayoutReset(null) }
                      }}
                      className="px-4 py-1.5 rounded-full bg-coral text-white text-sm font-bold">Ναι, επαναφορά</button>
                    <button type="button" onClick={() => setLayoutReset(null)}
                      className="px-3 py-1.5 rounded-full border border-gray-300 dark:border-gray-600 text-sm text-charcoal dark:text-gray-200">Άκυρο</button>
                  </span>
                ) : layoutReset === 'done' ? (
                  <p className="text-sm text-green-700 dark:text-green-300">
                    Έγινε ✓ — ανανέωσε τη σελίδα για να δεις τις προεπιλογές.
                  </p>
                ) : (
                  <button type="button" onClick={() => setLayoutReset('ask')} disabled={layoutReset === 'busy'}
                    className="px-5 py-2 rounded-full border border-gray-300 dark:border-gray-600 text-sm text-charcoal dark:text-gray-200 hover:border-coral disabled:opacity-40">
                    {layoutReset === 'busy' ? 'Επαναφορά…' : 'Επαναφορά διάταξης παντού'}
                  </button>
                )}
              </div>
              <div className="max-w-xl">
                <h3 className="font-bold text-charcoal dark:text-gray-100 mb-1">
                  Προεπιλογή κατά τη σύνδεση
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                  Πού να μεταφέρεσαι αυτόματα μετά τη σύνδεσή σου.
                </p>
                <div className="space-y-2" role="radiogroup" aria-label="Προεπιλογή κατά τη σύνδεση">
                  {[
                    { value: 'ask', label: 'Να ερωτώμαι κάθε φορά' },
                    { value: 'members', label: 'Περιοχή μελών' },
                    { value: 'oc', label: 'Operational Center' },
                  ].map(opt => (
                    <label
                      key={opt.value}
                      className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 dark:border-gray-600 hover:border-coral dark:hover:border-coral-light cursor-pointer transition-colors"
                    >
                      <input
                        type="radio"
                        name="oc-landing"
                        value={opt.value}
                        checked={landingPref === opt.value}
                        onChange={() => updateLandingPref(opt.value)}
                        className="accent-[#FF8B6A]"
                      />
                      <span className="text-charcoal dark:text-gray-200">{opt.label}</span>
                    </label>
                  ))}
                </div>
                <p className="text-xs text-gray-400 dark:text-gray-500 mt-3">
                  Η προτίμηση αποθηκεύεται σε αυτή τη συσκευή.
                </p>
              </div>
            </div>
          )}

          {activeSection === 'finances' && (
            <OcFinances
              canIssue={activeSeat === 'financer'}
              canManual={activeSeat === 'it' || activeSeat === 'financer'}
              canRemind={activeSeat === 'financer' || activeSeat === 'community'}
              canContracts={activeSeat === 'financer' || activeSeat === 'admin' || activeSeat === 'it' || activeSeat === 'coordinator'}
              contractsReadOnly={activeSeat === 'coordinator'}
              seat={activeSeat}
              members={(overview?.members || []).map(m => ({
                docId: m.docId, name: m.name, am: m.am, email: m.email,
              }))}
              subMembers={(overview?.members || []).map(m => ({
                docId: m.docId, name: m.name, am: m.am, payments: m.payments, status: m.status,
                renewalClaimedAt: m.renewalClaimedAt, reminderSentAt: m.reminderSentAt,
              }))}
            />
          )}

          {activeSection === 'admin' && (
            <OcAdmin
              canEdit={activeSeat === 'admin' || activeSeat === 'it'}
              canDispatch={activeSeat === 'admin' || activeSeat === 'it'}
              canContracts={activeSeat === 'financer' || activeSeat === 'admin' || activeSeat === 'it' || activeSeat === 'coordinator'}
              contractsReadOnly={activeSeat === 'coordinator'}
              seat={activeSeat}
            />
          )}


          {activeSection === 'comms' && <OcComms seat={activeSeat} />}

          {/* Τεύχη άλλων δικτύων — ΚΑΙ στα Μέλη, πάνω από το γραφείο email.
              Το γραφείο των Μελών είναι της Κοινότητας (OC_EMAIL_DESKS), και
              η Κοινότητα καταχωρεί τεύχη: η οθόνη στέκεται εκεί που δουλεύει,
              δίπλα στο γράμμα που θα τα ανακοινώσει. */}
          {activeSection === 'members' && (
            <div className="mt-8">
              <OcExternalNewsletters
                canWrite={EXTERNAL_NEWSLETTER_WRITER_SEATS.includes(activeSeat || '')} />
            </div>
          )}

          {/* Το περιεχόμενο του site — Νέα, Έργα, Καταχωρήσεις — δίπλα στο
              email και στο newsletter, γιατί είναι η ίδια δουλειά με τα ίδια
              μπλοκ: ό,τι ανακοινώνεται φεύγει και ως γράμμα και ως σελίδα. */}
          {activeSection === 'comms' && <div className="mt-8"><OcContent /></div>}

          {activeSection === 'reports' && <OcIndicators />}

          {activeSection === 'corrections' && activeSeat === 'it' && <OcCorrections />}
          {activeSection === 'security' && activeSeat === 'it' && <OcSecurity />}

          {/* Το γραφείο αποστολής email της κάθε έδρας, στο τέλος της ενότητάς της.
              Ποια έδρα σε ποια ενότητα: OC_EMAIL_DESKS. Η θυρίδα αποστολής
              βγαίνει από την ΕΝΕΡΓΗ ΕΔΡΑ (η διαδρομή υπογράφει με SEAT_MAILBOX),
              οπότε η ίδια οθόνη στην Επισκόπηση στέλνει από coordination@ ή από
              outreach@ ανάλογα με το ποιος είναι συνδεδεμένος. */}
          {canSendEmailFrom(activeSection, activeSeat) && (
            <div className="mt-8">
              {/* key: αλλάζοντας ενότητα αλλάζει γραμματοκιβώτιο — η οθόνη
                  ξαναστήνεται ώστε να μη μείνει ανοιχτό προσχέδιο άλλου γραφείου */}
              <OcCampaigns key={activeSection} desk={activeSection} />
            </div>
          )}

          {activeSection !== 'overview' && activeSection !== 'settings' && activeSection !== 'members' && activeSection !== 'finances' && activeSection !== 'admin' && activeSection !== 'comms' && activeSection !== 'reports' && activeSection !== 'corrections' && activeSection !== 'security' && (
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm p-12 text-center">
              <div
                className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-5"
                style={{ backgroundColor: `${current.hue}26` }}
              >
                <span className="text-2xl font-bold" style={{ color: current.hue }}>
                  {current.letter}
                </span>
              </div>
              <h2 className="text-2xl font-bold text-charcoal dark:text-gray-100 mb-2">
                {current.title}
              </h2>
              <p className="text-gray-500 dark:text-gray-400">Σύντομα διαθέσιμο</p>
            </div>
          )}
        </div>
      </main>

      {/* TEMPORARY: in-shell seat chooser (direct URL entry or seat switch) */}
      {seatError && (
        <div role="alert"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-2xl border border-red-300 dark:border-red-700 bg-white dark:bg-gray-800 px-4 py-3 shadow-lg text-sm text-red-700 dark:text-red-300">
          {seatError}
          <button type="button" onClick={() => setSeatError(null)}
            className="ml-3 underline">Κλείσιμο</button>
        </div>
      )}

      {/* ΓΙΑ ΤΟ IT: κάθε έδρα, με δύο ξεχωριστές πράξεις. Δεν είναι «ακόμη μία
          έδρα δική μου» — γι' αυτό ζει σε δικό του πάνελ, όχι στον κύκλο
          εναλλαγής των εδρών που όντως κατέχει. */}
      {canWear && showWearPanel && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          role="dialog" aria-modal="true" aria-label="Έδρες">
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-gray-800 p-6 sm:p-8 max-h-[85vh] overflow-auto">
            <h2 className="text-xl font-bold text-charcoal dark:text-gray-100">Δες το OC ως άλλη έδρα</h2>
            <p className="mt-1 mb-5 text-sm text-gray-600 dark:text-gray-400">
              <strong>Προεπισκόπηση</strong>: αλλάζει μόνο η οθόνη, καμία ενέργεια δεν εκτελείται.{' '}
              <strong>Ενεργώ ως</strong>: οι ενέργειες γίνονται και καταγράφονται στο όνομά σου.
            </p>
            <ul className="grid gap-2">
              {Object.keys(OC_SEAT_LABELS)
                .filter(s2 => !seats.includes(s2))
                .map(s2 => (
                  <li key={s2} className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 dark:border-gray-600 px-4 py-3">
                    <span className="font-semibold text-charcoal dark:text-gray-100">{OC_SEAT_LABELS[s2]}</span>
                    <span className="ml-auto flex gap-2">
                      <button type="button" onClick={() => wearSeat(s2, 'view')}
                        className="px-4 py-1.5 rounded-full text-sm font-bold bg-amber-400 text-amber-950 hover:brightness-105">
                        Προεπισκόπηση
                      </button>
                      <button type="button" onClick={() => wearSeat(s2, 'act')}
                        className="px-4 py-1.5 rounded-full text-sm font-bold border border-red-500 text-red-600 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-900/30">
                        Ενεργώ ως
                      </button>
                    </span>
                  </li>
                ))}
            </ul>
            <button type="button" onClick={() => setShowWearPanel(false)}
              className="mt-5 px-5 py-2 rounded-full border border-gray-300 dark:border-gray-600 font-semibold text-charcoal dark:text-gray-100">
              Κλείσιμο
            </button>
          </div>
        </div>
      )}

      {showSeatModal && (
        <OcSeatChoiceModal
          seats={seats}
          onChoose={(seat) => {
            applySeat(seat)
            setShowSeatModal(false)
          }}
          onDismiss={() => {
            // Dismissing without a prior seat defaults to the first held seat
            if (!activeSeat && seats.length > 0) applySeat(seats[0])
            setShowSeatModal(false)
          }}
        />
      )}
    </div>
  )
}
