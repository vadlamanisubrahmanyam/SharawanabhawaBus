// Realistic procedural vehicles. Bodies are side profiles extruded across the width with rounded (bevelled)
// edges and real wheel-arch cut-outs; paint, glass and chrome are PBR materials lit by the sky environment.
// Parts are merged per material and cached per model, so a car is ~10 draw calls however detailed it is.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTex, shade, rng, hashStr } from './util.js';

let QUALITY = 'med';
export function setVehicleQuality(q) { QUALITY = q || 'med'; }

// ---------------------------------------------------------------- materials (shared, cached)
const MC = new Map();
const cached = (k, f) => { let m = MC.get(k); if (!m) { m = f(); MC.set(k, m); } return m; };
const std = (o) => new THREE.MeshStandardMaterial(o);
function paintMat(c, metallic, map) {
  const o = { color: map ? 0xffffff : c, map: map || null, metalness: metallic ? 0.55 : 0.06, roughness: metallic ? 0.34 : 0.24 };
  return QUALITY === 'high' || QUALITY === 'ultra' ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 1, clearcoatRoughness: 0.07 }) : std(o);
}
export const MAT = {
  paint: (c, metallic = false) => cached('paint' + c + QUALITY + metallic, () => paintMat(c, metallic)),
  matte: (c) => cached('matte' + c, () => std({ color: c, roughness: 0.85, metalness: 0 })),
  ds: (c) => cached('ds' + c, () => std({ color: c, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide })),
  glass: () => cached('glass', () => std({ color: 0x1d2833, metalness: 0.4, roughness: 0.05, envMapIntensity: 1.3 })),
  trim: () => cached('trim', () => std({ color: 0x131416, metalness: 0.25, roughness: 0.55 })),
  chrome: () => cached('chrome', () => std({ color: 0xe6e8ea, metalness: 1, roughness: 0.13 })),
  rubber: () => cached('rubber', () => std({ color: 0x1a1a1c, metalness: 0, roughness: 0.92 })),
};
function lampMats() {
  return {
    head: new THREE.MeshBasicMaterial({ color: 0xc9c9c0 }),
    tail: new THREE.MeshBasicMaterial({ color: 0x4a0505 }),
    indL: new THREE.MeshBasicMaterial({ color: 0x5a3600 }),
    indR: new THREE.MeshBasicMaterial({ color: 0x5a3600 }),
  };
}

// ---------------------------------------------------------------- textures
function rimTex(kind) {
  return cached('rim' + kind, () => canvasTex(256, 256, (g, w) => {
    const c = w / 2, R = w / 2;
    g.fillStyle = '#141414'; g.fillRect(0, 0, w, w);
    g.strokeStyle = '#242424'; g.lineWidth = 5; g.beginPath(); g.arc(c, c, R * 0.86, 0, 7); g.stroke();
    g.fillStyle = '#2a2a2a'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
    const rr = R * (kind === 'alloy' ? 0.7 : 0.66);
    const ring = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); };
    const gap = (r1, r2, a1, a2) => { g.beginPath(); g.arc(c, c, r2, a1, a2); g.arc(c, c, r1, a2, a1, true); g.closePath(); g.fill(); };
    if (kind === 'alloy') {
      const gr = g.createRadialGradient(c - 20, c - 20, 5, c, c, rr); gr.addColorStop(0, '#f2f4f6'); gr.addColorStop(0.7, '#aeb3b8'); gr.addColorStop(1, '#6d7277');
      ring(rr, gr); g.fillStyle = '#0c0c0d';
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; gap(rr * 0.3, rr * 0.86, a + 0.24, a + Math.PI * 2 / 5 - 0.24); }
      ring(rr * 0.22, '#c8ccd0'); ring(rr * 0.1, '#5a5f64');
    } else if (kind === 'chrome') {
      const gr = g.createRadialGradient(c - 25, c - 25, 5, c, c, rr); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.5, '#c9ced3'); gr.addColorStop(1, '#8a9096');
      ring(rr, gr); g.fillStyle = '#20252a';
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; gap(rr * 0.55, rr * 0.82, a + 0.08, a + Math.PI * 2 / 10 - 0.08); }
      ring(rr * 0.42, '#d8dde2'); g.fillStyle = '#555';
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.beginPath(); g.arc(c + Math.cos(a) * rr * 0.32, c + Math.sin(a) * rr * 0.32, 4, 0, 7); g.fill(); }
      ring(rr * 0.16, '#eef0f2');
    } else { // steel
      ring(rr, '#8e9399'); ring(rr * 0.8, '#6f747a'); ring(rr * 0.74, '#9aa0a6'); g.fillStyle = '#1e2124';
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; g.beginPath(); g.ellipse(c + Math.cos(a) * rr * 0.56, c + Math.sin(a) * rr * 0.56, rr * 0.1, rr * 0.07, a, 0, 7); g.fill(); }
      ring(rr * 0.32, '#5b6066'); ring(rr * 0.2, '#b5bbc1');
    }
  }));
}
function wheelMats(kind) {
  return cached('wheelMats' + kind, () => {
    const cap = std({ map: rimTex(kind), metalness: 0.55, roughness: 0.32 });
    return [MAT.rubber(), cap, cap];
  });
}
const wheelGeo = (r, w) => cached('wg' + r + '_' + w, () => new THREE.CylinderGeometry(r, r, w, 24, 1).rotateZ(Math.PI / 2));

