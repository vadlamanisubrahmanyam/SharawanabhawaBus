// Procedural low-poly models: buses (exterior + driver cockpit + saloon), traffic, animals, people.
import * as THREE from 'three';
import { buildBusExterior, addShadow, addGlows } from './vehicles.js';
export { buildVehicle, axles } from './vehicles.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const CLEAR = 0.38; // ground clearance of the body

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
  const X = buildBusExterior(def, liv, { lht, dest, hiTex: true });
  ext.add(X.group);
  addShadow(ext, L, W);
  root.userData.wheels = X.wheels; root.userData.frontWheels = X.frontWheels;
  root.userData.tailMat = X.lamps.tail; root.userData.headMat = X.lamps.head; root.userData.indMat = [X.lamps.indL, X.lamps.indR]; // [left(+x), right(-x)]
  root.userData.glows = addGlows(ext, X.heads, X.tails, false);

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
  root.userData.mirrorPos = X.mirrorPos;
  return root;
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
