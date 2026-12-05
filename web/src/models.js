// Procedural low-poly models: buses (exterior + driver cockpit + saloon), traffic, animals, people.
import * as THREE from 'three';
import { canvasTex, shade } from './util.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const CLEAR = 0.38; // ground clearance of the body

// ---------------- livery textures ----------------
function drawSide(def, liv, frontOnLeft, door) {
  const L = def.len;
  return canvasTex(1024, 256, (g, w, h) => {
    const X = (z) => (frontOnLeft ? (L / 2 - z) / L : (z + L / 2) / L) * w; // z in bus coords (+front)
    g.fillStyle = liv.body; g.fillRect(0, 0, w, h);
    g.fillStyle = liv.roof; g.fillRect(0, 0, w, h * 0.07);
    const bands = def.decks === 2 ? [[0.1, 0.36], [0.52, 0.78]] : [[0.11, 0.52]];
    for (const [a, b] of bands) {
      const grd = g.createLinearGradient(0, a * h, 0, b * h);
      grd.addColorStop(0, '#2b3d4f'); grd.addColorStop(1, '#0f1820');
      g.fillStyle = grd; g.fillRect(4, a * h, w - 8, (b - a) * h);
      g.fillStyle = liv.body;
      const n = Math.round(L / 1.25);
      for (let i = 0; i <= n; i++) g.fillRect(i * (w / n) - 4, a * h, 8, (b - a) * h);
      g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(4, a * h + 3, w - 8, (b - a) * h * 0.18);
    }
    const sy = def.decks === 2 ? 0.43 : 0.6;
    g.fillStyle = liv.stripe; g.fillRect(0, sy * h, w, h * 0.07);
    g.fillRect(0, (sy + 0.1) * h, w, h * 0.025);
    g.fillStyle = liv.stripe;
    g.font = 'bold ' + Math.round(h * 0.13) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(liv.company.toUpperCase(), w * 0.5, h * (def.decks === 2 ? 0.88 : 0.8));
    if (door) {
      const dz = [L / 2 - 1.3, -L / 2 + 2.6];
      for (const z of (def.len > 9 ? dz : [dz[0]])) {
        const x = X(z), dw = w * (1.05 / L);
        g.fillStyle = '#1a2530'; g.fillRect(x - dw / 2, h * 0.12, dw, h * 0.86);
        g.strokeStyle = '#999'; g.lineWidth = 3; g.strokeRect(x - dw / 2, h * 0.12, dw, h * 0.86);
        g.beginPath(); g.moveTo(x, h * 0.12); g.lineTo(x, h); g.stroke();
      }
    }
    // wheel arches
    g.fillStyle = '#111';
    for (const z of axles(def)) { g.beginPath(); g.arc(X(z), h, h * 0.2, Math.PI, 0); g.fill(); }
  });
}
export function axles(def) {
  const L = def.len;
  if (def.id === 'luxury') return [L / 2 - 2.6, -L / 2 + 3.4, -L / 2 + 2.1];
  return [L / 2 - (def.len < 9 ? 1.4 : 2.4), -L / 2 + (def.len < 9 ? 1.8 : 3.0)];
}
function drawFront(def, liv, dest) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = liv.body; g.fillRect(0, 0, w, h);
    g.fillStyle = '#111'; g.fillRect(w * 0.1, h * 0.03, w * 0.8, h * 0.09);
    g.fillStyle = '#ff9a1a'; g.font = 'bold ' + Math.round(h * 0.07) + 'px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(dest.toUpperCase().slice(0, 16), w / 2, h * 0.077);
    const top = def.decks === 2 ? 0.14 : 0.14, bot = def.decks === 2 ? 0.62 : 0.56;
    if (def.decks === 2) { g.fillStyle = '#16212b'; g.fillRect(w * 0.06, h * 0.14, w * 0.88, h * 0.2); }
    const grd = g.createLinearGradient(0, h * 0.36, 0, h * bot);
    grd.addColorStop(0, '#30465a'); grd.addColorStop(1, '#0d151c');
    g.fillStyle = grd; g.fillRect(w * 0.05, h * (def.decks === 2 ? 0.38 : top), w * 0.9, h * (bot - (def.decks === 2 ? 0.38 : top)));
    g.fillStyle = liv.stripe; g.fillRect(0, h * 0.7, w, h * 0.05);
    g.fillStyle = '#333'; g.fillRect(w * 0.28, h * 0.78, w * 0.44, h * 0.12);
    g.fillStyle = '#ffd'; g.fillRect(w * 0.36, h * 0.92, w * 0.28, h * 0.06);
    g.fillStyle = '#000'; g.font = 'bold ' + Math.round(h * 0.045) + 'px monospace'; g.fillText('SB 01 2026', w / 2, h * 0.95);
  });
}
function drawRear(def, liv) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = liv.body; g.fillRect(0, 0, w, h);
    g.fillStyle = '#16212b'; g.fillRect(w * 0.12, h * 0.12, w * 0.76, h * 0.3);
    g.fillStyle = liv.stripe; g.fillRect(0, h * 0.55, w, h * 0.06);
    g.font = 'bold ' + Math.round(h * 0.08) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(liv.company.toUpperCase().slice(0, 14), w / 2, h * 0.68);
    g.fillStyle = '#ffd'; g.fillRect(w * 0.36, h * 0.84, w * 0.28, h * 0.07);
    g.fillStyle = '#000'; g.font = 'bold ' + Math.round(h * 0.045) + 'px monospace'; g.fillText('SB 01 2026', w / 2, h * 0.875);
  });
}

