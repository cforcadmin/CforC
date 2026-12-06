/* Shared easing and noise helpers for the CforC intro scenes. */
export function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
export function ease(v) { v = clamp(v); return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }
export function easeOut(v) { v = clamp(v); return 1 - Math.pow(1 - v, 3); }
export function backOut(v) { v = clamp(v); var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(v - 1, 3) + c1 * Math.pow(v - 1, 2); }
export function lerp(a, b, k) { return a + (b - a) * k; }
export function hash(n) { var s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
