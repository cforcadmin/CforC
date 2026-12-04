'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Το μόνο που χρειάζεται να ξέρει το ιστορικό για ένα μπλοκ: τι είδος είναι.
 *
 * Γενικό επίτηδες. Ο ΙΔΙΟΣ BlockEditor τρέχει σε δύο οθόνες με δύο τύπους —
 * την αυστηρή ένωση του `campaignBlocks` και τον χαλαρό `EditorBlock` του
 * συνθέτη. Ένα `as any` στο σημείο κλήσης θα έκρυβε ΚΑΘΕ μελλοντικό λάθος
 * τύπου σε εκείνη τη γραμμή, όχι μόνο αυτό που ενοχλεί σήμερα.
 */
type Shaped = { type?: string }

/**
 * ΑΝΑΙΡΕΣΗ ΓΙΑ ΤΗ ΔΟΜΗ ΤΟΥ ΓΡΑΜΜΑΤΟΣ — ΟΧΙ ΓΙΑ ΤΟ ΚΕΙΜΕΝΟ.
 *
 * Το κείμενο έχει ΗΔΗ αναίρεση: ο CampaignRichText είναι Tiptap με
 * StarterKit, που περιλαμβάνει το History. Μέσα σε πεδίο κειμένου το Cmd+Z
 * δούλευε από την πρώτη μέρα. Αυτό που έλειπε είναι η δομή: έσβησες μπλοκ,
 * το μετακίνησες, πάτησες «Να αφαιρεθούν και τα 14».
 *
 * ΓΙ' ΑΥΤΟ Η ΣΥΝΤΟΜΕΥΣΗ ΔΕΝ ΤΟ ΑΡΠΑΖΕΙ ΟΤΑΝ ΓΡΑΦΕΙΣ. Αν η εστίαση είναι σε
 * πεδίο κειμένου, το Cmd+Z ανήκει στον Tiptap — αλλιώς θα εξαφάνιζε
 * ολόκληρο το μπλοκ ενώ ο συντάκτης ήθελε να σβήσει μια λέξη. Είναι το μόνο
 * λεπτό σημείο εδώ μέσα.
 *
 * ΔΕΝ ΚΑΤΕΧΕΙ ΤΗΝ ΚΑΤΑΣΤΑΣΗ, ΤΗΝ ΤΥΛΙΓΕΙ. Οι δύο οθόνες που δανείζονται τον
 * BlockEditor κρατούν τα μπλοκ αλλιώς: ο συνθέτης email σε δικό του
 * useState, το περιεχόμενο του site μέσα στο `draft`. Ένα hook που
 * «κατείχε» την κατάσταση θα χρειαζόταν αναδιάρθρωση της μίας από τις δύο —
 * δηλαδή ρίσκο σε κώδικα που δουλεύει, για μια προσθήκη.
 */

/** Πάνω από αυτό, η μνήμη δεν αξίζει: κανείς δεν αναιρεί 60 βήματα πίσω */
const LIMIT = 60

/**
 * Πληκτρολόγηση δεν είναι βήμα.
 *
 * Ένα `onChange` ανά χαρακτήρα θα γέμιζε τη στοίβα και η αναίρεση θα
 * ξετύλιγε τη λέξη γράμμα-γράμμα. Αλλαγές ΜΕΣΑ στα ίδια μπλοκ, μέσα σε
 * αυτό το παράθυρο, συγχωνεύονται σε ένα βήμα.
 */
const COALESCE_MS = 600

/**
 * Ίδιος σκελετός = αλλαγή πεδίου· αλλιώς δομική αλλαγή.
 *
 * Η σύγκριση κρατά τη διαγραφή ΕΞΩ από τη συγχώνευση: δύο διαγραφές μέσα σε
 * 600ms είναι δύο βήματα, γιατί η καθεμία έχασε κάτι διαφορετικό.
 */
const sameShape = <T extends Shaped>(a: T[], b: T[]): boolean =>
  a.length === b.length && a.every((x, i) => x?.type === b[i]?.type)

/** Το Cmd+Z ανήκει στο πεδίο που γράφει ο χρήστης, όχι σε εμάς */
function inTextField(el: Element | null): boolean {
  if (!el) return false
  return !!el.closest('input, textarea, select, [contenteditable="true"]')
}