export function dashTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.userData = { c, g: c.getContext('2d') };
  return t;
}
export function drawDash(t, kmh, rpm, fuel, gear, ind, lights) {
  const { g } = t.userData, w = 512, h = 160;
  g.fillStyle = '#121416'; g.fillRect(0, 0, w, h);
  const gauge = (cx, val, max, label, col) => {
    g.strokeStyle = '#555'; g.lineWidth = 6; g.beginPath(); g.arc(cx, 92, 62, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    g.strokeStyle = col; g.beginPath(); g.arc(cx, 92, 62, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, val / max)); g.stroke();
    const a = Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, val / max);
    g.strokeStyle = '#ff5a2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, 92); g.lineTo(cx + Math.cos(a) * 54, 92 + Math.sin(a) * 54); g.stroke();
    g.fillStyle = '#eee'; g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.fillText(label, cx, 132);
  };
  gauge(100, kmh, 140, Math.round(kmh) + '', '#4fc3f7');
  gauge(412, rpm, 3000, (rpm / 1000).toFixed(1) + 'k', '#ffb74d');
  g.fillStyle = '#0f0'; g.font = 'bold 40px monospace'; g.textAlign = 'center'; g.fillText(gear, 256, 70);
  g.fillStyle = '#333'; g.fillRect(206, 96, 100, 14); g.fillStyle = fuel < 0.15 ? '#f44' : '#8c4'; g.fillRect(206, 96, 100 * fuel, 14);
  g.fillStyle = '#aaa'; g.font = '14px sans-serif'; g.fillText('FUEL', 256, 128);
  if (ind & 1) { g.fillStyle = '#2f2'; g.fillText('◀', 222, 24); }
  if (ind & 2) { g.fillStyle = '#2f2'; g.fillText('▶', 290, 24); }
  if (lights) { g.fillStyle = '#39f'; g.fillText('◉ HEAD', 256, 150); }
  t.needsUpdate = true;
}

