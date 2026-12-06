'use client';

import { useEffect } from 'react';
import type { IntroScene } from '../intro';
// ΠΡΟΣΩΡΙΝΟ — ΑΦΑΙΡΕΣΗ ΜΑΖΙ ΜΕ ΤΟ <IntroTestPanel /> ΠΑΡΑΚΑΤΩ
import IntroTestPanel from './IntroTestPanel';

type Props = {
  /**
   * Προεπιλογή 'sequence': η σκηνή βγαίνει από τον μετρητή φορτώσεων —
   * 1η φορά ο χάρτης, 2η το scratchboard, 3η η βιτρίνα, 4η τίποτα.
   * Ρητό όνομα ('map' | 'scratchboard' | 'shop' | 'random') το παρακάμπτει.
   */
  scene?: IntroScene;
  firstVisitOnly?: boolean;
  logoSrc?: string;
  onDone?: () => void;
};

/**
 * CforC first-visit intro. Renders nothing itself: on mount it adds a full-screen overlay
 * (canvas + logo + skip button) to <body>, plays one scene, then fades away and removes itself.
 * The scene code is loaded with a dynamic import, so it never weighs on the page bundle once seen.
 */
export default function IntroOverlay({
  scene = 'sequence',
  firstVisitOnly = true,
  /* Το λογότυπο υπάρχει ΗΔΗ στο public/ και είναι το ΙΔΙΟ αρχείο με αυτό
     του πακέτου (ίδιες διαδρομές σχημάτων, ίδιο #231F20). Δεύτερο
     αντίγραφο θα ήταν δύο αρχεία να μένουν συγχρονισμένα χωρίς λόγο. */
  logoSrc = '/cforc_logo.svg',
  onDone,
}: Props) {
  useEffect(() => {
    let handle: { destroy: () => void } | null = null;
    let cancelled = false;
    import('../intro').then(({ mountIntro }) => {
      if (cancelled) return;
      handle = mountIntro({ scene, firstVisitOnly, logoSrc, onDone });
    });
    return () => {
      cancelled = true;
      handle?.destroy();
    };
    // Mount once per page load; props are read on the first render only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ΠΡΟΣΩΡΙΝΟ — ΑΦΑΙΡΕΣΗ ΜΑΖΙ ΜΕ ΤΟ import ΠΑΡΑΠΑΝΩ
  return <IntroTestPanel />;
}
