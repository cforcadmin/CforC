'use client';

import { useEffect, useState } from 'react';

/* ══════════════════════════════════════════════════════════════════════
   ΠΙΝΑΚΑΣ ΔΟΚΙΜΩΝ — ΠΡΟΣΩΡΙΝΟΣ. ΝΑ ΑΦΑΙΡΕΘΕΙ ΠΡΙΝ ΤΗΝ ΠΑΡΑΓΩΓΗ.

   Για να φύγει χρειάζονται ΔΥΟ κινήσεις:
     1. σβήσε αυτό το αρχείο
     2. σβήσε τις δύο γραμμές του στο `react/IntroOverlay.tsx`
        (το import και το <IntroTestPanel />)

   Δεν υπάρχει σημαία ούτε ρύθμιση: μια σημαία θα ξεχνιόταν αναμμένη και
   ο πίνακας θα έβγαινε στην παραγωγή. Ένα αρχείο που λείπει δεν ξεχνιέται
   — το build σπάει.

   Ζει ΕΞΩ από το overlay, στη React, γιατί το overlay ξηλώνεται όταν
   τελειώνει η εισαγωγή και τα κουμπιά πρέπει να μένουν.
   ══════════════════════════════════════════════════════════════════════ */

const SCENES = [
  { key: 'map', n: '1', label: 'Χάρτης' },
  { key: 'scratchboard', n: '2', label: 'Scratchboard' },
  { key: 'shop', n: '3', label: 'Βιτρίνα' },
] as const;

export default function IntroTestPanel() {
  const [plays, setPlays] = useState<string>('…');
  const [off, setOff] = useState(false);

  const readState = () => {
    try {
      setPlays(localStorage.getItem('cforc-intro-plays') || '0');
      setOff(localStorage.getItem('cforc-intro-off') === '1');
    } catch { /* ιδιωτικό παράθυρο */ }
  };

  useEffect(() => {
    readState();
    const t = setInterval(readState, 800);
    return () => clearInterval(t);
  }, []);

  function reset() {
    try {
      localStorage.removeItem('cforc-intro-plays');
      localStorage.removeItem('cforc-intro-off');
    } catch { /* ιδιωτικό παράθυρο */ }
    location.reload();
  }

  async function play(scene: string) {
    const { mountIntro } = await import('../intro');
    /* force: αγνοεί μετρητή και reduced-motion. firstVisitOnly false:
       η δοκιμή ΔΕΝ πρέπει να «ξοδεύει» φορτώσεις από τη σειρά. */
    mountIntro({ scene: scene as never, force: true, firstVisitOnly: false, logoSrc: '/cforc_logo.svg' });
  }

  const btn =
    'min-h-8 px-3 rounded-full border border-charcoal/40 dark:border-white/40 ' +
    'bg-white/85 dark:bg-charcoal/85 text-charcoal dark:text-white ' +
    'text-xs font-bold hover:bg-coral hover:border-coral hover:text-white transition-colors';

  return (
    <div
      className="fixed top-3 right-3 flex items-center gap-1.5 rounded-full
                 bg-white/70 dark:bg-charcoal/70 backdrop-blur px-2 py-1.5
                 border border-charcoal/20 dark:border-white/20"
      style={{ zIndex: 2147483200 }}
      data-cforc-intro-test=""
    >
      <span className="text-[10px] font-bold uppercase tracking-wider text-charcoal dark:text-white pl-1">
        δοκιμή
      </span>
      {SCENES.map(s => (
        <button key={s.key} type="button" onClick={() => play(s.key)} className={btn} title={s.label}>
          {s.n}
        </button>
      ))}
      <button type="button" onClick={reset} className={btn} title="Μηδενισμός μετρητή και επαναφόρτωση">
        ↺ Reset
      </button>
      {/* Η κατάσταση ΦΑΙΝΕΤΑΙ: χωρίς αυτήν, το «γιατί δεν παίζει;» θέλει
          άνοιγμα της κονσόλας. */}
      <span className="text-[10px] text-charcoal dark:text-white pr-1 tabular-nums">
        {plays}/3{off ? ' · OFF' : ''}
      </span>
    </div>
  );
}