// ---------------- bus ----------------
export function buildBus(def, liv, opts) {
  const { lht, dest } = opts; // lht: left-hand traffic (driver sits on right, doors on left)
  const root = new THREE.Group();
  const ext = new THREE.Group(), int = new THREE.Group();
  root.add(ext, int);
  const L = def.len, W = def.wid, Hh = def.hei, bh = Hh - CLEAR;
  const sideL = drawSide(def, liv, true, lht), sideR = drawSide(def, liv, false, !lht);
  const mats = [lam(0xffffff, { map: sideL }), lam(0xffffff, { map: sideR }), lam(liv.roof), lam(0x222222), lam(0xffffff, { map: drawFront(def, liv, dest) }), lam(0xffffff, { map: drawRear(def, liv) })];
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, bh, L), mats);
  body.position.y = CLEAR + bh / 2; body.castShadow = true; ext.add(body);
  // roof AC pod for coaches
  if (def.id === 'luxury' || def.id === 'express' || def.id === 'sleeper') {
    const pod = box(W * 0.7, 0.22, L * 0.35, lam(shade(liv.roof, 0.85))); pod.position.set(0, Hh + 0.11, -L * 0.05); ext.add(pod);
  }
  // wheels
  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.34, 16); wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = lam(0x1a1a1a), hubMat = lam(0xb0b0b0);
  const hubGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.36, 10); hubGeo.rotateZ(Math.PI / 2);
  root.userData.wheels = []; root.userData.frontWheels = [];
  axles(def).forEach((z, ai) => {
    for (const s of [1, -1]) {
      const wg = new THREE.Group(); const wm = new THREE.Mesh(wheelGeo, wheelMat); wg.add(wm, new THREE.Mesh(hubGeo, hubMat));
      wg.position.set(s * (W / 2 - 0.2), 0.52, z); ext.add(wg);
      root.userData.wheels.push(wg); if (ai === 0) root.userData.frontWheels.push(wg);
    }
  });
  // lights
  const hlMat = new THREE.MeshBasicMaterial({ color: 0xfff6d0 }), tlMat = new THREE.MeshBasicMaterial({ color: 0x990000 });
  const indMatF = [new THREE.MeshBasicMaterial({ color: 0x664400 }), new THREE.MeshBasicMaterial({ color: 0x664400 })];
  for (const s of [1, -1]) {
    const hl = box(0.4, 0.2, 0.05, hlMat); hl.position.set(s * (W / 2 - 0.35), 0.95, L / 2 + 0.01); ext.add(hl);
    const tl = box(0.25, 0.45, 0.05, tlMat); tl.position.set(s * (W / 2 - 0.2), 1.1, -L / 2 - 0.01); ext.add(tl);
    const mi = s > 0 ? indMatF[0] : indMatF[1];
    const fi = box(0.2, 0.12, 0.05, mi); fi.position.set(s * (W / 2 - 0.12), 1.2, L / 2 + 0.02); ext.add(fi);
    const ri = box(0.2, 0.15, 0.05, mi); ri.position.set(s * (W / 2 - 0.2), 1.45, -L / 2 - 0.02); ext.add(ri);
    // mirror arms
    const arm = box(0.45, 0.05, 0.05, lam(0x222222)); arm.position.set(s * (W / 2 + 0.2), Hh - 0.6, L / 2 - 0.1); ext.add(arm);
    const mir = box(0.08, 0.45, 0.25, lam(0x222222)); mir.position.set(s * (W / 2 + 0.42), Hh - 0.85, L / 2 - 0.1); ext.add(mir);
  }
  root.userData.tailMat = tlMat; root.userData.headMat = hlMat; root.userData.indMat = indMatF; // [left(+x), right(-x)]

  // ---------- interior ----------
  const floorY = 0.95, winBot = CLEAR + bh * (def.decks === 2 ? 0.64 : 0.48), winTop = CLEAR + bh * 0.89;
  const intMat = lam(0xd8d2c4, { side: THREE.DoubleSide }), darkMat = lam(0x2a2a2e, { side: THREE.DoubleSide });
  const floor = box(W - 0.1, 0.05, L - 0.1, lam(0x55504a)); floor.position.y = floorY; int.add(floor);
  const ceilY = def.decks === 2 ? CLEAR + bh * 0.5 : Hh - 0.12;
  const ceil = box(W - 0.1, 0.05, L - 0.1, intMat); ceil.position.y = ceilY + (def.decks === 2 ? 0 : 0); int.add(ceil);
  const wb = def.decks === 2 ? CLEAR + bh * 0.22 : winBot; // lower-deck window bottom for DD
  const wt = def.decks === 2 ? ceilY - 0.05 : winTop;
  for (const s of [1, -1]) {
    const low = box(0.06, wb - floorY, L - 0.2, intMat); low.position.set(s * (W / 2 - 0.05), (wb + floorY) / 2, 0); int.add(low);
    const up = box(0.06, ceilY - wt + 0.05, L - 0.2, intMat); up.position.set(s * (W / 2 - 0.05), (ceilY + wt) / 2, 0); int.add(up);
    const n = Math.round(L / 1.25);
    for (let i = 0; i <= n; i++) {
      const p = box(0.08, wt - wb, 0.12, darkMat); p.position.set(s * (W / 2 - 0.05), (wt + wb) / 2, -L / 2 + i * (L / n)); int.add(p);
    }
  }
  const rear = box(W - 0.1, ceilY - floorY, 0.06, intMat); rear.position.set(0, (ceilY + floorY) / 2, -L / 2 + 0.06); int.add(rear);
  // windshield frame
  const wsBot = 1.55, front = L / 2 - 0.05;
  const dash = box(W - 0.1, 0.42, 0.9, lam(0x1e1f22)); dash.position.set(0, wsBot - 0.21, front - 0.45); int.add(dash);
  for (const s of [1, -1]) { const ap = box(0.14, ceilY - wsBot, 0.14, darkMat); ap.position.set(s * (W / 2 - 0.07), (ceilY + wsBot) / 2, front); int.add(ap); }
  const hdr = box(W, 0.26, 0.1, darkMat); hdr.position.set(0, ceilY - 0.13, front); int.add(hdr);
  const midBar = box(0.06, ceilY - wsBot, 0.06, darkMat); midBar.position.set(0, (ceilY + wsBot) / 2, front); int.add(midBar);
  // gauges
  const dashTex = dashTexture();
  const drvX = (lht ? -1 : 1) * (W / 2 - 0.62);
  const gp = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.24), new THREE.MeshBasicMaterial({ map: dashTex }));
  gp.position.set(drvX, wsBot + 0.005, front - 0.72); gp.rotation.x = -Math.PI / 2 + 0.55; int.add(gp);
  root.userData.dashTex = dashTex;
  // steering wheel
  const sw = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 28), lam(0x111111)); sw.add(rim);
  for (let k = 0; k < 3; k++) { const sp = box(0.24, 0.03, 0.02, lam(0x333333)); sp.position.x = 0; sp.rotation.z = k * Math.PI * 2 / 3 + Math.PI / 2; sp.translateX(0.11); sw.add(sp); }
  const hubc = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 12), lam(0x222222)); hubc.rotation.x = Math.PI / 2; sw.add(hubc);
  const swTilt = new THREE.Group(); swTilt.add(sw); swTilt.position.set(drvX, 1.55, front - 1.05); swTilt.rotation.x = -0.95; int.add(swTilt);
  const col = box(0.08, 0.08, 0.6, lam(0x222222)); col.position.set(drvX, 1.38, front - 0.85); col.rotation.x = -0.6; int.add(col);
  root.userData.steer = sw;
  const seat = box(0.55, 0.12, 0.55, lam(0x553322)); seat.position.set(drvX, 1.38, front - 1.75); int.add(seat);
  // wipers
  root.userData.wipers = [];
  for (const s of [-1, 1]) {
    const piv = new THREE.Group(); piv.position.set(s * W * 0.25, wsBot + 0.02, front - 0.02);
    const arm = box(0.03, 0.85, 0.02, lam(0x111111)); arm.position.y = 0.42; piv.add(arm); piv.rotation.z = -1.35; int.add(piv);
    root.userData.wipers.push(piv);
  }
  // garland across windshield (Indian touch)
  if (opts.garland) {
    const gm = lam(0xff8c00), gm2 = lam(0xffd400);
    for (let k = 0; k <= 16; k++) {
      const x = -W / 2 + 0.2 + k * ((W - 0.4) / 16), sag = Math.sin((k / 16) * Math.PI) * 0.18;
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), k % 2 ? gm : gm2); b.position.set(x, ceilY - 0.3 - sag, front - 0.12); int.add(b);
    }
  }
  // passenger seats (instanced)
  const rows = Math.max(3, Math.floor((L - 4) / 0.85));
  const seatGeo = new THREE.BoxGeometry(0.44, 0.1, 0.42), backGeo = new THREE.BoxGeometry(0.44, 0.6, 0.08);
  const seatColor = def.id === 'luxury' ? 0x2a3b55 : def.id === 'sleeper' ? 0x5a3a2a : 0x8a2d2d;
  const sCount = rows * 4;
  const si = new THREE.InstancedMesh(seatGeo, lam(seatColor), sCount), bi = new THREE.InstancedMesh(backGeo, lam(seatColor), sCount);
  const m4 = new THREE.Matrix4(); let k = 0;
  for (let r = 0; r < rows; r++) {
    const z = front - 2.6 - r * 0.85; if (z < -L / 2 + 0.6) break;
    for (const x of [-W / 2 + 0.35, -W / 2 + 0.8, W / 2 - 0.8, W / 2 - 0.35]) {
      m4.makeTranslation(x, floorY + 0.45, z); si.setMatrixAt(k, m4);
      m4.makeTranslation(x, floorY + 0.8, z - 0.22); bi.setMatrixAt(k, m4); k++;
    }
  }
  si.count = bi.count = k; int.add(si, bi);
  // handrail
  for (const s of [1, -1]) { const hr = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, L - 2.5, 6), lam(0xcccccc)); hr.rotation.x = Math.PI / 2; hr.position.set(s * 0.45, ceilY - 0.25, -0.8); int.add(hr); }
  const lightPanel = box(0.3, 0.02, L - 2, new THREE.MeshBasicMaterial({ color: 0xeeeedd })); lightPanel.position.set(0, ceilY - 0.04, -0.5); int.add(lightPanel);
  int.visible = false;
  root.userData.ext = ext; root.userData.int = int;
  root.userData.eye = new THREE.Vector3(drvX, 2.28, front - 1.6);
  root.userData.paxEye = new THREE.Vector3((lht ? 1 : -1) * (W / 2 - 0.4), 2.05, -L * 0.15);
  root.userData.mirrorPos = [new THREE.Vector3(W / 2 + 0.45, Hh - 0.85, L / 2 - 0.1), new THREE.Vector3(-W / 2 - 0.45, Hh - 0.85, L / 2 - 0.1)];
  return root;
}