const PLATE_ST = ['MH 12', 'KA 05', 'DL 3C', 'TN 09', 'KL 07', 'RJ 14', 'GJ 01', 'AP 39', 'UP 32', 'WB 06'];
function plateMat(kind, k) {
  return cached('plate' + kind + k, () => {
    const R = rng(hashStr(kind + k) + 7);
    const L = () => String.fromCharCode(65 + Math.floor(R() * 26));
    const num = () => String(1000 + Math.floor(R() * 9000));
    const text = kind === 'eu' ? L() + L() + ' ' + Math.floor(10 + R() * 89) + ' ' + L() + L() + L() : PLATE_ST[Math.floor(R() * PLATE_ST.length)] + ' ' + L() + L() + ' ' + num();
    return std({
      roughness: 0.45, metalness: 0.1,
      map: canvasTex(256, 64, (g, w, h) => {
        g.fillStyle = kind === 'y' ? '#f3c400' : '#f4f4ef'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(3, 3, w - 6, h - 6);
        if (kind === 'eu') { g.fillStyle = '#1f4fbf'; g.fillRect(5, 5, 22, h - 10); }
        g.fillStyle = '#111'; g.font = 'bold ' + (text.length > 12 ? 31 : 36) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(text, w / 2 + (kind === 'eu' ? 10 : 0), h / 2 + 2);
      }),
    });
  });
}
const shadowMat = () => cached('shadowMat', () => new THREE.MeshBasicMaterial({
  map: canvasTex(128, 128, (g, w, h) => { g.filter = 'blur(12px)'; g.fillStyle = 'rgba(0,0,0,0.78)'; g.fillRect(w * 0.16, h * 0.1, w * 0.68, h * 0.8); }),
  color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
}));
const shadowGeo = () => cached('shadowGeo', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
const glowTex = () => cached('glowTex', () => canvasTex(64, 64, (g, w) => {
  const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, w);
}));
export const glowMat = (c) => cached('glow' + c, () => new THREE.SpriteMaterial({ map: glowTex(), color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
export function addShadow(group, L, W) {
  const s = new THREE.Mesh(shadowGeo(), shadowMat()); s.scale.set(W * 1.28, 1, L * 1.1); s.position.y = 0.02; s.renderOrder = 1; group.add(s); return s;
}
export function addGlows(group, heads, tails, visible = true) {
  const out = [];
  for (const p of heads) { const s = new THREE.Sprite(glowMat(0xfff2d0)); s.position.set(...p); s.scale.setScalar(1.5); s.visible = visible; group.add(s); out.push(s); }
  for (const p of tails) { const s = new THREE.Sprite(glowMat(0xff2010)); s.position.set(...p); s.scale.setScalar(0.7); s.visible = visible; group.add(s); out.push(s); }
  return out;
}

// ---------------------------------------------------------------- geometry helpers
function shapeOf(cmds) {
  const s = new THREE.Shape();
  for (const c of cmds) {
    if (c[0] === 'M') s.moveTo(c[1], c[2]);
    else if (c[0] === 'L') s.lineTo(c[1], c[2]);
    else if (c[0] === 'Q') s.quadraticCurveTo(c[1], c[2], c[3], c[4]);
    else if (c[0] === 'A') s.absarc(c[1], c[2], c[3], c[4], c[5], c[6]);
  }
  return s;
}
// extrude a side profile (shape x = forward z, shape y = height) across the width, centred on x
function extrudeSide(shapes, width, bev = 0.06, seg = 3) {
  const depth = Math.max(0.005, width - 2 * bev);
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev * 0.9, bevelSegments: QUALITY === 'low' ? Math.min(2, seg) : seg, curveSegments: QUALITY === 'low' ? 6 : QUALITY === 'ultra' ? 18 : 12,
  });
  g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2);
  return g;
}
// bottom edge with semicircular wheel-arch cut-outs (call while travelling toward +z)
function arches(c, zs, yb, wy, ra) {
  for (const z of zs.slice().sort((a, b) => a - b)) {
    const dy = yb - wy; if (Math.abs(dy) >= ra) continue;
    const dz = Math.sqrt(ra * ra - dy * dy);
    c.push(['L', z - dz, yb], ['A', z, wy, ra, Math.atan2(dy, -dz), Math.atan2(dy, dz), true]);
  }
}
// narrow a greenhouse toward the roof (tumblehome)
function taper(geo, y0, y1, k) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > y0) { const t = Math.min(1, (y - y0) / (y1 - y0)); p.setX(i, p.getX(i) * (1 - (1 - k) * t)); } }
  p.needsUpdate = true; return geo;
}
// a flat (optionally wrap-around) panel along the profile segment a->b, pushed out along the outward normal
function slab(za, ya, zb, yb, wid, off = 0.01, curve = 0) {
  const dz = zb - za, dy = yb - ya, len = Math.hypot(dz, dy);
  const g = new THREE.PlaneGeometry(wid, len, curve ? 10 : 1, 1);
  if (curve) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (wid / 2); p.setZ(i, -curve * x * x); } g.computeVertexNormals(); }
  g.rotateX(Math.atan2(dz, dy)); // rotateX(φ) maps +Y to (0, cosφ, sinφ) = (0, dy, dz)/len
  const n = [0, -dz / len, dy / len];
  g.translate(0, (ya + yb) / 2 + n[1] * off, (za + zb) / 2 + n[2] * off);
  return g;
}
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3();
function bake(geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  tmpM.compose(tmpP.set(...p), tmpQ.setFromEuler(tmpE.set(r[0], r[1], r[2], 'YXZ')), tmpS.set(...s));
  return geo.applyMatrix4(tmpM);
}
function mergeList(list) {
  const gs = list.map((g0) => {
    const g = g0.index ? g0.toNonIndexed() : g0;
    g.clearGroups();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  return mergeGeometries(gs, false);
}
class Parts {
  constructor(L, W) { this.p = {}; this.wheels = []; this.heads = []; this.tails = []; this.L = L; this.W = W; }
  add(key, geo, p, r, s) { bake(geo, p, r, s); (this.p[key] ||= []).push(geo); return this; }
  box(key, w, h, d, p, r) { return this.add(key, new THREE.BoxGeometry(w, h, d), p, r); }
  cyl(key, r1, r2, h, p, r, seg = 14) { return this.add(key, new THREE.CylinderGeometry(r1, r2, h, seg), p, r); }
  wheel(x, z, r, w, kind, front = false) { this.wheels.push({ x, z, r, w, kind, front }); return this; }
  done() { const geo = {}; for (const k in this.p) geo[k] = mergeList(this.p[k]); return { geo, wheels: this.wheels, heads: this.heads, tails: this.tails, L: this.L, W: this.W }; }
}
const R90 = Math.PI / 2;

// ---------------------------------------------------------------- cars
const CAR_SPECS = {
  hatch: { L: 3.85, W: 1.7, H: 1.52, belt: 0.98, hood: 0.86, clr: 0.16, r: 0.3, wb: 2.42, ax: 0.02, ws0: 0.82, ws1: 0.02, rr1: -1.6, rr0: -1.84, trunk: false },
  sedan: { L: 4.45, W: 1.76, H: 1.47, belt: 0.95, hood: 0.84, clr: 0.15, r: 0.31, wb: 2.65, ax: -0.02, ws0: 1.08, ws1: 0.28, rr1: -1.02, rr0: -1.62, trunk: true },
  suv: { L: 4.6, W: 1.86, H: 1.8, belt: 1.15, hood: 1.06, clr: 0.24, r: 0.37, wb: 2.75, ax: 0, ws0: 1.25, ws1: 0.52, rr1: -2.08, rr0: -2.22, trunk: false },
};
function carProto(kind) {
  const S = CAR_SPECS[kind], { L, W, H, belt, hood, clr, r, wb, ax, ws0, ws1, rr1, rr0, trunk } = S;
  const P = new Parts(L, W);
  const e = 0.06, zf = L / 2 - e, zr = -L / 2 + e, yb = clr + e, fz = wb / 2 + ax, rz = -wb / 2 + ax, ra = r + 0.07;
  // lower body
  const c = [['M', zr + 0.22, yb]];
  arches(c, [rz, fz], yb, r, ra);
  c.push(['L', zf - 0.28, yb], ['Q', zf, yb, zf, yb + 0.22], ['L', zf, hood - 0.14], ['Q', zf, hood, zf - 0.3, hood], ['Q', ws0 + 0.25, belt - 0.01, ws0, belt]);
  if (trunk) c.push(['L', rr0, belt], ['Q', rr0 - 0.2, belt + 0.04, zr + 0.22, belt + 0.03], ['Q', zr, belt + 0.03, zr, belt - 0.16]);
  else c.push(['L', zr + 0.12, belt], ['Q', zr, belt, zr, belt - 0.14]);
  c.push(['L', zr, yb + 0.24], ['Q', zr, yb, zr + 0.22, yb]);
  P.add('paint', extrudeSide(shapeOf(c), W, 0.07, 3));
  // glasshouse + roof + pillars
  const Wg = W - 0.16, K = 0.82;
  const gc = [['M', ws0 - 0.02, belt - 0.04], ['L', ws1 + 0.1, H - 0.05], ['Q', ws1, H, ws1 - 0.14, H], ['L', rr1 + 0.12, H], ['Q', rr1, H, rr1 - 0.04, H - 0.06], ['L', rr0 - 0.02, belt - 0.04]];
  P.add('glass', taper(extrudeSide(shapeOf(gc), Wg, 0.04, 2), belt, H, K));
  const rc = [['M', ws1 - 0.06, H - 0.035], ['L', rr1 + 0.06, H - 0.035], ['L', rr1 + 0.1, H + 0.012], ['L', ws1 - 0.12, H + 0.012]];
  P.add('paint', taper(extrudeSide(shapeOf(rc), Wg + 0.03, 0.02, 2), belt, H, K));
  const bz = (ws1 + rr1) / 2 + 0.05;
  P.add('trim', taper(new THREE.BoxGeometry(Wg + 0.014, H - belt, 0.09).translate(0, (H + belt) / 2 - 0.02, bz), belt, H, K));
  // lamps, grille, bumpers, plates
  for (const s of [1, -1]) {
    P.box('head', 0.42, 0.12, 0.14, [s * (W / 2 - 0.3), hood - 0.1, zf + 0.02], [0, s * 0.3, 0]);
    P.box('trim', 0.46, 0.16, 0.12, [s * (W / 2 - 0.3), hood - 0.1, zf + 0.0], [0, s * 0.3, 0]);
    P.box(s > 0 ? 'indL' : 'indR', 0.1, 0.05, 0.1, [s * (W / 2 - 0.09), hood - 0.17, zf - 0.04], [0, s * 0.5, 0]);
    P.box('tail', 0.38, 0.13, 0.1, [s * (W / 2 - 0.24), belt - 0.1, zr - 0.035], [0, -s * 0.25, 0]);
    P.box(s > 0 ? 'indL' : 'indR', 0.14, 0.05, 0.1, [s * (W / 2 - 0.22), belt - 0.21, zr - 0.035], [0, -s * 0.25, 0]);
    P.box('paint', 0.09, 0.11, 0.19, [s * (W / 2 + 0.05), belt + 0.08, ws0 - 0.15]);
    P.box('trim', 0.02, 0.1, 0.17, [s * (W / 2 + 0.1), belt + 0.08, ws0 - 0.15]);
    P.box('chrome', 0.03, 0.03, 0.15, [s * (W / 2 + 0.005), belt - 0.09, bz + 0.18]);
    if (kind !== 'hatch' || true) P.box('chrome', 0.03, 0.03, 0.15, [s * (W / 2 + 0.005), belt - 0.09, bz - 0.72]);
    // door seams
    for (const zz of [ws0 + 0.06, bz, bz - 0.88]) {
      if (zz < zr + 0.3) continue;
      const nearArch = Math.abs(zz - fz) < ra + 0.06 || Math.abs(zz - rz) < ra + 0.06;
      const y0 = nearArch ? r + ra + 0.03 : yb + 0.12, y1 = belt - 0.04;
      P.box('trim', 0.012, y1 - y0, 0.012, [s * (W / 2 + 0.0), (y0 + y1) / 2, zz]);
    }
    P.heads.push([s * (W / 2 - 0.3), hood - 0.07, zf + 0.08]); P.tails.push([s * (W / 2 - 0.24), belt - 0.1, zr - 0.1]);
    P.wheel(s * (W / 2 - 0.13), fz, r, 0.2, 'alloy', true).wheel(s * (W / 2 - 0.13), rz, r, 0.2, 'alloy');
  }
  P.box('trim', W * 0.4, 0.13, 0.06, [0, hood - 0.2, zf + 0.05]);
  P.box('chrome', W * 0.4, 0.018, 0.07, [0, hood - 0.14, zf + 0.05]);
  P.box('trim', W * 0.56, 0.1, 0.05, [0, yb + 0.12, zf + 0.06]);
  P.box('trim', W - 0.12, 0.1, 0.05, [0, yb + 0.12, zr - 0.06]);
  P.add('plate', new THREE.PlaneGeometry(0.52, 0.13), [0, yb + 0.27, zf + 0.07]);
  P.add('plate', new THREE.PlaneGeometry(0.52, 0.13), [0, trunk ? belt - 0.3 : belt - 0.32, zr - 0.07], [0, Math.PI, 0]);
  if (kind === 'suv') {
    for (const s of [1, -1]) P.box('trim', 0.04, 0.04, (ws1 - rr1) * 0.85, [s * (Wg * K / 2 - 0.05), H + 0.045, (ws1 + rr1) / 2]);
    P.box('chrome', W * 0.5, 0.05, 0.05, [0, yb + 0.05, zf + 0.06]);
    for (const s of [1, -1]) for (const z of [fz, rz]) P.add('trim', new THREE.TorusGeometry(ra + 0.02, 0.035, 4, 14, Math.PI), [s * (W / 2 + 0.01), r, z], [0, R90, 0]);
  }
  return P.done();
}

// ---------------------------------------------------------------- trucks
function truckProto(india) {
  const L = 8.3, W = 2.45, cf = L / 2, cz0 = cf - 1.9;
  const P = new Parts(L, W);
  const c = [['M', cz0, 0.95]];
  arches(c, [3.4], 0.95, 0.5, 0.6);
  if (india) c.push(['L', cf - 0.05, 0.95], ['L', cf - 0.05, 1.95], ['L', cf - 0.2, 2.5], ['L', cf + 0.1, 2.6], ['L', cf + 0.08, 2.74], ['Q', cf - 0.05, 2.86, cf - 0.4, 2.86], ['L', cz0 + 0.12, 2.86], ['Q', cz0, 2.86, cz0, 2.74]);
  else c.push(['L', cf - 0.05, 0.95], ['L', cf - 0.05, 2.3], ['L', cf - 0.12, 2.78], ['Q', cf - 0.15, 3.08, cf - 0.45, 3.08], ['L', cz0 + 0.15, 3.08], ['Q', cz0, 3.08, cz0, 2.92]);
  P.add('paint', extrudeSide(shapeOf(c), W - 0.04, 0.07, 3));
  if (india) P.add('glass', slab(cf - 0.05, 1.98, cf - 0.2, 2.47, W - 0.3, 0.075));
  else P.add('glass', slab(cf - 0.05, 2.0, cf - 0.11, 2.72, W - 0.3, 0.075, 0.04));
  const wy0 = india ? 1.9 : 1.95, wy1 = india ? 2.5 : 2.75;
  P.add('glass', extrudeSide(shapeOf([['M', cz0 + 0.4, wy0], ['L', cf - 0.4, wy0], ['L', cf - 0.4, wy1], ['L', cz0 + 0.4, wy1]]), W, 0, 1));
  for (const s of [1, -1]) {
    if (india) P.cyl('head', 0.12, 0.12, 0.06, [s * 0.85, 1.08, cf + 0.03], [R90, 0, 0]);
    else P.box('head', 0.42, 0.14, 0.06, [s * 0.82, 1.05, cf + 0.01]);
    P.heads.push([s * 0.85, 1.08, cf + 0.12]);
    P.box(s > 0 ? 'indL' : 'indR', 0.14, 0.1, 0.06, [s * 1.1, 1.08, cf + 0.01]);
    P.box('trim', 0.3, 0.03, 0.03, [s * (W / 2 + 0.12), 2.4, cf - 0.35]);
    P.box('trim', 0.06, 0.42, 0.2, [s * (W / 2 + 0.26), 2.22, cf - 0.35]);
    P.box('tail', 0.22, 0.12, 0.05, [s * (W / 2 - 0.22), 0.95, -cf + 0.02]);
    P.box(s > 0 ? 'indL' : 'indR', 0.16, 0.1, 0.05, [s * (W / 2 - 0.5), 0.95, -cf + 0.02]);
    P.tails.push([s * (W / 2 - 0.22), 0.95, -cf - 0.06]);
    P.box('trim', 0.5, 0.45, 0.02, [s * (W / 2 - 0.35), 0.48, -cf + 0.55]);
    P.wheel(s * (W / 2 - 0.2), 3.4, 0.5, 0.3, 'steel', true).wheel(s * (W / 2 - 0.3), -1.9, 0.5, 0.48, 'steel').wheel(s * (W / 2 - 0.3), -3.05, 0.5, 0.48, 'steel');
  }
  P.box(india ? 'chrome' : 'trim', 1.3, 0.55, 0.05, [0, 1.48, cf + 0.0]);
  for (let k = 0; k < 4; k++) P.box(india ? 'paint2' : 'chrome', 1.3, 0.03, 0.06, [0, 1.28 + k * 0.13, cf + 0.01]);
  P.box(india ? 'paint2' : 'trim', W, 0.3, 0.24, [0, 0.8, cf + 0.05]);
  P.box('trim', 1.0, 0.25, L - 0.6, [0, 0.72, -0.1]);
  P.cyl('chrome', 0.25, 0.25, 0.9, [W / 2 - 0.45, 0.68, 1.3], [R90, 0, 0]);
  P.box('trim', W - 0.2, 0.12, 0.1, [0, 0.62, -cf + 0.2]);
  P.add('plate', new THREE.PlaneGeometry(0.52, 0.13), [0, 0.62, cf + 0.18]);
  P.add('plate', new THREE.PlaneGeometry(0.52, 0.13), [0, 0.7, -cf + 0.13], [0, Math.PI, 0]);
  const bz0 = -cf + 0.05, bz1 = cz0 - 0.08, blen = bz1 - bz0, bzc = (bz0 + bz1) / 2;
  if (india) {
    P.box('paint2', W, 1.55, blen, [0, 1.08 + 0.775, bzc]);
    for (let k = 1; k <= 3; k++) P.box('trim', W + 0.02, 0.03, blen + 0.01, [0, 1.08 + k * 0.38, bzc]);
    for (let k = 0; k <= 6; k++) P.box('trim', W + 0.02, 1.55, 0.04, [0, 1.855, bz0 + 0.05 + k * (blen - 0.1) / 6]);
    P.add('cloth', new THREE.CylinderGeometry(W / 2, W / 2, blen - 0.1, 16, 1, false, R90, Math.PI), [0, 2.63, bzc], [R90, 0, 0], [1, 1, 0.42]);
    P.add('art', new THREE.PlaneGeometry(W - 0.06, 1.5), [0, 1.86, bz0 - 0.025], [0, Math.PI, 0]);
  } else {
    P.box('paint2', W, 2.65, blen, [0, 1.08 + 1.325, bzc]);
    P.box('trim', W + 0.02, 0.14, blen + 0.01, [0, 1.12, bzc]);
    P.box('trim', 0.03, 2.5, 0.03, [0, 2.4, bz0 - 0.01]);
    P.box('chrome', W - 0.1, 0.03, 0.03, [0, 1.3, bz0 - 0.01]);
  }
  return P.done();
}
function tempoProto() {
  const L = 4.3, W = 1.62, cf = L / 2;
  const P = new Parts(L, W);
  const c = [['M', 1.0, 0.55]];
  arches(c, [1.55], 0.55, 0.3, 0.38);
  c.push(['L', 2.1, 0.55], ['L', 2.12, 1.15], ['L', 2.0, 1.75], ['Q', 1.95, 1.92, 1.8, 1.92], ['L', 1.08, 1.92], ['Q', 1.0, 1.92, 1.0, 1.8]);
  P.add('paint', extrudeSide(shapeOf(c), W, 0.06, 3));
  P.add('glass', slab(2.12, 1.18, 2.0, 1.72, W - 0.25, 0.065));
  P.add('glass', extrudeSide(shapeOf([['M', 1.2, 1.25], ['L', 1.85, 1.25], ['L', 1.85, 1.7], ['L', 1.2, 1.7]]), W, 0, 1));
  P.box('trim', 0.8, 0.18, 4.0, [0, 0.5, 0]);
  P.box('trim', W, 0.1, 3.1, [0, 0.72, -0.62]);
  for (const s of [1, -1]) {
    P.box('paint2', 0.05, 0.45, 3.1, [s * (W / 2 - 0.025), 1.0, -0.62]);
    P.box('head', 0.22, 0.12, 0.05, [s * 0.58, 1.0, 2.13]);
    P.box(s > 0 ? 'indL' : 'indR', 0.1, 0.08, 0.05, [s * 0.74, 0.86, 2.11]);
    P.box('tail', 0.12, 0.12, 0.04, [s * 0.68, 0.9, -2.19]);
    P.box('trim', 0.05, 0.1, 0.16, [s * (W / 2 + 0.05), 1.55, 1.9]);
    P.heads.push([s * 0.58, 1.0, 2.2]); P.tails.push([s * 0.68, 0.9, -2.25]);
    P.wheel(s * (W / 2 - 0.12), 1.55, 0.3, 0.18, 'steel', true).wheel(s * (W / 2 - 0.12), -1.35, 0.3, 0.2, 'steel');
  }
  P.box('paint2', W, 0.45, 0.05, [0, 1.0, -2.15]);
  P.box('paint2', W, 0.6, 0.05, [0, 1.05, 0.93]);
  P.box('cloth', W - 0.2, 0.5, 2.6, [0, 1.03, -0.7]);
  P.box('trim', W * 0.5, 0.2, 0.04, [0, 0.85, 2.12]);
  P.add('plate', new THREE.PlaneGeometry(0.42, 0.11), [0, 0.65, 2.14]);
  P.add('plate', new THREE.PlaneGeometry(0.42, 0.11), [0, 0.95, -2.18], [0, Math.PI, 0]);
  return P.done();
}

// ---------------------------------------------------------------- farm tractor with a two-wheel trolley (India)
function tractorProto() {
  const L = 8.4, W = 2.15, P = new Parts(L, W);
  // tractor (front at +z): bonnet, grille, engine, fuel tank, mudguards over big rear wheels, seat, wheel, exhaust
  P.box('paint', 0.78, 0.62, 1.55, [0, 1.12, 3.32]);
  P.add('paint', new THREE.CylinderGeometry(0.39, 0.39, 1.55, 14, 1, false, 0, Math.PI), [0, 1.42, 3.32], [R90, 0, 0], [1, 1, 0.35]);
  P.box('trim', 0.7, 0.55, 0.06, [0, 1.12, 4.1]);
  for (let k = 0; k < 5; k++) P.box('chrome', 0.6, 0.03, 0.02, [0, 0.92 + k * 0.1, 4.14]);
  P.box('trim', 0.6, 0.5, 1.0, [0, 0.62, 3.0]);
  P.box('trim', 0.5, 0.45, 1.1, [0, 0.7, 2.0]);
  P.cyl('trim', 0.05, 0.05, 1.1, [0.28, 1.9, 2.75]);
  P.cyl('chrome', 0.07, 0.05, 0.12, [0.28, 2.48, 2.75]);
  for (const sx of [1, -1]) {
    P.add('paint', new THREE.CylinderGeometry(0.86, 0.86, 0.46, 16, 1, true, -R90, Math.PI), [sx * 0.86, 0.78, 1.55], [0, 0, R90]);
    P.box('paint', 0.46, 0.04, 0.5, [sx * 0.86, 0.8, 2.36]);
    P.box('head', 0.16, 0.16, 0.05, [sx * 0.28, 1.25, 4.13]);
    P.box(sx > 0 ? 'indL' : 'indR', 0.08, 0.08, 0.05, [sx * 0.4, 1.5, 4.0]);
    P.heads.push([sx * 0.28, 1.25, 4.2]);
    P.wheel(sx * 0.78, 3.62, 0.42, 0.22, 'steel', true).wheel(sx * 0.86, 1.55, 0.75, 0.4, 'steel');
  }
  P.box('seat', 0.5, 0.12, 0.45, [0, 1.42, 1.25]);
  P.box('seat', 0.5, 0.4, 0.08, [0, 1.65, 1.02]);
  P.add('trim', new THREE.TorusGeometry(0.19, 0.025, 6, 16), [0, 1.85, 1.78], [-0.9, 0, 0]);
  P.cyl('trim', 0.025, 0.025, 0.45, [0, 1.68, 1.9], [-0.9, 0, 0]);
  // driver
  P.cyl('rider', 0.17, 0.2, 0.6, [0, 1.8, 1.3]);
  P.add('skin', new THREE.SphereGeometry(0.12, 10, 8), [0, 2.24, 1.32]);
  P.add('cloth', new THREE.SphereGeometry(0.135, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), [0, 2.28, 1.32]);
  P.box('pants', 0.36, 0.14, 0.45, [0, 1.52, 1.5]);
  // hitch + drawbar
  P.box('trim', 0.12, 0.1, 1.2, [0, 0.62, 0.35]);
  // trolley: steel bed with tall painted sides, load heaped above
  const tz = -2.2, tl = 3.9;
  P.box('trim', W - 0.1, 0.14, tl, [0, 0.98, tz]);
  for (const sx of [1, -1]) {
    P.box('paint2', 0.06, 0.8, tl, [sx * (W / 2 - 0.03), 1.45, tz]);
    for (let k = 0; k < 4; k++) P.box('trim', 0.07, 0.82, 0.06, [sx * (W / 2 - 0.01), 1.45, tz - tl / 2 + 0.1 + k * (tl - 0.2) / 3]);
    P.add('paint2', new THREE.CylinderGeometry(0.55, 0.55, 0.3, 12, 1, true, -R90, Math.PI), [sx * 0.96, 0.62, tz], [0, 0, R90]);
    P.box('tail', 0.14, 0.12, 0.04, [sx * 0.82, 0.95, tz - tl / 2 - 0.03]);
    P.box(sx > 0 ? 'indL' : 'indR', 0.08, 0.08, 0.04, [sx * 0.98, 0.95, tz - tl / 2 - 0.03]);
    P.tails.push([sx * 0.82, 0.95, tz - tl / 2 - 0.08]);
    P.wheel(sx * 0.96, tz, 0.45, 0.26, 'steel');
  }
  for (const z of [tz - tl / 2 + 0.03, tz + tl / 2 - 0.03]) P.box('paint2', W - 0.1, 0.8, 0.06, [0, 1.45, z]);
  P.add('art', new THREE.PlaneGeometry(W - 0.2, 0.7), [0, 1.45, tz - tl / 2 - 0.01], [0, Math.PI, 0]);
  P.add('cloth', new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), [0, 1.82, tz], [0, 0, 0], [W / 2 - 0.1, 0.75, tl / 2 - 0.1]);
  P.add('plate', new THREE.PlaneGeometry(0.42, 0.11), [0, 0.8, tz - tl / 2 - 0.04], [0, Math.PI, 0]);
  return P.done();
}

// ---------------------------------------------------------------- auto-rickshaw & motorbike
function autoProto() {
  const L = 2.7, W = 1.32;
  const P = new Parts(L, W);
  P.add('paint', extrudeSide(shapeOf([['M', -1.3, 0.3], ['L', 0.55, 0.3], ['L', 0.55, 0.85], ['L', -1.2, 0.85], ['Q', -1.3, 0.85, -1.3, 0.75]]), 1.02, 0.04, 2));
  P.add('paint', extrudeSide(shapeOf([['M', 0.4, 0.44], ['L', 1.12, 0.44], ['Q', 1.36, 0.46, 1.35, 0.72], ['Q', 1.33, 1.06, 1.05, 1.12], ['L', 0.45, 1.02]]), 0.8, 0.05, 3));
  P.add('canopy', new THREE.CylinderGeometry(0.66, 0.66, 1.95, 18, 1, true, R90, Math.PI), [0, 1.3, -0.28], [R90, 0, 0], [1, 1, 0.62]);
  P.add('canopy', new THREE.CircleGeometry(0.66, 18, 0, Math.PI), [0, 1.3, -1.24], [0, 0, 0], [1, 0.62, 1]);
  P.box('canopy', 1.32, 0.45, 0.03, [0, 1.07, -1.245]);
  P.add('glass', slab(0.8, 1.1, 0.72, 1.62, 1.0, 0.0));
  P.box('trim', 1.04, 0.04, 0.04, [0, 1.63, 0.72]);
  for (const s of [1, -1]) {
    P.cyl('trim', 0.02, 0.02, 0.5, [s * 0.6, 1.06, 0.62]);
    P.cyl('trim', 0.02, 0.02, 0.55, [s * 0.52, 1.38, 0.76], [0.16, 0, 0]);
    P.box('trim', 0.18, 0.04, 0.62, [s * 0.6, 0.6, -0.85]);
    P.box('tail', 0.08, 0.07, 0.03, [s * 0.42, 0.62, -1.32]);
    P.box(s > 0 ? 'indL' : 'indR', 0.07, 0.05, 0.04, [s * 0.32, 1.02, 1.28]);
    P.wheel(s * 0.6, -0.85, 0.22, 0.13, 'steel');
    P.tails.push([s * 0.42, 0.62, -1.4]);
  }
  P.wheel(0, 1.05, 0.22, 0.12, 'steel', true);
  P.add('trim', new THREE.TorusGeometry(0.27, 0.03, 4, 12, Math.PI), [0, 0.24, 1.05], [0, R90, 0]);
  P.box('trim', 0.62, 0.03, 0.03, [0, 1.2, 0.66]);
  P.box('seat', 1.0, 0.14, 0.45, [0, 0.98, -0.85]);
  P.box('seat', 1.0, 0.45, 0.1, [0, 1.25, -1.13]);
  P.box('seat', 0.42, 0.12, 0.34, [0, 0.98, 0.2]);
  P.add('rider', new THREE.CapsuleGeometry(0.17, 0.32, 3, 8), [0, 1.32, 0.24], [-0.15, 0, 0]);
  P.add('skin', new THREE.SphereGeometry(0.11, 10, 8), [0, 1.66, 0.3]);
  P.add('hair', new THREE.SphereGeometry(0.115, 10, 6, 0, Math.PI * 2, 0, 1.3), [0, 1.68, 0.29]);
  for (const s of [1, -1]) P.add('rider', new THREE.CapsuleGeometry(0.05, 0.36, 2, 6), [s * 0.2, 1.36, 0.46], [-1.15, 0, s * 0.15]);
  P.cyl('head', 0.08, 0.08, 0.06, [0, 0.98, 1.35], [R90, 0, 0]);
  P.heads.push([0, 0.98, 1.44]);
  P.add('plate', new THREE.PlaneGeometry(0.34, 0.1), [0, 0.5, -1.33], [0, Math.PI, 0]);
  return P.done();
}
function bikeProto() {
  const L = 2.0, W = 0.72;
  const P = new Parts(L, W);
  P.wheel(0, 0.68, 0.31, 0.1, 'alloy', true).wheel(0, -0.68, 0.31, 0.12, 'alloy');
  P.add('paint', new THREE.CapsuleGeometry(0.15, 0.3, 4, 10), [0, 0.9, 0.17], [R90 + 0.12, 0, 0], [1.1, 1, 1]);
  P.box('seat', 0.26, 0.08, 0.55, [0, 0.93, -0.32], [0.05, 0, 0]);
  P.box('paint', 0.24, 0.18, 0.36, [0, 0.74, -0.38]);
  P.box('trim', 0.28, 0.3, 0.4, [0, 0.5, 0.04]);
  P.cyl('chrome', 0.045, 0.05, 0.8, [0.17, 0.4, -0.38], [R90 - 0.1, 0, 0]);
  for (const s of [1, -1]) P.cyl('chrome', 0.022, 0.022, 0.62, [s * 0.08, 0.62, 0.56], [-0.42, 0, 0]);
  P.box('trim', 0.64, 0.03, 0.03, [0, 1.06, 0.46]);
  P.add('trim', new THREE.TorusGeometry(0.34, 0.025, 4, 10, Math.PI * 0.6), [0, 0.31, 0.68], [0, R90, 0], [1, 1, 1]);
  P.add('trim', new THREE.TorusGeometry(0.34, 0.025, 4, 10, Math.PI * 0.6), [0, 0.31, -0.68], [0, -R90, 0], [1, 1, 1]);
  P.cyl('head', 0.08, 0.08, 0.08, [0, 0.96, 0.64], [R90, 0, 0]);
  P.box('tail', 0.12, 0.06, 0.04, [0, 0.88, -0.66]);
  P.heads.push([0, 0.96, 0.72]); P.tails.push([0, 0.88, -0.74]);
  P.add('rider', new THREE.CapsuleGeometry(0.16, 0.36, 3, 8), [0, 1.33, -0.12], [0.35, 0, 0]);
  P.add('paint2', new THREE.SphereGeometry(0.15, 12, 10), [0, 1.74, 0.03]);
  P.box('glass', 0.2, 0.08, 0.05, [0, 1.74, 0.16]);
  for (const s of [1, -1]) {
    P.add('rider', new THREE.CapsuleGeometry(0.05, 0.36, 2, 6), [s * 0.21, 1.33, 0.2], [-1.05, 0, -s * 0.12]);
    P.add('pants', new THREE.CapsuleGeometry(0.07, 0.3, 2, 6), [s * 0.15, 0.99, 0.02], [-1.35, 0, 0]);
    P.add('pants', new THREE.CapsuleGeometry(0.06, 0.32, 2, 6), [s * 0.17, 0.66, 0.16], [0.35, 0, 0]);
  }
  return P.done();
}

// ---------------------------------------------------------------- buses
export function axles(def) {
  const L = def.len;
  if (def.id === 'luxury') return [L / 2 - 2.6, -L / 2 + 3.4, -L / 2 + 2.1];
  return [L / 2 - (def.len < 9 ? 1.4 : 2.4), -L / 2 + (def.len < 9 ? 1.8 : 3.0)];
}
const lightCol = (hex) => { const hsl = {}; new THREE.Color(hex).getHSL(hsl); return hsl.l > 0.6; };
function drawLivery(def, liv, frontOnLeft, door, tw, th) {
  const L = def.len, Hh = def.hei, CL = 0.38;
  return canvasTex(tw, th, (g, w, h) => {
    const X = (z) => (frontOnLeft ? (L / 2 - z) / L : (z + L / 2) / L) * w;
    const Y = (y) => (1 - (y - CL) / (Hh - CL)) * h;
    const pxm = w / L, pym = h / (Hh - CL);
    g.fillStyle = liv.body; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.10)'); gr.addColorStop(0.55, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = shade(liv.body, 0.5); g.fillRect(0, Y(CL + 0.3), w, h);
    // swoosh
    g.fillStyle = liv.stripe; g.beginPath();
    g.moveTo(X(-L / 2), Y(0.78)); g.bezierCurveTo(X(-L * 0.12), Y(0.78), X(L * 0.12), Y(1.22), X(L / 2), Y(1.3));
    g.lineTo(X(L / 2), Y(1.1)); g.bezierCurveTo(X(L * 0.18), Y(1.03), X(-L * 0.06), Y(0.62), X(-L / 2), Y(0.62)); g.closePath(); g.fill();
    g.strokeStyle = shade(liv.stripe, 0.75); g.lineWidth = Math.max(2, h * 0.012); g.beginPath();
    g.moveTo(X(-L / 2), Y(0.96)); g.bezierCurveTo(X(-L * 0.06), Y(0.96), X(L * 0.2), Y(1.4), X(L / 2), Y(1.44)); g.stroke();
    // company name
    const txt = (liv.company || '').toUpperCase();
    g.font = 'italic 900 ' + Math.round(0.3 * pym) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillText(txt, X(-L * 0.1) + 2, Y(1.08) + 3, w * 0.5);
    g.fillStyle = lightCol(liv.body) ? '#1b2631' : '#ffffff'; g.fillText(txt, X(-L * 0.1), Y(1.08), w * 0.5);
    g.font = 'bold ' + Math.round(0.13 * pym) + 'px sans-serif'; g.fillStyle = lightCol(liv.body) ? '#34495e' : '#e8edf2';
    g.fillText((def.name || '').toUpperCase(), X(L / 2 - 2.6), Y(0.55));
    // arch shading
    g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = Math.max(2, 0.06 * pym);
    for (const z of axles(def)) { g.beginPath(); g.ellipse(X(z), Y(0.52), 0.7 * pxm, 0.7 * pym, 0, Math.PI, 0); g.stroke(); }
    if (door) { g.fillStyle = '#1a2430'; g.fillRect(X(L / 2 - 1.3) - 0.5 * pxm, Y(Hh - 0.3), pxm, Y(0.45) - Y(Hh - 0.3)); }
  });
}
function ledTex(text) {
  return canvasTex(512, 64, (g, w, h) => {
    g.fillStyle = '#060606'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff9a1a'; g.shadowColor = '#ff7a00'; g.shadowBlur = 8;
    g.font = 'bold 40px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text.toUpperCase().slice(0, 20), w / 2, h / 2 + 2);
  });
}
function textTex(text, col) {
  return canvasTex(512, 96, (g, w, h) => {
    g.fillStyle = col; g.font = 'italic 900 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text.toUpperCase().slice(0, 18), w / 2, h / 2, w - 10);
  });
}

