'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * ΜΙΚΡΟ HERO — ΜΙΑ ΡΥΘΜΙΣΗ ΓΙΑ ΟΛΟ ΤΟ SITE.
 *
 * Το OC και το προφίλ έχουν ήδη «συμπαγή προβολή», αλλά εκεί το hero
 * ΕΞΑΦΑΝΙΖΕΤΑΙ και μένει η λωρίδα πλοήγησης. Στις υπόλοιπες σελίδες δεν
 * υπάρχει λωρίδα να το αντικαταστήσει: αν έσβηνε το hero, η σελίδα θα έχανε
 * τον τίτλο της. Γι' αυτό εδώ το hero ΜΙΚΡΑΙΝΕΙ — τίτλος, ύψος και τα
 * στοιχεία μέσα του — και δεν φεύγει.
 *
 * ΓΙΑΤΙ ΚΛΑΣΗ ΣΤΟ <html> ΚΑΙ ΟΧΙ PROP ΣΕ 22 ΣΕΛΙΔΕΣ. Το ίδιο hero είναι
 * αντιγραμμένο σε 22 αρχεία. Μια κλάση στη ρίζα, με τους κανόνες σε ΕΝΑ
 * σημείο (globals.css, ενότητα «ΜΙΚΡΟ HERO»), σημαίνει ότι η επόμενη
 * διόρθωση γίνεται μία φορά — όπως ακριβώς κάνει το σκούρο θέμα.
 *
 * Η τιμή ζει στο localStorage, όχι σε cookie: είναι προτίμηση εμφάνισης του
 * συγκεκριμένου browser, δεν την χρειάζεται ο server. Ίδια επιλογή με το
 * `cforc-hero-compact` του προφίλ.
 */

const KEY = 'cforc-hero-small'
/* Δύο κουμπιά (hero και μενού) δείχνουν την ΙΔΙΑ ρύθμιση. Χωρίς το συμβάν,
   το ένα θα έμενε να δείχνει «μεγάλο» ενώ ο χρήστης μόλις το μίκρυνε από το
   άλλο — και η σελίδα θα είχε δύο διακόπτες που διαφωνούν. */
const EVENT = 'cforc-hero-small-change'

function read(): boolean {
  try { return localStorage.getItem(KEY) === '1' } catch { return false }
}

function paint(v: boolean) {
  document.documentElement.classList.toggle('hero-sm', v)
}

export function useHeroSmall() {
  const [small, setSmall] = useState(false)

  useEffect(() => {
    const v = read()
    setSmall(v)
    paint(v)
    const onChange = (e: Event) => setSmall((e as CustomEvent<boolean>).detail)
    window.addEventListener(EVENT, onChange)
    return () => window.removeEventListener(EVENT, onChange)
  }, [])

  const toggle = useCallback((next?: boolean) => {
    /* Διαβάζει από την ΑΠΟΘΗΚΗ και όχι από το τοπικό state: αν ένα κουμπί
       μόλις μπήκε στη σελίδα, το δικό του state είναι ακόμη false. */
    const v = next === undefined ? !read() : next
    try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* ιδιωτικό παράθυρο */ }
    paint(v)
    window.dispatchEvent(new CustomEvent(EVENT, { detail: v }))
  }, [])

  return { small, toggle }
}

/**
 * ΥΠΑΡΧΕΙ ΚΕΦΑΛΙΔΑ ΣΕ ΑΥΤΗ ΤΗ ΣΕΛΙΔΑ;
 *
 * Στο στυλ Cool καμία σελίδα δεν έχει την κοραλλί κεφαλίδα — έχει δική της
 * σχεδίαση. Το ίδιο ισχύει στο OC, που έχει τη δική του «συμπαγή προβολή».
 * Ένα κουμπί στο μενού που δεν κάνει ΤΙΠΟΤΑ εκεί είναι χειρότερο από
 * κουμπί που λείπει: ο χρήστης το πατά και συμπεραίνει ότι χάλασε.
 *
 * Η μέτρηση γίνεται με μετρητή που δηλώνουν οι ίδιες οι κεφαλίδες, όχι με
 * σάρωση του DOM: το querySelector θα έπρεπε να ξανατρέξει σε κάθε αλλαγή
 * σελίδας και θα έπεφτε πάνω στον χρονισμό της ενυδάτωσης.
 */
let heroes = 0
const PRESENCE = 'cforc-hero-presence'
const announce = () => window.dispatchEvent(new CustomEvent(PRESENCE, { detail: heroes }))

function useHeroPresent(): boolean {
  const [present, setPresent] = useState(false)
  useEffect(() => {
    setPresent(heroes > 0)
    const on = (e: Event) => setPresent((e as CustomEvent<number>).detail > 0)
    window.addEventListener(PRESENCE, on)
    return () => window.removeEventListener(PRESENCE, on)
  }, [])
  return present
}

/**
 * ΣΕΛΙΔΕΣ ΜΕ ΔΙΚΗ ΤΟΥΣ ΣΥΜΠΑΓΗ ΠΡΟΒΟΛΗ — ΤΟ ΠΡΟΦΙΛ ΚΑΙ ΤΟ OC.
 *
 * Εκεί η κεφαλίδα ΦΕΥΓΕΙ και τη θέση της παίρνει η λωρίδα πλοήγησης· η
 * κατάσταση ζει στη σελίδα (το OC τη στέλνει και στον server) και δεν
 * μπορεί να αντιγραφεί εδώ. Αντί για δεύτερο, ανεξάρτητο διακόπτη που θα
 * έδειχνε άλλα από αυτά που βλέπει ο χρήστης, η σελίδα ΔΑΝΕΙΖΕΙ τον δικό
 * της στο μενού: ένα κουμπί, μία αλήθεια, παντού.
 */
