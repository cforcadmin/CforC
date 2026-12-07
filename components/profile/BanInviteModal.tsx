'use client'

import { useState } from 'react'
import { useFocusTrap } from '@/hooks/useFocusTrap'

/**
 * Πρόσκληση προς τα μέλη του CforC να γραφτούν στο Bosch Alumni Network.
 *
 * Ανοίγει 5΄΄ αφότου φτάσει το μέλος στο προφίλ — ή 5΄΄ αφού κλείσει τις
 * «Οδηγίες Συμπλήρωσης Προφίλ», ώστε να μην πέσουν δύο παράθυρα μαζί.
 *
 * ΔΕΝ εμφανίζεται ποτέ σε όποιον έχει ήδη `BAN = Ναι` στο μητρώο: το
 * «Το έκανα!» γράφει αυτό ακριβώς το πεδίο, άρα το πάτημα σβήνει την
 * πρόσκληση σε ΚΑΘΕ συσκευή — όχι μόνο σε αυτόν τον browser.
 */

/** Η εικόνα του βήματος 3: το πεδίο Program με επιλεγμένο το Culture for Change. */
export const BAN_FORM_IMAGE = '/ban-signup-culture-for-change.jpg'

/** Κλειδί του «να μην ξαναεμφανιστεί» — ανά μέλος, ώστε δύο λογαριασμοί
 *  στον ίδιο browser να μην κληρονομούν ο ένας την απόφαση του άλλου. */
export const banDismissKey = (memberId: string | number) => `cforc-ban-invite-dismissed-${memberId}`

/**
 * Δείχνεται η πρόσκληση; Καθαρή συνάρτηση, ώστε η απόφαση να ελέγχεται
 * χωρίς να στηθεί ολόκληρη η σελίδα του προφίλ.
 *
 * `preview` = ο διακόπτης δοκιμής ?banInvite=1: παρακάμπτει ΜΟΝΟ τη σίγαση
 * (ήδη μέλος / πατημένο τικ), ποτέ το φράγμα της ενότητας — ένα pop-up πάνω
 * από τον έλεγχο τεκμηρίου παραμένει λάθος ακόμη και σε δοκιμή.
 */
export function shouldShowBanInvite(opts: {
  ban?: string | null
  dismissed: boolean
  /** Η ενότητα στο URL (?section= ή #hash). Κενό = η προεπιλεγμένη. */
  section?: string | null
  preview?: boolean
}): boolean {
  const { ban, dismissed, section, preview = false } = opts
  if (section && section !== 'profile') return false
  if (preview) return true
  if (ban === 'Ναι') return false
  if (dismissed) return false
  return true
}

interface BanInviteModalProps {
  isOpen: boolean
  /** Κλείσιμο. `dontShowAgain` = το τικ ήταν πατημένο. */
  onClose: (dontShowAgain: boolean) => void
  /** «Το έκανα!» — γράφει BAN = Ναι. Επιστρέφει μήνυμα σφάλματος ή null. */
  onDone: () => Promise<string | null>
}