// returns { group, wheels, frontWheels, lamps, mirrorPos, heads, tails }
// shared bus body layout, used by the exterior and by the interior (interior.js) so they line up
export function busLayout(def) {
  const L = def.len, W = def.wid, Hh = def.hei, CL = 0.38;
  const coach = ['express', 'sleeper', 'luxury'].includes(def.id), dd = def.decks === 2, mini = def.len < 9;
  const b = 0.12, e = 0.11, zf = L / 2 - e, zr = -L / 2 + e, yb = CL + e, yt = Hh - e;
  const rake = coach ? 0.62 : dd ? 0.1 : mini ? 0.32 : 0.22;
  const wsB = coach ? 1.2 : 1.3, frontTop = yt - 0.32;
  const zAt = (y) => (y <= wsB ? zf : zf - rake * Math.min(1, (y - wsB) / (frontTop - wsB)));
  const mid = CL + (Hh - CL) * 0.5;
  const wsT = dd ? mid - 0.1 : frontTop - 0.02;
  const bands = dd ? [[1.45, mid - 0.25], [mid + 0.35, yt - 0.28]] : def.id === 'sleeper' ? [[1.1, 1.72], [2.2, Hh - 0.45]] : [[coach ? 1.45 : mini ? 1.35 : 1.55, Hh - (coach ? 0.42 : 0.38)]];
  const rear = zr + 0.45;
  const pillarZ = bands.map(([y0, y1]) => {
    const f0 = zAt(y0) - 0.22, f1 = zAt(y1) - 0.22;
    const step = coach && def.id !== 'sleeper' ? 1.9 : 1.2, n = Math.max(2, Math.round((f1 - rear) / step)), out = [];
    for (let i = 1; i < n; i++) out.push(rear + i * ((Math.min(f0, f1) - rear) / n));
    return out;
  });
  return { L, W, Hh, CL, coach, dd, mini, b, e, zf, zr, yb, yt, rake, wsB, frontTop, zAt, mid, wsT, bands, rear, pillarZ, pw: coach ? 0.06 : 0.12 };
}
export { shapeOf, extrudeSide, slab, Parts, mergeList, bake };

