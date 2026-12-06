/* CforC first-visit intro: a full-screen canvas overlay that plays one scene, then fades away to
   reveal the page. Framework-free; React/Next.js wrapper in react/IntroOverlay.tsx.

   mountIntro(options) → handle | null
     scene          'scratchboard' | 'map' | 'shop' | 'random'   (default 'map')
     firstVisitOnly true: play once per browser (localStorage)    (default true)
     storageKey     localStorage key                              (default 'cforc-intro-seen')
     logoSrc        URL of the CforC logo (dark ink on light)     (default '/cforc-intro/cforc-logo.svg')
     tagline        text under the logo
     force          true: ignore first-visit and motion checks (for demos)
     onDone         called once the overlay has gone
   handle: { skip(), destroy() }

   Skipped entirely, and never shown, when the visitor prefers reduced motion or has the site's
   CTRL+U "pause animations" switch on (html.accessibility-pause-animations). */

import { S, lang, setLang, initLang } from './i18n.js';

var SCENES = {
  scratchboard: function () { return import('./scenes/scratchboard.js'); },
  map: function () { return import('./scenes/map.js'); },
  shop: function () { return import('./scenes/shop.js'); }
};

/* ΤΡΕΙΣ ΦΟΡΤΩΣΕΙΣ, ΤΡΕΙΣ ΣΚΗΝΕΣ, ΜΕΤΑ ΤΙΠΟΤΑ.
   Το παλιό μοντέλο ήταν διακόπτης: «το είδα» ή «δεν το είδα». Τώρα είναι
   ΜΕΤΡΗΤΗΣ, γιατί η σειρά έχει νόημα — κάθε επίσκεψη δείχνει άλλη σκηνή
   και στην τέταρτη η εισαγωγή σωπαίνει. Η παράλειψη ΜΕΤΡΑΕΙ κι αυτή:
   «παράλειψη» σημαίνει «όχι αυτή τη φορά», όχι «πάμε πίσω στην αρχή». */
var SEQUENCE = ['map', 'scratchboard', 'shop'];
var PLAYS_KEY = 'cforc-intro-plays';   /* πόσες φορές έχει παίξει: 0..3 */
var OFF_KEY = 'cforc-intro-off';       /* «Παράλειψη πάντα»: '1' = ποτέ ξανά */

var HOLD = 0.5;      /* δευτερόλεπτα που παγώνει το τελευταίο καρέ πριν φύγει */
var FADE_OUT = 0.3;  /* δευτερόλεπτα για τη γρήγορη έξοδο (παράλειψη, Esc) */

function prefersStill() {
  var reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var paused = document.documentElement.classList.contains('accessibility-pause-animations');
  return reduce || paused;
}
function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function easeOut(v) { v = clamp(v); return 1 - Math.pow(1 - v, 3); }
function el(tag, style, attrs) {
  var e = document.createElement(tag);
  if (style) e.setAttribute('style', style);
  if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
  return e;
}

function readInt(key) {
  try { var v = parseInt(localStorage.getItem(key) || '0', 10); return isNaN(v) ? 0 : v; } catch (e) { return 0; }
}

/** Πόσες φορές έχει παίξει η εισαγωγή σε αυτόν τον browser (0 έως 3). */
export function introPlays() { return readInt(PLAYS_KEY); }

/** Έχει πατήσει «Παράλειψη πάντα»; */
export function introDisabled() {
  try { return localStorage.getItem(OFF_KEY) === '1'; } catch (e) { return false; }
}

/** Θα έπαιζε κάτι σε μια νέα φόρτωση; (ΔΕΝ ελέγχει κίνηση/προσβασιμότητα) */
export function introPending() { return !introDisabled() && introPlays() < SEQUENCE.length; }

/** Παλιό όνομα, διατηρείται: «τις έχω δει όλες». */
export function hasSeenIntro() { return !introPending(); }

