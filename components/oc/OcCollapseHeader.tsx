'use client'

/**
 * Κεφαλίδα ενότητας που ανοιγοκλείνει.
 *
 * Ολόκληρη η κεφαλίδα είναι το κουμπί, όχι μόνο το βελάκι: ένας στόχος
 * 12 pixel δίπλα σε έναν τίτλο που μοιάζει πατήσιμος είναι ο πιο σίγουρος
 * τρόπος να φανεί η ενότητα χαλασμένη. Το `aria-expanded` λέει την
 * κατάσταση σε όποιον δεν βλέπει το βελάκι.
 */
export default function OcCollapseHeader({
  open, onToggle, title, count, level = 2, hint,
}: {
  open: boolean
  onToggle: () => void
  title: string
  /** Πόσα κρύβονται μέσα — φαίνεται ΚΑΙ κλειστό, αλλιώς δεν ξέρεις αν αξίζει */
  count?: number
  level?: 2 | 3
  hint?: string
}) {
  const Tag = level === 2 ? 'h2' : 'h3'
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full flex items-center gap-3 text-left group"
    >
      <Tag className={`font-bold text-charcoal dark:text-gray-100 ${
        level === 2 ? 'text-2xl' : 'text-xl'}`}>
        {title}
      </Tag>
      {typeof count === 'number' && (
        <span className="notranslate text-sm font-bold text-gray-400 dark:text-gray-500">
          ({count})
        </span>
      )}
      {hint && !open && (
        <span className="hidden sm:inline text-sm text-gray-400 dark:text-gray-500 truncate">
          {hint}
        </span>
      )}
      <span
        aria-hidden="true"
        className={`ml-auto shrink-0 text-coral dark:text-coral-light select-none transition-transform duration-200 ${
          open ? 'rotate-180' : ''}`}
      >
        ▼
      </span>
    </button>
  )
}
