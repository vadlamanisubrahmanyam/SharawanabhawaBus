// Procedural low-poly models: buses (exterior + driver cockpit + saloon), traffic, animals, people.
import * as THREE from 'three';
import { buildBusExterior, addShadow, addGlows } from './vehicles.js';
import { buildBusInterior } from './interior.js';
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

  // ---------- interior (interior.js) ----------
  const dashTex = dashTexture();
  root.userData.dashTex = dashTex;
  const I = buildBusInterior(def, liv, { lht, india: !!opts.garland, garland: opts.garland, night: opts.night, dashTex, mirrorPos: X.mirrorPos });
  int.add(I.group);
  root.userData.steer = I.steer; root.userData.wipers = I.wipers; root.userData.gearLamps = I.gearLamps;
  root.userData.intDoor = I.door; root.userData.intDoorBase = I.door.position.clone();
  int.visible = false;
  root.userData.ext = ext; root.userData.int = int;
  root.userData.eye = I.eye;
  root.userData.paxEye = I.paxEye;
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
