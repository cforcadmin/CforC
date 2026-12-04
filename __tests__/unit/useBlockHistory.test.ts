/**
 * @jest-environment jsdom
 */

/**
 * ΤΙ ΕΙΝΑΙ ΒΗΜΑ ΚΑΙ ΤΙ ΟΧΙ.
 *
 * Η αναίρεση δεν σπάει επειδή η στοίβα είναι λάθος — σπάει επειδή γράφει
 * ΛΑΘΟΣ ΠΡΑΓΜΑΤΑ μέσα της. Ένα βήμα ανά χαρακτήρα και η αναίρεση ξετυλίγει
 * τη λέξη γράμμα-γράμμα· συγχώνευση των διαγραφών και μία αναίρεση
 * επαναφέρει δύο μπλοκ που ο χρήστης έσβησε ξεχωριστά.
 */

import { renderHook, act } from '@testing-library/react'
import { useBlockHistory, __testing } from '@/components/oc/useBlockHistory'

const { sameShape, inTextField } = __testing

type B = { type: string; html?: string }
const b = (type: string, html = ''): B => ({ type, html })

describe('sameShape — ο διαχωριστής βήματος από πληκτρολόγηση', () => {
  it('ίδια είδη στις ίδιες θέσεις = αλλαγή πεδίου', () => {
    expect(sameShape([b('text', 'α')], [b('text', 'αβ')])).toBe(true)
  })

  /** Η διαγραφή ΔΕΝ επιτρέπεται να συγχωνευθεί: έχασε κάτι δικό της */
  it('άλλο πλήθος = δομική αλλαγή', () => {
    expect(sameShape([b('text'), b('card')], [b('text')])).toBe(false)
  })

  it('άλλη σειρά ειδών = δομική αλλαγή', () => {
    expect(sameShape([b('text'), b('card')], [b('card'), b('text')])).toBe(false)
  })
})

describe('inTextField — σε ποιον ανήκει το Cmd+Z', () => {
  const make = (html: string): Element => {
    const host = document.createElement('div')
    host.innerHTML = html
    document.body.appendChild(host)
    return host.firstElementChild!
  }
  afterEach(() => { document.body.innerHTML = '' })

  /**
   * ΤΟ ΜΟΝΟ ΛΕΠΤΟ ΣΗΜΕΙΟ. Μέσα σε κείμενο, η αναίρεση ανήκει στον Tiptap:
   * αλλιώς το Cmd+Z θα εξαφάνιζε ολόκληρο το μπλοκ ενώ ο συντάκτης ήθελε να
   * σβήσει μια λέξη.
   */
  it('μέσα στον Tiptap — ΟΧΙ δική μας', () => {
    expect(inTextField(make('<div contenteditable="true"><p>κείμενο</p></div>'))).toBe(true)
  })

  it('και σε ΠΑΙΔΙ του Tiptap, όχι μόνο στη ρίζα του', () => {
    const root = make('<div contenteditable="true"><p><strong>λέξη</strong></p></div>')
    expect(inTextField(root.querySelector('strong'))).toBe(true)
  })

  it('σε input και textarea — ΟΧΙ δική μας', () => {
    expect(inTextField(make('<input />'))).toBe(true)
    expect(inTextField(make('<textarea></textarea>'))).toBe(true)
  })

  it('σε κουμπί ή στο κενό — ΔΙΚΗ μας', () => {
    expect(inTextField(make('<button>Προσθήκη</button>'))).toBe(false)
    expect(inTextField(null)).toBe(false)
  })
})