export function mountIntro(options) {
  var o = options || {};
  var firstVisitOnly = o.firstVisitOnly !== false;
  var clearPending = function () { document.documentElement.classList.remove('cforc-intro-pending'); };
  if (typeof window === 'undefined') return null;
  if (!o.force && (prefersStill() || (firstVisitOnly && !introPending()))) { clearPending(); return null; }

  initLang();

  /* Η σκηνή βγαίνει από τον ΜΕΤΡΗΤΗ, όχι από το prop: πρώτη φόρτωση η
     πρώτη σκηνή, δεύτερη η δεύτερη. Ρητό `scene` το παρακάμπτει — το
     χρειάζεται το εργαστήριο και οι δοκιμές. */
  var name = o.scene;
  if (!name || name === 'sequence') name = SEQUENCE[Math.min(introPlays(), SEQUENCE.length - 1)];
  if (name === 'random') { var keys = Object.keys(SCENES); name = keys[Math.floor(Math.random() * keys.length)]; }
  if (!SCENES[name]) name = SEQUENCE[0];

  var destroyed = false, closing = false, raf = 0, scene = null, world = null, t0 = 0, W = 0, H = 0, dpr = 1, self = {};
  var prevFocus = document.activeElement, prevOverflow = document.documentElement.style.overflow;

  /* ---- DOM ---- */
  var root = el('div', 'position:fixed;inset:0;z-index:2147483000;overflow:hidden;opacity:1;transition:opacity ' + FADE_OUT + 's ease-in-out;background:#F5F0EB;font-family:var(--font-body,"Arial Nova",Arial,system-ui,sans-serif)', { role: 'dialog', 'aria-modal': 'true', 'data-cforc-intro': ''   /* το aria-label μπαίνει στο applyLang */ });
  var canvas = el('canvas', 'position:absolute;inset:0;width:100%;height:100%;display:block', { 'aria-hidden': 'true' });
  var sr = el('p', 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0');
  /* το κείμενο των δύο μπαίνει στο applyLang, μαζί με τη γλώσσα */
  var logoWrap = el('div', 'position:absolute;left:0;right:0;top:0;bottom:50%;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;padding-bottom:1.75rem;opacity:0;pointer-events:none');
  var logo = el('img', 'height:5rem;width:auto;display:block', { src: o.logoSrc || '/cforc-intro/cforc-logo.svg', alt: 'Culture for Change' });
  logoWrap.appendChild(logo);
  var tagWrap = el('div', 'position:absolute;left:0;right:0;top:50%;display:flex;justify-content:center;padding:1.75rem 1.5rem 0;opacity:0;pointer-events:none');
  var tag = el('p', 'margin:0;max-width:34rem;text-align:center;color:#2D2D2D;font-size:1.125rem;line-height:1.6;text-wrap:pretty');
  tagWrap.appendChild(tag);
  /* ΤΡΙΑ ΚΟΥΜΠΙΑ ΣΕ ΜΙΑ ΣΕΙΡΑ, ΚΑΤΩ ΔΕΞΙΑ: EN · Παράλειψη · Πάντα.
     Είναι σε flex γραμμή και όχι τρία absolute, ώστε να μη χρειάζεται να
     ξαναμετρηθούν οι αποστάσεις κάθε φορά που αλλάζει μια λέξη — στα
     αγγλικά τα κείμενα έχουν άλλο πλάτος. */
  var BTN = 'min-height:2.75rem;padding:0 1.25rem;border-radius:999px;background:transparent;' +
            'font:inherit;font-size:0.875rem;font-weight:500;letter-spacing:0.04em;cursor:pointer;' +
            'outline-offset:2px;opacity:0.5;transition:opacity .15s ease';
  var bar = el('div', 'position:absolute;right:1.5rem;bottom:1.5rem;display:flex;gap:0.5rem;align-items:center');

  var langBtn = el('button', BTN, { type: 'button' });
  var skipBtn = el('button', BTN, { type: 'button' });
  var alwaysBtn = el('button', BTN, { type: 'button' });
  bar.appendChild(langBtn); bar.appendChild(skipBtn); bar.appendChild(alwaysBtn);

  var focusCss = el('style');
  /* Η διαφάνεια 50% είναι ζητούμενο, αλλά ένα κουμπί που ΔΕΝ αντιδρά στο
     ποντίκι δεν διαβάζεται ως κουμπί — και στο πληκτρολόγιο θα ήταν
     πρόβλημα προσβασιμότητας. Στο hover και στην εστίαση γίνεται πλήρες. */
  focusCss.textContent = '[data-cforc-intro] button:focus-visible{outline:2px solid #FF6B47}'
    + '[data-cforc-intro] button:hover,[data-cforc-intro] button:focus-visible{opacity:1}';
  root.appendChild(focusCss); root.appendChild(canvas); root.appendChild(sr); root.appendChild(logoWrap); root.appendChild(tagWrap); root.appendChild(bar);
  (o.container || document.body).appendChild(root);
  document.documentElement.style.overflow = 'hidden';
  clearPending();

  function styleSkip(dark) {
    [langBtn, skipBtn, alwaysBtn].forEach(function (b) {
      b.style.border = dark ? '1px solid rgb(245 240 235 / 0.6)' : '1px solid #2D2D2D';
      b.style.color = dark ? '#F5F0EB' : '#2D2D2D';
    });
  }
  styleSkip(false);

  /* ΟΛΑ ΤΑ ΚΕΙΜΕΝΑ ΑΠΟ ΕΝΑ ΣΗΜΕΙΟ. Καλείται και στην αλλαγή γλώσσας: οι
     σκηνές διαβάζουν μόνες τους σε κάθε καρέ, αλλά το DOM όχι. */
  function applyLang() {
    var L = S();
    root.setAttribute('aria-label', L.aria);
    tag.textContent = o.tagline || L.tagline;
    sr.textContent = 'Culture for Change. ' + (o.tagline || L.tagline) + '.';
    langBtn.textContent = L.other; langBtn.setAttribute('title', L.otherTitle);
    langBtn.setAttribute('aria-label', L.otherTitle);
    skipBtn.textContent = L.skip; skipBtn.setAttribute('title', L.skipTitle);
    alwaysBtn.textContent = L.skipAlways; alwaysBtn.setAttribute('title', L.skipAlwaysTitle);
  }
  applyLang();

  function resize() {
    var r = root.getBoundingClientRect();
    W = Math.max(320, r.width); H = Math.max(320, r.height);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    if (scene) { world = scene.build(W, H); self = {}; }
  }

  function draw(t) {
    var ctx = canvas.getContext('2d');
    scene.draw(ctx, W, H, dpr, t, world, self);
    if (scene.dark) styleSkip(t < scene.logoAt - 0.6); /* dark scenes end on cream: switch the button to charcoal */
    var lo = easeOut((t - scene.logoAt) / scene.logoFade), ta = easeOut((t - scene.taglineAt) / scene.taglineFade);
    logoWrap.style.opacity = String(lo); logoWrap.style.transform = 'translateY(' + ((1 - lo) * 14).toFixed(1) + 'px)';
    tagWrap.style.opacity = String(ta); tagWrap.style.transform = 'translateY(' + ((1 - ta) * -10).toFixed(1) + 'px)';
  }

  /* Η ΠΑΡΑΛΕΙΨΗ ΜΕΤΡΑΕΙ. Αλλιώς όποιος την πατά θα έβλεπε για πάντα την
     ίδια πρώτη σκηνή: «παράλειψη» σημαίνει «όχι αυτή τη φορά». */
  function remember() {
    try { localStorage.setItem(PLAYS_KEY, String(Math.min(SEQUENCE.length, introPlays() + 1))); } catch (e) {}
  }

  /* ──────────────────────────────────────────────────────────────────
     Η ΕΞΟΔΟΣ: Ο ΔΕΙΚΤΗΣ.

     Η κοραλί γραμμή απλώνεται άκρη σε άκρη και γυρίζει 180° γύρω από το
     κέντρο. Ό,τι σαρώνει αποκαλύπτεται — δύο σφήνες αντιδιαμετρικές, η
     δεξιά προς τα πάνω και η αριστερή προς τα κάτω. Στις 180° έχει
     σαρώσει τον κύκλο· μετά μαζεύεται σε τελεία και σβήνει.

     Η μάσκα είναι conic-gradient που ΓΥΡΙΖΕΙ: τα stops μένουν σταθερά σε
     χώρο gradient και η γωνία `from` κουβαλάει την περιστροφή. Αν
     μετακινούνταν τα stops, μόλις η γωνία περνούσε τις 90° θα έβγαιναν
     εκτός [0,360] και το gradient θα έσπαγε ΑΘΟΡΥΒΑ στη μέση της κίνησης.
     ────────────────────────────────────────────────────────────────── */
  var SWEEP_GROW = 420, SWEEP_TURN = 1200, SWEEP_SHRINK = 420, SWEEP_DOT = 260;

  function sweepOut() {
    var diag = Math.ceil(Math.hypot(window.innerWidth, window.innerHeight)) + 40;

    /* Η γραμμή του ΚΑΜΒΑ σβήνεται πρώτα: τη ζωγραφίζει η σκηνή στο H/2 και
       θα έμενε καρφωμένη στις 0° ενώ ο δείκτης φεύγει — θα φαινόταν διπλή.

       ΟΧΙ clearRect. Το καθάρισμα αφήνει να περάσει το φόντο του root, που
       είναι το `ground` της σκηνής — και το `ground` του scratchboard είναι
       ΣΚΟΥΡΟ (#231F20) ενώ το τελευταίο του καρέ είναι κρεμ. Έβγαινε μαύρη
       λωρίδα σε όλο το πλάτος, ακριβώς εκεί που θα ξεκινούσε ο δείκτης.
       Φαινόταν ΜΟΝΟ στη δεύτερη σκηνή, γιατί οι άλλες δύο έχουν κρεμ ground
       και το λάθος ήταν αόρατο.

       Αντί να υποθέσω χρώμα, το ΜΕΤΡΑΩ: διαβάζω ένα pixel λίγο κάτω από τη
       λωρίδα, στην αριστερή άκρη (μακριά από λογότυπο και κείμενο), και
       βάφω τη λωρίδα με ΑΥΤΟ. Αν το pixel είναι διάφανο, τότε όντως φαίνεται
       το φόντο του root και το σβήσιμο είναι το σωστό. */
    try {
      var g = canvas.getContext('2d');
      var bandY = Math.round(H * dpr / 2) - 5 * dpr, bandH = 10 * dpr;
      var px = g.getImageData(Math.round(6 * dpr), Math.round(bandY + bandH + 6 * dpr), 1, 1).data;
      if (px[3] > 250) {
        g.fillStyle = 'rgb(' + px[0] + ',' + px[1] + ',' + px[2] + ')';
        g.fillRect(0, bandY, W * dpr, bandH);
      } else {
        g.clearRect(0, bandY, W * dpr, bandH);
      }
    } catch (e) {}

    var line = el('div', 'position:fixed;left:50%;top:50%;width:180px;height:3px;background:#FF8B6A;' +
      'border-radius:2px;z-index:2147483100;pointer-events:none;transform-origin:50% 50%;' +
      'transform:translate(-50%,-50%) rotate(0deg);will-change:width,transform,opacity',
      { 'data-cforc-intro-line': '', 'aria-hidden': 'true' });
    document.body.appendChild(line);
    var dropLine = function () { if (line.parentNode) line.parentNode.removeChild(line); };
    var inOut = function (v) { return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; };

    function maskAt(th) {
      return 'conic-gradient(from ' + (90 - th).toFixed(2) + 'deg at 50% 50%,'
        + ' transparent 0deg, transparent ' + th.toFixed(2) + 'deg,'
        + ' #000 ' + th.toFixed(2) + 'deg, #000 180deg,'
        + ' transparent 180deg, transparent ' + (180 + th).toFixed(2) + 'deg,'
        + ' #000 ' + (180 + th).toFixed(2) + 'deg, #000 360deg)';
    }

    line.animate([{ width: '180px' }, { width: diag + 'px' }],
      { duration: SWEEP_GROW, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });

    setTimeout(function () {
      if (destroyed) { dropLine(); return; }
      var t0 = performance.now();
      (function turn() {
        if (destroyed) { dropLine(); return; }
        var k = Math.min(1, (performance.now() - t0) / SWEEP_TURN);
        var th = inOut(k) * 180;
        root.style.webkitMaskImage = root.style.maskImage = maskAt(th);
        line.style.transform = 'translate(-50%,-50%) rotate(' + (-th).toFixed(2) + 'deg)';
        if (k < 1) { requestAnimationFrame(turn); return; }
        /* ΤΕΛΟΣ ΤΗΣ ΠΕΡΙΣΤΡΟΦΗΣ: ΚΡΥΨΕ ΤΟ OVERLAY, ΜΗΝ ΤΟ ΑΦΗΣΕΙΣ ΣΤΗ ΜΑΣΚΑ.
           Στις 180° η μάσκα έχει δύο όρια μηδενικού πλάτους (στις 180° και
           στις 360° του gradient). Με την εξομάλυνση του browser αυτά δεν
           στρογγυλοποιούνται στο μηδέν: έμενε μια λευκή τρίχα —το κρεμ φόντο
           του overlay— στην ΑΡΙΣΤΕΡΗ πλευρά, ορατή για όσο κρατούσε το
           μάζεμα και το σβήσιμο του δείκτη. Ένα pixel που η μάσκα δεν
           μπορεί να σβήσει το σβήνει το display:none, ακαριαία και σίγουρα.
           Η σελίδα είναι ήδη ολόκληρη αποκαλυμμένη εδώ, οπότε δεν χάνεται
           τίποτα· ο δείκτης ζει στο <body>, όχι στο overlay. */
        root.style.display = 'none';
        shrink();
      })();
    }, SWEEP_GROW);

    function shrink() {
      line.animate([{ width: diag + 'px' }, { width: '6px' }],
        { duration: SWEEP_SHRINK, easing: 'cubic-bezier(.65,0,.35,1)', fill: 'forwards' });
      setTimeout(function () {
        var f = line.animate(
          [{ opacity: 1, transform: 'translate(-50%,-50%) rotate(-180deg) scale(1)' },
           { opacity: 0, transform: 'translate(-50%,-50%) rotate(-180deg) scale(0)' }],
          { duration: SWEEP_DOT, easing: 'ease-in', fill: 'forwards' });
        f.onfinish = function () { dropLine(); destroy(); };
        setTimeout(function () { dropLine(); destroy(); }, SWEEP_DOT + 150);
      }, SWEEP_SHRINK);
    }
  }

  function close(fast) {
    if (closing || destroyed) return;
    closing = true;
    remember();
    cancelAnimationFrame(raf);
    if (fast) {
      /* Παράλειψη ή Esc: ο άνθρωπος ζήτησε να φύγει, δεν του δείχνουμε
         άλλα δύο δευτερόλεπτα χορογραφίας. */
      root.style.transitionDuration = FADE_OUT + 's';
      root.style.opacity = '0';
      setTimeout(destroy, FADE_OUT * 1000 + 50);
      return;
    }
    root.style.transition = 'none';
    sweepOut();
  }

  function loop() {
    if (destroyed || closing) return;
    var t = (performance.now() - t0) / 1000;
    draw(Math.min(t, scene.duration));
    if (t >= scene.duration + HOLD) { close(false); return; }
    raf = requestAnimationFrame(loop);
  }

  function onKey(e) { if (e.key === 'Escape') close(true); }
  function onResize() { resize(); }
  var mo = typeof MutationObserver === 'function' ? new MutationObserver(function () { if (prefersStill()) close(true); }) : null;

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('resize', onResize);
    if (mo) mo.disconnect();
    if (root.parentNode) root.parentNode.removeChild(root);
    document.documentElement.style.overflow = prevOverflow;
    clearPending();
    if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) { try { prevFocus.focus({ preventScroll: true }); } catch (e) {} }
    if (typeof o.onDone === 'function') o.onDone();
  }

  skipBtn.addEventListener('click', function () { close(true); });

  /* «Παράλειψη πάντα»: σβήνει την εισαγωγή για πάντα σε αυτόν τον browser.
     Γράφει ΚΑΙ τον διακόπτη ΚΑΙ τον μετρητή στο τέρμα — το inline script
     στο <head> ελέγχει και τα δύο, και δεν θέλουμε να εξαρτάται η σιωπή
     από ένα μόνο κλειδί. */
  alwaysBtn.addEventListener('click', function () {
    try {
      localStorage.setItem(OFF_KEY, '1');
      localStorage.setItem(PLAYS_KEY, String(SEQUENCE.length));
    } catch (e) {}
    close(true);
  });

  /* Η γλώσσα αλλάζει ΖΩΝΤΑΝΑ: οι σκηνές ζητούν κείμενο σε κάθε καρέ, άρα
     δεν χρειάζεται επανεκκίνηση — ο άνθρωπος δεν χάνει τη θέση του. */
  langBtn.addEventListener('click', function () {
    setLang(lang() === 'en' ? 'el' : 'en');
    applyLang();
    try { langBtn.focus({ preventScroll: true }); } catch (e) {}
  });
  window.addEventListener('keydown', onKey);
  window.addEventListener('resize', onResize);
  if (mo) mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  SCENES[name]().then(function (mod) {
    if (destroyed) return;
    scene = mod.default;
    root.style.background = scene.ground;
    styleSkip(scene.dark);
    resize();
    try { skipBtn.focus({ preventScroll: true }); } catch (e) {}
    t0 = performance.now();
    raf = requestAnimationFrame(loop);
  }).catch(function () { close(true); });

  return { skip: function () { close(true); }, destroy: destroy };
}
