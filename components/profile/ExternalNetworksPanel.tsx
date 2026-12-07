'use client'

import Link from 'next/link'

/**
 * ΕΞΩΤΕΡΙΚΟΙ ΣΥΝΕΡΓΑΤΕΣ — ΣΥΝΔΕΣΜΟΙ, ΟΧΙ ΠΡΟΤΑΣΕΙΣ.
 *
 * Η καρτέλα «CforC» κατατάσσει ανθρώπους με αιτιολογία, γιατί έχει την
 * ταξινομία των Πεδίων Πρακτικής. Τα εξωτερικά δίκτυα καταγράφουν
 * ΟΡΓΑΝΙΣΜΟΥΣ χωρίς κοινό λεξιλόγιο: δεν υπάρχει τίποτα να ταιριάξει, και
 * μια ψεύτικη κατάταξη θα ήταν χειρότερη από έναν τίμιο σύνδεσμο.
 *
 * ΚΑΝΕΝΑΣ ΑΡΙΘΜΟΣ ΜΕΛΩΝ εδώ, επίτηδες. Το lib/networksData.ts γράφει για το
 * Reset! «66+ μέλη» ενώ ο κατάλογός του δείχνει σήμερα 202 — κάθε νούμερο
 * που γράφεται μια φορά παλιώνει σιωπηλά και κανείς δεν το ξαναμετρά.
 */

interface ExternalLink {
  label: string
  url: string
}

export interface ExternalNetwork {
  key: string
  title: string
  /** Το ακρωνύμιο δεν μεταφράζεται από το Google Translate widget */
  acronym: string
  description: string
  links: ExternalLink[]
  /** Προειδοποίηση πριν κάνει το κλικ — π.χ. ότι χρειάζεται λογαριασμός */
  note?: string
}

export const EXTERNAL_NETWORKS: ExternalNetwork[] = [
  {
    key: 'reset',
    title: 'Reset!',
    acronym: 'Reset!',
    description:
      'Ευρωπαϊκό δίκτυο ανεξάρτητων πολιτιστικών και μιντιακών οργανισμών. Ο κατάλογος μελών είναι ανοιχτός και δείχνει οργανισμό, χώρα και ιστοσελίδα.',
    links: [{ label: 'Δες τα μέλη', url: 'https://reset-network.eu/meet-our-members/' }],
  },
  {
    key: 'encc',
    title: 'European Network of Cultural Centres',
    acronym: 'ENCC',
    description:
      'Κοινωνικά προσανατολισμένα πολιτιστικά κέντρα σε όλη την Ευρώπη. Ανοιχτός κατάλογος μελών ανά χώρα.',
    links: [{ label: 'Δες τα μέλη', url: 'https://encc.eu/members' }],
  },
  {
    key: 'echn',
    title: 'European Creative Hubs Network',
    acronym: 'ECHN',
    description:
      'Δημιουργικοί κόμβοι — coworking, fab labs, θερμοκοιτίδες, εργοστάσια τέχνης.',
    links: [{ label: 'Δες το δίκτυο', url: 'https://creativehubs.net/network.php' }],
  },
  {
    key: 'ban',
    title: 'Bosch Alumni Network',
    acronym: 'BAN',
    description:
      'Δίκτυο υποτρόφων του Ιδρύματος Robert Bosch, με χιλιάδες μέλη σε δεκάδες χώρες. Ως μέλος του CforC μπορείς να γραφτείς — ανεξάρτητα από το αν υπήρξες υπότροφος του START.',
    note: 'Ο κατάλογος μελών ανοίγει μόνο μετά από σύνδεση. Αν δεν είσαι ακόμη μέλος, κάνε πρώτα αίτηση.',
    links: [
      { label: 'Το δίκτυο', url: 'https://www.boschalumni.net' },
      { label: 'Κάνε αίτηση', url: 'https://www.boschalumni.net/signup' },
    ],
  },
]

export default function ExternalNetworksPanel() {
  return (
    <div>
      <p className="text-charcoal dark:text-white mb-8 max-w-3xl">
        Δίκτυα στα οποία συμμετέχει το CforC, με <strong>ανοιχτούς καταλόγους μελών</strong>.
        Εδώ δεν υπάρχουν προτάσεις: οι κατάλογοι καταγράφουν οργανισμούς, χωρίς τα Πεδία
        Πρακτικής πάνω στα οποία δουλεύει το ταίριασμα. Ο σύνδεσμος σε πάει κατευθείαν στον
        κατάλογο του καθενός.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {EXTERNAL_NETWORKS.map(n => (
          <div
            key={n.key}
            className="flex flex-col rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5"
          >
            <h3 className="font-bold text-charcoal dark:text-white">
              <span className="notranslate">{n.acronym}</span>
              {n.title !== n.acronym && (
                <span className="block text-sm font-normal text-gray-500 dark:text-gray-400 mt-0.5">
                  {n.title}
                </span>
              )}
            </h3>

            <p className="mt-3 text-sm text-charcoal dark:text-white flex-1">{n.description}</p>

            {n.note && (
              <p className="mt-3 text-xs text-gray-500 dark:text-gray-400 border-l-2 border-coral/40 pl-3">
                {n.note}
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {n.links.map(l => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 min-h-9 px-4 rounded-full text-xs font-bold bg-coral hover:bg-coral-dark text-white transition-colors"
                >
                  {l.label}
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                  </svg>
                  <span className="sr-only">(ανοίγει σε νέα καρτέλα)</span>
                </a>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Η ΛΙΣΤΑ ΔΕΝ ΕΙΝΑΙ ΚΛΕΙΣΤΗ. Τέσσερα δίκτυα είναι ό,τι ξέρουμε σήμερα·
          όποιος δουλεύει στο πεδίο ξέρει κι άλλα. Ο σύνδεσμος πάει στη φόρμα
          ΗΔΗ ανοιγμένη, με παραλήπτη και θέμα συμπληρωμένα (lib/contactTopics). */}
      <div className="mt-8 rounded-2xl border border-coral/30 dark:border-coral-light/30 bg-coral/5 dark:bg-coral-light/5 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <p className="text-sm text-charcoal dark:text-white flex-1">
          Γνωρίζεις και άλλα δίκτυα που πιστεύεις είναι χρήσιμα για συνεργασίες με τα μέλη;
        </p>
        <Link
          href="/contact?topic=network-suggestion"
          className="inline-flex items-center justify-center min-h-10 px-5 rounded-full text-sm font-bold bg-coral hover:bg-coral-dark text-white transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          Κάνε κλικ εδώ!
        </Link>
      </div>
    </div>
  )
}