// ---------------- traffic ----------------
const truckArtTex = () => canvasTex(256, 256, (g, w, h) => {
  const cols = ['#e74c3c', '#f1c40f', '#27ae60', '#2980b9', '#e67e22', '#8e44ad'];
  g.fillStyle = '#f39c12'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) { g.fillStyle = cols[i % cols.length]; g.beginPath(); g.moveTo(i * 22, 0); g.lineTo(i * 22 + 11, 24); g.lineTo(i * 22 + 22, 0); g.fill(); }
  g.fillStyle = '#c0392b'; g.fillRect(0, h * 0.3, w, h * 0.4);
  g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('HORN', w / 2, h * 0.38); g.fillText('OK PLEASE', w / 2, h * 0.52); g.font = 'bold 20px sans-serif'; g.fillText('USE DIPPER AT NIGHT', w / 2, h * 0.64);
  g.fillStyle = '#2c3e50'; g.fillRect(0, h * 0.8, w, h * 0.2);
  g.fillStyle = '#f1c40f'; g.font = 'bold 22px sans-serif'; g.fillText('KEEP DISTANCE', w / 2, h * 0.9);
});
let _truckArt = null;
const CAR_COLS = [0xffffff, 0xc0c0c0, 0x202020, 0xb03030, 0x2050a0, 0x406040, 0xd0b060, 0x804020];