type Controller = { small: boolean; toggle: (v?: boolean) => void }
let custom: Controller | null = null
const CONTROLLER = 'cforc-hero-controller'
const announceCtrl = () => window.dispatchEvent(new CustomEvent(CONTROLLER))

export function useHeroController(
  small: boolean, toggle: (v?: boolean) => void, enabled = true,
) {
  /* Η συνάρτηση σε ref: αν ο γονιός τη φτιάχνει inline, η ταυτότητά της
     αλλάζει σε κάθε render και η εγγραφή θα έτρεχε ατέρμονα. */
  const fn = useRef(toggle)
  fn.current = toggle
  useEffect(() => {
    /* `enabled=false` σημαίνει «εδώ ο διακόπτης δεν κάνει τίποτα» — π.χ. το
       OC σε στενή οθόνη, όπου η συμπαγής προβολή είναι υποχρεωτική. Τότε το
       κουμπί ΛΕΙΠΕΙ· ένα κουμπί που δεν αλλάζει τίποτα είναι χαλασμένο. */
    if (!enabled) return
    custom = { small, toggle: v => fn.current(v) }
    announceCtrl()
    return () => { custom = null; announceCtrl() }
  }, [small, enabled])
}

function useHeroCustom(): Controller | null {
  const [, bump] = useState(0)
  useEffect(() => {
    const on = () => bump(n => n + 1)
    window.addEventListener(CONTROLLER, on)
    on()
    return () => window.removeEventListener(CONTROLLER, on)
  }, [])
  return custom
}

const LABEL_IN = 'Μικρή κεφαλίδα'
const LABEL_OUT = 'Κανονική κεφαλίδα'

/** Βέλη ΠΡΟΣ το κέντρο = μάζεμα· προς τα έξω = άπλωμα. Ίδια γλώσσα με το OC. */
function Glyph({ small, className }: { small: boolean; className: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
      {small ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" />
      )}
    </svg>
  )
}

/**
 * Το κουμπί ΜΕΣΑ στην κεφαλίδα — ΑΡΙΣΤΕΡΑ του τίτλου, στο κάτω μέρος του
 * πρώτου γράμματος.
 *
 * Μένει στην ΙΔΙΑ θέση και στις δύο καταστάσεις και αλλάζει μόνο φορά: βέλη
 * προς τα μέσα = μάζεψε, προς τα έξω = άπλωσε. Ένα κουμπί που εξαφανιζόταν
 * στη μικρή κεφαλίδα θα ανάγκαζε τον αναγνώστη να ψάξει την επαναφορά σε
 * άλλο σημείο της οθόνης απ' αυτό που μόλις πάτησε.
 */
export function HeroSmallButton({ className = '' }: { className?: string }) {
  const { small, toggle } = useHeroSmall()
  /* Δηλώνει στο μενού ότι αυτή η σελίδα ΕΧΕΙ κεφαλίδα να μικρύνει */
  useEffect(() => { heroes += 1; announce(); return () => { heroes -= 1; announce() } }, [])
  const label = small ? LABEL_OUT : LABEL_IN
  return (
    <button
      type="button"
      onClick={() => toggle()}
      aria-label={label}
      aria-pressed={small}
      title={label}
      /* ΣΤΟΙΧΙΣΗ ΜΕ ΤΗ ΓΡΑΜΜΗ ΒΑΣΗΣ: ο γονιός είναι `items-baseline`, και ένα
         κουμπί χωρίς κείμενο παίρνει ως γραμμή βάσης το ΚΑΤΩ του άκρο — άρα
         κάθεται ακριβώς στη βάση του πρώτου γράμματος, και σε δίστιχο τίτλο
         στη βάση της ΠΡΩΤΗΣ γραμμής, όχι της τελευταίας. */
      className={`hero-small-btn w-8 h-8 flex items-center justify-center rounded-full glass-control flex-shrink-0 ${className}`}
    >
      <Glyph small={small} className="w-3.5 h-3.5" />
    </button>
  )
}

/** Το ίδιο, στο πάνω μενού — εκεί δουλεύει ΚΑΙ προς τις δύο κατευθύνσεις. */
export function HeroSmallNavButton({ buttonClassName = '' }: { buttonClassName?: string }) {
  const own = useHeroSmall()
  const present = useHeroPresent()
  const ctrl = useHeroCustom()
  /* Προτεραιότητα στη σελίδα: αν το προφίλ ή το OC δήλωσαν δικό τους
     διακόπτη, το μενού χειρίζεται ΕΚΕΙΝΟΝ και όχι την κλάση της ρίζας. */
  const active = ctrl || (present ? own : null)
  const small = active?.small ?? false
  const label = small ? LABEL_OUT : LABEL_IN
  if (!active) return null
  return (
    <button
      type="button"
      onClick={() => active.toggle()}
      aria-label={label}
      aria-pressed={small}
      title={label}
      className={buttonClassName}
    >
      <Glyph small={small} className="w-5 h-5" />
    </button>
  )
}
