'use client'

import { useState } from 'react'

/**
 * ΑΠΟΔΕΙΚΤΙΚΟ ΚΑΤΑΘΕΣΗΣ — μία φόρμα, παραμετρική.
 *
 * Υπάρχουν ΗΔΗ δύο σχεδόν ίδιες οθόνες γι' αυτό (payment-claim της εγγραφής,
 * renewal-claim της ανανέωσης) και έχουν αποκλίνει: άλλα ονόματα
 * καταστάσεων, άλλος χειρισμός σφάλματος — η μία δείχνει το μήνυμα του
 * server, η άλλη το καταπίνει. Τρίτο αντίγραφο θα ήταν η τρίτη απόκλιση.
 *
 * ΟΙ ΔΥΟ ΠΑΛΙΕΣ ΔΕΝ ΜΕΤΑΦΕΡΘΗΚΑΝ ΕΔΩ: είναι ζωντανές διαδρομές πληρωμών και
 * δεν υπήρξε οπτική επαλήθευση. Η μεταφορά τους είναι ξεχωριστή δουλειά, με
 * μάτια πάνω στο αποτέλεσμα.
 *
 * ΤΟ ΑΠΟΔΕΙΚΤΙΚΟ ΕΙΝΑΙ ΥΠΟΧΡΕΩΤΙΚΟ: το σκέτο κουμπί «πλήρωσα» δεν απέδειξε
 * ποτέ τίποτα — πατήθηκε καλόπιστα ενώ η τράπεζα είχε γυρίσει τα χρήματα.
 */

const MAX_BYTES = 10 * 1024 * 1024
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

export default function ProofOfPaymentForm({
  token, endpoint, heading, intro, reason, submitLabel,
}: {
  token: string
  endpoint: string
  heading: string
  intro: string
  reason?: string
  submitLabel: string
}) {
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle')
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  function pick(f: File | null) {
    setFileError(null)
    if (!f) { setFile(null); return }
    if (!ALLOWED.includes(f.type)) {
      setFile(null)
      setFileError('Επιτρέπονται PDF ή εικόνες (JPG, PNG, WebP)')
      return
    }
    if (f.size > MAX_BYTES) {
      setFile(null)
      setFileError('Το αρχείο ξεπερνά τα 10MB')
      return
    }
    setFile(f)
  }

  async function submit() {
    if (!file) { setFileError('Πρόσθεσε πρώτα το αποδεικτικό'); return }
    setState('sending'); setServerError(null)
    try {
      const fd = new FormData()
      fd.append('token', token)
      fd.append('receipt', file)
      const res = await fetch(endpoint, { method: 'POST', body: fd })
      const json = await res.json().catch(() => null)
      if (res.ok && json?.ok) { setState('done'); return }
      // Το μήνυμα του server ΔΕΝ καταπίνεται: λέει τι φταίει στ' αλήθεια
      setServerError(json?.message || 'Κάτι πήγε στραβά. Δοκίμασε ξανά.')
      setState('error')
    } catch {
      setServerError('Δεν υπήρξε σύνδεση. Δοκίμασε ξανά.')
      setState('error')
    }
  }

  if (state === 'done') {
    return (
      <>
        <h1 className="text-2xl font-bold text-charcoal dark:text-coral mb-4">Το λάβαμε — ευχαριστούμε</h1>
        <p className="text-gray-600 dark:text-gray-300">
          Το αποδεικτικό καταχωρήθηκε. Η ομάδα οικονομικών θα το επιβεβαιώσει και
          το θέμα θα κλείσει. Δεν χρειάζεται να κάνεις κάτι άλλο.
        </p>
      </>
    )
  }

  return (
    <>
      <h1 className="text-2xl font-bold text-charcoal dark:text-coral mb-4 notranslate">{heading}</h1>
      <p className="text-gray-600 dark:text-gray-300 mb-4">{intro}</p>
      {reason && (
        <div className="text-left rounded-xl bg-white/70 dark:bg-gray-800/70 border border-gray-200 dark:border-gray-700 px-4 py-3 mb-6">
          <p className="text-xs font-bold text-charcoal dark:text-gray-100 mb-1">Ο λόγος</p>
          <p className="text-sm text-gray-600 dark:text-gray-300">{reason}</p>
        </div>
      )}

      <label className="block text-left mb-2 text-sm font-bold text-charcoal dark:text-gray-100">
        Αποδεικτικό κατάθεσης <span className="text-coral">*</span>
        <input
          type="file"
          accept=".pdf,image/jpeg,image/png,image/webp"
          onChange={e => pick(e.target.files?.[0] || null)}
          className="mt-2 block w-full text-sm text-gray-600 dark:text-gray-300 file:mr-3 file:rounded-full file:border-0 file:bg-coral file:px-4 file:py-2 file:text-sm file:font-bold file:text-white"
        />
      </label>
      <p className="text-left text-xs text-gray-500 dark:text-gray-400 mb-4">
        Το παραστατικό της τράπεζας (PDF ή εικόνα), όχι στιγμιότυπο οθόνης με «η πληρωμή στάλθηκε»
        — εκείνο δείχνει μια οθόνη, όχι ολοκληρωμένη μεταφορά.
      </p>
      {fileError && <p className="text-left text-sm text-red-600 dark:text-red-400 mb-3">{fileError}</p>}
      {serverError && <p className="text-left text-sm text-red-600 dark:text-red-400 mb-3">{serverError}</p>}

      <button
        type="button"
        onClick={submit}
        disabled={state === 'sending'}
        className="w-full bg-coral text-white font-bold rounded-full px-6 py-3 hover:bg-coral/90 transition-colors disabled:opacity-50"
      >
        {state === 'sending' ? 'Στέλνεται…' : submitLabel}
      </button>
    </>
  )
}