export default function BanInviteModal({ isOpen, onClose, onDone }: BanInviteModalProps) {
  const modalRef = useFocusTrap<HTMLDivElement>(isOpen)
  const [dontShowAgain, setDontShowAgain] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const [saving, setSaving] = useState(false)
  /* Η εικόνα είναι στιγμιότυπο ΞΕΝΗΣ σελίδας: αν λείψει ή μετονομαστεί,
     το βήμα 3 μένει διαβάσιμο αντί να δείξει σπασμένο εικονίδιο. */
  const [imageBroken, setImageBroken] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleDone = async () => {
    setSaving(true)
    setError(null)
    const message = await onDone()
    setSaving(false)
    /* Η αποτυχία ΔΕΝ κλείνει το παράθυρο σιωπηλά: ένα κουμπί που δεν
       γράφει τίποτα και εξαφανίζεται είναι χειρότερο από ένα που μένει
       με το μήνυμα δίπλα του. */
    if (message) setError(message)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="ban-invite-title">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm"
        onClick={() => onClose(dontShowAgain)}
        aria-hidden="true"
      />

      {/* Modal */}
      <div ref={modalRef} className="relative menu-glass rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-white dark:bg-gray-800 p-6 border-b border-gray-200 dark:border-gray-700 rounded-t-3xl">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full bg-coral/10 dark:bg-coral-light/10 flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-coral dark:text-coral-light" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              </div>
              <div>
                <h2 id="ban-invite-title" className="text-xl font-bold text-charcoal dark:text-gray-100">
                  Γίνε μέλος του Bosch Alumni Network
                </h2>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  Μια δυνατότητα που έχεις ως μέλος του CforC
                </p>
              </div>
            </div>
            <button
              onClick={() => onClose(dontShowAgain)}
              className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors flex-shrink-0"
              aria-label="Κλείσιμο"
            >
              <svg className="w-6 h-6 text-gray-500 dark:text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6">
          <div className="bg-coral/5 dark:bg-coral-light/5 rounded-2xl p-4 border border-coral/20 dark:border-coral-light/20">
            <p className="text-charcoal dark:text-gray-100">
              Το ήξερες ότι ως μέλος του <strong>CforC</strong> μπορείς να γίνεις μέλος
              του <strong>Bosch Alumni Network</strong>;
            </p>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
              Δεν έχει σημασία αν υπήρξες υπότροφος του START ή όχι — μπορείς να κάνεις αίτηση!
            </p>
          </div>

          <div>
            <h3 className="font-semibold text-charcoal dark:text-gray-100 mb-3">Πώς; Ακολούθησε τα παρακάτω βήματα:</h3>
            <ol className="space-y-3">
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-coral/10 dark:bg-coral-light/10 text-coral dark:text-coral-light text-sm font-bold flex items-center justify-center flex-shrink-0">1</span>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  Πήγαινε στη σελίδα εγγραφής:{' '}
                  <a
                    href="https://www.boschalumni.net/signup"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-coral dark:text-coral-light underline font-medium break-all"
                  >
                    boschalumni.net/signup
                  </a>
                </p>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-coral/10 dark:bg-coral-light/10 text-coral dark:text-coral-light text-sm font-bold flex items-center justify-center flex-shrink-0">2</span>
                <p className="text-sm text-gray-600 dark:text-gray-300">Συμπλήρωσε όλα τα στοιχεία σου.</p>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-coral/10 dark:bg-coral-light/10 text-coral dark:text-coral-light text-sm font-bold flex items-center justify-center flex-shrink-0">3</span>
                <div className="min-w-0">
                  <p className="text-sm text-gray-600 dark:text-gray-300">
                    Στο πεδίο <strong>Program</strong> διάλεξε <strong>Culture for Change</strong>.
                  </p>
                  {/* Μικρογραφία — με το κλικ μεγαλώνει αρκετά ώστε να διαβάζεται.
                      Σκέτο <img>: είναι στιγμιότυπο ΞΕΝΗΣ φόρμας που θα αλλάξει
                      όταν την αλλάξουν εκείνοι, και το next/image θα απαιτούσε να
                      καρφωθούν εδώ οι διαστάσεις της. */}
                  {!imageBroken && (
                    <>
                      <button
                        type="button"
                        onClick={() => setZoomed(true)}
                        className="mt-2 block rounded-xl overflow-hidden border border-gray-200 dark:border-gray-600 cursor-zoom-in hover:border-coral dark:hover:border-coral-light transition-colors"
                        aria-label="Μεγέθυνση της εικόνας"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={BAN_FORM_IMAGE}
                          onError={() => setImageBroken(true)}
                          alt="Η φόρμα εγγραφής του Bosch Alumni Network, με το πεδίο Program συμπληρωμένο με την επιλογή Culture for Change"
                          className="w-full max-w-xs"
                        />
                      </button>
                      <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">Κάνε κλικ στην εικόνα για μεγέθυνση</p>
                    </>
                  )}
                </div>
              </li>
              <li className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-coral/10 dark:bg-coral-light/10 text-coral dark:text-coral-light text-sm font-bold flex items-center justify-center flex-shrink-0">4</span>
                <p className="text-sm text-gray-600 dark:text-gray-300">Υπέβαλε την αίτησή σου (<em>Submit request</em>).</p>
              </li>
            </ol>
          </div>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400" role="alert">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="sticky bottom-0 bg-white dark:bg-gray-800 p-6 border-t border-gray-200 dark:border-gray-700 rounded-b-3xl space-y-4">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={dontShowAgain}
              onChange={e => setDontShowAgain(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-coral focus:ring-coral flex-shrink-0"
            />
            <span className="text-sm text-gray-600 dark:text-gray-300">
              Να μην εμφανιστεί ξανά αυτή η ενημέρωση
            </span>
          </label>

          <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
            <button
              onClick={() => onClose(dontShowAgain)}
              className="px-6 py-3 rounded-full font-medium text-charcoal dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            >
              Κλείσιμο
            </button>
            <button
              onClick={handleDone}
              disabled={saving}
              className="bg-coral hover:bg-coral/90 dark:bg-coral-light dark:hover:bg-coral-light/90 disabled:opacity-60 text-white px-6 py-3 rounded-full font-medium transition-colors"
            >
              {saving ? 'Αποθήκευση…' : 'Το έκανα!'}
            </button>
          </div>
        </div>
      </div>

      {/* Μεγέθυνση της εικόνας */}
      {zoomed && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 cursor-zoom-out"
          onClick={() => setZoomed(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Μεγεθυμένη εικόνα της φόρμας"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BAN_FORM_IMAGE}
            alt="Η φόρμα εγγραφής του Bosch Alumni Network, με το πεδίο Program συμπληρωμένο με την επιλογή Culture for Change"
            className="max-w-full max-h-full rounded-xl shadow-2xl"
          />
          <button
            onClick={() => setZoomed(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/90 hover:bg-white transition-colors"
            aria-label="Κλείσιμο εικόνας"
          >
            <svg className="w-6 h-6 text-charcoal" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}