export function buildBusExterior(def, liv, opts = {}) {
  const lht = opts.lht !== false, hiTex = opts.hiTex !== false;
  const { L, W, Hh, CL, coach, dd, b, e, zf, zr, yb, yt, rake, wsB, frontTop, zAt, mid, wsT, bands, rear, pillarZ, pw } = busLayout(def);
  const g = new THREE.Group();
  const ax = axles(def), wr = 0.52, ra = 0.64;
  // body
  const c = [['M', zr + 0.35, yb]];
  arches(c, ax, yb, wr, ra);
  c.push(['L', zf - 0.4, yb], ['Q', zf, yb, zf, yb + 0.4], ['L', zf, wsB], ['L', zf - rake, frontTop], ['Q', zf - rake - 0.04, yt, zf - rake - 0.45, yt]);
  c.push(['L', zr + 0.4, yt], ['Q', zr, yt, zr, yt - 0.4], ['L', zr, yb + 0.35], ['Q', zr, yb, zr + 0.35, yb]);
  const bodyGeo = extrudeSide(shapeOf(c), W, b, 4);
  const [lid, side] = bodyGeo.groups; bodyGeo.clearGroups();
  bodyGeo.addGroup(lid.start, lid.count / 2, 0); bodyGeo.addGroup(lid.start + lid.count / 2, lid.count / 2, 2); bodyGeo.addGroup(side.start, side.count, 1);
  const tw = hiTex ? 2048 : 1024, th = hiTex ? 512 : 256;
  const texL = drawLivery(def, liv, true, lht, tw, th), texR = drawLivery(def, liv, false, !lht, tw, th);
  const sy = 1 / (Hh - CL), oy = -CL / (Hh - CL);
  texL.repeat.set(-1 / L, sy); texL.offset.set(0.5, oy); texR.repeat.set(1 / L, sy); texR.offset.set(0.5, oy);
  const body = new THREE.Mesh(bodyGeo, [paintMat(0, false, texL), paintMat(new THREE.Color(liv.body).getHex(), false), paintMat(0, false, texR)]);
  body.castShadow = true; g.add(body);
  const P = new Parts(L, W);
  // side glazing
  const glassShapes = [], pillars = [];
  bands.forEach(([y0, y1], bi) => {
    const f0 = zAt(y0) - 0.22, f1 = zAt(y1) - 0.22, q = 0.1;
    glassShapes.push(shapeOf([['M', rear + q, y0], ['L', f0 - q, y0], ['Q', f0, y0, f0 - (f0 - f1) * (q / (y1 - y0)), y0 + q], ['L', f1 + (f0 - f1) * (q / (y1 - y0)), y1 - q], ['Q', f1, y1, f1 - q, y1], ['L', rear + q, y1], ['Q', rear, y1, rear, y1 - q], ['L', rear, y0 + q], ['Q', rear, y0, rear + q, y0]]));
    for (const z of pillarZ[bi]) pillars.push(shapeOf([['M', z - pw / 2, y0 - 0.01], ['L', z + pw / 2, y0 - 0.01], ['L', z + pw / 2, y1 + 0.01], ['L', z - pw / 2, y1 + 0.01]]));
  });
  P.add('glass', extrudeSide(glassShapes, W + 0.02, 0, 1));
  P.add(coach ? 'trim' : 'paint', extrudeSide(pillars, W + 0.045, 0, 1));
  // windshield(s) + destination board
  const off = b * 0.9 + 0.012;
  P.add('glass', slab(zAt(wsB + 0.05), wsB + 0.05, zAt(wsT), wsT, W - 0.22, off, coach ? 0.1 : 0.03));
  if (dd) P.add('glass', slab(zAt(mid + 0.25), mid + 0.25, zAt(yt - 0.3), yt - 0.3, W - 0.3, off, 0.02));
  const dY0 = dd ? mid - 0.02 : wsT - 0.3, dY1 = dd ? mid + 0.2 : wsT - 0.04;
  const dest = slab(zAt(dY0), dY0, zAt(dY1), dY1, W * (coach ? 0.55 : 0.75), off + 0.012);
  g.add(new THREE.Mesh(dest, new THREE.MeshBasicMaterial({ map: ledTex(opts.dest || 'EXPRESS') })));
  // front details
  for (const s of [1, -1]) {
    P.box('trim', 0.72, 0.28, 0.08, [s * (W / 2 - 0.44), 0.88, zf + 0.07]);
    P.box('head', 0.6, 0.18, 0.08, [s * (W / 2 - 0.44), 0.86, zf + 0.1]);
    P.box('head', 0.62, 0.025, 0.09, [s * (W / 2 - 0.44), 1.0, zf + 0.1]);
    P.box(s > 0 ? 'indL' : 'indR', 0.13, 0.18, 0.08, [s * (W / 2 - 0.07), 0.88, zf + 0.08]);
    P.cyl('head', 0.06, 0.06, 0.05, [s * (W / 2 - 0.38), yb + 0.13, zf + 0.16], [R90, 0, 0]);
    P.box('trim', 0.9, 0.025, 0.025, [s * W * 0.22, wsB + 0.1, zf + 0.13], [0, 0, s * 0.12]);
    P.heads.push([s * (W / 2 - 0.44), 0.86, zf + 0.25]);
    // rear lamps
    P.box('tail', 0.16, 0.85, 0.08, [s * (W / 2 - 0.13), 1.15, zr - 0.08]);
    P.box(s > 0 ? 'indL' : 'indR', 0.16, 0.18, 0.08, [s * (W / 2 - 0.13), 1.7, zr - 0.08]);
    P.box('head', 0.12, 0.1, 0.06, [s * (W / 2 - 0.36), 0.75, zr - 0.08]);
    P.tails.push([s * (W / 2 - 0.13), 1.15, zr - 0.22]);
    P.box('tail', 0.08, 0.05, 0.05, [s * (W / 2 - 0.15), Hh - 0.05, zf - rake - 0.3]);
  }
  P.box('trim', W * 0.42, 0.34, 0.06, [0, 0.84, zf + 0.09]);
  for (let k = 0; k < 3; k++) P.box('chrome', W * 0.42, 0.022, 0.08, [0, 0.74 + k * 0.1, zf + 0.1]);
  P.box('trim', W - 0.06, 0.22, 0.16, [0, yb + 0.12, zf + 0.06]);
  P.box('chrome', 0.34, 0.08, 0.03, [0, wsB - 0.08, zf + 0.12]);
  P.add('plate', new THREE.PlaneGeometry(0.55, 0.14), [0, yb + 0.33, zf + 0.15]);
  P.box('trim', W - 0.06, 0.22, 0.16, [0, yb + 0.12, zr - 0.06]);
  P.box('trim', W * 0.62, 0.48, 0.04, [0, 0.9, zr - 0.1]);
  for (let k = 0; k < 4; k++) P.box('chrome', W * 0.6, 0.02, 0.05, [0, 0.72 + k * 0.12, zr - 0.11]);
  P.add('plate', new THREE.PlaneGeometry(0.55, 0.14), [0, 0.58, zr - 0.15], [0, Math.PI, 0]);
  if (!coach || dd) P.add('glass', slab(zr, yt - 0.38, zr, dd ? mid + 0.3 : Hh * 0.55, W - 0.45, off));
  else P.add('glass', slab(zr, yt - 0.3, zr, yt - 0.75, W - 0.6, off));
  // belt chrome line + roof
  if (coach) for (const s of [1, -1]) P.box('chrome', 0.02, 0.035, L - 1.4, [s * (W / 2 + 0.012), bands[0][0] - 0.07, -0.25]);
  if (coach || def.id === 'city') {
    const pl = L * (coach ? 0.38 : 0.25), ph = coach ? 0.24 : 0.2;
    P.add('roof', extrudeSide(shapeOf([['M', -pl / 2, Hh - 0.03], ['L', pl / 2, Hh - 0.03], ['Q', pl / 2 + 0.35, Hh - 0.03, pl / 2 + 0.2, Hh + ph], ['L', -pl / 2 + 0.1, Hh + ph], ['Q', -pl / 2 - 0.05, Hh + ph, -pl / 2, Hh - 0.03]]), W * 0.72, 0.06, 3), [0, 0, -L * 0.06]);
  }
  P.box('trim', 0.7, 0.05, 0.7, [0, Hh + 0.0, L * 0.22]);
  // mirrors
  const mirrorPos = [];
  for (const s of [1, -1]) {
    let mp;
    if (coach) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * (W / 2 - 0.08), yt - 0.22, zf - rake - 0.25), new THREE.Vector3(s * (W / 2 + 0.18), yt - 0.12, zf - rake + 0.1), new THREE.Vector3(s * (W / 2 + 0.3), yt - 0.5, zf + 0.18), new THREE.Vector3(s * (W / 2 + 0.28), Hh - 1.0, zf + 0.32)]);
      P.add('trim', new THREE.TubeGeometry(curve, 16, 0.028, 6, false));
      mp = [s * (W / 2 + 0.28), Hh - 1.25, zf + 0.33];
      P.box('roof', 0.13, 0.52, 0.28, mp); P.box('chrome', 0.11, 0.46, 0.02, [mp[0], mp[1], mp[2] - 0.15]);
    } else {
      P.box('trim', 0.5, 0.04, 0.04, [s * (W / 2 + 0.22), Hh - 0.62, zf - 0.18]);
      P.box('trim', 0.04, 0.4, 0.04, [s * (W / 2 + 0.45), Hh - 0.8, zf - 0.18]);
      mp = [s * (W / 2 + 0.45), Hh - 1.1, zf - 0.12];
      P.box('trim', 0.1, 0.48, 0.26, mp);
    }
    mirrorPos.push(new THREE.Vector3(...mp));
    // wheel wells
    for (const z of ax) P.add('trim', new THREE.CircleGeometry(ra - 0.02, 18), [s * (W / 2 - 0.42), wr, z], [0, s * R90, 0]);
    ax.forEach((z, i) => P.wheel(s * (W / 2 - 0.21), z, wr, 0.3, coach ? 'chrome' : 'steel', i === 0));
  }
  const proto = P.done();
  const lamps = lampMats();
  const inst = instantiate(proto, (k) => resolveBus(k, liv, lamps, opts.plate), g);
  return { group: g, wheels: inst.wheels, frontWheels: inst.frontWheels, lamps, mirrorPos, heads: proto.heads, tails: proto.tails, L, W };
}
function resolveBus(k, liv, lamps, plateKind) {
  if (lamps[k]) return lamps[k];
  if (k === 'paint') return MAT.paint(new THREE.Color(liv.body).getHex());
  if (k === 'roof') return MAT.paint(new THREE.Color(liv.roof || liv.body).getHex());
  if (k === 'plate') return plateMat(plateKind || 'y', 0);
  return MAT[k]();
}

