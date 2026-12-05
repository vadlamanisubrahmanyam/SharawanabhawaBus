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
    const b = this.road.bounds, M = 220;
    this.X0 = b.minX - M; this.X1 = b.maxX + M; this.Z0 = b.minZ - M; this.Z1 = b.maxZ + M;
    const span = Math.max(this.X1 - this.X0, this.Z1 - this.Z0);
    this.ppm = Math.min(1.25, 1700 / span); // base pixels per metre
    this.base = null; this.baseStyle = null;
  }
  // world -> base-image pixels
  bx(x) { return (this.X1 - x) * this.ppm; }
  bz(z) { return (this.Z1 - z) * this.ppm; }

  ensure(style) {
    if (this.base && this.baseStyle === style) return this.base;
    this.base = this.buildBase(style); this.baseStyle = style;
    return this.base;
  }

  buildBase(style) {
    const r = this.road, tg = r.tg, ppm = this.ppm;
    const W = Math.ceil((this.X1 - this.X0) * ppm), H = Math.ceil((this.Z1 - this.Z0) * ppm);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    // ---- ground from the terrain grid (1 px per grid cell, scaled up smoothly) ----
    const gc = document.createElement('canvas'); gc.width = tg.nx; gc.height = tg.nz;
    const gx = gc.getContext('2d'), img = gx.createImageData(tg.nx, tg.nz), d = img.data;
    const hs = tg.h, col = tg.col, n = tg.nx, biome = r.def.biome;
    let hMin = 1e9, hMax = -1e9; for (let i = 0; i < hs.length; i++) { hMin = Math.min(hMin, hs[i]); hMax = Math.max(hMax, hs[i]); }
    const bg = BIOME_BG[biome] || [236, 238, 228];
    const sea = biome === 'coastal';
    for (let iz = 0; iz < tg.nz; iz++) for (let ix = 0; ix < n; ix++) {
      const k = iz * n + ix, h = hs[k];
      const hl = hs[iz * n + Math.max(0, ix - 1)], hr = hs[iz * n + Math.min(n - 1, ix + 1)];
      const hu = hs[Math.max(0, iz - 1) * n + ix], hd = hs[Math.min(tg.nz - 1, iz + 1) * n + ix];
      // light from the north-west (screen top-left): x grows to the west, z to the north
      const shade = Math.max(0.55, Math.min(1.35, 1 + ((hr - hl) + (hd - hu)) / (2 * tg.cs) * 1.6));
      const water = sea && h < 0.6;
      let R, G, B;
      if (style === 'satellite') {
        R = col[k * 3] * 255; G = col[k * 3 + 1] * 255; B = col[k * 3 + 2] * 255;
        R *= shade * 0.85; G *= shade * 0.85; B *= shade * 0.85;
        if (water) { const dep = Math.max(-12, Math.min(0, h)); R = 30 + dep * 1.2; G = 96 + dep * 3; B = 140 + dep * 3; }
      } else if (style === 'terrain') {
        const t = (h - hMin) / Math.max(1, hMax - hMin);
        const pal = [[120, 168, 96], [176, 196, 120], [222, 206, 150], [190, 150, 110], [240, 240, 244]];
        const f = Math.min(3.999, t * 4), i0 = Math.floor(f), u = f - i0;
        R = pal[i0][0] + (pal[i0 + 1][0] - pal[i0][0]) * u; G = pal[i0][1] + (pal[i0 + 1][1] - pal[i0][1]) * u; B = pal[i0][2] + (pal[i0 + 1][2] - pal[i0][2]) * u;
        if (water) { R = 150; G = 196; B = 228; }
        R *= shade; G *= shade; B *= shade;
        // contour every 10 m
        if (Math.floor(h / 10) !== Math.floor(hr / 10) || Math.floor(h / 10) !== Math.floor(hd / 10)) { R *= 0.82; G *= 0.82; B *= 0.82; }
      } else if (style === 'night') {
        const v = 0.9 + (shade - 1) * 0.5;
        R = 27 * v; G = 36 * v; B = 50 * v;
        if (water) { R = 12; G = 24; B = 42; }
      } else { // road map: flat pale land, green where vegetated, gentle relief
        const green = col[k * 3 + 1] - Math.max(col[k * 3], col[k * 3 + 2]);
        const veg = Math.max(0, Math.min(1, green * 4));
        R = bg[0] + (200 - bg[0]) * veg; G = bg[1] + (228 - bg[1]) * veg; B = bg[2] + (196 - bg[2]) * veg;
        if (water) { R = 170; G = 211; B = 223; }
        const rel = biome === 'mountain' || biome === 'snow' ? 0.5 : 0.25;
        R *= 1 + (shade - 1) * rel; G *= 1 + (shade - 1) * rel; B *= 1 + (shade - 1) * rel;
      }
      // store mirrored (east = -x is to the right, north = +z is up) so it can be drawn with a positive scale
      const q = ((tg.nz - 1 - iz) * n + (n - 1 - ix)) * 4;
      d[q] = R; d[q + 1] = G; d[q + 2] = B; d[q + 3] = 255;
    }
    gx.putImageData(img, 0, 0);
    g.fillStyle = style === 'night' ? '#1b2430' : style === 'satellite' ? '#3d4a36' : `rgb(${bg})`; g.fillRect(0, 0, W, H);
    g.save(); g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.translate(this.bx(tg.x0 + (n - 1) * tg.cs), this.bz(tg.z0 + (tg.nz - 1) * tg.cs)); g.scale(tg.cs * ppm, tg.cs * ppm);
    g.drawImage(gc, -0.5, -0.5);
    g.restore();
    // ---- features ----
    const F = this.world.feat;
    if (style === 'satellite' || style === 'road') {
      for (const [x, z, rr, kind] of F.trees) {
        const rad = Math.max(0.8, rr * ppm * (style === 'road' ? 0.8 : 1));
        g.fillStyle = style === 'road' ? 'rgba(150,200,140,0.55)' : kind === 2 ? 'rgba(200,210,205,0.9)' : kind === 1 ? 'rgba(20,50,25,0.85)' : 'rgba(35,75,30,0.8)';
        g.beginPath(); g.arc(this.bx(x), this.bz(z), rad, 0, 7); g.fill();
      }
    }
    for (const [x, z, w, dd, rot, c] of F.bldg) {
      // local x axis of a rotated box is (cos r, -sin r) in world x/z
      const ax = Math.cos(rot), az = -Math.sin(rot), cx = Math.sin(rot), cz = Math.cos(rot);
      const pts = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [this.bx(x + ax * a * w / 2 + cx * b * dd / 2), this.bz(z + az * a * w / 2 + cz * b * dd / 2)]);
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      g.fillStyle = style === 'night' ? '#2b3648' : style === 'satellite' ? c : style === 'terrain' ? 'rgba(120,110,100,0.6)' : '#ddd8d0';
      g.fill();
      if (style !== 'satellite') { g.strokeStyle = style === 'night' ? '#36445a' : '#c8c1b6'; g.lineWidth = 1; g.stroke(); }
    }
    // ---- the road ----
    const path = () => { g.beginPath(); for (let i = 0; i < r.N; i += 2) { const X = this.bx(r.x[i]), Z = this.bz(r.z[i]); i ? g.lineTo(X, Z) : g.moveTo(X, Z); } };
    const wid = Math.max(3, r.H * 2 * ppm);
    g.lineJoin = 'round'; g.lineCap = 'round';
    const major = r.type === 'expressway' || r.type === 'highway';
    const dirt = r.def.surface === 'dirt';
    if (style === 'satellite') {
      path(); g.strokeStyle = dirt ? '#8a6a45' : '#55575a'; g.lineWidth = wid; g.stroke();
      if (!dirt) { path(); g.setLineDash([3 * ppm * 3, 9 * ppm * 3]); g.strokeStyle = 'rgba(240,240,230,0.8)'; g.lineWidth = Math.max(0.6, 0.25 * ppm); g.stroke(); g.setLineDash([]); }
    } else {
      const casing = style === 'night' ? '#0f141c' : major ? '#e0a030' : dirt ? '#b89a72' : '#bdbdbd';
      const fill = style === 'night' ? (major ? '#8a6d2e' : '#4a5568') : major ? '#fcd462' : dirt ? '#e8d5b0' : '#ffffff';
      path(); g.strokeStyle = casing; g.lineWidth = wid + 3; g.stroke();
      path(); g.strokeStyle = fill; g.lineWidth = wid; g.stroke();
      if (dirt) { path(); g.setLineDash([6, 6]); g.strokeStyle = '#b89a72'; g.lineWidth = 1; g.stroke(); g.setLineDash([]); }
    }
    // fuel station forecourt, stop shelters
    for (const f of this.world.fuels) { g.fillStyle = style === 'night' ? '#3a4658' : '#cfcfcf'; g.beginPath(); g.arc(this.bx(f.pos.x), this.bz(f.pos.z), Math.max(4, 12 * ppm), 0, 7); g.fill(); }
    return cv;
  }

  // draw the map into ctx (size w x h) centred on world (cx, cz)
  // opts: sc (screen px per metre), rot (radians, 0 = north up), circle, labels
  draw(ctx, w, h, cx, cz, opts) {
    const g = this.game, b = g.b, r = this.road, base = this.ensure(opts.style);
    const k = opts.sc / this.ppm;
    const cos = Math.cos(opts.rot), sin = Math.sin(opts.rot);
    const ox = w / 2 + (opts.offX || 0), oy = h / 2 + (opts.offY || 0);
    const P = (x, z) => { const dx = (this.bx(x) - this.bx(cx)) * k, dy = (this.bz(z) - this.bz(cz)) * k; return [ox + dx * cos - dy * sin, oy + dx * sin + dy * cos]; };
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    if (opts.circle) { ctx.beginPath(); ctx.arc(w / 2, h / 2, w / 2 - 2, 0, 7); ctx.clip(); }
    ctx.fillStyle = opts.style === 'night' ? '#121821' : '#dfe3da'; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(ox, oy); ctx.rotate(opts.rot); ctx.scale(k, k);
    ctx.translate(-this.bx(cx), -this.bz(cz));
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(base, 0, 0);
    // route: travelled (grey) and ahead (Google blue)
    const lw = Math.max(3, Math.min(9, r.H * 0.9 * opts.sc)) / k;
    const line = (i0, i1) => { ctx.beginPath(); for (let i = i0; i <= i1; i += 2) { const X = this.bx(r.x[i]), Z = this.bz(r.z[i]); i === i0 ? ctx.moveTo(X, Z) : ctx.lineTo(X, Z); } };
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
