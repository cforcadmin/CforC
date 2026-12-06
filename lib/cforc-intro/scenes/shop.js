/* 8b · Risograph (8 s): an idle Athens shopfront comes back to life on its own; a brush paints the
   graffiti wall coral, flies to centre, paints the line under the logo and is sucked into its end. */
import { clamp, ease, easeOut, backOut, lerp, hash } from '../core.js';
var DUR = 8;
/* Risograph print, 5 s: an idle Athens shopfront becomes a space for everyone.
   Three spot inks: charcoal = neglect, teal = work and care, coral = life.
   Halftone dots, plates out of register, printed at 12 frames a second.
   The script is timed on a 10 s clock and played at double speed. */
var PAPER = '#F5F0EB';
/* ΑΛΛΑΓΜΕΝΟ ΟΝΟΜΑ, ΟΧΙ ΚΑΠΡΙΤΣΙΟ: το shop.js ορίζει δικό του
   `function S(x, y)` για συντεταγμένες, που ΣΚΙΑΖΕ το import — το
   `TXT().join` γινόταν Array.prototype.join και η πόρτα έγραφε
   «join() { [native code] }». Το ίδιο όνομα σε όλες τις σκηνές. */
import { S as TXT } from '../i18n.js';

var INK = { coral: '#FF8B6A', teal: '#2A9D8F', char: '#2D2D2D' };
var ANG = { coral: 0.26, teal: 1.31, char: 0.79 };
var OFF = { coral: [2, -1.2], teal: [-2, 1.4], char: [0.6, 0.4] };
var FPS = 12;
/* ΜΟΝΟ ΓΕΩΜΕΤΡΙΑ: θέση x, θέση y, μέγεθος, κλίση. Το κείμενο έρχεται
   από το i18n.js με τον ΔΕΙΚΤΗ της γραμμής — η σειρά είναι η σύνδεση. */
var WORDS = [
  [0.05, 0.13, 0.056, -0.06],
  [0.33, 0.28, 0.042, 0.05],
  [0.04, 0.44, 0.039, -0.03],
  [0.2, 0.61, 0.036, 0.04],
  [0.07, 0.77, 0.035, -0.04],
  [0.5, 0.92, 0.033, 0.06]
];