// ---------------------------------------------------------------- instancing
function instantiate(proto, resolve, group) {
  const g = group || new THREE.Group();
  for (const k in proto.geo) { const m = new THREE.Mesh(proto.geo[k], resolve(k)); g.add(m); }
  const wheels = [], frontWheels = [];
  for (const w of proto.wheels) {
    const wg = new THREE.Group(); wg.position.set(w.x, w.r, w.z); wg.userData.r = w.r;
    wg.add(new THREE.Mesh(wheelGeo(w.r, w.w), wheelMats(w.kind)));
    g.add(wg); wheels.push(wg); if (w.front) frontWheels.push(wg);
  }
  return { group: g, wheels, frontWheels };
}

const PROTOS = {};
const proto = (k, f) => (PROTOS[k + QUALITY] ||= f());
const CAR_COLS = [[0xf2f2ee, 0], [0xf2f2ee, 0], [0xb9bdc1, 1], [0xb9bdc1, 1], [0x5b6067, 1], [0x111214, 0], [0x8e1616, 0], [0x1c3b78, 1], [0x6b1f2a, 1], [0x4a3426, 1], [0xc9b48c, 1], [0x2f5d3a, 1], [0xd35a12, 0]];
const BUS_LIVS = [
  { body: '#b3261e', stripe: '#f5f5f5', roof: '#eeeeee', company: 'STATE TRANSPORT' },
  { body: '#1565c0', stripe: '#ffca28', roof: '#eeeeee', company: 'CITY BUS' },
  { body: '#f2f2f2', stripe: '#00897b', roof: '#cfd8dc', company: 'EXPRESS LINES' },
  { body: '#2e7d32', stripe: '#fdd835', roof: '#eeeeee', company: 'GREEN LINE' },
];

