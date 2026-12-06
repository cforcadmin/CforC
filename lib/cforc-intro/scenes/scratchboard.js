/* 1 · Scratchboard long take (10 s): an engraved Greek seascape in ink and paper; a coral thread hops
   across 13 islands, a word pops up on each landing, then the thread rises, splits into a horizon,
   and the paper floods in to the logo. */
import { clamp, ease, easeOut, backOut, lerp, hash } from '../core.js';

/* ΑΛΛΑΓΜΕΝΟ ΟΝΟΜΑ, ΟΧΙ ΚΑΠΡΙΤΣΙΟ: το shop.js ορίζει δικό του
   `function S(x, y)` για συντεταγμένες, που ΣΚΙΑΖΕ το import — το
   `TXT().join` γινόταν Array.prototype.join και η πόρτα έγραφε
   «join() { [native code] }». Το ίδιο όνομα σε όλες τις σκηνές. */
import { S as TXT } from '../i18n.js';

var INK = '#231F20', PAPER = '#F5F0EB', CORAL = '#FF8B6A';
var DUR = 13;   /* ήταν 10 — βλ. glide() παρακάτω για το γιατί */

/* Η ΖΩΗ ΤΗΣ ΣΚΗΝΗΣ ΗΤΑΝ ΤΟ ΖΟΥΜ, ΚΑΙ ΤΟ ΖΟΥΜ ΚΟΙΤΟΥΣΕ ΤΟ DUR.
   Το `ease(t / DUR)` ανακατεύει τον χρόνο της χορογραφίας (0…5) με τη
   ΔΙΑΡΚΕΙΑ — οπότε κάθε αλλαγή του DUR άλλαζε σιωπηλά και το ζουμ. Η
   σταθερά κρατά την εικόνα ΑΚΡΙΒΩΣ όπως ήταν στα 10s. */
var ZOOM_SPAN = 10;

/* ΣΤΑΘΕΡΗ ΤΑΧΥΤΗΤΑ ΣΤΑ ΝΗΣΙΑ.
   Το ταξίδι έτρεχε με `ease`, κυβική ease-in-out: η παράγωγός της στο
   μέσον είναι 3 — τα ΜΕΣΑΙΑ νησιά περνούσαν με ΤΡΙΠΛΑΣΙΑ ταχύτητα από
   τον μέσο όρο, και οι λέξεις τους δεν διαβάζονταν. Εδώ η επιτάχυνση
   μένει στις ΑΚΡΕΣ (ράμπα RAMP σε κάθε πλευρά) και το ενδιάμεσο τρέχει
   σταθερά: αιχμή 1,22× αντί για 3×.

   Μαζί με το DUR 10 → 13, κάθε λέξη έχει ~0,72s αντί για ~0,17s στο
   μέσον — τετραπλάσιος χρόνος εκεί ακριβώς που έλειπε. */
var RAMP = 0.18;
function glide(v) {
  v = v < 0 ? 0 : v > 1 ? 1 : v;
  var k = 1 / (1 - RAMP);                       /* ταχύτητα του ίσιου μέρους */
  if (v < RAMP) return k * v * v / (2 * RAMP);
  if (v > 1 - RAMP) return 1 - k * (1 - v) * (1 - v) / (2 * RAMP);
  return k * (RAMP / 2 + (v - RAMP));
}
var ISLAND_GAP = 0.27;
/* Οι λέξεις ζουν στο i18n.js· εδώ μένει μόνο το ΠΟΣΕΣ είναι. */
function cream(a) { return 'rgba(245,240,235,' + a.toFixed(3) + ')'; }

class ScratchScene {
  constructor(W, H) { this.W = W; this.H = H; this.dpr = 1; this.state = { count: 0 }; this.build(); }

  build() {
    var W = this.W, H = this.H;
    var nodes = [];
    for (var i = 0; i < 13; i++) {
      var x = W * 0.12 + i * W * ISLAND_GAP; /* wider sea between islands */
      var hh = H * (0.05 + 0.1 * hash(i + 5));
      var w = H * (0.1 + 0.09 * hash(i + 9));
      var ys = H * (0.79 + 0.07 * hash(i + 2));
      nodes.push({ x: x, ys: ys, hh: hh, w: w, y: ys - hh - 5 });
    }
    this.nodes = nodes;
  }

  reveal(sx, seed, front) { return clamp((front - sx + hash(seed) * 60) / 140); }

