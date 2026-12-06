# CforC first-visit intro: integration guide (for Claude Code)

A full-screen intro shown on the **first visit to the homepage** of cultureforchange.net. It plays one of three short canvas animations, ends on the CforC logo over the site's cream ground (`#F5F0EB`), then fades away to reveal the page.

There are no dependencies: the scenes are plain ES modules drawing on `<canvas>`.

## What's in this folder

| File | What it is |
|---|---|
| `intro.js` | `mountIntro(options)`: creates the overlay (canvas, logo, tagline, skip button), plays a scene, fades out and removes itself. It also handles first-visit memory, reduced motion and the CTRL+U menu. |
| `intro.d.ts` | Types for `intro.js`. |
| `core.js` | Shared easing and noise helpers. |
| `scenes/scratchboard.js` | **1 · Scratchboard** (10 s). An engraved seascape in ink and paper. A coral thread hops across 13 islands, and a word pops up on each landing: ΔΙΚΤΥΩΣΗ … ΑΛΛΑΓΗ. |
| `scenes/map.js` | **6 · One-line map** (10 s). One ink line draws Greece and its islands and lights the 13 regions. |
| `scenes/shop.js` | **8b · Shopfront** (8 s, risograph). An idle shop marked ΑΔΡΑΝΕΙΑ comes back to life on its own and ends with «ΕΛΑ ΚΙ ΕΣΥ!». A brush paints over the graffiti, then paints the line under the logo. |
| `react/IntroOverlay.tsx` | Next.js client component (`'use client'`) that calls `mountIntro` on mount. |
| `cforc-logo.svg` | The CforC logo (dark ink, for a light ground). |
| `demo.html` | A local preview of all three scenes. Serve the folder over HTTP to use it (`npx serve .`); opening it as a file won't work. |

## Steps (Next.js App Router)

1. **Copy the folder** to `lib/cforc-intro/`, keeping its structure. The component imports `../intro`, and the scenes import `../core.js`.
   - In `tsconfig.json`, `allowJs` must be true. It is by default in Next.js; check before relying on it.
2. **Logo.** Copy `cforc-logo.svg` to `public/cforc-intro/cforc-logo.svg`.
   - If `public/` already has the same logo, you can pass its path as `logoSrc` instead.
   - The intro needs the dark-ink version, because it ends on a cream background.
3. **Homepage only.** Render the component in the homepage route (`app/page.tsx`), not in `app/layout.tsx`:
   ```tsx
   import IntroOverlay from '@/lib/cforc-intro/react/IntroOverlay';

   export default function HomePage() {
     return (
       <>
         <IntroOverlay scene="map" />
         {/* …existing homepage… */}
       </>
     );
   }
   ```
   - `scene` can be `'scratchboard'`, `'map'`, `'shop'` or `'random'`. Use the one the CforC team chose. If nobody has decided, use `'map'`.
   - If the homepage is a server component, that's fine: `IntroOverlay` is a client component that renders `null` and mounts its overlay in `<body>`.
4. **Optional, but recommended: stop the page flashing before the intro.** Hydration takes a moment, so a first-time visitor can briefly see the homepage before the overlay covers it. To prevent that:
   - Add this inline script to `<head>` in `app/layout.tsx`:
     ```tsx
     <script dangerouslySetInnerHTML={{ __html: `try{if(location.pathname==='/'&&localStorage.getItem('cforc-intro-seen')!=='1'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){document.documentElement.classList.add('cforc-intro-pending')}}catch(e){}` }} />
     ```
   - Add this CSS to `app/globals.css`:
     ```css
     html.cforc-intro-pending::after { content: ""; position: fixed; inset: 0; background: #F5F0EB; z-index: 2147482999; }
     ```
   `mountIntro` removes the class as soon as it mounts, or decides not to play. Adjust `'/'` if the homepage lives at a localised path such as `/el`.
5. **The accessibility menu.** The site's CTRL+U menu sets `accessibility-pause-animations` on `<html>`.
   - If that class is already on when the intro would start, the intro doesn't play.
   - If it's switched on during playback, the intro closes at once.
   - Visitors with `prefers-reduced-motion: reduce` never see the intro.
   - Don't remove these checks.

## Behaviour summary

- **Plays once per browser.** It sets `localStorage['cforc-intro-seen'] = '1'` when it finishes or is skipped. Pass `firstVisitOnly={false}` while testing, or clear the key.
- **Skipping:** the «Παράλειψη εισαγωγής →» button (bottom right, 44px tall, focused on start) and the Esc key both close it in 0.3 s.
- **While it plays,** page scrolling is locked. Scrolling and focus return when it closes.
- **Ending:** the last frame (logo, coral line and tagline on cream) holds for 0.6 s, then the overlay fades over 0.6 s.
- **Language:** the tagline is «Το πρώτο ελληνικό δίκτυο κοινωνικής καινοτομίας για πολιτιστική και κοινωνική αλλαγή». It can be changed with the `tagline` option on `mountIntro`.
- **Sizing:** canvas drawing is sized to the viewport and redrawn on resize, up to 2× device pixel ratio.
- **Fonts:** Greek text on the canvas uses `"Arial Nova", Arial`, matching the site's real fallback, because Founders Grotesk has no Greek.

## Test checklist

