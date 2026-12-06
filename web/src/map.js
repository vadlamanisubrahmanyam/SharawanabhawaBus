// Navigation map: pre-rendered base layer per style + live overlay (route, stops, traffic, bus).
// World axes: +z is NORTH, -x is EAST (seen from above). Base image pixel = ((X1 - x) * ppm, (Z1 - z) * ppm).
import { DS } from './road.js';

export const MAP_STYLES = {
  road: { name: 'Map', icon: '🗺️' },
  satellite: { name: 'Satellite', icon: '🛰️' },
  terrain: { name: 'Terrain', icon: '⛰️' },
  night: { name: 'Night', icon: '🌙' },
};
const STYLE_KEYS = Object.keys(MAP_STYLES);

const BIOME_BG = { plains: [236, 240, 226], city: [236, 235, 232], village: [236, 239, 222], desert: [246, 236, 210], mountain: [228, 236, 220], snow: [246, 248, 251], coastal: [240, 238, 226] };

export class NavMap {
  constructor(game) {
    this.game = game; this.road = game.road; this.world = game.world;
    this.span = 3200; // the detailed base image covers this many metres around its centre
    this.ppm = 0.55;
    this.base = null; this.baseStyle = null; this.cx = 1e18; this.cz = 1e18; this.ver = -1; this.builtAt = 0;
    this.setWindow(0, 0);
  }
  setWindow(cx, cz) {
    this.cx = cx; this.cz = cz;
    this.X0 = cx - this.span / 2; this.X1 = cx + this.span / 2; this.Z0 = cz - this.span / 2; this.Z1 = cz + this.span / 2;
  }
  // world -> base-image pixels
  bx(x) { return (this.X1 - x) * this.ppm; }
  bz(z) { return (this.Z1 - z) * this.ppm; }

  ensure(style, cx, cz) {
    const st = this.game.stream, now = performance.now();
    const moved = Math.hypot(cx - this.cx, cz - this.cz) > this.span * 0.22;
    const stale = st && st.version !== this.ver && now - this.builtAt > 2500;
    if (this.base && this.baseStyle === style && !moved && !stale) return this.base;
    if (moved || !this.base) this.setWindow(Math.round(cx), Math.round(cz));
    this.base = this.buildBase(style); this.baseStyle = style; this.ver = st ? st.version : 0; this.builtAt = now;
    return this.base;
  }

