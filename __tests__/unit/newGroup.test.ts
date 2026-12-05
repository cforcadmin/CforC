import { isNewGroup, sortGroupsNewFirst, NEW_GROUP_DAYS } from '@/lib/newGroup'

/**
 * ΤΙ ΠΡΟΣΤΑΤΕΥΕΙ ΑΥΤΟ ΤΟ ΤΕΣΤ.
 *
 * Η σήμανση «Νέα ομάδα!» σβήνει ΜΟΝΗ της στις 30 μέρες. Αν σπάσει το όριο,
 * δεν θα το δει κανείς: μια ομάδα θα κάθεται πρώτη και φωτισμένη για μήνες,
 * ή — το αντίθετο και χειρότερο — η καινούργια ομάδα δεν θα σημανθεί ΚΑΘΟΛΟΥ
 * και η ανακοίνωσή της θα περάσει απαρατήρητη. Κανένα από τα δύο δεν ρίχνει
 * σφάλμα πουθενά.
 */

const NOW = new Date('2026-12-05T12:00:00.000Z')
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86400000).toISOString()

describe('isNewGroup', () => {
  it('ομάδα τριών ημερών είναι νέα', () => {
    expect(isNewGroup(daysAgo(3), NOW)).toBe(true)
  })

  it('στις 29 μέρες ακόμη νέα, στις 31 όχι', () => {
    expect(isNewGroup(daysAgo(29), NOW)).toBe(true)
    expect(isNewGroup(daysAgo(31), NOW)).toBe(false)
  })

  /** Το όριο είναι ΚΛΕΙΣΤΟ στις 30: την 30ή μέρα η σήμανση έχει φύγει */
  it('ακριβώς στις 30 μέρες η σήμανση έχει ήδη σβήσει', () => {
    expect(isNewGroup(daysAgo(NEW_GROUP_DAYS), NOW)).toBe(false)
  })

  /** Χαλασμένη τιμή δεν δικαιούται να κάθεται πρώτη στη λίστα */
  it('ημερομηνία στο ΜΕΛΛΟΝ δεν είναι «πολύ νέα»', () => {
    expect(isNewGroup(daysAgo(-5), NOW)).toBe(false)
  })

  it('κενό, null ή σκουπίδια δίνουν false αντί να σκάσουν', () => {
    expect(isNewGroup(undefined, NOW)).toBe(false)
    expect(isNewGroup(null, NOW)).toBe(false)
    expect(isNewGroup('', NOW)).toBe(false)
    expect(isNewGroup('όχι ημερομηνία', NOW)).toBe(false)
  })
})

describe('sortGroupsNewFirst', () => {
  const g = (Name: string, createdAt?: string) => ({ Name, createdAt })
  const names = (xs: { Name: string }[]) => xs.map(x => x.Name)

  it('χωρίς καμία νέα ομάδα, σκέτο αλφαβητικό', () => {
    const out = sortGroupsNewFirst(
      [g('Ομάδα Δικτύων', daysAgo(400)), g('Art Synergies', daysAgo(400)), g('Ομάδα Βιωσιμότητας', daysAgo(400))],
      NOW)
    expect(names(out)).toEqual(['Ομάδα Βιωσιμότητας', 'Ομάδα Δικτύων', 'Art Synergies'])
  })

  /**
   * ΤΑ ΔΥΟ ΑΛΦΑΒΗΤΑ ΔΕΝ ΜΠΛΕΚΟΝΤΑΙ — ΚΑΙ ΚΑΝΕΝΑ ΤΑΞΙΝΟΜΗΤΙΚΟ ΔΕΝ ΤΑ ΜΠΛΕΚΕΙ.
   *
   * Τρεις από τις έξι ομάδες έχουν λατινικό όνομα. Με 'el' τα ελληνικά πάνε
   * πρώτα και τα λατινικά στο τέλος· με 'en' ακριβώς το ανάποδο. Δεν υπάρχει
   * σειρά που να τα εναλλάσσει, γιατί το «Α» και το «A» δεν είναι το ίδιο
   * γράμμα. Για ελληνικό δίκτυο, τα ελληνικά πρώτα — μετρημένο, όχι υποθετικό.
   */
  it('ελληνικά ονόματα πρώτα, λατινικά μετά', () => {
    const out = sortGroupsNewFirst(
      [g('Digital Transformation & AI', daysAgo(400)), g('Ωμέγα', daysAgo(400)), g('Art Synergies', daysAgo(400))],
      NOW)
    expect(names(out)).toEqual(['Ωμέγα', 'Art Synergies', 'Digital Transformation & AI'])
  })

  /** Η καρδιά του αιτήματος: πρώτη για έναν μήνα, όπου κι αν την πάει το άλφα */
  it('η νέα ομάδα πάει πρώτη, ακόμη κι αν αλφαβητικά είναι τελευταία', () => {
    const out = sortGroupsNewFirst(
      [g('Art Synergies', daysAgo(400)), g('Ωμέγα', daysAgo(2)), g('Ομάδα Δικτύων', daysAgo(400))],
      NOW)
    expect(names(out)).toEqual(['Ωμέγα', 'Ομάδα Δικτύων', 'Art Synergies'])
  })

  it('δύο νέες ομάδες μεταξύ τους: πάλι αλφαβητικά', () => {
    const out = sortGroupsNewFirst(
      [g('Ζήτα', daysAgo(1)), g('Άλφα', daysAgo(20)), g('Βήτα', daysAgo(400))],
      NOW)
    expect(names(out)).toEqual(['Άλφα', 'Ζήτα', 'Βήτα'])
  })

  /** Με την προεπιλεγμένη σύγκριση το «Ά» δεν κάθεται δίπλα στο «Α» */
  it('ο τόνος δεν στέλνει τη λέξη στο τέλος', () => {
    const out = sortGroupsNewFirst([g('Βήτα', daysAgo(400)), g('Άλφα', daysAgo(400))], NOW)
    expect(names(out)).toEqual(['Άλφα', 'Βήτα'])
  })

  it('δεν πειράζει τον πίνακα που του δόθηκε', () => {
    const input = [g('Βήτα', daysAgo(400)), g('Άλφα', daysAgo(1))]
    sortGroupsNewFirst(input, NOW)
    expect(names(input)).toEqual(['Βήτα', 'Άλφα'])
  })

  /** Μετά τις 30 μέρες η ομάδα γλιστρά μόνη της στη θέση της */
  it('η ίδια ομάδα αλλάζει θέση μόνο επειδή πέρασε ο χρόνος', () => {
    const groups = [g('Άλφα', daysAgo(400)), g('Ωμέγα', daysAgo(29))]
    expect(names(sortGroupsNewFirst(groups, NOW))).toEqual(['Ωμέγα', 'Άλφα'])
    const later = new Date(NOW.getTime() + 2 * 86400000)
    expect(names(sortGroupsNewFirst(groups, later))).toEqual(['Άλφα', 'Ωμέγα'])
  })
})
