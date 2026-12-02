/**
 * ΑΠΟ ΕΓΚΕΚΡΙΜΕΝΗ ΠΡΟΤΑΣΗ ΣΕ ΟΜΑΔΑ ΕΡΓΑΣΙΑΣ.
 *
 * 2/12/2026. Η «Ομάδα Βιωσιμότητας» εγκρίθηκε στις 19:07 και δεν εμφανίστηκε
 * ποτέ: η έγκριση άλλαζε ΜΟΝΟ το Status της πρότασης. Δύο αιτίες στη σειρά,
 * και η καθεμία μόνη της έδινε την ίδια σιωπή — δεν υπήρχε βήμα δημιουργίας,
 * ΚΑΙ το διακριτικό δεν είχε δικαίωμα `create` στις ομάδες.
 *
 * ΓΙΑΤΙ ΕΔΩ: οι αποφάσεις για το ΤΙ γράφεται στην ομάδα (πώς συντίθεται η
 * περιγραφή, πώς βγαίνει η διεύθυνση, ποια είναι η σειρά) είναι κρίσεις που
 * θέλουν τεστ χωρίς δίκτυο. Η διαδρομή κρατά μόνο τις κλήσεις.
 */

import { slugify } from '@/lib/ocEventForm'

export interface ProposalForGroup {
  Title?: string | null
  Theme?: string | null
  Goal?: string | null
}

/**
 * Η περιγραφή της ομάδας = ΘΕΜΑ + ΣΤΟΧΟΣ, με κενή γραμμή ανάμεσα.
 *
 * Το MoreInfo ΔΕΝ μπαίνει: γράφτηκε για όσους θα έκριναν την πρόταση, όχι
 * για τη σελίδα που βλέπει το δίκτυο. Ούτε μπαίνουν ετικέτες («Θέμα:»,
 * «Στόχος:») — στην κάρτα της ομάδας διαβάζονται ως έντυπο, όχι ως κείμενο.
 */
export function composeDescription(p: ProposalForGroup): string {
  const parts = [p.Theme, p.Goal]
    .map(v => String(v || '').trim())
    .filter(Boolean)
  return parts.join('\n\n')
}

/**
 * Διεύθυνση που δεν συγκρούεται. Το Slug είναι `required` στο σχήμα, άρα
 * δεν αφήνεται στην αυτόματη συμπλήρωση του Strapi: μια υπόθεση που δεν
 * μπορεί να επαληθευτεί χωρίς να γραφτεί εγγραφή, είναι υπόθεση.
 */
export function uniqueSlug(name: string, taken: Iterable<string>): string {
  const base = slugify(name) || 'omada-ergasias'
  const used = new Set(Array.from(taken, s => String(s || '').toLowerCase()))
  if (!used.has(base)) return base
  for (let n = 2; n < 100; n++) {
    const candidate = `${base}-${n}`
    if (!used.has(candidate)) return candidate
  }
  return `${base}-${Date.now()}`
}

export interface GroupPayloadOpts {
  slug: string
  /** Το μέλος που πρότεινε την ομάδα — γίνεται συντονιστής της */
  coordinatorDocId?: string | null
  /** Μετά την τελευταία ομάδα, ώστε η νέα να μην προσπεράσει τις παλιές */
  sortOrder: number
  /** Ώρα δημοσίευσης — ΧΩΡΙΣ αυτό η ομάδα γεννιέται πρόχειρη και αόρατη */
  publishedAt: string
}

/**
 * ΤΟ publishedAt ΕΙΝΑΙ ΜΕΡΟΣ ΤΟΥ ΩΦΕΛΙΜΟΥ ΦΟΡΤΙΟΥ, ΟΧΙ ΛΕΠΤΟΜΕΡΕΙΑ.
 *
 * Η συλλογή έχει draftAndPublish, και το `getWorkingGroups()` ζητά μόνο
 * δημοσιευμένες. Ομάδα που δημιουργείται χωρίς αυτό υπάρχει στη βάση και
 * ΔΕΝ φαίνεται στη λίστα — δηλαδή αναπαράγει ακριβώς το σύμπτωμα που ήρθαμε
 * να διορθώσουμε. Το ίδιο μοτίβο χρησιμοποιεί το app/api/oc/content.
 */
export function groupPayloadFromProposal(
  p: ProposalForGroup,
  opts: GroupPayloadOpts
): Record<string, any> {
  const payload: Record<string, any> = {
    Name: String(p.Title || '').trim(),
    Description: composeDescription(p),
    Slug: opts.slug,
    SortOrder: opts.sortOrder,
    publishedAt: opts.publishedAt,
  }
  /* Η μορφή `connect` είναι αυτή που χρησιμοποιούν οι δοκιμασμένες
     διαδρομές πληρωμής (lib/paymentCompletion, expenses/claim) — όχι η
     σκέτη τιμή, που αλλού δουλεύει αλλά δεν είναι το μοτίβο του repo. */
  if (opts.coordinatorDocId) payload.Coordinator = { connect: [opts.coordinatorDocId] }
  return payload
}

/** Η επόμενη θέση στη σειρά: μετά τη μεγαλύτερη που υπάρχει, ποτέ 0. */
export function nextSortOrder(existing: Array<{ SortOrder?: number | null }>): number {
  const max = existing.reduce((m, g) => {
    const n = Number(g?.SortOrder)
    return Number.isFinite(n) && n > m ? n : m
  }, 0)
  return max + 1
}

/** Τι λείπει για να γίνει η ομάδα — κενό = τίποτα. */
export function blockingReason(
  p: { Status?: string | null; Title?: string | null; Theme?: string | null; Goal?: string | null },
  alreadyCreated: boolean
): string | null {
  if (alreadyCreated) return 'Η ομάδα έχει ήδη δημιουργηθεί από αυτή την πρόταση'
  if (p.Status !== 'approved') return 'Ομάδα δημιουργείται μόνο από ΕΓΚΕΚΡΙΜΕΝΗ πρόταση'
  if (!String(p.Title || '').trim()) return 'Η πρόταση δεν έχει τίτλο'
  if (!composeDescription(p)) return 'Η πρόταση δεν έχει ούτε θέμα ούτε στόχο — η περιγραφή θα ήταν κενή'
  return null
}
