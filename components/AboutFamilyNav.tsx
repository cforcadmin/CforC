'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { TRACK, trackTabClsSm } from '@/components/shared/controlTokens'

/**
 * ΟΤΑΝ Η ΚΕΦΑΛΙΔΑ ΜΙΚΡΑΙΝΕΙ, ΚΕΡΔΙΖΕΙ ΠΛΟΗΓΗΣΗ.
 *
 * Ο χώρος που ελευθερώνει ο τίτλος δίνεται στις τέσσερις σελίδες της ίδιας
 * οικογένειας — αυτές που κρύβονται σήμερα μέσα στο «ΣΧΕΤΙΚΑ ΜΕ ΕΜΑΣ» του
 * μενού. Ζει σε ΕΝΑ αρχείο και όχι σε τέσσερα αντίγραφα: τέσσερα αντίγραφα
 * αποκλίνουν στην πρώτη διόρθωση, και η πέμπτη σελίδα της οικογένειας θα
 * ξεχνιόταν.
 *
 * Η εμφάνιση κρίνεται από CSS (`hero-sm-only`) και όχι από state, ώστε να
 * μην υπάρχει δεύτερη πηγή αλήθειας για το αν η κεφαλίδα είναι μικρή.
 *
 * ΤΟ ΥΦΟΣ ΔΕΝ ΑΝΤΙΓΡΑΦΕΤΑΙ ΜΕ ΤΟ ΜΑΤΙ: είναι η ΑΥΛΑΚΑ των τευχών — `TRACK`
 * και `trackTabClsSm`, αυτούσια (η πυκνή καρτέλα, γιατί η αυλάκα δεν είναι
 * μόνη της στη σειρά: δίπλα της στέκουν ο τίτλος και το κουμπί). Μία ομάδα συνδέσμων μέσα σε ένα γυάλινο
 * πλαίσιο, με την τρέχουσα σελίδα σε κοραλί απόχρωση αντί για γεμάτο
 * χρώμα: πάνω σε κοραλλί κεφαλίδα το γεμάτο κοραλλί εξαφανίζεται.
 */
export const ABOUT_PAGES = [
  { href: '/about', label: 'Το δίκτυο' },
  { href: '/coordination-team', label: 'Ομάδα Συντονισμού' },
  { href: '/transparency', label: 'Διαφάνεια' },
  { href: '/contact', label: 'Επικοινωνία' },
]

export default function AboutFamilyNav() {
  const pathname = usePathname()
  return (
    <>
      <span className="hero-sm-only items-center" aria-hidden="true">
        <span className="text-lg font-bold text-charcoal dark:text-gray-200">:</span>
      </span>
      <nav className={`hero-sm-only ${TRACK}`} aria-label="Σελίδες για το δίκτυο">
        {ABOUT_PAGES.map(pg => (
          <Link
            key={pg.href}
            href={pg.href}
            aria-current={pathname === pg.href ? 'page' : undefined}
            className={trackTabClsSm(pathname === pg.href)}
          >
            {pg.label}
          </Link>
        ))}
      </nav>
    </>
  )
}