  ridge(ctx, o, camX, front) {
    var W = this.W, H = this.H, off = camX * o.p;
    var hf = function (wx) {
      var u = wx / H;
      return o.amp * (0.5 + 0.32 * Math.sin(u * o.f[0] + o.ph[0]) + 0.12 * Math.sin(u * o.f[1] + o.ph[1]) + 0.06 * Math.sin(u * o.f[2] + o.ph[2]));
    };
    ctx.beginPath(); ctx.moveTo(-40, H + 40);
    for (var sx = -40; sx <= W + 40; sx += 6) ctx.lineTo(sx, o.base - hf(sx + off));
    ctx.lineTo(W + 40, H + 40); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.lineWidth = o.lw;
    var start = Math.floor((off - 40) / o.step) * o.step;
    for (var wx = start; wx < off + W + 40; wx += o.step) {
      var x = wx - off, top = o.base - hf(wx);
      var slope = (hf(wx + 2) - hf(wx - 2)) / 4;
      var lit = clamp(0.42 + slope * 2.4);
      var len = (0.1 + 0.9 * lit) * (o.base - top + o.depth);
      var f = this.reveal(x, wx * 0.37 + o.p * 91, front);
      if (f <= 0) continue;
      ctx.strokeStyle = cream(o.alpha * (0.45 + 0.55 * lit));
      ctx.beginPath(); ctx.moveTo(x, top);
      ctx.lineTo(x - slope * len * 0.35 * f, top + len * f); ctx.stroke();
    }
    ctx.lineWidth = o.lw * 1.3; ctx.strokeStyle = cream(o.alpha);
    ctx.beginPath();
    var started = false;
    for (var cx = -40; cx <= W + 40; cx += 4) {
      if (cx > front + 40) break;
      var cy = o.base - hf(cx + off);
      if (!started) { ctx.moveTo(cx, cy); started = true; } else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  ridge(ctx, o, camX, front) {
    var W = this.W, H = this.H, off = camX * o.p;
    var hf = function (wx) {
      var u = wx / H;
      return o.amp * (0.5 + 0.32 * Math.sin(u * o.f[0] + o.ph[0]) + 0.12 * Math.sin(u * o.f[1] + o.ph[1]) + 0.06 * Math.sin(u * o.f[2] + o.ph[2]));
    };
    ctx.beginPath(); ctx.moveTo(-40, H + 40);
    for (var sx = -40; sx <= W + 40; sx += 6) ctx.lineTo(sx, o.base - hf(sx + off));
    ctx.lineTo(W + 40, H + 40); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.lineWidth = o.lw;
    var start = Math.floor((off - 40) / o.step) * o.step;
    for (var wx = start; wx < off + W + 40; wx += o.step) {
      var x = wx - off, top = o.base - hf(wx);
      var slope = (hf(wx + 2) - hf(wx - 2)) / 4;
      var lit = clamp(0.42 + slope * 2.4);
      var len = (0.1 + 0.9 * lit) * (o.base - top + o.depth);
      var f = this.reveal(x, wx * 0.37 + o.p * 91, front);
      if (f <= 0) continue;
      ctx.strokeStyle = cream(o.alpha * (0.45 + 0.55 * lit));
      ctx.beginPath(); ctx.moveTo(x, top);
      ctx.lineTo(x - slope * len * 0.35 * f, top + len * f); ctx.stroke();
    }
    ctx.lineWidth = o.lw * 1.3; ctx.strokeStyle = cream(o.alpha);
    ctx.beginPath();
    var started = false;
    for (var cx = -40; cx <= W + 40; cx += 4) {
      if (cx > front + 40) break;
      var cy = o.base - hf(cx + off);
      if (!started) { ctx.moveTo(cx, cy); started = true; } else ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  island(ctx, n, camX, front, k) {
    var H = this.H, off = camX;
    var hf = function (wx) {
      var d = (wx - n.x) / n.w;
      if (d <= -1 || d >= 1) return 0;
      return n.hh * Math.pow(1 - d * d, 0.7) * (1 + 0.07 * Math.sin(wx * 42 / H + k));
    };
    var x0 = n.x - n.w, x1 = n.x + n.w;
    if (x1 - off < -20 || x0 - off > this.W + 20) return;
    ctx.beginPath(); ctx.moveTo(x0 - off, n.ys);
    for (var wx = x0; wx <= x1; wx += 3) ctx.lineTo(wx - off, n.ys - hf(wx));
    ctx.lineTo(x1 - off, n.ys); ctx.closePath();
    ctx.fillStyle = INK; ctx.fill();
    ctx.lineWidth = 1.1;
    for (var hx = Math.ceil(x0 / 4) * 4; hx <= x1; hx += 4) {
      var x = hx - off, top = n.ys - hf(hx);
      var slope = (hf(hx + 2) - hf(hx - 2)) / 4;
      var lit = clamp(0.4 + slope * 2.6);
      var len = (0.15 + 0.85 * lit) * (n.ys - top);
      var f = this.reveal(x, hx * 0.53 + k, front);
      if (f <= 0 || len < 1) continue;
      ctx.strokeStyle = cream(0.35 + 0.6 * lit);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x - slope * len * 0.3 * f, top + len * f); ctx.stroke();
    }
    ctx.strokeStyle = cream(0.9); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x0 - off, n.ys);
    for (var px = x0; px <= x1; px += 3) ctx.lineTo(px - off, n.ys - hf(px));
    ctx.stroke();
    ctx.lineWidth = 1;
    for (var r = 0; r < 4; r++) {
      var rw = n.w * (0.8 - r * 0.17), ry = n.ys + 5 + r * 5;
      ctx.strokeStyle = cream(0.5 - r * 0.1);
      ctx.beginPath(); ctx.moveTo(n.x - off - rw * 0.6, ry); ctx.lineTo(n.x - off + rw * 0.5, ry); ctx.stroke();
    }
  }

  frame(ctx, t) {
    t = t * 5 / DUR; /* the scene is choreographed on 5 s and played at half speed */
    var W = this.W, H = this.H, dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);

    var travel = glide((t - 0.25) / 3.35);
    var camX = travel * (ISLAND_GAP * 12 + 0.12 - 0.62) * W; /* the camera keeps the landing point at the same place on screen */
    var z = 1 + 0.07 * ease(t / ZOOM_SPAN);
    var camY = H * 0.012 * Math.sin(t * 1.1);
    var front = (-0.1 + easeOut(t / 0.8) * 1.4) * W;
    var lead = camX + W * 0.62 * easeOut(t / 0.9);
    var hz = H * 0.62;

    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.translate(-W / 2, -H / 2 + camY);

    /* sky: fine engraved horizontals */
    ctx.lineWidth = 0.8;
    for (var sy = H * 0.07, row = 0; sy < hz; sy += 9, row++) {
      var a = 0.05 + 0.16 * (sy / hz);
      var off = camX * 0.05, g = H * 0.22;
      for (var i = Math.floor((off - g) / g); i * g - off < W + g; i++) {
        var s0 = i * g + hash(i * 17 + row) * g * 0.4 - off;
        var sl = g * (0.3 + 0.65 * hash(i * 5 + row * 3));
        var f = this.reveal(s0, row * 7 + i, front);
        if (f <= 0) continue;
        ctx.strokeStyle = cream(a);
        ctx.beginPath(); ctx.moveTo(s0, sy); ctx.lineTo(s0 + sl * f, sy); ctx.stroke();
      }
    }

    /* sun: concentric rings */
    var sunX = W * 0.72 - camX * 0.08, sunY = H * 0.27, sunR = H * 0.095;
    ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(sunX, sunY, sunR + 6, 0, Math.PI * 2); ctx.fill();
    var sf = this.reveal(sunX, 3, front);
    ctx.lineWidth = 1;
    for (var rr = 4; rr <= sunR; rr += 4.5) {
      ctx.strokeStyle = cream(0.35 + 0.45 * (1 - rr / sunR));
      ctx.beginPath(); ctx.arc(sunX, sunY, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sf); ctx.stroke();
    }

    /* mountains, far to near */
    this.ridge(ctx, { p: 0.22, base: hz + 2, amp: H * 0.2, f: [3.1, 7.3, 17], ph: [0.4, 2.1, 1.3], step: 7, alpha: 0.42, lw: 0.9, depth: 4 }, camX, front);
    this.ridge(ctx, { p: 0.45, base: hz + 2, amp: H * 0.13, f: [4.7, 11.2, 23], ph: [2.2, 0.7, 3.9], step: 5, alpha: 0.7, lw: 1, depth: 2 }, camX, front);

    /* sea: perspective rows of broken scratches */
    ctx.fillStyle = INK; ctx.fillRect(-40, hz, W + 80, H - hz + 80);
    var N = 26;
    for (var k = 0; k < N; k++) {
      var u = k / N;
      var y = hz + 3 + (H - hz) * Math.pow(u, 1.7);
      var p = 0.35 + 0.75 * u;
      var so = camX * p, sg = H * (0.05 + 0.12 * u);
      ctx.lineWidth = 0.8 + 0.9 * u;
      ctx.strokeStyle = cream(0.22 + 0.5 * u);
      for (var j = Math.floor((so - sg) / sg); j * sg - so < W + sg; j++) {
        var x0 = j * sg + hash(j * 13 + k * 7) * sg * 0.5 - so;
        var len = sg * (0.2 + 0.55 * hash(j * 3 + k * 11));
        var ff = this.reveal(x0, j * 3.3 + k, front);
        if (ff <= 0) continue;
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + len * ff, y); ctx.stroke();
      }
    }

    /* islands, one per region */
    var nodes = this.nodes;
    for (var n = 0; n < nodes.length; n++) this.island(ctx, nodes[n], camX, front, n);

    /* foreground shore, fastest parallax */
    this.ridge(ctx, { p: 1.35, base: H * 1.04, amp: H * 0.1, f: [5.3, 13.1, 29], ph: [1.1, 3.3, 0.2], step: 4, alpha: 0.85, lw: 1.2, depth: 30 }, camX, front);

    /* the coral thread: one unbroken stroke, island to island */
    ctx.strokeStyle = CORAL; ctx.lineWidth = 2.4;
    ctx.beginPath();
    var px0 = 0, py0 = H * 0.7;
    ctx.moveTo(px0 - camX, py0);
    var reached = 0;
    var pts = [{ x: px0, y: py0 }].concat(nodes);
    for (var q = 0; q < pts.length - 1; q++) {
      var A = pts[q], B = pts[q + 1];
      var cx = (A.x + B.x) / 2, cy = Math.min(A.y, B.y) - H * 0.09;
      for (var st = 1; st <= 40; st++) {
        var s = st / 40, m = 1 - s;
        var bx = m * m * A.x + 2 * m * s * cx + s * s * B.x;
        var by = m * m * A.y + 2 * m * s * cy + s * s * B.y;
        if (bx > lead) { q = pts.length; break; }
        ctx.lineTo(bx - camX, by);
      }
    }
    ctx.stroke();
    for (var d = 0; d < nodes.length; d++) {
      var nd = nodes[d];
      if (nd.x > lead) break;
      reached = d + 1;
      var age = (lead - nd.x) / (W * 0.25);
      var nx = nd.x - camX;
      if (age < 1) {
        ctx.strokeStyle = 'rgba(255,139,106,' + (1 - age).toFixed(3) + ')'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(nx, nd.y, 5 + age * 26, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = CORAL; ctx.beginPath(); ctx.arc(nx, nd.y, 4.5, 0, Math.PI * 2); ctx.fill();
      /* its word lands with the thread: big coral letters, black outline, a quick pop */
      var pop = backOut(clamp(age * 6));
      if (pop > 0) {
        var word = TXT().words[d], fsz = Math.max(18, Math.min(34, H * 0.034));
        ctx.save();
        ctx.translate(nx, nd.y - 16);
        ctx.scale(pop, pop);
        ctx.font = '800 ' + fsz.toFixed(1) + 'px "Arial Nova", Arial, sans-serif';
        try { ctx.letterSpacing = '0.04em'; } catch (e) {}
        ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(4, fsz * 0.2); ctx.strokeStyle = INK;
        ctx.strokeText(word, 0, 0);
        ctx.fillStyle = CORAL; ctx.fillText(word, 0, 0);
        try { ctx.letterSpacing = '0px'; } catch (e) {}
        ctx.restore();
      }
    }


    ctx.restore();

    /* ending, in screen space: thread rises, splits into a horizon, paper floods in */
    var last = nodes[nodes.length - 1];
    var lx = (last.x - camX - W / 2) * z + W / 2;
    var ly = (last.y - H / 2 + camY) * z + H / 2;
    var mid = H / 2;
    ctx.strokeStyle = CORAL; ctx.lineWidth = 3;
    var rise = ease((t - 3.55) / 0.25);
    if (rise > 0) {
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + (mid - ly) * rise); ctx.stroke();
    }
    var flood = ease((t - 3.95) / 0.55);
    if (flood > 0) {
      var hb = flood * (H / 2 + 50);
      ctx.fillStyle = PAPER; ctx.fillRect(0, mid - hb, W, hb * 2);
      if (flood < 1) {
        ctx.strokeStyle = PAPER; ctx.lineWidth = 1.6;
        for (var ex = 0; ex < W; ex += 3) {
          var el = 6 + hash(ex * 0.71) * 34 * (1 - flood * 0.5);
          var er = 6 + hash(ex * 1.37 + 9) * 34 * (1 - flood * 0.5);
          ctx.beginPath(); ctx.moveTo(ex, mid - hb); ctx.lineTo(ex, mid - hb - el); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(ex, mid + hb); ctx.lineTo(ex, mid + hb + er); ctx.stroke();
        }
      }
    }
    var split = easeOut((t - 3.78) / 0.35);
    if (split > 0) {
      var L = lx - lx * split, R = lx + (W - lx) * split;
      var shrink = ease((t - 4.2) / 0.45);
      L = L + (W / 2 - 70 - L) * shrink; R = R + (W / 2 + 70 - R) * shrink;
      ctx.strokeStyle = CORAL; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(L, mid); ctx.lineTo(R, mid); ctx.stroke();
    }

  }
}

export default {
  id: 'scratchboard', duration: DUR, ground: '#231F20', dark: true,
  logoAt: 8.5, logoFade: 0.9, taglineAt: 8.8, taglineFade: 0.9,
  build: function (W, H) { return new ScratchScene(W, H); },
  draw: function (ctx, W, H, dpr, t, scene) { scene.dpr = dpr; scene.frame(ctx, t); }
};