function halftone(ctx, x, y, w, h, ink, tone, sp) {
  sp = sp || 6;
  var cx = x + w / 2, cy = y + h / 2, R = Math.hypot(w, h) / 2 + sp;
  var a = ANG[ink], ca = Math.cos(a), sa = Math.sin(a), rad = sp * 0.5 * tone;
  if (rad < 0.15) return;
  ctx.fillStyle = INK[ink];
  ctx.beginPath();
  for (var u = -R; u <= R; u += sp) {
    for (var v = -R; v <= R; v += sp) {
      var px = cx + u * ca - v * sa, py = cy + u * sa + v * ca;
      if (px < x - rad || px > x + w + rad || py < y - rad || py > y + h + rad) continue;
      ctx.moveTo(px + rad, py); ctx.arc(px, py, rad, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}
function line(ctx, ink, lw, pts) {
  ctx.strokeStyle = INK[ink]; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}
function knock(ctx, lw, pts) { /* a paper-coloured line: the riso knock-out highlight */
  var g = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = PAPER; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.globalCompositeOperation = g;
}
function paper(ctx, x, y, w, h) {
  var g = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h);
  ctx.globalCompositeOperation = g;
}
function presence(t, a0, a1) { return easeOut((t - a0) / 0.3) * (1 - ease((t - a1) / 0.35)); }

function drawWords(ctx, P, H) {
    /* what the grey wall says: sprayed by hand, about to be painted over */
  ctx.fillStyle = INK.char; ctx.strokeStyle = INK.char; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  WORDS.forEach(function (wd, wi) {
    /* Οι δείκτες μετατοπίστηκαν κατά ΕΝΑ όταν το κείμενο βγήκε από τη
       γραμμή: 0=x, 1=y, 2=μέγεθος, 3=κλίση. Το κείμενο έρχεται με τον
       δείκτη της γραμμής, ώστε η αλλαγή γλώσσας να φαίνεται αμέσως. */
    var txt = TXT().graffiti[wi] || '';
    var fs = wd[2] * H;
    ctx.save(); ctx.translate(P.x + wd[0] * P.w, P.y + wd[1] * P.h); ctx.rotate(wd[3]);
    ctx.font = 'italic 800 ' + fs.toFixed(1) + 'px "Arial Nova", Arial, sans-serif';
    var x = 0;
    for (var ch = 0; ch < txt.length; ch++) {
      var L = txt[ch], lw = ctx.measureText(L).width, jy = (hash(wi * 31 + ch) - 0.5) * fs * 0.12, jr = (hash(wi * 17 + ch) - 0.5) * 0.12;
      ctx.save(); ctx.translate(x, jy); ctx.rotate(jr);
      ctx.fillText(L, 0, 0); ctx.lineWidth = 1.2; ctx.strokeText(L, 0, 0);
      if (hash(wi * 7 + ch * 3) > 0.8 && L !== ' ') { ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(lw * 0.45, 2); ctx.lineTo(lw * 0.45, 4 + hash(wi + ch) * fs * 0.55); ctx.stroke(); }
  ctx.restore();
      x += lw * 0.97;
    }
    ctx.globalAlpha *= 0.18;
    for (var sp = 0; sp < 40; sp++) { ctx.fillRect(hash(wi * 101 + sp) * x, -fs * (0.2 + hash(wi * 53 + sp) * 0.9), 2, 2); }
    ctx.globalAlpha /= 0.18;
    ctx.restore();
    });
  }

function sceneBuild(W, H) {
  /* static street front, printed once */
  var x0 = -0.15 * W, fw = Math.ceil(1.85 * W);
  var f = document.createElement('canvas');
  f.width = fw; f.height = Math.ceil(H);
  var c = f.getContext('2d');
  c.translate(-x0, 0);
  c.globalCompositeOperation = 'multiply';
  c.lineCap = 'round';
  /* wall render and cracks */
  halftone(c, x0, 0.11 * H, fw, 0.75 * H, 'char', 0.26, 7);
  var cracks = [[[0.39, 0.15], [0.395, 0.2], [0.388, 0.24], [0.396, 0.3]], [[1.3, 0.62], [1.31, 0.66], [1.303, 0.7], [1.312, 0.76]], [[0.02, 0.5], [0.03, 0.55], [0.024, 0.6]]];
  cracks.forEach(function (cr) { line(c, 'char', 1.6, cr.map(function (p) { return [p[0] * W, p[1] * H]; })); });
  /* balcony slab with dentils and railing */
  halftone(c, x0, 0.065 * H, fw, 0.045 * H, 'char', 0.85, 5);
  c.fillStyle = INK.char;
  for (var dn = x0; dn < x0 + fw; dn += 34) c.fillRect(dn, 0.11 * H, 14, 0.012 * H);
  c.strokeStyle = INK.char; c.lineWidth = 2;
  for (var r = x0; r < x0 + fw; r += 16) { c.beginPath(); c.moveTo(r, 0.012 * H); c.lineTo(r, 0.065 * H); c.stroke(); }
  for (var r2 = x0 + 8; r2 < x0 + fw; r2 += 64) { c.beginPath(); c.arc(r2 + 24, 0.038 * H, 9, 0, Math.PI * 2); c.stroke(); }
  c.lineWidth = 3; c.beginPath(); c.moveTo(x0, 0.012 * H); c.lineTo(x0 + fw, 0.012 * H); c.stroke();
  /* overhead cable */
  c.lineWidth = 1.5; c.beginPath();
  for (var cb = 0; cb <= 60; cb++) { var cu = cb / 60; c.lineTo(x0 + fw * cu, 0.135 * H + Math.sin(cu * 18) * 3 + 10 * Math.sin(cu * Math.PI)); }
  c.stroke();
  /* pilasters with capitals */
  [0.4, 1.32].forEach(function (p) {
    halftone(c, p * W - 0.013 * W, 0.13 * H, 0.026 * W, 0.73 * H, 'char', 0.5, 6);
    c.fillStyle = INK.char; c.fillRect(p * W - 0.018 * W, 0.12 * H, 0.036 * W, 0.014 * H); c.fillRect(p * W - 0.016 * W, 0.84 * H, 0.032 * W, 0.02 * H);
  });
  /* drainpipe */
  [-0.02, 1.46].forEach(function (p) {
    line(c, 'char', 2, [[p * W, 0.11 * H], [p * W, 0.86 * H]]); line(c, 'char', 2, [[p * W + 14, 0.11 * H], [p * W + 14, 0.86 * H]]);
    for (var bk = 0.2; bk < 0.85; bk += 0.18) c.fillRect(p * W - 3, bk * H, 20, 5);
  });
  /* meter box and house number */
  c.lineWidth = 2.5; c.strokeRect(1.345 * W, 0.42 * H, 0.04 * W, 0.08 * H);
  halftone(c, 1.35 * W, 0.43 * H, 0.03 * W, 0.03 * H, 'char', 0.7, 4);
  c.beginPath(); c.ellipse(1.08 * W, 0.255 * H, 0.016 * W, 0.016 * H, 0, 0, Math.PI * 2); c.stroke();
  c.fillStyle = INK.char; c.font = '700 ' + (0.018 * H).toFixed(0) + 'px "Arial Nova", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('24', 1.08 * W, 0.256 * H);
  /* pavement: curb, tiles in perspective */
  halftone(c, x0, 0.875 * H, fw, 0.125 * H, 'char', 0.4, 6);
  c.lineWidth = 4; c.beginPath(); c.moveTo(x0, 0.86 * H); c.lineTo(x0 + fw, 0.86 * H); c.stroke();
  c.lineWidth = 2; c.beginPath(); c.moveTo(x0, 0.875 * H); c.lineTo(x0 + fw, 0.875 * H); c.stroke();
  c.beginPath(); c.moveTo(x0, 0.93 * H); c.lineTo(x0 + fw, 0.93 * H); c.stroke();
  for (var tx = x0; tx < x0 + fw; tx += 0.07 * W) { c.beginPath(); c.moveTo(tx, 0.875 * H); c.lineTo(tx - 0.012 * W, H); c.stroke(); }

  var grain = document.createElement('canvas');
  grain.width = Math.ceil(W); grain.height = Math.ceil(H);
  var g = grain.getContext('2d');
  for (var i = 0; i < 5000; i++) {
    g.fillStyle = 'rgba(45,45,45,' + (0.04 + hash(i * 1.7) * 0.07).toFixed(3) + ')';
    g.fillRect(hash(i * 3.1) * W, hash(i * 5.3) * H, 1 + hash(i) * 1.3, 1 + hash(i * 2.2) * 1.3);
  }
  var books = [], bx = 0.695 * W;
  for (var b = 0; bx < 1.02 * W; b++) {
    var bw = W * (0.011 + 0.008 * hash(b + 3));
    books.push({ x: bx, w: bw, h: H * (0.055 + 0.04 * hash(b + 11)), ink: ['char', 'teal', 'coral'][Math.floor(hash(b + 29) * 3)], lean: b === 7 || b === 13 ? 0.18 : 0 });
    bx += bw + (b === 7 || b === 13 ? 10 : 2);
  }
  return { facade: f, fx0: x0, grain: grain, books: books };
}

/* --- hands and tools -------------------------------------------------------
   Local frame: origin = the closed grip, +x points from the wrist to the knuckles. */
function drawHand(ctx, ink, g, ang, opts) {
  opts = opts || {};
  ctx.save(); ctx.translate(g[0], g[1]); ctx.rotate(ang);
  if (opts.under) opts.under(ctx);
  ctx.translate(0, 30); /* the hand sits just below the line of whatever it holds */
  var C = INK[ink];
  function fillShade(pathFn, x, y, w, h, tone, shadeTone, shadeFrom) {
    ctx.save(); ctx.beginPath(); pathFn(); ctx.clip();
    var g0 = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h); ctx.globalCompositeOperation = g0;
    halftone(ctx, x, y, w, h, ink, tone, 4);
    if (shadeTone) halftone(ctx, x, shadeFrom, w, y + h - shadeFrom, ink, shadeTone, 4);
    ctx.restore();
    ctx.beginPath(); pathFn(); ctx.strokeStyle = C; ctx.lineWidth = 2.4; ctx.stroke();
  }
  /* sleeve, then the rolled-up cuff */
  fillShade(function () { ctx.moveTo(-780, -50); ctx.lineTo(-310, -47); ctx.quadraticCurveTo(-298, 0, -310, 47); ctx.lineTo(-780, 50); ctx.closePath(); }, -780, -50, 480, 100, 0.55, 0.85, 22);
  [[-420, -47, -400, -8], [-520, 50, -495, 12], [-640, -50, -610, -18], [-380, 47, -360, 20]].forEach(function (f) {
    ctx.strokeStyle = C; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.quadraticCurveTo((f[0] + f[2]) / 2 + 8, (f[1] + f[3]) / 2, f[2], f[3]); ctx.stroke();
  });
  fillShade(function () { ctx.moveTo(-326, -52); ctx.quadraticCurveTo(-296, -56, -268, -46); ctx.quadraticCurveTo(-256, 0, -268, 46); ctx.quadraticCurveTo(-296, 56, -326, 52); ctx.quadraticCurveTo(-336, 0, -326, -52); ctx.closePath(); }, -340, -58, 90, 116, 0.75, 0.95, 26);
  ctx.strokeStyle = C; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(-298, -53); ctx.quadraticCurveTo(-286, 0, -298, 53); ctx.stroke();
  /* bare forearm, wrist and back of the hand, shaded on the underside */
  fillShade(function () {
    ctx.moveTo(-272, -36); ctx.quadraticCurveTo(-190, -43, -112, -28);
    ctx.quadraticCurveTo(-98, -33, -86, -27);
    ctx.quadraticCurveTo(-50, -37, -10, -33);
    ctx.lineTo(-6, 31);
    ctx.quadraticCurveTo(-45, 35, -82, 26);
    ctx.quadraticCurveTo(-100, 21, -114, 25);
    ctx.quadraticCurveTo(-190, 39, -272, 34);
    ctx.closePath();
  }, -280, -46, 280, 90, 0.32, 0.78, 14);
  ctx.strokeStyle = C; ctx.globalAlpha *= 0.7; ctx.lineWidth = 1.3;
  [[-84, -14, -22, -22], [-82, -2, -20, -8], [-80, 10, -18, 7], [-78, 20, -20, 21]].forEach(function (t) {
    ctx.beginPath(); ctx.moveTo(t[0], t[1]); ctx.quadraticCurveTo((t[0] + t[2]) / 2, (t[1] + t[3]) / 2 - 3, t[2], t[3]); ctx.stroke();
  });
  ctx.beginPath(); ctx.arc(-100, -24, 6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-118, -10); ctx.quadraticCurveTo(-114, 2, -118, 14); ctx.stroke();
  ctx.globalAlpha /= 0.7;
  /* four curled fingers: knuckle, first joint forward, middle joint folded back toward the palm */
  var fy = [-22, -7, 8, 22], fw = [14, 15, 14, 12], fx = [20, 22, 20, 15];
  for (var i = 3; i >= 0; i--) {
    var y = fy[i], h = fw[i] / 2, x1 = fx[i];
    fillShade(function () {
      ctx.moveTo(-12, y - h); ctx.lineTo(x1, y - h); ctx.quadraticCurveTo(x1 + h + 2, y - h, x1 + h + 2, y); ctx.quadraticCurveTo(x1 + h + 2, y + h, x1, y + h); ctx.lineTo(-12, y + h); ctx.closePath();
    }, -14, y - h - 1, x1 + h + 18, fw[i] + 2, 0.4, 0.85, y + h * 0.25);
    ctx.strokeStyle = C; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x1 - 6, y - h + 2); ctx.quadraticCurveTo(x1 - 3, y, x1 - 6, y + h - 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, y - h + 3); ctx.quadraticCurveTo(7, y, 4, y + h - 3); ctx.stroke();
    ctx.fillStyle = PAPER;
    ctx.beginPath(); ctx.ellipse(-8, y - 1, h * 0.55, h * 0.35, 0, 0, Math.PI * 2);
    var g1 = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'source-over'; ctx.fill(); ctx.globalCompositeOperation = g1;
    ctx.strokeStyle = C; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(-8, y, h * 0.6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  }
  /* the thumb, closing over the grip, with its nail */
  fillShade(function () {
    ctx.moveTo(-64, -27); ctx.quadraticCurveTo(-40, -54, -6, -52);
    ctx.quadraticCurveTo(18, -52, 26, -44); ctx.quadraticCurveTo(30, -36, 18, -33);
    ctx.quadraticCurveTo(-14, -34, -46, -14); ctx.closePath();
  }, -66, -56, 98, 44, 0.38, 0.8, -38);
  ctx.fillStyle = PAPER;
  var g2 = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'source-over';
  ctx.beginPath(); ctx.ellipse(15, -45, 8, 4.5, 0.15, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = g2;
  ctx.strokeStyle = C; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(15, -45, 8, 4.5, 0.15, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-16, -51); ctx.quadraticCurveTo(-12, -44, -16, -37); ctx.stroke();
  ctx.translate(0, -30);
  if (opts.over) opts.over(ctx);
  ctx.restore();
}

/* a flat paintbrush: wooden handle, metal ferrule, bristles that bend and splay against the wall */
function brushUnder(d, s) {
  return function (ctx) {
    halftone(ctx, -90, -6, 132, 12, 'char', 0.95, 3);
    line(ctx, 'char', 2, [[-90, -6], [42, -6]]); line(ctx, 'char', 2, [[-90, 6], [42, 6]]);
    ctx.fillStyle = INK.char; ctx.beginPath(); ctx.arc(-90, 0, 6, Math.PI / 2, Math.PI * 1.5); ctx.fill();
  };
}
function brushOver(d, s) {
  return function (ctx) {
    ctx.fillStyle = INK.char;
    ctx.beginPath(); ctx.moveTo(42, -7); ctx.lineTo(68, -12); ctx.lineTo(68, 12); ctx.lineTo(42, 7); ctx.closePath(); ctx.fill();
    knock(ctx, 1.4, [[48, -6], [62, -9]]); knock(ctx, 1.2, [[52, 5], [64, 7]]);
    var n = 16;
    for (var i = 0; i < n; i++) {
      var y0 = -11 + 22 * i / (n - 1);
      var tipx = 112 - Math.abs(d) * 0.35 - s * 4, tipy = y0 * (1 + s * 0.55) + d;
      var cx = 92, cy = y0 * (1 + s * 0.2) + d * 0.25;
      ctx.strokeStyle = INK.char; ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.moveTo(68, y0); ctx.quadraticCurveTo(cx, cy, tipx, tipy); ctx.stroke();
      var mx = lerp(lerp(68, cx, 0.62), lerp(cx, tipx, 0.62), 0.62), my = lerp(lerp(y0, cy, 0.62), lerp(cy, tipy, 0.62), 0.62);
      ctx.strokeStyle = INK.coral; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tipx, tipy); ctx.stroke();
    }
  };
}
var BRUSH_LEN = 110;

/* a galvanised watering can with a rose on the spout */
function canUnder(tilt) {
  return function (ctx) {
    ctx.save(); ctx.translate(30, 34); ctx.rotate(tilt);
    halftone(ctx, -40, -10, 92, 62, 'teal', 0.9, 4);
    line(ctx, 'teal', 3, [[-40, -10], [52, -10], [52, 52], [-40, 52], [-40, -10]]);
    knock(ctx, 2, [[-30, 2], [-30, 44]]); knock(ctx, 1.5, [[-22, 4], [-22, 40]]);
    line(ctx, 'teal', 4, [[-40, 0], [-56, -8]]);
    line(ctx, 'teal', 6, [[48, 40], [118, -6]]);
    ctx.save(); ctx.translate(122, -9); ctx.rotate(-0.6);
    ctx.fillStyle = INK.teal; ctx.beginPath(); ctx.ellipse(0, 0, 6, 14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();
  };
}

/* a traditional kafeneio chair: turned wooden frame, two bowed back rails, woven rush seat */
function chair(ctx, x, fl, s) {
  var L = function (pts, lw) { line(ctx, 'teal', lw, pts.map(function (p) { return [x + p[0] * s, fl + p[1] * s]; })); };
  /* back legs, running up into the back posts */
  L([[-0.24, -0.1], [-0.25, -0.55], [-0.27, -1.0]], 6);
  L([[0.24, -0.1], [0.25, -0.55], [0.27, -1.0]], 6);
  ctx.fillStyle = INK.teal;
  [[-0.27, -1.02], [0.27, -1.02]].forEach(function (p) { ctx.beginPath(); ctx.arc(x + p[0] * s, fl + p[1] * s, 5, 0, Math.PI * 2); ctx.fill(); });
  /* bowed back rails */
  [-0.92, -0.76].forEach(function (yy, i) {
    var pts = [];
    for (var q = 0; q <= 12; q++) { var u = q / 12; pts.push([lerp(-0.265, 0.265, u), yy + 0.035 * Math.sin(u * Math.PI)]); }
    L(pts, i === 0 ? 9 : 6);
  });
  /* rear stretchers */
  L([[-0.24, -0.22], [0.24, -0.22]], 3);
  /* the woven seat */
  var sx0 = x - 0.31 * s, sx1 = x + 0.31 * s, bx0 = x - 0.25 * s, bx1 = x + 0.25 * s, fy = fl - 0.45 * s, by = fl - 0.55 * s;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(bx0, by); ctx.lineTo(bx1, by); ctx.lineTo(sx1, fy); ctx.lineTo(sx0, fy); ctx.closePath();
  ctx.clip();
  halftone(ctx, sx0, by, sx1 - sx0, fy - by, 'teal', 0.55, 4);
  ctx.strokeStyle = INK.teal; ctx.lineWidth = 1.2;
  for (var w = -0.6; w <= 0.6; w += 0.06) {
    ctx.beginPath(); ctx.moveTo(x + w * s, by); ctx.lineTo(x + (w - 0.08) * s, fy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w * s, by); ctx.lineTo(x + (w + 0.08) * s, fy); ctx.stroke();
  }
  ctx.restore();
  L([[-0.25, -0.55], [0.25, -0.55], [0.31, -0.45], [-0.31, -0.45], [-0.25, -0.55]], 3);
  L([[-0.31, -0.45], [0.31, -0.45]], 6);
  /* front legs with turned rings, and stretchers */
  [-0.29, 0.29].forEach(function (lx) {
    L([[lx, -0.45], [lx * 0.97, 0]], 7);
    [-0.33, -0.12].forEach(function (ry) { ctx.fillStyle = INK.teal; ctx.beginPath(); ctx.ellipse(x + lx * 0.985 * s, fl + ry * s, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill(); });
    knock(ctx, 1.2, [[x + (lx - 0.012) * s, fl - 0.42 * s], [x + (lx - 0.012) * s, fl - 0.05 * s]]);
  });
  L([[-0.28, -0.15], [0.28, -0.15]], 4);
  L([[-0.29, -0.2], [-0.24, -0.25]], 3); L([[0.29, -0.2], [0.24, -0.25]], 3);
}


/* ---- 8b: no hands. Everything arrives on its own, each in its own way; then a brush,
   working alone, paints over the grey wall in the last 2 seconds. Real-time clock, 8 s. ---- */
function freeBrush(ctx, tip, ang, d, s, alpha, stretch) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(tip[0], tip[1]); ctx.rotate(ang); ctx.scale(1.35, 1.35);
  if (stretch) ctx.scale(stretch[0], stretch[1]);
  ctx.translate(-BRUSH_LEN, 0);
  /* soft shadow on the wall: the brush floats a little in front of it */
  ctx.save(); ctx.globalAlpha *= 0.14; ctx.fillStyle = INK.char;
  ctx.translate(10, 16); ctx.fillRect(-170, -6, 280, 12); ctx.restore();
  /* a long handle with a hanging hole, then the ferrule and bristles */
  halftone(ctx, -170, -7, 212, 14, 'char', 0.95, 3);
  line(ctx, 'char', 2, [[-170, -7], [42, -6]]); line(ctx, 'char', 2, [[-170, 7], [42, 6]]);
  ctx.fillStyle = INK.char; ctx.beginPath(); ctx.arc(-170, 0, 7, Math.PI / 2, Math.PI * 1.5); ctx.fill();
  knock(ctx, 3, [[-150, -1], [-140, -1]]);
  knock(ctx, 1.2, [[-120, -3], [20, -3]]);
  brushOver(d, s)(ctx);
  ctx.restore();
}

function sceneDraw(ctx, W, H, dpr, t, w, self) {
  /* printed at 12 fps; the black-hole ending runs smooth so the pull reads as motion, not a fade */
  var smooth = t > 7.4, fps = smooth ? 60 : FPS;
  var fi = Math.floor(t * fps);
  var key = smooth ? 100000 + fi : fi;
  if (self.lastKey === key) return {};
  self.lastKey = key;
  var tq = Math.min(DUR, fi / fps), tPrev = Math.max(0, tq - 1 / fps);
  if (smooth) fi = Math.floor(t * FPS);
  function off(ink, k) { var o = OFF[ink]; return [o[0] + (hash(fi * 3 + k) - 0.5) * 2.2, o[1] + (hash(fi * 7 + k + 1) - 0.5) * 2.2]; }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  var camX = 0.5 * W * ease((tq - 0.5) / 3.8), pb = ease((tq - 4.0) / 0.7);
  var cx = lerp(camX + W / 2, 0.72 * W, pb), z = lerp(1, 0.68, pb) * (1 - 0.07 * ease((tq - 6.2) / 1.2));
  function S(x, y) { return [(x - cx) * z + W / 2, (y - H / 2) * z + H / 2]; }
  var sceneA = 1 - ease((tq - 6.4) / 0.95); /* the street dissolves slowly while the logo fades in */
  var print = function (k) { return easeOut((tq - k * 0.15) / 0.3); };

  var y0s = 0.13 * H, sag = 0.05 * H, sx0 = 0.6 * W, sx1 = 1.12 * W, wire = [];
  for (var q = 0; q <= 40; q++) { var u = q / 40; wire.push([lerp(sx0, sx1, u), y0s + sag * 4 * u * (1 - u)]); }
  var pBulb = clamp((tq - 1.7) / 0.8);

  /* the brush: three slow strokes, 4.55–6.5 */
  var P = { x: 0.05 * W, y: 0.2 * H, w: 0.33 * W, h: 0.6 * H };
  var STR = [[4.7, 5.22], [5.32, 5.84], [5.94, 6.46]];
  function brushTip(tt) {
    var enter = [P.x + P.w + 0.25 * W, P.y + 0.75 * H];
    if (tt < STR[0][0]) { var ek = ease((tt - 4.45) / 0.25); return { p: [lerp(enter[0], P.x - 12, ek), lerp(enter[1], P.y + P.h / 6, ek)], press: 0, a: ek }; }
    for (var b = 0; b < 3; b++) {
      var a0 = STR[b][0], a1 = STR[b][1], gapEnd = b < 2 ? STR[b + 1][0] : a1 + 0.4;
      var yc = P.y + (b + 0.5) * P.h / 3, dir = b % 2 === 0 ? 1 : -1;
      if (tt >= a0 && tt <= a1) {
        var k = (tt - a0) / (a1 - a0), kk = k * k * (3 - 2 * k) * 0.4 + k * 0.6;
        return { p: [dir > 0 ? P.x + P.w * kk : P.x + P.w * (1 - kk), yc + Math.sin(tt * 23) * 4 + Math.sin(tt * 9) * 5], press: Math.sin(Math.PI * clamp(k * 1.15)) * 0.7 + 0.3, a: 1 };
      }
      if (tt > a1 && tt < gapEnd) {
        var gk = ease((tt - a1) / (gapEnd - a1)), ex = dir > 0 ? P.x + P.w : P.x;
        if (b === 2) return { p: [ex + gk * 0.3 * W, yc - gk * 0.5 * H], press: 0, a: 1 - gk };
        return { p: [ex + dir * 16 * Math.sin(gk * Math.PI), lerp(yc, yc + P.h / 3, gk) - 0.03 * H * Math.sin(gk * Math.PI)], press: 0.05, a: 1 };
      }
    }
    return { p: [P.x + P.w + 0.3 * W, P.y - 0.3 * H], press: 0, a: 0 };
  }

  if (sceneA > 0) {
    ctx.save();
    ctx.globalAlpha = sceneA;
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - cx * z), dpr * (H / 2 - H / 2 * z));
    ctx.globalCompositeOperation = 'multiply';
    var o = off('char', 1), ot = off('teal', 3), oc = off('coral', 2);
    ctx.globalAlpha = sceneA * print(0);
    ctx.drawImage(w.facade, w.fx0 + o[0], o[1], w.facade.width, w.facade.height);
    ctx.globalAlpha = sceneA * print(1);

    /* --- the grey wall and its words --- */
    ctx.save(); ctx.translate(o[0], o[1]);
    paper(ctx, P.x, P.y, P.w, P.h);
    halftone(ctx, P.x, P.y, P.w, P.h, 'char', 0.6, 6);
    line(ctx, 'char', 2.5, [[P.x + 0.05 * W, P.y + 0.08 * H], [P.x + 0.09 * W, P.y + 0.13 * H], [P.x + 0.06 * W, P.y + 0.2 * H]]);
    var wallDone = tq >= STR[2][1];
    if (!wallDone) drawWords(ctx, P, H); /* once painted over, the words are gone for good */
    ctx.restore();
    var streaks = [];
    for (var b = 0; b < 3; b++) {
      var k = clamp((tq - STR[b][0]) / (STR[b][1] - STR[b][0]));
      if (k <= 0) continue;
      var kk = k * k * (3 - 2 * k) * 0.4 + k * 0.6, dir = b % 2 === 0 ? 1 : -1, by = P.y + b * P.h / 3 - 4, bh = P.h / 3 + 8;
      for (var sy = 0; sy < bh; sy += 3) {
        var id = b * 997 + sy, ragged = hash(id) * Math.min(46, P.w * kk) * (k < 1 ? 1 : 0.35);
        var len = Math.max(0, P.w * kk - ragged - hash(id + 5) * 10), lead = 6 + hash(id + 9) * 14;
        if ((b === 0 && sy < 9 || b === 2 && sy > bh - 9) && hash(id + 2) < 0.5) continue;
        streaks.push([dir > 0 ? P.x + lead : P.x + P.w - lead - len, by + sy, len, 3]);
      }
    }
    if (streaks.length) {
      ctx.save(); ctx.beginPath();
      if (wallDone) ctx.rect(P.x - 2, P.y - 4, P.w + 4, P.h + 8);
      else streaks.forEach(function (r) { ctx.rect(r[0], r[1], r[2], r[3]); });
      ctx.clip();
      paper(ctx, P.x - 20, P.y - 20, P.w + 40, P.h + 40);
      ctx.translate(oc[0], oc[1]);
      halftone(ctx, P.x - 20, P.y - 10, P.w + 40, P.h + 20, 'coral', 0.82, 5);
      ctx.strokeStyle = INK.coral; ctx.lineWidth = 1.1;
      for (var bl = 0; bl < streaks.length; bl += 2) {
        if (hash(bl * 1.3) < 0.55) continue;
        var r = streaks[bl]; ctx.beginPath(); ctx.moveTo(r[0], r[1] + 1.5); ctx.lineTo(r[0] + r[2], r[1] + 1.5); ctx.stroke();
      }
      ctx.restore();
    }

    /* --- the window: the ΑΔΡΑΝΕΙΑ sign curls at a corner, lets go and flutters down (0.7–1.6) --- */
    var Wn = { x: 0.43 * W, y: 0.28 * H, w: 0.2 * W, h: 0.34 * H };
    paper(ctx, Wn.x - 10, Wn.y - 10, Wn.w + 20, Wn.h + 20);
    ctx.save(); ctx.translate(o[0], o[1]);
    ctx.save(); ctx.beginPath(); ctx.rect(Wn.x, Wn.y, Wn.w, Wn.h); ctx.clip();
    halftone(ctx, Wn.x, Wn.y, Wn.w, Wn.h, 'char', 0.2, 6);
    ctx.strokeStyle = INK.char; ctx.lineWidth = 1.3;
    for (var hx = -Wn.h; hx < Wn.w; hx += 26) { ctx.beginPath(); ctx.moveTo(Wn.x + hx, Wn.y + Wn.h); ctx.lineTo(Wn.x + hx + Wn.h * 0.45, Wn.y); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = INK.char; ctx.lineWidth = 8; ctx.strokeRect(Wn.x, Wn.y, Wn.w, Wn.h);
    ctx.lineWidth = 2; ctx.strokeRect(Wn.x + 9, Wn.y + 9, Wn.w - 18, Wn.h - 18);
    line(ctx, 'char', 6, [[Wn.x + Wn.w / 2, Wn.y], [Wn.x + Wn.w / 2, Wn.y + Wn.h]]);
    line(ctx, 'char', 6, [[Wn.x, Wn.y + Wn.h * 0.3], [Wn.x + Wn.w, Wn.y + Wn.h * 0.3]]);
    halftone(ctx, Wn.x - 16, Wn.y + Wn.h + 4, Wn.w + 32, 0.022 * H, 'char', 0.4, 4);
    ctx.strokeRect(Wn.x - 16, Wn.y + Wn.h + 4, Wn.w + 32, 0.022 * H);
    var sw = 0.14 * W, sh = 0.1 * H, scx = Wn.x + Wn.w / 2, scy = Wn.y + Wn.h * 0.6;
    var curl = easeOut((tq - 0.7) / 0.3) * 34, fall = ease((tq - 1.0) / 0.65);
    if (fall < 1) {
      ctx.save();
      ctx.translate(scx + Math.sin(fall * 7) * 0.035 * W * fall, scy + fall * fall * 0.75 * H);
      ctx.rotate(Math.sin(fall * 9) * 0.35 * fall);
      ctx.beginPath();
      ctx.moveTo(-sw / 2, -sh / 2); ctx.lineTo(sw / 2 - curl, -sh / 2); ctx.lineTo(sw / 2, -sh / 2 + curl); ctx.lineTo(sw / 2, sh / 2); ctx.lineTo(-sw / 2, sh / 2); ctx.closePath();
      var gco = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = PAPER; ctx.fill(); ctx.globalCompositeOperation = gco;
      ctx.save(); ctx.clip(); halftone(ctx, -sw / 2, -sh / 2, sw, sh, 'char', 0.2, 5); ctx.restore();
      ctx.strokeStyle = INK.char; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.lineWidth = 1.2; ctx.strokeRect(-sw / 2 + 7, -sh / 2 + 7, sw - 14, sh - 14);
      ctx.fillStyle = INK.char; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 ' + (0.034 * H).toFixed(1) + 'px "Arial Nova", Arial, sans-serif';
      ctx.fillText(TXT().dormant, 0, 1);
      if (curl > 1) { /* the curled-back corner */
        ctx.beginPath(); ctx.moveTo(sw / 2 - curl, -sh / 2); ctx.lineTo(sw / 2, -sh / 2 + curl); ctx.lineTo(sw / 2 - curl * 0.8, -sh / 2 + curl * 0.8); ctx.closePath();
        halftone(ctx, sw / 2 - curl, -sh / 2, curl, curl, 'char', 0.55, 3); ctx.stroke();
      }
      ctx.globalAlpha *= 0.45;
      if (fall === 0) { ctx.fillRect(-sw / 2 - 12, -sh / 2 - 6, 26, 14); ctx.fillRect(sw / 2 - 14, sh / 2 - 8, 26, 14); }
      ctx.fillRect(-sw / 2 - 12, sh / 2 - 8, 26, 14);
      ctx.restore();
    }
    ctx.restore();

    /* --- interior --- */
    var O = { x: 0.66 * W, y: 0.235 * H, w: 0.4 * W, h: 0.625 * H };
    paper(ctx, O.x, O.y, O.w, O.h);
    ctx.save(); ctx.translate(ot[0], ot[1]);
    halftone(ctx, O.x, O.y, O.w, 0.5 * H, 'teal', 0.26, 7);
    line(ctx, 'teal', 3, [[O.x, 0.735 * H], [O.x + O.w, 0.735 * H]]);
    for (var ft = 0; ft < 8; ft++) line(ctx, 'teal', 1.5, [[O.x + O.w * (ft + 0.5) / 8, 0.735 * H], [O.x + O.w * ((ft + 0.5) / 8 - 0.5) * 1.4 + O.w / 2, 0.86 * H]]);
    line(ctx, 'teal', 1.5, [[O.x, 0.79 * H], [O.x + O.w, 0.79 * H]]);
    ctx.lineWidth = 3; ctx.strokeStyle = INK.teal;
    ctx.strokeRect(O.x + 0.03 * W, O.y + 0.06 * H, 0.07 * W, 0.12 * H);
    halftone(ctx, O.x + 0.04 * W, O.y + 0.075 * H, 0.05 * W, 0.09 * H, 'teal', 0.6, 5);
    ctx.strokeRect(O.x + 0.32 * W, O.y + 0.05 * H, 0.05 * W, 0.07 * H);
    ctx.restore();

    /* --- books fly in from the right in an arc, spinning into place (2.8–3.6) --- */
    var shelfY = 0.5 * H;
    ctx.save(); ctx.translate(o[0], o[1]);
    line(ctx, 'char', 7, [[0.69 * W, shelfY], [1.03 * W, shelfY]]);
    [0.71, 1.01].forEach(function (bx2) { line(ctx, 'char', 4, [[bx2 * W, shelfY], [bx2 * W, shelfY + 0.035 * H], [bx2 * W + 0.02 * W, shelfY]]); });
    ctx.restore();
    for (var bk = 0; bk < w.books.length; bk++) {
      var kb = easeOut((tq - 2.8 - bk * 0.04) / 0.28);
      if (kb <= 0) continue;
      var B = w.books[bk], ob = off(B.ink, 10 + bk % 3);
      var fx0 = B.x + 0.45 * W, fy0 = shelfY - 0.32 * H;
      var bxp = lerp(fx0, B.x, kb), byp = lerp(fy0, shelfY - 3.5, kb) - Math.sin(kb * Math.PI) * 0.12 * H;
      ctx.save(); ctx.translate(ob[0] + bxp, ob[1] + byp);
      ctx.rotate((1 - kb) * 4.5 - B.lean * kb);
      halftone(ctx, 0, -B.h, B.w, B.h, B.ink, 0.88, 4);
      ctx.strokeStyle = INK[B.ink]; ctx.lineWidth = 1.5; ctx.strokeRect(0, -B.h, B.w, B.h);
      knock(ctx, 1.5, [[2, -B.h * 0.82], [B.w - 2, -B.h * 0.82]]);
      knock(ctx, 1.5, [[2, -B.h * 0.2], [B.w - 2, -B.h * 0.2]]);
      knock(ctx, 1, [[B.w * 0.5, -B.h * 0.65], [B.w * 0.5, -B.h * 0.35]]);
      ctx.restore();
    }

    /* --- chairs, each its own way: slides in, drops and bounces, unfolds up from the floor (2.2–3.1) --- */
    for (var c = 0; c < 3; c++) {
      var chx = (0.76 + c * 0.12) * W, s = 0.27 * H, fl = 0.862 * H, t0 = 2.2 + c * 0.28;
      if (tq < t0) continue;
      ctx.save(); ctx.translate(ot[0], ot[1]);
      var kc;
      if (c === 0) { kc = easeOut((tq - t0) / 0.4); ctx.translate(chx - (1 - kc) * 0.32 * W, fl); ctx.rotate(-(1 - kc) * 0.12); }
      else if (c === 1) { kc = clamp((tq - t0) / 0.45); var bounce = Math.abs(Math.cos(kc * Math.PI * 2.5)) * Math.pow(1 - kc, 2); ctx.translate(chx, fl - (kc < 0.2 ? (1 - kc / 0.2) * 0.45 * H : bounce * 0.12 * H)); }
      else { kc = backOut((tq - t0) / 0.4); ctx.translate(chx, fl); ctx.scale(1, Math.max(0.02, kc)); }
      ctx.globalAlpha *= 0.25; ctx.fillStyle = INK.teal; ctx.beginPath(); ctx.ellipse(0, 0, 0.33 * s, 4, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha /= 0.25;
      chair(ctx, 0, 0, s);
      ctx.restore();
    }

    /* --- the shutter rolls itself up, in jolts (1.0–1.9) --- */
    var up = ease((tq - 1.0) / 0.9);
    up = clamp(up + 0.025 * Math.sin(up * 26) * (1 - up));
    var sb = lerp(O.y + O.h, O.y, up);
    if (sb > O.y + 1) {
      ctx.save(); ctx.beginPath(); ctx.rect(O.x, O.y, O.w, sb - O.y); ctx.clip();
      paper(ctx, O.x, O.y, O.w, O.h);
      ctx.translate(o[0], o[1]);
      halftone(ctx, O.x, O.y, O.w, O.h, 'char', 0.5, 6);
      ctx.strokeStyle = INK.char;
      for (var sy2 = sb; sy2 > O.y; sy2 -= 11) { ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(O.x, sy2); ctx.lineTo(O.x + O.w, sy2); ctx.stroke(); knock(ctx, 1.2, [[O.x, sy2 - 4], [O.x + O.w, sy2 - 4]]); }
      var tag = function (pts, lw) { line(ctx, 'char', lw, pts.map(function (p) { return [O.x + p[0] * O.w, sb - p[1] * O.h]; })); };
      tag([[0.08, 0.35], [0.12, 0.52], [0.16, 0.36], [0.2, 0.5], [0.24, 0.33], [0.3, 0.47], [0.33, 0.31]], 9);
      tag([[0.07, 0.29], [0.36, 0.27]], 4);
      tag([[0.45, 0.62], [0.5, 0.72], [0.55, 0.56], [0.6, 0.7], [0.64, 0.57], [0.7, 0.69], [0.75, 0.58], [0.8, 0.66]], 10);
      tag([[0.58, 0.24], [0.63, 0.32], [0.68, 0.2], [0.73, 0.3], [0.8, 0.19], [0.88, 0.27]], 7);
      ctx.restore();
      ctx.save(); ctx.translate(o[0], o[1]);
      ctx.fillStyle = INK.char; ctx.fillRect(O.x, sb - 8, O.w, 14);
      knock(ctx, 1.4, [[O.x + 4, sb - 4], [O.x + O.w - 4, sb - 4]]);
      var lockDrop = ease((tq - 0.9) / 0.3);
      ctx.fillRect(O.x + O.w / 2 - 22, sb - 4, 10, 18);
      if (lockDrop < 1) {
        ctx.save(); ctx.translate(O.x + O.w / 2 + 6, sb + 22 + lockDrop * 0.4 * H); ctx.rotate(lockDrop * 2.4);
        ctx.strokeStyle = INK.char; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, lockDrop > 0 ? Math.PI * 1.6 : 0); ctx.stroke();
        ctx.fillRect(-12, 0, 24, 20); knock(ctx, 1.5, [[0, 6], [0, 13]]);
        ctx.restore();
      }
      ctx.restore();
    }
    halftone(ctx, O.x - 8, O.y - 0.04 * H, O.w + 16, 0.04 * H, 'char', 0.9, 5);
    line(ctx, 'char', 2, [[O.x - 8, O.y - 0.02 * H], [O.x + O.w + 8, O.y - 0.02 * H]]);
    line(ctx, 'char', 5, [[O.x, O.y], [O.x, O.y + O.h]]); line(ctx, 'char', 5, [[O.x + O.w, O.y], [O.x + O.w, O.y + O.h]]);

    /* --- the door: ΕΛΑ ΚΙ ΕΣΥ! unrolls like a scroll, then the tape stamps on (3.3–3.9) --- */
    var D = { x: 1.1 * W, y: 0.28 * H, w: 0.18 * W, h: 0.58 * H };
    paper(ctx, D.x - 8, D.y - 8, D.w + 16, D.h + 8);
    ctx.save(); ctx.translate(o[0], o[1]);
    ctx.save(); ctx.beginPath(); ctx.rect(D.x, D.y, D.w, D.h); ctx.clip();
    halftone(ctx, D.x, D.y, D.w, D.h, 'char', 0.18, 6);
    ctx.strokeStyle = INK.char; ctx.lineWidth = 1.3;
    for (var dx2 = -D.h; dx2 < D.w; dx2 += 26) { ctx.beginPath(); ctx.moveTo(D.x + dx2, D.y + D.h); ctx.lineTo(D.x + dx2 + D.h * 0.45, D.y); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = INK.char; ctx.lineWidth = 9; ctx.strokeRect(D.x, D.y, D.w, D.h);
    ctx.lineWidth = 2; ctx.strokeRect(D.x + 12, D.y + 12, D.w - 24, D.h - 24);
    halftone(ctx, D.x + 5, D.y + D.h - 0.09 * H, D.w - 10, 0.09 * H, 'char', 0.75, 5);
    line(ctx, 'char', 6, [[D.x + 5, D.y + 0.6 * D.h], [D.x + D.w - 5, D.y + 0.6 * D.h]]);
    line(ctx, 'char', 7, [[D.x + D.w - 0.022 * W, D.y + 0.36 * H], [D.x + D.w - 0.022 * W, D.y + 0.44 * H]]);
    ctx.fillStyle = INK.char; [0.12, 0.85].forEach(function (hy) { ctx.fillRect(D.x - 4, D.y + hy * D.h, 8, 18); });
    ctx.restore();
    var gw = 0.14 * W, gh = 0.12 * H, gx = D.x + (D.w - gw) / 2, gy = D.y + 0.09 * H;
    var un = easeOut((tq - 3.3) / 0.4);
    if (un > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(gx - 4, gy - 4, gw + 8, gh * un + 4); ctx.clip();
      paper(ctx, gx, gy, gw, gh);
      ctx.translate(o[0], o[1]);
      ctx.strokeStyle = INK.char; ctx.lineWidth = 2.5; ctx.strokeRect(gx, gy, gw, gh);
      ctx.lineWidth = 1.2; ctx.strokeRect(gx + 6, gy + 6, gw - 12, gh - 12);
      ctx.fillStyle = INK.char; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 ' + (0.03 * H).toFixed(1) + 'px "Arial Nova", Arial, sans-serif';
            ctx.font = '800 ' + (0.034 * H).toFixed(1) + 'px "Arial Nova", Arial, sans-serif';
      ctx.fillText(TXT().join, gx + gw / 2, gy + gh * 0.53);
      ctx.restore();
      if (un < 1) { ctx.save(); ctx.translate(o[0], o[1]); halftone(ctx, gx - 3, gy + gh * un - 6, gw + 6, 12, 'char', 0.5, 3); ctx.strokeStyle = INK.char; ctx.lineWidth = 2; ctx.strokeRect(gx - 3, gy + gh * un - 6, gw + 6, 12); ctx.restore(); }
      var corners = [[gx, gy], [gx + gw, gy], [gx + gw, gy + gh], [gx, gy + gh]];
      ctx.save(); ctx.translate(oc[0], oc[1]);
      for (var tp = 0; tp < 4; tp++) {
        var tk = backOut((tq - 3.65 - tp * 0.07) / 0.16);
        if (tk <= 0) continue;
        ctx.save(); ctx.translate(corners[tp][0], corners[tp][1]); ctx.rotate(tp % 2 ? 0.7 : -0.7); ctx.scale(tk * (1 + (1 - Math.min(1, tk)) * 0.6), tk);
        halftone(ctx, -20, -8, 40, 16, 'coral', 1, 3);
        ctx.restore();
      }
      ctx.restore();
    }

    /* --- the pot: the dead stick crumbles, a shoot spirals up, leaves unfurl, the flower opens (3.7–4.5) --- */
    var px = 1.42 * W, fl2 = 0.862 * H, ph = 0.1 * H, pw = 0.034 * W;
    ctx.save(); ctx.translate(o[0], o[1]);
    halftone(ctx, px - pw * 1.3, fl2 - 8, pw * 2.6, 8, 'char', 0.9, 3);
    ctx.beginPath(); ctx.moveTo(px - pw * 0.8, fl2 - 8); ctx.lineTo(px + pw * 0.8, fl2 - 8); ctx.lineTo(px + pw, fl2 - ph); ctx.lineTo(px - pw, fl2 - ph); ctx.closePath();
    ctx.save(); ctx.clip(); halftone(ctx, px - pw, fl2 - ph, pw * 2, ph, 'char', 0.62, 5); ctx.restore();
    ctx.strokeStyle = INK.char; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = INK.char; ctx.fillRect(px - pw * 1.12, fl2 - ph - 0.018 * H, pw * 2.24, 0.018 * H);
    knock(ctx, 1.5, [[px - pw * 0.6, fl2 - ph + 8], [px - pw * 0.5, fl2 - 14]]);
    ctx.restore();
    var rim = fl2 - ph - 0.018 * H, crumble = clamp((tq - 3.7) / 0.25);
    if (crumble < 1) {
      ctx.save(); ctx.translate(o[0], o[1]); ctx.globalAlpha *= 1 - crumble;
      line(ctx, 'char', 3, [[px, rim], [px + 6, rim - 0.05 * H * (1 - crumble)], [px - 5, rim - 0.09 * H * (1 - crumble)]]);
      ctx.fillStyle = INK.char; for (var cr = 0; cr < 6; cr++) ctx.fillRect(px - 10 + hash(cr) * 20, rim - 0.06 * H + crumble * 0.06 * H * (0.5 + hash(cr + 4)), 3, 3);
      ctx.restore();
    }
    var grow = easeOut((tq - 3.85) / 0.45);
    if (grow > 0) {
      ctx.save(); ctx.translate(ot[0], ot[1]);
      var stemTop = rim - 0.17 * H * grow;
      var stem = []; for (var st = 0; st <= 12; st++) { var su = st / 12; stem.push([px + Math.sin(su * 6 + (1 - grow) * 4) * 7 * (1 - su * 0.4), lerp(rim, stemTop, su)]); }
      line(ctx, 'teal', 5, stem);
      [[0.3, -1], [0.45, 1], [0.6, -1], [0.75, 1], [0.88, -1]].forEach(function (lv, li) {
        var lk = backOut((grow - 0.25 - li * 0.1) / 0.3); if (lk <= 0) return;
        var si = Math.round(lv[0] * 12), lx = stem[si][0], ly = stem[si][1];
        ctx.save(); ctx.translate(lx, ly); ctx.rotate(lv[1] * (0.6 + (1 - Math.min(1, lk)) * 0.8));
        ctx.fillStyle = INK.teal;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(lv[1] * 16 * lk, -14 * lk, lv[1] * 34 * lk, 0); ctx.quadraticCurveTo(lv[1] * 16 * lk, 10 * lk, 0, 0); ctx.fill();
        knock(ctx, 1, [[lv[1] * 3 * lk, 0], [lv[1] * 28 * lk, -1]]);
        ctx.restore();
      });
      ctx.restore();
      var fk = easeOut((tq - 4.25) / 0.3), tipS = stem[12];
      if (fk > 0) {
        ctx.save(); ctx.translate(oc[0], oc[1]);
        ctx.fillStyle = INK.coral;
        for (var pt = 0; pt < 6; pt++) {
          var pa = pt * Math.PI / 3 + 0.3 + (1 - fk) * 1.2;
          ctx.beginPath(); ctx.ellipse(tipS[0] + Math.cos(pa) * 11 * fk, tipS[1] + Math.sin(pa) * 11 * fk, 9 * fk + 1, 5.5 * fk + 1, pa, 0, Math.PI * 2); ctx.fill();
        }
        halftone(ctx, tipS[0] - 30 * fk, tipS[1] - 30 * fk, 60 * fk, 60 * fk, 'coral', 0.35, 5);
        ctx.restore();
        ctx.fillStyle = INK.char; ctx.beginPath(); ctx.arc(tipS[0] + o[0], tipS[1] + o[1], 5 * fk, 0, Math.PI * 2); ctx.fill();
      }
    }

    /* --- bulbs: the wire draws itself, each bulb flickers before it holds (1.7–2.6) --- */
    var nW = Math.max(1, Math.round(pBulb * 40));
    if (pBulb > 0) line(ctx, 'char', 2.4, wire.slice(0, nW + 1).map(function (p) { return [p[0] + o[0], p[1] + o[1]]; }));
    for (var j = 0; j < 9; j++) {
      var uj = (j + 0.5) / 9;
      if (uj > pBulb) break;
      var bxj = lerp(sx0, sx1, uj), byj = y0s + sag * 4 * uj * (1 - uj);
      var lit = clamp((pBulb - uj) * 5);
      if (lit > 0 && lit < 1 && hash(fi * 13 + j) < 0.45) lit = 0.1;
      var swing = Math.sin(tq * 7 + j) * 2 * (1 - lit * 0.6);
      ctx.save(); ctx.translate(o[0], o[1]);
      line(ctx, 'char', 1.8, [[bxj, byj], [bxj + swing, byj + 12]]);
      ctx.fillStyle = INK.char; ctx.fillRect(bxj + swing - 5, byj + 12, 10, 10);
      knock(ctx, 1, [[bxj + swing - 5, byj + 16], [bxj + swing + 5, byj + 16]]);
      ctx.restore();
      ctx.save(); ctx.translate(oc[0], oc[1]);
      if (lit > 0.2) halftone(ctx, bxj + swing - 30, byj - 4, 60, 64, 'coral', 0.5 * lit, 5);
      ctx.strokeStyle = INK.coral; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(bxj + swing, byj + 33, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha *= lit; ctx.fillStyle = INK.coral; ctx.beginPath(); ctx.arc(bxj + swing, byj + 33, 8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  /* the brush leaves the wall, flies to centre and paints the line under the logo */
  var UA = [W / 2 - 95, H / 2], UB = [W / 2 + 95, H / 2], U0 = 6.95, U1 = 7.45;
  function brushScreen(tt) {
    var wallEnd = STR[2][1];
    if (tt <= wallEnd) {
      var b0 = brushTip(tt);
      return { p: S(b0.p[0], b0.p[1]), press: b0.press, a: b0.a, sc: 1.35 * z, ang: -2.25 + (b0.p[1] - (P.y + P.h / 2)) / H * 0.4 };
    }
    var endS = S(P.x, P.y + 2.5 * P.h / 3);
    if (tt < U0) {
      var k = ease((tt - wallEnd) / (U0 - wallEnd));
      return { p: [lerp(endS[0], UA[0] - 10, k), lerp(endS[1], UA[1] - 4, k) - Math.sin(k * Math.PI) * 0.09 * H], press: 0.05, a: 1, sc: lerp(1.35 * z, 1.05, k), ang: -2.25 + Math.sin(k * Math.PI) * 0.25 };
    }
    if (tt <= U1) {
      var ku = (tt - U0) / (U1 - U0), kk = ku * ku * (3 - 2 * ku) * 0.5 + ku * 0.5;
      return { p: [lerp(UA[0], UB[0], kk), UA[1] + Math.sin(tt * 21) * 1.2], press: Math.sin(Math.PI * clamp(ku * 1.1)) * 0.6 + 0.35, a: 1, sc: 1.05, ang: -2.3 };
    }
    /* sucked into the end of the line like a black hole: it spins, stretches toward the point and collapses */
    var ke = clamp((tt - U1) / 0.5), kp = ke * ke;
    return { p: [UB[0], UB[1]], press: 0.35 * (1 - ke), a: ke < 1 ? 1 : 0, sc: 1.05 * Math.pow(1 - ke, 1.6), ang: -2.3 - kp * 9, stretch: [1 + ke * 1.6, Math.max(0.05, 1 - ke * 0.85)], hole: ke };
  }

  /* the painted underline: dry-brush streaks with ragged ends */
  var ku2 = clamp((tq - U0) / (U1 - U0));
  if (ku2 > 0) {
    var kk2 = ku2 * ku2 * (3 - 2 * ku2) * 0.5 + ku2 * 0.5, Lfull = UB[0] - UA[0];
    ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 1;
    var oc3 = off('coral', 9);
    ctx.strokeStyle = INK.coral; ctx.lineCap = 'round';
    /* ΙΔΙΟ ΠΑΧΟΣ ΜΕ ΤΙΣ ΑΛΛΕΣ ΔΥΟ ΣΚΗΝΕΣ.
       Οι πινελιές απλώνονταν από -4 ώς +4 — μπάντα σχεδόν 10px, ενώ ο
       χάρτης και το scratchboard τελειώνουν σε μία γραμμή 3px. Στην
       εναλλαγή σκηνών φαινόταν σαν άλλη γραμμή, και στην έξοδο ο δείκτης
       (3px) εμφανιζόταν ξαφνικά λεπτότερος. Το ΕΥΡΟΣ μίκρυνε· ο χαρακτήρας
       του στεγνού πινέλου —πολλές πινελιές, κουρελιασμένες άκρες— μένει.
       Το SPREAD είναι ΜΙΑ σταθερά: η απόσβεση παρακάτω διαιρεί με αυτήν. */
    var SPREAD = 1.3;
    for (var sl = -SPREAD; sl <= SPREAD; sl += SPREAD / 2) {
      var hid = Math.round((sl + 5) * 10);
      var ragged = hash(hid) * Math.min(18, Lfull * kk2) * (ku2 < 1 ? 1 : 0.45);
      var start = UA[0] + hash(hid + 3) * 8 * (Math.abs(sl) / SPREAD);
      var endx = UA[0] + Lfull * kk2 - ragged * (Math.abs(sl) / SPREAD + 0.3);
      if (endx <= start) continue;
      ctx.lineWidth = 1.7 - Math.abs(sl) * 0.12 / SPREAD * 4;
      ctx.globalAlpha = 0.95 - Math.abs(sl) * 0.08 / SPREAD * 4;
      ctx.beginPath(); ctx.moveTo(start + oc3[0] * 0.4, UA[1] + sl + oc3[1] * 0.4); ctx.lineTo(endx + oc3[0] * 0.4, UA[1] + sl + Math.sin(sl * 3) * 0.4 + oc3[1] * 0.4); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /* the brush itself, drawn on top of everything */
  var bs = brushScreen(tq), bsp = brushScreen(tPrev);
  /* the vortex at the end of the line */
  if (bs.hole !== undefined && bs.hole > 0 && bs.hole < 1) {
    var hk = bs.hole;
    ctx.save(); ctx.translate(UB[0], UB[1]);
    ctx.globalCompositeOperation = 'multiply';
    for (var arm = 0; arm < 3; arm++) {
      ctx.strokeStyle = arm === 0 ? INK.coral : INK.char; ctx.lineWidth = 2 - arm * 0.4;
      ctx.globalAlpha = 0.55 * Math.sin(hk * Math.PI);
      ctx.beginPath();
      for (var sp3 = 0; sp3 <= 40; sp3++) {
        var su3 = sp3 / 40, rad = (1 - su3) * 70 * (1 - hk * 0.8), th = su3 * 7 + hk * 14 + arm * 2.09;
        var xx = Math.cos(th) * rad, yy = Math.sin(th) * rad * 0.55;
        if (sp3 === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1; ctx.fillStyle = INK.char;
    ctx.beginPath(); ctx.arc(0, 0, 6 * Math.sin(hk * Math.PI), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (bs.a > 0 && bs.sc > 0.01) {
    ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 1;
    var vx = (bs.p[0] - bsp.p[0]) * FPS, vy = (bs.p[1] - bsp.p[1]) * FPS;
    var perp = -Math.sin(bs.ang) * vx + Math.cos(bs.ang) * vy;
    var dBend = Math.max(-15, Math.min(15, -perp * 0.012)) * (0.4 + bs.press);
    ctx.save(); ctx.translate(bs.p[0], bs.p[1]); ctx.scale(bs.sc / 1.35, bs.sc / 1.35);
    freeBrush(ctx, [0, 0], bs.ang, dBend, bs.press, bs.a, bs.stretch);
    ctx.restore();
  }

  ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 1;
  ctx.drawImage(w.grain, 0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  return {};
}

export default {
  id: 'shop', duration: DUR, ground: '#F5F0EB', dark: false,
  logoAt: 6.55, logoFade: 0.75, taglineAt: 7.35, taglineFade: 0.5,
  build: sceneBuild, draw: sceneDraw
};