// traffic vehicle: type is the traffic class (car/suv/truck/auto/bike/bus); the model is chosen inside
export function buildVehicle(type, R, india, night = false) {
  const lamps = lampMats();
  let pr, col, col2 = 0xffffff, plate = india ? 'w' : 'eu', metallic = false, cloth = 0x2a5d8f;
  if (type === 'car' || type === 'suv') {
    const kind = type === 'suv' ? 'suv' : R() < (india ? 0.6 : 0.35) ? 'hatch' : 'sedan';
    pr = proto('car' + kind, () => carProto(kind));
    [col, metallic] = CAR_COLS[Math.floor(R() * CAR_COLS.length)].map((v, i) => (i ? !!v : v));
  } else if (type === 'truck') {
    const tempo = india && R() < 0.35;
    pr = tempo ? proto('tempo', tempoProto) : proto('truck' + india, () => truckProto(india));
    col = tempo ? [0xf2f2ee, 0x1f5fae, 0xe8e2d0][Math.floor(R() * 3)] : india ? [0xd35400, 0x2471a3, 0xf4d03f, 0x1e8449, 0xc0392b][Math.floor(R() * 5)] : [0xf2f2f2, 0x1f3b73, 0xb71c1c, 0x333333][Math.floor(R() * 4)];
    col2 = india ? [0xe67e22, 0xf1c40f, 0x2e86c1, 0x27ae60][Math.floor(R() * 4)] : 0xeeeeee;
    cloth = [0x1f4f8f, 0x2e7d32, 0x6d4c41, 0xc9a227][Math.floor(R() * 4)];
    if (india) plate = 'y';
  } else if (type === 'tractor') {
    pr = proto('tractor', tractorProto);
    col = [0xc62828, 0x1565c0, 0x2e7d32, 0xef6c00][Math.floor(R() * 4)];
    col2 = [0x2e7d32, 0x1565c0, 0x8d6e63, 0xc0392b][Math.floor(R() * 4)];
    cloth = R() < 0.5 ? 0xcdb06a : 0x6f9a3a; plate = 'y';
  } else if (type === 'auto') {
    pr = proto('auto', autoProto);
    const green = R() < 0.5;
    col = green ? 0x1e7d45 : 0x151515; col2 = green ? 0xf2c40f : 0xf2c40f; plate = 'y';
    if (!green) { col = 0xf2c40f; col2 = 0x161616; }
  } else if (type === 'bike') {
    pr = proto('bike', bikeProto);
    col = [0x111111, 0xb71c1c, 0x1565c0, 0x5b6067, 0xe65100][Math.floor(R() * 5)];
    col2 = [0x111111, 0xf2f2f2, 0xc62828, 0x1e88e5][Math.floor(R() * 4)];
    cloth = [0x2e86c1, 0xc0392b, 0x7d3c98, 0x229954, 0xe8e2d0, 0x34495e][Math.floor(R() * 6)];
  } else {
    // bus: clone a cached exterior with its own lamps
    const li = Math.floor(R() * BUS_LIVS.length);
    const def = li === 2 ? { id: 'express', name: 'Express', len: 12, wid: 2.55, hei: 3.4, decks: 1 } : { id: 'city', name: 'Ordinary', len: 11, wid: 2.5, hei: 3.1, decks: 1 };
    const key = 'bus' + li + (india ? 1 : 0);
    const P0 = (PROTOS[key + QUALITY] ||= buildBusExterior(def, { ...BUS_LIVS[li], company: india ? BUS_LIVS[li].company : 'INTERCITY' }, { hiTex: false, dest: li === 2 ? 'EXPRESS' : 'CITY', plate: india ? 'y' : 'eu' }));
    const g = P0.group.clone(true);
    const map = new Map([[P0.lamps.head, lamps.head], [P0.lamps.tail, lamps.tail], [P0.lamps.indL, lamps.indL], [P0.lamps.indR, lamps.indR]]);
    const wheels = [];
    g.traverse((o) => { if (o.isMesh && map.has(o.material)) o.material = map.get(o.material); if (o.userData.r && o.isGroup) wheels.push(o); });
    return finish(g, { L: P0.L, W: P0.W, heads: P0.heads, tails: P0.tails }, wheels, lamps, night);
  }
  const plateK = Math.floor(R() * 6);
  const skin = [0x8d5524, 0xc68642, 0xa0683a, 0x5c3a1e][Math.floor(R() * 4)];
  const resolve = (k) => {
    if (lamps[k]) return lamps[k];
    switch (k) {
      case 'paint': return MAT.paint(col, metallic);
      case 'paint2': return MAT.paint(col2);
      case 'canopy': return MAT.ds(col2);
      case 'plate': return plateMat(plate, plateK);
      case 'cloth': return MAT.matte(cloth);
      case 'rider': return MAT.matte(type === 'auto' ? 0x9c8b5e : cloth);
      case 'pants': return MAT.matte(0x2b2f3a);
      case 'seat': return MAT.matte(0x1c1c1e);
      case 'skin': return MAT.matte(skin);
      case 'hair': return MAT.matte(0x141414);
      case 'art': return cached('truckArt', () => std({ map: truckArtTex(), roughness: 0.8 }));
      default: return MAT[k]();
    }
  };
  const inst = instantiate(pr, resolve);
  return finish(inst.group, pr, inst.wheels, lamps, night);
}
function finish(g, pr, wheels, lamps, night) {
  g.rotation.order = 'YXZ';
  addShadow(g, pr.L, pr.W);
  if (night) { lamps.head.color.set(0xffffff); g.userData.glows = addGlows(g, pr.heads, pr.tails); }
  g.userData.L = pr.L; g.userData.W = pr.W; g.userData.wheels = wheels; g.userData.lamps = lamps;
  return g;
}
function truckArtTex() {
  return canvasTex(256, 192, (g, w, h) => {
    const cols = ['#e74c3c', '#f1c40f', '#27ae60', '#2980b9', '#e67e22', '#8e44ad'];
    g.fillStyle = '#f39c12'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.moveTo(i * 22, 0); g.lineTo(i * 22 + 11, 20); g.lineTo(i * 22 + 22, 0); g.fill(); }
    g.fillStyle = '#c0392b'; g.fillRect(0, h * 0.28, w, h * 0.42);
    g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('HORN', w / 2, h * 0.38); g.fillText('OK PLEASE', w / 2, h * 0.53); g.font = 'bold 15px sans-serif'; g.fillText('USE DIPPER AT NIGHT', w / 2, h * 0.65);
    g.fillStyle = '#2c3e50'; g.fillRect(0, h * 0.78, w, h * 0.22);
    g.fillStyle = '#f1c40f'; g.font = 'bold 20px sans-serif'; g.fillText('KEEP DISTANCE', w / 2, h * 0.89);
  });
}
