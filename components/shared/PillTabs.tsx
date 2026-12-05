'use client'

/**
 * Σειρά από καρτέλες-χάπια, μία ενεργή.
 *
 * Υπήρχε ήδη γραμμένη μέσα στο αρχείο τευχών του προφίλ· βγήκε εδώ όταν
 * χρειάστηκε και στο OC. Δεν αντιγράφεται το ύφος με το μάτι: οι κλάσεις
 * είναι ΟΙ ΙΔΙΕΣ, και το `role="tablist"` με το `aria-selected` είναι
 * ακριβώς ό,τι ξεχνιέται στο δεύτερο αντίγραφο.
 */

export interface PillTab {
  id: string
  label: string | number
  /** Πλήρες όνομα — tooltip και φωνή για τα ακρωνύμια */
  title?: string
  /** Ακρωνύμια και χρονιές δεν μεταφράζονται· το «Όλα» μεταφράζεται */
  notranslate?: boolean
}

import { TRACK, trackTabCls } from '@/components/shared/controlTokens'

/**
 * Το ΣΧΗΜΑ του χαπιού, χωρίς χρώμα.
 *
 * Βγήκε χωριστά όταν η κεφαλίδα του «Σχετικά με εμάς» χρειάστηκε τα ίδια
 * χάπια πάνω σε ΚΟΡΑΛΛΙ φόντο: εκεί το κοραλλί «επιλεγμένο» γίνεται αόρατο.
 * Μοιράζεται το σχήμα, αλλάζει μόνο ό,τι πρέπει.
 */
export const PILL_SHAPE =
  'inline-flex items-center min-h-9 px-3 rounded-full text-xs font-bold tracking-wide transition-colors'

export const pillCls = (selected: boolean) =>
  `${PILL_SHAPE} ${
    selected
      ? 'bg-coral text-white'
      : 'bg-gray-100 dark:bg-gray-700 text-charcoal dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600'
  }`

export default function PillTabs({
  items, active, onChange, label, className = '', itemCls, track = false,
}: {
  items: PillTab[]
  active: string
  onChange: (id: string) => void
  /** Τι διαλέγει αυτή η σειρά — το ακούει όποιος δεν τη βλέπει */
  label: string
  className?: string
  /**
   * Το ύφος το δίνει ο καλών. Το OC έχει ΔΙΚΟ του λεξιλόγιο χειριστηρίων
   * (`CONTROL` + `glass-control-on`) και το προφίλ τα γκρι χάπια: ένα
   * σταθερό ύφος εδώ θα ανάγκαζε τη μία από τις δύο οθόνες να ξαναγράψει
   * ολόκληρο το χειριστήριο για να αλλάξει χρώμα.
   */
  itemCls?: (selected: boolean) => string
  /**
   * Αυλάκα: η ομάδα μπαίνει σε δικό της γυάλινο πλαίσιο. Είναι ΔΙΑΤΑΞΗ και
   * όχι ύφος — γι' αυτό, σε αντίθεση με το `itemCls`, δίνεται από εδώ: το
   * πλαίσιο και η καρτέλα μέσα του πρέπει να ταιριάζουν, και χωριστή
   * επιλογή των δύο βγάζει γυαλί μέσα σε γυαλί. Χρειάζεται όταν ΔΥΟ ομάδες
   * μοιράζονται τη σειρά· για μία ομάδα μόνη της δεν προσφέρει τίποτα.
   */
  track?: boolean
}) {
  const cls = itemCls ?? (track ? trackTabCls : pillCls)
  return (
    <div
      className={track ? `${TRACK} ${className}` : `flex flex-wrap items-center gap-2 ${className}`}
      role="tablist"
      aria-label={label}
    >
      {items.map(t => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          {...(t.title ? { title: t.title, 'aria-label': t.title } : {})}
          onClick={() => onChange(t.id)}
          className={`${t.notranslate ? 'notranslate ' : ''}${cls(active === t.id)}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}