  buildBase(style) {
    const r = this.road, ppm = this.ppm, biome = r.def.biome;
    const W = Math.ceil((this.X1 - this.X0) * ppm), H = Math.ceil((this.Z1 - this.Z0) * ppm);
    const cv = this.cv || (this.cv = document.createElement('canvas')); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const bg = BIOME_BG[biome] || [236, 238, 228];
    const sea = biome === 'coastal';
    g.fillStyle = style === 'night' ? '#1b2430' : style === 'satellite' ? '#3d4a36' : `rgb(${bg})`; g.fillRect(0, 0, W, H);
    // ---- ground from the loaded terrain tiles ----
    let hMin = 1e9, hMax = -1e9;
    for (const t of r.tiles.values()) for (let i = 0; i < t.h.length; i += 7) { hMin = Math.min(hMin, t.h[i]); hMax = Math.max(hMax, t.h[i]); }
    for (const tg of r.tiles.values()) {
      const n = tg.n, T = (n - 1) * tg.cs;
      if (tg.x0 > this.X1 || tg.x0 + T < this.X0 || tg.z0 > this.Z1 || tg.z0 + T < this.Z0) continue;
      const gc = document.createElement('canvas'); gc.width = n; gc.height = n;
      const gx = gc.getContext('2d'), img = gx.createImageData(n, n), d = img.data;
      const hs = tg.h, col = tg.col;
      for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
        const k = iz * n + ix, h = hs[k];
        const hl = hs[iz * n + Math.max(0, ix - 1)], hr = hs[iz * n + Math.min(n - 1, ix + 1)];
        const hu = hs[Math.max(0, iz - 1) * n + ix], hd = hs[Math.min(n - 1, iz + 1) * n + ix];
        const shade = Math.max(0.55, Math.min(1.35, 1 + ((hr - hl) + (hd - hu)) / (2 * tg.cs) * 1.6));
        const water = sea && h < 0.6;
        let R, G, B;
        if (style === 'satellite') {
          R = col[k * 3] * 255 * shade * 0.85; G = col[k * 3 + 1] * 255 * shade * 0.85; B = col[k * 3 + 2] * 255 * shade * 0.85;
          if (water) { const dep = Math.max(-12, Math.min(0, h)); R = 30 + dep * 1.2; G = 96 + dep * 3; B = 140 + dep * 3; }
        } else if (style === 'terrain') {
          const t = (h - hMin) / Math.max(1, hMax - hMin);
          const pal = [[120, 168, 96], [176, 196, 120], [222, 206, 150], [190, 150, 110], [240, 240, 244]];
          const f = Math.min(3.999, t * 4), i0 = Math.floor(f), u = f - i0;
          R = pal[i0][0] + (pal[i0 + 1][0] - pal[i0][0]) * u; G = pal[i0][1] + (pal[i0 + 1][1] - pal[i0][1]) * u; B = pal[i0][2] + (pal[i0 + 1][2] - pal[i0][2]) * u;
          if (water) { R = 150; G = 196; B = 228; }
          R *= shade; G *= shade; B *= shade;
          if (Math.floor(h / 10) !== Math.floor(hr / 10) || Math.floor(h / 10) !== Math.floor(hd / 10)) { R *= 0.82; G *= 0.82; B *= 0.82; }
        } else if (style === 'night') {
          const v = 0.9 + (shade - 1) * 0.5;
          R = 27 * v; G = 36 * v; B = 50 * v;
          if (water) { R = 12; G = 24; B = 42; }
        } else {
          const green = col[k * 3 + 1] - Math.max(col[k * 3], col[k * 3 + 2]);
          const veg = Math.max(0, Math.min(1, green * 4));
          R = bg[0] + (200 - bg[0]) * veg; G = bg[1] + (228 - bg[1]) * veg; B = bg[2] + (196 - bg[2]) * veg;
          if (water) { R = 170; G = 211; B = 223; }
          const rel = biome === 'mountain' || biome === 'snow' ? 0.5 : 0.25;
          R *= 1 + (shade - 1) * rel; G *= 1 + (shade - 1) * rel; B *= 1 + (shade - 1) * rel;
        }
        // mirrored: east (-x) to the right, north (+z) up
        const q = ((n - 1 - iz) * n + (n - 1 - ix)) * 4;
        d[q] = R; d[q + 1] = G; d[q + 2] = B; d[q + 3] = 255;
      }
      gx.putImageData(img, 0, 0);
      g.save(); g.imageSmoothingEnabled = true;
      g.translate(this.bx(tg.x0 + T), this.bz(tg.z0 + T)); g.scale(tg.cs * ppm, tg.cs * ppm);
      g.drawImage(gc, -0.5, -0.5, n, n);
      g.restore();
    }
    // ---- features of the loaded chunks ----
    const F = this.game.stream ? this.game.stream.features() : { trees: [], bldg: [] };
    if (style === 'satellite' || style === 'road') {
      for (const [x, z, rr, kind] of F.trees) {
        const rad = Math.max(0.8, rr * ppm * (style === 'road' ? 0.8 : 1));
        g.fillStyle = style === 'road' ? 'rgba(150,200,140,0.55)' : kind === 2 ? 'rgba(200,210,205,0.9)' : kind === 1 ? 'rgba(20,50,25,0.85)' : 'rgba(35,75,30,0.8)';
        g.beginPath(); g.arc(this.bx(x), this.bz(z), rad, 0, 7); g.fill();
      }
    }
    for (const [x, z, w, dd, rot, c] of F.bldg) {
      const ax = Math.cos(rot), az = -Math.sin(rot), cx = Math.sin(rot), cz = Math.cos(rot);
      const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [this.bx(x + ax * a * w / 2 + cx * b * dd / 2), this.bz(z + az * a * w / 2 + cz * b * dd / 2)]);
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      g.fillStyle = style === 'night' ? '#2b3648' : style === 'satellite' ? c : style === 'terrain' ? 'rgba(120,110,100,0.6)' : '#ddd8d0';
      g.fill();
      if (style !== 'satellite') { g.strokeStyle = style === 'night' ? '#36445a' : '#c8c1b6'; g.lineWidth = 1; g.stroke(); }
    }
    // ---- the road (only the part inside the window) ----
    const inside = (i) => r.x[i] > this.X0 - 50 && r.x[i] < this.X1 + 50 && r.z[i] > this.Z0 - 50 && r.z[i] < this.Z1 + 50;
    const path = () => {
      g.beginPath(); let pen = false;
      for (let i = 0; i < r.N; i += 2) { if (!inside(i)) { pen = false; continue; } const X = this.bx(r.x[i]), Z = this.bz(r.z[i]); pen ? g.lineTo(X, Z) : g.moveTo(X, Z); pen = true; }
    };
    const wid = Math.max(3, r.H * 2 * ppm);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const major = r.type === 'expressway' || r.type === 'highway';
    const dirt = r.def.surface === 'dirt';
    if (style === 'satellite') {
      path(); g.strokeStyle = dirt ? '#8a6a45' : '#55575a'; g.lineWidth = wid; g.stroke();
    } else {
      const casing = style === 'night' ? '#0f141c' : major ? '#e0a030' : dirt ? '#b89a72' : '#bdbdbd';
      const fill = style === 'night' ? (major ? '#8a6d2e' : '#4a5568') : major ? '#fcd462' : dirt ? '#e8d5b0' : '#ffffff';
      path(); g.strokeStyle = casing; g.lineWidth = wid + 3; g.stroke();
      path(); g.strokeStyle = fill; g.lineWidth = wid; g.stroke();
    }
    for (const f of this.world.plazas || []) { g.fillStyle = style === 'night' ? '#4a3a2a' : '#e8d5b5'; g.beginPath(); g.arc(this.bx(f.pos.x), this.bz(f.pos.z), Math.max(5, 30 * ppm), 0, 7); g.fill(); }
    for (const f of this.world.fuels) { g.fillStyle = style === 'night' ? '#3a4658' : '#cfcfcf'; g.beginPath(); g.arc(this.bx(f.pos.x), this.bz(f.pos.z), Math.max(4, 12 * ppm), 0, 7); g.fill(); }
    return cv;
  }

  // draw the map into ctx (size w x h) centred on world (cx, cz)
  // opts: sc (screen px per metre), rot (radians, 0 = north up), circle, labels
  draw(ctx, w, h, cx, cz, opts) {
    const g = this.game, b = g.b, r = this.road, base = this.ensure(opts.style, b.x, b.z);
    const k = opts.sc / this.ppm;
    const cos = Math.cos(opts.rot), sin = Math.sin(opts.rot);
    const ox = w / 2 + (opts.offX || 0), oy = h / 2 + (opts.offY || 0);
    const P = (x, z) => { const dx = (this.bx(x) - this.bx(cx)) * k, dy = (this.bz(z) - this.bz(cz)) * k; return [ox + dx * cos - dy * sin, oy + dx * sin + dy * cos]; };
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (opts.circle) { ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 2, 0, 7); ctx.clip(); }
    const bg = BIOME_BG[r.def.biome] || [236, 238, 228];
    ctx.fillStyle = opts.style === 'night' ? '#121821' : opts.style === 'satellite' ? '#3d4a36' : `rgb(${bg})`; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(ox, oy); ctx.rotate(opts.rot); ctx.scale(k, k);
    ctx.translate(-this.bx(cx), -this.bz(cz));
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(base, 0, 0);
    // route: travelled (grey) and ahead (Google blue). Fine detail near the view, coarse for the rest.
    const lw = Math.max(3, Math.min(9, r.H * 0.9 * opts.sc)) / k;
    const viewR = Math.hypot(w, h) / opts.sc; // metres
    const vi = Math.max(0, Math.round(r.project(cx, cz, -1).s / DS));
    const step = Math.max(1, Math.min(400, Math.round(3 / (opts.sc * DS))));
    const win = Math.round((viewR * 4) / DS);
    const line = (i0, i1) => {
      ctx.beginPath(); let first = true;
      for (let i = i0; i <= i1; ) {
        const X = this.bx(r.x[i]), Z = this.bz(r.z[i]); first ? ctx.moveTo(X, Z) : ctx.lineTo(X, Z); first = false;
        if (i === i1) break;
        const near = Math.abs(i - vi) < win;
        i = Math.min(i1, i + (near ? step : Math.max(step, 60)));
      }
    };
    const cur = Math.max(0, b.i), lastStop = g.world.stops[g.world.stops.length - 1];
    const end = Math.min(r.N - 1, Math.round(lastStop.s / DS));
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    line(0, cur); ctx.strokeStyle = 'rgba(120,130,140,0.85)'; ctx.lineWidth = lw; ctx.stroke();
    line(cur, end); ctx.strokeStyle = '#1a56c4'; ctx.lineWidth = lw * 1.35; ctx.stroke();
    line(cur, end); ctx.strokeStyle = '#4c8bf5'; ctx.lineWidth = lw; ctx.stroke();
    ctx.restore();
    // ---- markers in screen space (labels never rotate) ----
    const inView = (p) => p[0] > -40 && p[0] < w + 40 && p[1] > -40 && p[1] < h + 40;
    const dark = opts.style === 'night' || opts.style === 'satellite';
    const label = (txt, p, color, bold) => {
      ctx.font = (bold ? 'bold ' : '') + (opts.small ? 11 : 13) + 'px system-ui,sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = dark ? 'rgba(0,0,0,0.85)' : 'rgba(255,255,255,0.95)'; ctx.strokeText(txt, p[0] + 10, p[1]);
      ctx.fillStyle = color || (dark ? '#fff' : '#202124'); ctx.fillText(txt, p[0] + 10, p[1]);
    };
    const pin = (p, fill, glyph, size = 9) => {
      ctx.fillStyle = fill; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p[0], p[1], size, 0, 7); ctx.fill(); ctx.stroke();
      if (glyph) { ctx.fillStyle = '#fff'; ctx.font = `bold ${size + 2}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(glyph, p[0], p[1] + 0.5); }
    };
    for (const c of g.world.cameras) { const p = P(...xz(r, c.s)); if (inView(p) && opts.sc > 0.25) pin(p, '#e53935', '◉', 6); }
    for (const t of g.world.tolls) { const p = P(...xz(r, t.s)); if (inView(p)) { pin(p, '#6d4c41', '₹', 8); if (opts.labels) label('Toll plaza', p); } }
    for (const f of g.world.plazas || []) { const p = P(f.pos.x, f.pos.z); if (inView(p)) { pin(p, '#e65100', '🍽', 10); if (opts.labels) label(f.name, p); } }
    for (const f of g.world.fuels) { const p = P(f.pos.x, f.pos.z); if (inView(p)) { pin(p, '#d93025', '⛽', 9); if (opts.labels) label('Fuel', p); } }
    g.world.stops.forEach((st, i) => {
      const p = P(st.pos.x, st.pos.z); if (!inView(p)) return;
      const done = i < g.g.nextStop, next = i === g.g.nextStop, ends = i === 0 || i === g.world.stops.length - 1;
      pin(p, done ? '#9aa0a6' : next ? '#1a73e8' : ends ? '#188038' : '#5f6368', ends ? (i === 0 ? 'A' : 'B') : '🚌', next ? 10 : 8);
      if (opts.labels || next || (ends && opts.sc < 0.6)) label(st.name, p, next ? (dark ? '#8ab4f8' : '#1a73e8') : null, next);
    });
    if (opts.traffic) {
      const tp = {};
      for (const o of g.traffic.list) { r.pointAt(o.s, o.lat, tp); const p = P(tp.x, tp.z); if (!inView(p)) continue; ctx.fillStyle = o.dir > 0 ? '#f9ab00' : '#f28b82'; ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, 7); ctx.fill(); }
    }
    // bus: Google-style blue dot with heading cone
    const bp = P(b.x, b.z);
    const head = -b.yaw + opts.rot; // screen angle of the bus heading from "up"
    ctx.save(); ctx.translate(bp[0], bp[1]); ctx.rotate(head);
    const cone = ctx.createRadialGradient(0, 0, 4, 0, 0, 34); cone.addColorStop(0, 'rgba(66,133,244,0.45)'); cone.addColorStop(1, 'rgba(66,133,244,0)');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 34, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#4285f4'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    return P;
  }
}

function xz(road, s) { const t = road.pointAt(s, 0); return [t.x, t.z]; }

export function nextStyle(s) { return STYLE_KEYS[(STYLE_KEYS.indexOf(s) + 1) % STYLE_KEYS.length]; }

// small overlay widgets drawn on top of a map canvas
export function drawCompass(ctx, x, y, rot, dark) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = dark ? 'rgba(32,33,36,0.9)' : 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
  ctx.rotate(rot);
  ctx.fillStyle = '#ea4335'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(5, 0); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dark ? '#9aa0a6' : '#5f6368'; ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(5, 0); ctx.lineTo(-5, 0); ctx.closePath(); ctx.fill();
  ctx.rotate(-rot); ctx.fillStyle = dark ? '#fff' : '#202124'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const nx = Math.sin(rot) * 21, ny = -Math.cos(rot) * 21; ctx.fillText('N', nx, ny);
  ctx.restore();
}
export function drawScale(ctx, x, y, sc, dark) {
  const target = 70 / sc; const steps = [5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  const m = steps.find((s) => s >= target * 0.6) || 5000; const px = m * sc;
  ctx.save(); ctx.strokeStyle = dark ? '#fff' : '#202124'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y); ctx.lineTo(x + px, y); ctx.lineTo(x + px, y - 4); ctx.stroke();
  ctx.fillStyle = dark ? '#fff' : '#202124'; ctx.font = '11px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', x + px + 4, y + 2);
  ctx.restore();
}
