import * as THREE from 'three';

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
export function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// cheap 2D value noise
function h2(x, y) { let n = x * 374761393 + y * 668265263; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
export function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
export function fbm(x, y, oct = 4) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f); f *= 2; a *= 0.5; }
  return s;
}

// canvas textures are drawn at a higher resolution on better settings (same drawing code, scaled context)
let TEXK = 1, ANISO = 4;
export function setTexQuality(k, aniso) { if (k) TEXK = k; if (aniso) ANISO = aniso; }
export const texScale = (q) => (MOBILE ? { low: 1, med: 1.25, high: 1.5, ultra: 2 } : { low: 1, med: 1.5, high: 2, ultra: 2.5 })[q] || 1;
export function canvasTex(w, h, draw, opts = {}) {
  const cap = MOBILE ? 2048 : 4096, k = Math.max(1, Math.min(opts.k || TEXK, cap / Math.max(w, h)));
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d'); if (k !== 1) g.scale(c.width / w, c.height / h); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = opts.aniso || ANISO;
  return t;
}

export function fmtMoney(v, country) {
  const c = country || { cur: '₹', rate: 1 };
  const x = Math.round(v * c.rate);
  return c.cur + ' ' + x.toLocaleString('en-IN');
}

export function shade(hex, f) {
  const c = new THREE.Color(hex); c.multiplyScalar(f); return '#' + c.getHexString();
}

// phones / tablets / the Android WebView shell: GPUs and CPUs are several times weaker than a desktop
export const MOBILE = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent) || !!window.ReactNativeWebView
  || (navigator.maxTouchPoints > 1 && window.matchMedia && matchMedia('(pointer: coarse)').matches));