export interface BlockHistory<T extends Shaped = Shaped> {
  /** Αντικαθιστά το setBlocks: γράφει βήμα και εφαρμόζει */
  set: (next: T[]) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  /**
   * Νέο έγγραφο — καθαρίζει το ιστορικό ΧΩΡΙΣ να γράψει βήμα.
   *
   * Το φόρτωμα άλλου προσχεδίου δεν είναι «αλλαγή»: αναίρεση που σε γυρνά
   * μέσα στο ΠΡΟΗΓΟΥΜΕΝΟ γράμμα θα ήταν απώλεια, όχι διάσωση.
   */
  reset: () => void
  /**
   * «Μόλις πήδηξα.» Επιστρέφει τη συνάρτηση διαγραφής της συνδρομής.
   *
   * ΓΙΑΤΙ ΧΡΕΙΑΖΕΤΑΙ: η πολλαπλή επιλογή κρατιέται σε ΔΕΙΚΤΕΣ θέσης και μετά
   * το άλμα δείχνει άλλα μπλοκ — αλλά ζει μέσα στον BlockEditor, ενώ τα
   * κουμπιά στέκονται στην προεπισκόπηση. Χωρίς συνδρομή, η αναίρεση από το
   * ένα σημείο θα καθάριζε την επιλογή και από το άλλο ΟΧΙ: δύο δρόμοι για
   * την ίδια ενέργεια με διαφορετικό αποτέλεσμα. Όποιος κρατά κατάσταση
   * δεμένη με θέσεις γράφεται εδώ, όπου κι αν βρίσκεται στην οθόνη.
   */
  subscribe: (onJump: () => void) => () => void
}

export function useBlockHistory<T extends Shaped>(
  value: T[], apply: (next: T[]) => void,
): BlockHistory<T> {
  const past = useRef<T[][]>([])
  const future = useRef<T[][]>([])
  const lastPush = useRef(0)
  /**
   * Η τιμή σε ref, όχι μόνο στο closure.
   *
   * Δύο κλήσεις πριν προλάβει να ξαναποδοθεί η οθόνη θα κατέγραφαν ΔΥΟ
   * φορές την ίδια παλιά τιμή — και η αναίρεση θα «κολλούσε» ένα βήμα πίσω.
   */
  const current = useRef<T[]>(value)
  useEffect(() => { current.current = value }, [value])

  const jumped = useRef<Array<() => void>>([])
  const subscribe = useCallback((onJump: () => void) => {
    jumped.current.push(onJump)
    return () => { jumped.current = jumped.current.filter(f => f !== onJump) }
  }, [])
  const fire = useCallback(() => { for (const f of jumped.current) f() }, [])

  /** Μόνο για να ξαναποδοθούν τα κουμπιά — οι στοίβες ζουν σε refs */
  const [, bump] = useState(0)
  const refresh = useCallback(() => bump(n => n + 1), [])

  const set = useCallback((next: T[]) => {
    const prev = current.current
    const now = Date.now()
    const merge = past.current.length > 0
      && now - lastPush.current < COALESCE_MS
      && sameShape(prev, next)
      && sameShape(past.current[past.current.length - 1]!, prev)

    if (!merge) {
      past.current.push(prev)
      if (past.current.length > LIMIT) past.current.shift()
    }
    lastPush.current = now
    future.current = []
    current.current = next
    apply(next)
    refresh()
  }, [apply, refresh])

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (prev === undefined) return
    future.current.push(current.current)
    current.current = prev
    /* Το επόμενο γράψιμο ΔΕΝ συγχωνεύεται με ό,τι υπήρχε πριν την αναίρεση */
    lastPush.current = 0
    apply(prev)
    fire()
    refresh()
  }, [apply, fire, refresh])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (next === undefined) return
    past.current.push(current.current)
    current.current = next
    lastPush.current = 0
    apply(next)
    fire()
    refresh()
  }, [apply, fire, refresh])

  const reset = useCallback(() => {
    past.current = []
    future.current = []
    lastPush.current = 0
    refresh()
  }, [refresh])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const k = e.key.toLowerCase()
      const isUndo = k === 'z' && !e.shiftKey
      const isRedo = (k === 'z' && e.shiftKey) || k === 'y'
      if (!isUndo && !isRedo) return
      /* Γράφει μέσα σε πεδίο: η αναίρεση ανήκει στον Tiptap, όχι σε εμάς */
      if (inTextField(document.activeElement)) return
      e.preventDefault()
      if (isRedo) redo(); else undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  return {
    set, undo, redo, reset, subscribe,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  }
}

/** Εκτεθειμένα για τα τεστ: η λογική που αποφασίζει ΤΙ είναι βήμα */
export const __testing = { sameShape, inTextField, COALESCE_MS, LIMIT }