export function buildVehicle(type, R, india) {
  const g = new THREE.Group();
  const col = CAR_COLS[Math.floor(R() * CAR_COLS.length)];
  const glass = lam(0x22313d), dark = lam(0x151515);
  const head = new THREE.MeshBasicMaterial({ color: 0xfff3c0 }), tail = new THREE.MeshBasicMaterial({ color: 0xaa1010 });
  let L = 4.2, W = 1.8;
  const wheel = (x, z, r = 0.32) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.22, 10), dark); w.rotation.z = Math.PI / 2; w.position.set(x, r, z); g.add(w); };
  const lights = (wd, y, l) => { for (const s of [1, -1]) { const a = box(0.25, 0.12, 0.04, head); a.position.set(s * (wd / 2 - 0.25), y, l / 2); g.add(a); const b = box(0.25, 0.12, 0.04, tail); b.position.set(s * (wd / 2 - 0.25), y, -l / 2); g.add(b); } };
  if (type === 'car') {
    const b = box(1.8, 0.65, 4.2, lam(col)); b.position.y = 0.6; g.add(b);
    const c = box(1.6, 0.55, 2.2, glass); c.position.set(0, 1.18, -0.2); g.add(c);
    const r = box(1.62, 0.06, 2.0, lam(col)); r.position.set(0, 1.47, -0.2); g.add(r);
    for (const s of [1, -1]) { wheel(s * 0.85, 1.3); wheel(s * 0.85, -1.3); }
    lights(1.8, 0.7, 4.2);
  } else if (type === 'suv') {
    L = 4.6; W = 1.9;
    const b = box(1.9, 0.9, 4.6, lam(col)); b.position.y = 0.8; g.add(b);
    const c = box(1.8, 0.65, 3.0, glass); c.position.set(0, 1.55, -0.3); g.add(c);
    for (const s of [1, -1]) { wheel(s * 0.9, 1.4, 0.38); wheel(s * 0.9, -1.4, 0.38); }
    lights(1.9, 0.9, 4.6);
  } else if (type === 'truck') {
    L = 8.5; W = 2.45;
    const cabCol = [0xd35400, 0x2471a3, 0xf4d03f, 0x27ae60, 0xc0392b][Math.floor(R() * 5)];
    const cab = box(2.4, 2.2, 2.0, lam(cabCol)); cab.position.set(0, 1.6, 3.2); g.add(cab);
    const ws = box(2.2, 0.8, 0.05, glass); ws.position.set(0, 2.1, 4.21); g.add(ws);
    if (!_truckArt) _truckArt = truckArtTex();
    const cargoMats = india ? [lam(0xe67e22), lam(0xe67e22), lam(0xd35400), lam(0x333333), lam(0xe67e22), lam(0xffffff, { map: _truckArt })] : lam(0xdddddd);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.7, 6.0), cargoMats); cargo.position.set(0, 1.95, -1.1); g.add(cargo);
    for (const s of [1, -1]) { wheel(s * 1.1, 3.2, 0.5); wheel(s * 1.1, -2.2, 0.5); wheel(s * 1.1, -3.3, 0.5); }
    lights(2.4, 0.9, 8.5);
  } else if (type === 'auto') {
    L = 2.7; W = 1.35;
    const green = R() < 0.5;
    const b = box(1.3, 0.6, 2.6, lam(green ? 0x1e8449 : 0x111111)); b.position.y = 0.55; g.add(b);
    const top = box(1.35, 0.08, 2.2, lam(green ? 0xf4d03f : 0xf4d03f)); top.position.set(0, 1.75, -0.15); g.add(top);
    const cab = box(1.3, 0.9, 1.6, lam(0x111111, { transparent: true, opacity: 0.25 })); cab.position.set(0, 1.28, -0.4); g.add(cab);
    const ws = box(1.0, 0.6, 0.05, glass); ws.position.set(0, 1.35, 0.75); g.add(ws);
    const nose = box(0.6, 0.5, 0.4, lam(green ? 0x1e8449 : 0xf4d03f)); nose.position.set(0, 0.6, 1.4); g.add(nose);
    wheel(0, 1.2, 0.24); wheel(0.6, -0.8, 0.24); wheel(-0.6, -0.8, 0.24);
    const hl = box(0.2, 0.15, 0.04, head); hl.position.set(0, 0.85, 1.62); g.add(hl);
  } else if (type === 'bike') {
    L = 1.9; W = 0.7;
    const b = box(0.35, 0.45, 1.6, lam(col)); b.position.y = 0.6; g.add(b);
    wheel(0, 0.7, 0.3); wheel(0, -0.7, 0.3);
    const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.75, 8), lam([0x2e86c1, 0xc0392b, 0x7d3c98, 0x229954][Math.floor(R() * 4)])); rider.position.set(0, 1.25, -0.1); g.add(rider);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), lam(0x111111)); helm.position.set(0, 1.75, -0.05); g.add(helm);
    const hl = box(0.15, 0.15, 0.04, head); hl.position.set(0, 0.95, 0.82); g.add(hl);
  } else if (type === 'bus') {
    L = 11; W = 2.5;
    const bc = [0xc0392b, 0x1f618d, 0x117a65, 0xf0f0f0][Math.floor(R() * 4)];
    const b = box(2.5, 2.8, 11, lam(bc)); b.position.y = 1.8; g.add(b);
    for (const s of [1, -1]) { const w = box(0.02, 0.9, 9.5, glass); w.position.set(s * 1.26, 2.4, 0); g.add(w); }
    const ws = box(2.3, 1.1, 0.03, glass); ws.position.set(0, 2.4, 5.51); g.add(ws);
    for (const s of [1, -1]) { wheel(s * 1.1, 3.2, 0.5); wheel(s * 1.1, -3.0, 0.5); }
    lights(2.5, 0.9, 11);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  g.userData.L = L; g.userData.W = W;
  return g;
}