describe('useBlockHistory', () => {
  /** Δίνει έναν ελεγκτή που κρατά την κατάσταση, όπως ο αληθινός γονιός */
  const setup = (initial: B[] = []) => {
    const state = { value: initial }
    const { result, rerender } = renderHook(
      ({ v }: { v: B[] }) => useBlockHistory<B>(v, next => { state.value = next }),
      { initialProps: { v: initial } },
    )
    /* Ο γονιός ξαναποδίδει μετά από κάθε εφαρμογή — το κάνουμε κι εδώ */
    const run = (fn: () => void) => {
      act(() => { fn() })
      rerender({ v: state.value })
    }
    return { state, result, run }
  }

  it('χωρίς ιστορικό, τα κουμπιά είναι σβηστά', () => {
    const { result } = setup()
    expect(result.current.canUndo).toBe(false)
    expect(result.current.canRedo).toBe(false)
  })

  it('η αναίρεση επαναφέρει την προηγούμενη κατάσταση', () => {
    const { state, result, run } = setup([b('text')])
    run(() => result.current.set([b('text'), b('card')]))
    expect(state.value).toHaveLength(2)
    expect(result.current.canUndo).toBe(true)

    run(() => result.current.undo())
    expect(state.value).toHaveLength(1)
    expect(result.current.canRedo).toBe(true)
  })

  it('η επανάληψη ξαναφέρνει ό,τι αναιρέθηκε', () => {
    const { state, result, run } = setup([b('text')])
    run(() => result.current.set([b('text'), b('card')]))
    run(() => result.current.undo())
    run(() => result.current.redo())
    expect(state.value).toHaveLength(2)
  })

  /** Το «Καθαρισμός όλων» είναι ακριβώς το βήμα που θέλει αναίρεση */
  it('επαναφέρει και τα 3 μπλοκ μετά από καθαρισμό όλων', () => {
    const { state, result, run } = setup([b('text'), b('card'), b('button')])
    run(() => result.current.set([]))
    expect(state.value).toHaveLength(0)
    run(() => result.current.undo())
    expect(state.value).toHaveLength(3)
  })

  /**
   * ΔΥΟ ΔΙΑΓΡΑΦΕΣ ΣΤΗ ΣΕΙΡΑ ΕΙΝΑΙ ΔΥΟ ΒΗΜΑΤΑ — ακόμη κι αν έγιναν μέσα στο
   * παράθυρο συγχώνευσης. Η καθεμία έχασε άλλο μπλοκ.
   */
  it('δομικές αλλαγές ΔΕΝ συγχωνεύονται, όσο γρήγορα κι αν γίνουν', () => {
    const { state, result, run } = setup([b('text'), b('card'), b('button')])
    run(() => result.current.set([b('text'), b('card')]))
    run(() => result.current.set([b('text')]))
    run(() => result.current.undo())
    expect(state.value).toHaveLength(2)
  })

  /** Αλλιώς η αναίρεση θα ξετύλιγε τη λέξη γράμμα-γράμμα */
  it('η πληκτρολόγηση συγχωνεύεται σε ΕΝΑ βήμα', () => {
    const { state, result, run } = setup([b('text', '')])
    for (const t of ['κ', 'κε', 'κει', 'κειμ']) run(() => result.current.set([b('text', t)]))
    run(() => result.current.undo())
    expect(state.value[0]!.html).toBe('')
    expect(result.current.canUndo).toBe(false)
  })

  /** Νέα ενέργεια μετά από αναίρεση: το μέλλον που εγκαταλείφθηκε φεύγει */
  it('το γράψιμο μετά από αναίρεση σβήνει την επανάληψη', () => {
    const { result, run } = setup([b('text')])
    run(() => result.current.set([b('text'), b('card')]))
    run(() => result.current.undo())
    expect(result.current.canRedo).toBe(true)
    run(() => result.current.set([b('text'), b('button')]))
    expect(result.current.canRedo).toBe(false)
  })

  /**
   * Η ΣΥΝΔΡΟΜΗ ΕΙΝΑΙ Ο ΜΟΝΟΣ ΔΡΟΜΟΣ ΠΡΟΣ ΤΗΝ ΕΠΙΛΟΓΗ.
   *
   * Τα κουμπιά στέκονται στην προεπισκόπηση και η συντόμευση στο hook — η
   * πολλαπλή επιλογή ζει στον BlockEditor και κρατιέται σε ΔΕΙΚΤΕΣ θέσης.
   * Αν η ειδοποίηση σπάσει, τίποτα δεν ουρλιάζει: απλώς η επιλογή δείχνει
   * σιωπηλά άλλα μπλοκ από αυτά που βλέπει ο χρήστης.
   */
  it('ειδοποιεί τους συνδρομητές σε ΚΑΘΕ άλμα, αναίρεση και επανάληψη', () => {
    const { result, run } = setup([b('text')])
    let hits = 0
    act(() => { result.current.subscribe(() => { hits += 1 }) })

    run(() => result.current.set([b('text'), b('card')]))
    expect(hits).toBe(0) // το γράψιμο ΔΕΝ είναι άλμα: οι θέσεις δεν «γύρισαν»

    run(() => result.current.undo())
    expect(hits).toBe(1)
    run(() => result.current.redo())
    expect(hits).toBe(2)
  })

  it('η διαγραφή συνδρομής σταματά τις ειδοποιήσεις', () => {
    const { result, run } = setup([b('text')])
    let hits = 0
    let off = () => {}
    act(() => { off = result.current.subscribe(() => { hits += 1 }) })
    run(() => result.current.set([b('text'), b('card')]))
    run(() => result.current.undo())
    expect(hits).toBe(1)

    act(() => { off() })
    run(() => result.current.redo())
    expect(hits).toBe(1)
  })

  /**
   * ΑΝΑΙΡΕΣΗ ΠΟΥ ΣΕ ΓΥΡΝΑ ΜΕΣΑ ΣΤΟ ΠΡΟΗΓΟΥΜΕΝΟ ΓΡΑΜΜΑ ΕΙΝΑΙ ΑΠΩΛΕΙΑ, ΟΧΙ
   * ΔΙΑΣΩΣΗ. Όταν ο γονιός ανοίγει άλλο έγγραφο, μηδενίζει.
   */
  it('το reset κόβει κάθε δρόμο πίσω στο προηγούμενο έγγραφο', () => {
    const { result, run } = setup([b('text')])
    run(() => result.current.set([b('text'), b('card')]))
    run(() => result.current.reset())
    expect(result.current.canUndo).toBe(false)
    expect(result.current.canRedo).toBe(false)
  })
})
