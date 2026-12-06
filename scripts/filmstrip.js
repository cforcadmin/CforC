#!/usr/bin/env node
/**
 * filmstrip.js — ΟΛΟΚΛΗΡΗ η χρονογραμμή μιας κίνησης σε ΕΝΑ αρχείο.
 *
 * ΓΙΑΤΙ ΥΠΑΡΧΕΙ (6/12/2026)
 * Πέντε οπτικά σφάλματα στην εισαγωγή της αρχικής τα βρήκε ο Γιώργος, όχι
 * εγώ — κι ας είχα Playwright όλη μέρα. Το ένα («join() { [native code] }»
 * στην πόρτα) ήταν ΜΕΣΑ σε στιγμιότυπο που είχα ήδη τραβήξει και δεν άνοιξα
 * ποτέ. Τα άλλα ήταν σε στιγμές που δεν δειγμάτισα: μαύρη λωρίδα πριν τη
 * σάρωση, γραμμή 10px αντί για 3px στο τέλος, λευκή τρίχα μετά τις 180°.
 *
 * Η αιτία δεν ήταν η πρόσβαση — ήταν το ΚΟΣΤΟΣ. Δώδεκα ξεχωριστά PNG
 * σημαίνουν δώδεκα αναγνώσεις, οπότε διαβάζονται τρεις. Ένα πλέγμα
 * σημαίνει ΜΙΑ ανάγνωση, οπότε διαβάζεται ολόκληρο.
 *
 * ΧΡΗΣΗ
 *   node scripts/filmstrip.js <url> [επιλογές]
 *
 *   --ms <αριθμός>      συνολική διάρκεια που καλύπτεται   (προεπιλογή 12000)
 *   --frames <αριθμός>  πόσα καρέ μέσα σε αυτήν            (προεπιλογή 12)
 *   --cols <αριθμός>    στήλες του πλέγματος               (προεπιλογή 3)
 *   --out <διαδρομή>    πού γράφεται το PNG                (προεπιλογή ./filmstrip.png)
 *   --w --h             μέγεθος παραθύρου                  (προεπιλογή 1440×900)
 *   --wait <επιλογέας>  περίμενε αυτό πριν αρχίσει το ρολόι
 *   --clear-storage     καθάρισε το localStorage και ξαναφόρτωσε
 *
 * ΔΕΝ ΠΡΟΣΘΕΤΕΙ ΤΙΠΟΤΑ ΣΤΟΝ ΔΙΣΚΟ: χρησιμοποιεί το playwright που υπάρχει
 * ήδη στο node_modules με το εγκατεστημένο Chrome (`channel: 'chrome'`), και
 * η σύνθεση γίνεται σε canvas ΜΕΣΑ στον browser — καμία βιβλιοθήκη εικόνας.
 */

const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

function arg(name, fallback) {
  const i = process.argv.indexOf('--' + name);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const has = name => process.argv.includes('--' + name);

const url = process.argv[2];
if (!url || url.startsWith('--')) {
  console.error('χρήση: node scripts/filmstrip.js <url> [--ms 12000] [--frames 12] [--cols 3] [--out f.png]');
  process.exit(1);
}

const MS = +arg('ms', 12000);
const N = +arg('frames', 12);
const COLS = +arg('cols', 3);
const OUT = path.resolve(arg('out', 'filmstrip.png'));
const W = +arg('w', 1440);
const H = +arg('h', 900);
const WAIT = arg('wait', null);

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();

  const errors = [];
  page.on('pageerror', e => errors.push('ΕΞΑΙΡΕΣΗ: ' + e.message.split('\n')[0].slice(0, 120)));
  page.on('console', m => m.type() === 'error' && errors.push('ΚΟΝΣΟΛΑ: ' + m.text().slice(0, 120)));

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (has('clear-storage')) {
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
  }
  if (WAIT) await page.waitForSelector(WAIT, { timeout: 30000 });

  /* Το ρολόι ξεκινά ΤΩΡΑ και τα καρέ κλειδώνονται σε απόλυτες στιγμές, όχι
     σε «περίμενε Χ ms» — αλλιώς ο χρόνος του κάθε screenshot συσσωρεύεται
     και το τελευταίο καρέ πέφτει πολύ αργότερα απ' όσο λέει η ετικέτα του. */
  const t0 = Date.now();
  const step = MS / (N - 1 || 1);
  const shots = [];
  for (let i = 0; i < N; i++) {
    const target = t0 + i * step;
    const wait = target - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
    const buf = await page.screenshot();
    shots.push({ ms: Math.round(Date.now() - t0), data: buf.toString('base64') });
    process.stdout.write('.');
  }
  process.stdout.write('\n');

  /* Η σύνθεση σε κενή σελίδα: κάθε καρέ μπαίνει στο πλέγμα με τη ΣΤΙΓΜΗ του
     γραμμένη πάνω του, ώστε «το σφάλμα είναι στο 4ο» να σημαίνει κάτι. */
  const sheet = await browser.newPage();
  const png = await sheet.evaluate(async ({ shots, cols, w, h }) => {
    const SCALE = 0.42, LABEL = 26, PAD = 6;
    const tw = Math.round(w * SCALE), th = Math.round(h * SCALE);
    const rows = Math.ceil(shots.length / cols);
    const c = document.createElement('canvas');
    c.width = cols * (tw + PAD) + PAD;
    c.height = rows * (th + LABEL + PAD) + PAD;
    const g = c.getContext('2d');
    g.fillStyle = '#1b1b1b'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < shots.length; i++) {
      const img = new Image();
      await new Promise(res => { img.onload = res; img.src = 'data:image/png;base64,' + shots[i].data; });
      const x = PAD + (i % cols) * (tw + PAD);
      const y = PAD + Math.floor(i / cols) * (th + LABEL + PAD);
      g.fillStyle = '#FF8B6A';
      g.font = '700 15px system-ui, sans-serif';
      g.textBaseline = 'top';
      g.fillText('#' + (i + 1) + '  ·  ' + (shots[i].ms / 1000).toFixed(2) + 's', x + 2, y + 4);
      g.drawImage(img, x, y + LABEL, tw, th);
      g.strokeStyle = '#444'; g.lineWidth = 1;
      g.strokeRect(x + 0.5, y + LABEL + 0.5, tw, th);
    }
    return c.toDataURL('image/png').split(',')[1];
  }, { shots, cols: COLS, w: W, h: H });

  fs.writeFileSync(OUT, Buffer.from(png, 'base64'));
  await browser.close();

  console.log('πλέγμα: ' + OUT);
  console.log(N + ' καρέ σε ' + (MS / 1000).toFixed(1) + 's · ' + COLS + ' στήλες · ανά ' + Math.round(step) + 'ms');
  console.log(errors.length ? 'ΣΦΑΛΜΑΤΑ ΣΕΛΙΔΑΣ (' + errors.length + '):\n  ' + [...new Set(errors)].join('\n  ')
                            : 'καμία εξαίρεση, κανένα σφάλμα κονσόλας');
})().catch(e => { console.error(e); process.exit(1); });