export function buildAnimal(kind, R) {
  const g = new THREE.Group();
  const camel = kind === 'camel';
  const c = camel ? 0xc69c6d : [0xf2f2ee, 0x8b5a2b, 0x3b3b3b][Math.floor(R() * 3)];
  const m = lam(c), legM = lam(camel ? 0xb08050 : 0x555555);
  const legH = camel ? 1.3 : 0.75;
  const body = box(0.75, camel ? 0.8 : 0.85, camel ? 2.0 : 1.9, m); body.position.y = legH + 0.4; g.add(body);
  for (const x of [-0.25, 0.25]) for (const z of [-0.7, 0.7]) { const l = box(0.14, legH, 0.14, legM); l.position.set(x, legH / 2, z); g.add(l); }
  const neck = box(0.3, camel ? 1.0 : 0.4, 0.3, m); neck.position.set(0, legH + (camel ? 0.9 : 0.6), camel ? 1.15 : 1.0); neck.rotation.x = camel ? 0.4 : 0.8; g.add(neck);
  const headM = box(0.35, 0.35, 0.6, m); headM.position.set(0, legH + (camel ? 1.45 : 0.75), camel ? 1.5 : 1.3); g.add(headM);
  if (camel) { const hump = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), m); hump.position.set(0, legH + 0.85, 0); hump.scale.y = 0.8; g.add(hump); }
  else for (const s of [1, -1]) { const horn = box(0.05, 0.25, 0.05, lam(0xddd8c0)); horn.position.set(s * 0.15, legH + 1.0, 1.25); horn.rotation.z = -s * 0.4; g.add(horn); }
  g.userData.L = camel ? 2.2 : 2.1; g.userData.W = 0.8;
  return g;
}

const CLOTH = [0xe74c3c, 0xf39c12, 0x8e44ad, 0x16a085, 0x2c3e50, 0xd35400, 0xe91e63, 0x3498db, 0xffffff, 0x795548];
export function buildPerson(R) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.05, 8), lam(CLOTH[Math.floor(R() * CLOTH.length)])); body.position.y = 0.85; g.add(body);
  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.4, 8), lam(R() < 0.5 ? 0x2c3e50 : 0xece4d0)); legs.position.y = 0.2; g.add(legs);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lam([0x8d5524, 0xc68642, 0xe0ac69, 0x5c3a1e][Math.floor(R() * 4)])); head.position.y = 1.52; g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.135, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), lam(0x111111)); hair.position.y = 1.55; g.add(hair);
  return g;
}