- [ ] First visit to `/` plays the intro. Reloading doesn't, unless the localStorage key is cleared.
- [ ] Other routes never show it.
- [ ] Skip button and Esc both close it, and focus returns to the page.
- [ ] Reduced motion (OS setting, or DevTools › Rendering › Emulate `prefers-reduced-motion`) shows no intro.
- [ ] CTRL+U › pause animations: no intro; turning it on mid-play closes it.
- [ ] Phone width (390 px) and desktop (1440 px): the logo and tagline are centred, and the skip button is reachable.
- [ ] No console errors. Lighthouse: the scene code isn't in the main bundle (it's loaded by dynamic import).

---

# Τι άλλαξε στην ενσωμάτωση (6/12/2026)

Ό,τι γράφει παραπάνω το αρχικό README ισχύει, **εκτός από τα σημεία αυτής
της ενότητας**. Οι διαφορές ζητήθηκαν ρητά και αλλάζουν συμπεριφορά που το
κείμενο πιο πάνω περιγράφει αλλιώς — διάβασέ τα πριν βασιστείς σε εκείνο.

## 1 · Τρεις φορτώσεις, τρεις σκηνές, μετά σιωπή

Το «παίζει μία φορά ανά browser» έγινε **μετρητής**:

| φόρτωση | σκηνή |
|---|---|
| 1η | `map` — ο χάρτης |
| 2η | `scratchboard` |
| 3η | `shop` — η βιτρίνα |
| 4η και μετά | τίποτα |

Η σειρά ζει στη σταθερά `SEQUENCE` στην κορυφή του `intro.js`.
Το κλειδί `cforc-intro-seen` **δεν χρησιμοποιείται πια**· στη θέση του:

- `cforc-intro-plays` — πόσες φορές έπαιξε (`0`…`3`)
- `cforc-intro-off` — `'1'` μετά από «Παράλειψη πάντα»
- `cforc-intro-lang` — `'el'` ή `'en'`

**Η παράλειψη μετράει ως μία φορά.** Αλλιώς όποιος την πατούσε θα έβλεπε για
πάντα την ίδια πρώτη σκηνή.

Για δοκιμή από την αρχή, στην κονσόλα του browser:

```js
localStorage.removeItem('cforc-intro-plays'); localStorage.removeItem('cforc-intro-off'); location.reload()
```

## 2 · Τρία κουμπιά, κάτω δεξιά, στο 50%

`EN` · `Παράλειψη εισαγωγής` · `Παράλειψη πάντα` — σε μία flex γραμμή, όχι
τρία absolute, ώστε να μη χρειάζεται ξαναμέτρημα όταν αλλάζει γλώσσα. Το
βελάκι `→` αφαιρέθηκε. Διαφάνεια 50%, **πλήρες στο hover και στην εστίαση**:
κουμπί που δεν αντιδρά δεν διαβάζεται ως κουμπί, και στο πληκτρολόγιο θα
ήταν πρόβλημα προσβασιμότητας.

## 3 · Αγγλική εκδοχή όλων των σκηνών

Όλα τα κείμενα βγήκαν από τις σκηνές και ζουν στο **`i18n.js`**: 13
περιφέρειες, 13 λέξεις, 6 συνθήματα, 2 επιγραφές, tagline και κουμπιά. Οι
σκηνές ζητούν κείμενο **την ώρα που ζωγραφίζουν**, οπότε το `EN` αλλάζει
γλώσσα **ζωντανά** — η εισαγωγή δεν ξαναρχίζει. Η επιλογή θυμάται.

Η σειρά των πινάκων **είναι** η αντιστοίχιση: η σκηνή κρατά τη θέση και
ζητά τη λέξη με τον δείκτη της. Μην αναδιατάξεις έναν πίνακα χωρίς τον άλλο.

## 4 · Η έξοδος: ο δείκτης

Αντί για σβήσιμο 0,6 s: το τελευταίο καρέ παγώνει **0,5 s**, η κοραλί γραμμή
απλώνεται άκρη σε άκρη, **γυρίζει 180° γύρω από το κέντρο** αποκαλύπτοντας
τη σελίδα σε δύο αντιδιαμετρικές σφήνες, μετά μαζεύεται σε τελεία και
σβήνει. Συνολικά ~2,3 s. Η παράλειψη και το `Esc` **δεν** το παίζουν: ο
άνθρωπος ζήτησε να φύγει.

Η μάσκα είναι `conic-gradient` που γυρίζει — τα stops μένουν σταθερά και η
γωνία `from` κουβαλάει την περιστροφή. Αν μετακινούνταν τα stops, πάνω από
τις 90° θα έβγαιναν εκτός `[0,360]` και το gradient θα έσπαγε αθόρυβα.

## 5 · Πού συνδέθηκε

- `app/page.tsx` — `<IntroOverlay />` (όχι στο layout: θα έπαιζε παντού)
- `app/layout.tsx` — inline `<script>` κατά της αναλαμπής, **σκέτο**, όχι
  `<Script>` του Next, που εκτελείται αργότερα· και `suppressHydrationWarning`
  στο `<html>`, γιατί το script προσθέτει κλάση πριν ενυδατώσει η React
- `app/globals.css` — ο κανόνας `html.cforc-intro-pending::after`
- Λογότυπο: **`/cforc_logo.svg`**, που υπήρχε ήδη. Είναι το ίδιο αρχείο με
  αυτό του πακέτου (ταυτόσημες διαδρομές σχημάτων, ίδιο `#231F20`), οπότε
  δεν προστέθηκε δεύτερο αντίγραφο στο `public/`.
