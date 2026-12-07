// Bus terminus (route start and end): a level apron with painted angled bays and parked buses, a raised
// passenger platform under a vaulted canopy, a two-storey station building with counters and a clock,
// floodlights, boundary wall, waiting people. Everything is laid out in road space (s along the road,
// d = distance out from the road edge on the bay side) so it follows any bend in the road.
import * as THREE from 'three';
import { DS } from './road.js';
import { canvasTex, rng } from './util.js';
import { buildVehicle, MAT } from './vehicles.js';
import { bakedPerson } from './people.js';

// Layout (d from the road edge, bay side): boundary wall with ENTRY / EXIT gates, driveway d 0.4..9.5,
// bus bay lane centred d 11.2 alongside the island platform (d 13..19), station building d 19..27.5,
// angled parking bays beyond the platform ends, car park and back wall.
export const TERM = { half: 46, depth: 42, edge: 70, gate0: 29, gate1: 45, bayD: 11.2, bayOff: -9, plat0: 13, plat1: 19, bd1: 27.5 };
export const terminusSpots = (road) => [TERM.edge, (road.N - 1) * DS - TERM.edge];
// inside a bus stand or highway plaza (any levelled roadside compound in road.flats)?
export function inTerminus(road, s, lat, pad = 6) {
  for (const f of road.flats) {
    if (Math.abs(s - f.s) < f.half + pad && lat * f.side > 0 && Math.abs(lat) < road.H + f.depth + pad) return true;
  }
  return false;
}

const std = (o) => new THREE.MeshStandardMaterial(o);

// strip between distances d0..d1 (heights y0..y1) along s0..s1; uv(s, j) -> [u, v]
export function strip(road, side, s0, s1, d0, d1, y0, y1, uv) {
  const H = road.H, i0 = Math.max(0, Math.floor(s0 / DS)), i1 = Math.min(road.N - 1, Math.ceil(s1 / DS));
  const pos = [], uvs = [], idx = [];
  for (let i = i0; i <= i1; i++) {
    const s = Math.min(s1, Math.max(s0, i * DS));
    const rx = -Math.cos(road.h[i]), rz = Math.sin(road.h[i]);
    for (let j = 0; j < 2; j++) {
      const lat = side * (H + (j ? d1 : d0));
      pos.push(road.x[i] + rx * lat, road.y[i] + (j ? y1 : y0), road.z[i] + rz * lat);
      uvs.push(...uv(s, j));
    }
    if (i > i0) { const a = (i - i0 - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeVertexNormals();
  if (y0 === y1 && g.attributes.normal.getY(0) < 0) { for (let k = 0; k < idx.length; k += 3) { const t = idx[k]; idx[k] = idx[k + 1]; idx[k + 1] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  return g;
}

export function buildTerminus(scene, road, sT, name, opt) {
  const { india, night, lampMat, seed, origin } = opt;
  const R = rng(seed);
  const side = road.fwdSign, H = road.H, { half, depth, gate0, gate1, bayD, plat0, plat1, bd1 } = TERM;
  const S0 = sT - half, S1 = sT + half;
  const tmp = {};
  const at = (s, d) => road.pointAt(s, side * (H + d), tmp);
  // place an object: local +z points away from the road, local +x along +s (mirrored on the other side)
  const put = (o, s, d, y = 0, rot = 0) => { at(s, d); o.position.set(tmp.x, tmp.y + y, tmp.z); o.rotation.y = tmp.h - side * Math.PI / 2 + rot; scene.add(o); return o; };
  const mesh = (g, m) => new THREE.Mesh(g, m);
  const accent = india ? '#c62828' : '#1565c0';
  const kerbRoad = road.def.rails === 'kerb';
  const front = kerbRoad ? 3.3 : 0.45; // the boundary line (sidewalk on city roads)
  const railHere = road.def.rails === 'both' || ((road.def.rails === 'drop' || road.def.rails === 'sea') && side < 0);
  const gates = [[sT - gate1, sT - gate0, 'ENTRY'], [sT + gate0, sT + gate1, 'EXIT']];
  for (const [g0, g1] of gates) road.gaps.push({ s0: g0, s1: g1, side });
  const P0 = sT - 20, P1 = sT + 20, py = 0.32;
  const bayS = sT + TERM.bayOff, parkS = sT + 12;
  const B0 = sT - 16, B1 = sT + 16, bh = 8;
  // collision rectangles in (s, d) space
  const rects = [
    { s0: P0, s1: P1, d0: plat0, d1: plat1 + 0.1, kind: 'kerb' },
    { s0: B0, s1: B1, d0: plat1, d1: bd1, kind: 'wall' },
    { s0: S0, s1: S1, d0: depth - 0.6, d1: depth + 5, kind: 'wall' },
    { s0: S0 - 5, s1: S0 + 0.3, d0: front, d1: depth + 5, kind: 'wall' },
    { s0: S1 - 0.3, s1: S1 + 5, d0: front, d1: depth + 5, kind: 'wall' },
    { s0: B0 - 6, s1: B1 + 6, d0: bd1, d1: depth, kind: 'wall' }, // car park fence behind the building
  ];

  // ---- apron with painted markings ----
  const PX = 20, PY = 22;
  const apronTex = canvasTex(Math.round(half * 2 * PX), Math.round(depth * PY), (g, w, h) => {
    const X = (s) => (s - S0) * PX, Y = (d) => h - d * PY;
    g.fillStyle = '#505357'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,20,20' : '120,120,120'},${0.05 + R() * 0.08})`; g.fillRect(R() * w, R() * h, 2 + R() * 4, 2 + R() * 4); }
    for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(15,15,15,0.18)'; g.beginPath(); g.ellipse(R() * w, h - (2 + R() * 10) * PY, 20 + R() * 40, 10 + R() * 18, R() * 3, 0, 7); g.fill(); }
    g.lineWidth = 4; g.strokeStyle = '#f2f2f2'; g.fillStyle = '#f2f2f2'; g.textAlign = 'center'; g.textBaseline = 'middle';
    // driveway: lane edge + direction arrows (one-way, entry -> exit)
    g.setLineDash([30, 30]); g.beginPath(); g.moveTo(X(S0 + 6), Y(9.5)); g.lineTo(X(P0 - 1), Y(9.5)); g.moveTo(X(P1 + 1), Y(9.5)); g.lineTo(X(S1 - 6), Y(9.5)); g.stroke(); g.setLineDash([]);
    for (const s of [sT - 26, sT - 4, sT + 18]) {
      const x = X(s), y = Y(5);
      g.beginPath(); g.moveTo(x - 50, y - 8); g.lineTo(x + 20, y - 8); g.lineTo(x + 20, y - 22); g.lineTo(x + 55, y); g.lineTo(x + 20, y + 22); g.lineTo(x + 20, y + 8); g.lineTo(x - 50, y + 8); g.fill();
    }
    // platform bays 1 and 2 (yellow boxes with numbers)
    g.strokeStyle = '#f4c20d'; g.fillStyle = '#f4c20d'; g.lineWidth = 6; g.font = 'bold 60px sans-serif';
    [[bayS, '1'], [parkS, '2']].forEach(([c, t]) => { g.strokeRect(X(c - 7.4), Y(12.9), 14.8 * PX, 3.5 * PY); g.fillText(t, X(c + 5.6), Y(11.2)); g.font = 'bold 28px sans-serif'; g.fillText('BUS STOP', X(c - 2), Y(11.2)); g.font = 'bold 60px sans-serif'; });
    // angled bays beyond the platform ends
    g.strokeStyle = '#f2f2f2'; g.lineWidth = 4; g.fillStyle = '#f2f2f2'; g.font = 'bold 30px sans-serif';
    let n = 3;
    for (const dir of [-1, 1]) for (let k = 0; k < 2; k++) {
      const sc = sT + dir * (25 + k * 6.4);
      for (const e of [-3.2, 3.2]) { g.beginPath(); g.moveTo(X(sc + e - 4.8), Y(13.4)); g.lineTo(X(sc + e + 4.8), Y(23)); g.stroke(); }
      g.fillText(String(n++), X(sc + 5.5), Y(23.8));
    }
    g.font = 'bold 48px sans-serif'; g.fillText('BUS ONLY', X(sT - 36), Y(5)); g.fillText('EXIT ➜', X(sT + 34), Y(5));
    // zebra crossing from the platform end to the yard
    for (let k = 0; k < 6; k++) g.fillRect(X(P1 + 0.6) + 2, Y(9.8 + k * 0.55 * 1.0), PX * 2.6, PY * 0.3);
    // gate mouths
    g.fillStyle = 'rgba(244,194,13,0.9)'; for (const [g0, g1] of gates) for (let s = g0 + 0.5; s < g1; s += 1.6) g.fillRect(X(s), Y(front + 0.05) - 6, PX * 0.8, 6);
  });
  const glow = (m, map, k) => { if (night) { m.emissive.set(0xffffff); m.emissiveMap = map; m.emissiveIntensity = k; } return m; };
  const apronMat = glow(std({ map: apronTex, roughness: 0.92, metalness: 0 }), apronTex, 0.22);
  scene.add(mesh(strip(road, side, S0, S1, kerbRoad ? 0 : 0, depth, 0.075, 0.075, (s, j) => [(s - S0) / (2 * half), j]), apronMat));
  // ramps from the road into the gates (cover the verge slope)
  for (const [g0, g1] of gates) scene.add(mesh(strip(road, side, g0, g1, -0.2, front + 0.2, 0.07, 0.076, () => [0.5, 0.5]), MAT.matte(0x55585c)));

  // ---- boundary: low wall + railing along the road (gaps at the gates) ----
  const wallTex = canvasTex(512, 64, (g, w, h) => { g.fillStyle = india ? '#e6d3a8' : '#c9cdd1'; g.fillRect(0, 0, w, h); g.fillStyle = accent; g.fillRect(0, 0, w, 8); g.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 0; k < 8; k++) g.fillRect(k * 64, 0, 6, h); }, { repeat: true });
  const wm = new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide });
  const runs = [[S0, gates[0][0]], [gates[0][1], gates[1][0]], [gates[1][1], S1]];
  if (!railHere && !kerbRoad) for (const [a, b] of runs) {
    scene.add(mesh(strip(road, side, a, b, 0.3, 0.3, 0.075, 0.75, (s, j) => [s / 8, j * 0.4]), wm));
    scene.add(mesh(strip(road, side, a, b, 0.3, 0.3, 0.75, 1.35, () => [0, 0]), new THREE.MeshLambertMaterial({ color: 0x3b4046, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })));
  }
  if (kerbRoad) for (const [a, b] of runs) scene.add(mesh(strip(road, side, a, b, 3.25, 3.25, 0.25, 1.25, () => [0, 0]), new THREE.MeshLambertMaterial({ color: 0x3b4046, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })));
  scene.add(mesh(strip(road, side, S0, S1, depth - 0.3, depth - 0.3, 0, 2.4, (s, j) => [s / 8, j]), wm));
  for (const s of [S0, S1]) put(mesh(new THREE.BoxGeometry(0.3, 2.4, depth - front), wm), s, front + (depth - front) / 2, 1.2);
  // gate gantries
  const gateTex = (t) => canvasTex(512, 96, (g, w, h) => { g.fillStyle = t === 'ENTRY' ? '#1b5e20' : '#b71c1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 60px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t === 'ENTRY' ? (origin ? 'IN' : '⬇ ENTRY  ⬇') : (origin ? '⬆ EXIT ⬆' : 'EXIT'), w / 2, h / 2); });
  for (const [g0, g1, t] of gates) {
    for (const s of [g0, g1]) put(mesh(new THREE.BoxGeometry(0.4, 6, 0.4).translate(0, 3, 0), MAT.paint(new THREE.Color(accent).getHex(), false)), s, front, 0.075);
    const beam = mesh(new THREE.BoxGeometry(g1 - g0 + 0.4, 0.5, 0.35), MAT.trim()); put(beam, (g0 + g1) / 2, front, 6.1, side < 0 ? 0 : 0);
    const f = mesh(new THREE.PlaneGeometry(g1 - g0 - 1, 1.3), new THREE.MeshBasicMaterial({ map: gateTex(t), side: THREE.DoubleSide })); put(f, (g0 + g1) / 2, front - 0.2, 5.2, Math.PI);
  }

  // ---- island platform ----
  const tile = canvasTex(256, 256, (g, w) => { g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, w, w); g.strokeStyle = '#8f8a80'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, w); g.stroke(); g.beginPath(); g.moveTo(0, k * w / 4); g.lineTo(w, k * w / 4); g.stroke(); } }, { repeat: true });
  scene.add(mesh(strip(road, side, P0, P1, plat0, plat1, py, py, (s, j) => [s / 2, j * (plat1 - plat0) / 2]), glow(std({ map: tile, roughness: 0.8 }), tile, 0.5)));
  const kerbTex = canvasTex(128, 32, (g, w, h) => { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#111' : '#f4c20d'; g.fillRect(k * w / 4, 0, w / 4, h); } }, { repeat: true });
  const kerbMat = new THREE.MeshLambertMaterial({ map: kerbTex, side: THREE.DoubleSide });
  scene.add(mesh(strip(road, side, P0, P1, plat0, plat0, 0.07, py, (s, j) => [s / 2, j]), kerbMat));
  scene.add(mesh(strip(road, side, P0, P1, plat0 + 0.15, plat0 + 0.5, py + 0.004, py + 0.004, () => [0, 0]), new THREE.MeshLambertMaterial({ color: 0xf4c20d })));
  for (const s of [P0, P1]) put(mesh(new THREE.BoxGeometry(0.3, py, plat1 - plat0), kerbMat), s, (plat0 + plat1) / 2, py / 2);

  // ---- vaulted canopy over the platform and the bay lane ----
  const cmat = std({ color: 0xd9dde1, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide, emissive: night ? 0x8a8478 : 0 }), seg = 7, cd0 = 9.6, cd1 = plat1 + 0.2;
  for (let k = 0; k < seg; k++) {
    const t0 = k / seg, t1 = (k + 1) / seg, yA = 5.2 + 0.9 * Math.sin(Math.PI * t0), yB = 5.2 + 0.9 * Math.sin(Math.PI * t1);
    scene.add(mesh(strip(road, side, P0 - 1, P1 + 1, cd0 + (cd1 - cd0) * t0, cd0 + (cd1 - cd0) * t1, yA, yB, () => [0, 0]), cmat));
  }
  scene.add(mesh(strip(road, side, P0 - 1, P1 + 1, cd0, cd0, 4.8, 5.22, () => [0, 0]), MAT.ds(new THREE.Color(accent).getHex())));
  const colGeo = new THREE.CylinderGeometry(0.14, 0.14, 5.3, 10).translate(0, 2.65, 0), colMat = MAT.paint(new THREE.Color(accent).getHex(), false);
  for (let s = P0 + 1; s <= P1 - 0.5; s += 6.5) for (const d of [plat0 + 0.9, plat1 - 0.6]) put(mesh(colGeo, colMat), s, d, py);
  // cantilever arms reaching over the bay lane
  for (let s = P0 + 1; s <= P1 - 0.5; s += 6.5) put(mesh(new THREE.BoxGeometry(0.16, 0.22, plat0 + 0.9 - cd0).translate(0, 0, 0), MAT.trim()), s, (cd0 + plat0 + 0.9) / 2, 5.25);
  const tube = new THREE.BoxGeometry(1.4, 0.05, 0.12);
  for (let s = P0 + 3; s < P1; s += 4) { put(mesh(tube, lampMat), s, 12, 5.5); put(mesh(tube, lampMat), s, 16.5, 5.9); }

  // ---- station building behind the platform ----
  const fac = canvasTex(2048, 512, (g, w, h) => {
    const m = w / 32, Y = (y) => h - y * (h / bh);
    g.fillStyle = india ? '#efe2c8' : '#e3e6e9'; g.fillRect(0, 0, w, h);
    g.fillStyle = accent; g.fillRect(0, Y(bh), w, h * 0.06); g.fillRect(0, Y(4.25), w, h * 0.03);
    const shops = india ? ['TICKETS', 'ENQUIRY', 'RESERVATION', 'WAITING HALL', 'CANTEEN', 'PARCEL', 'CLOAK ROOM', 'TOILETS'] : ['TICKETS', 'INFORMATION', 'WAITING ROOM', 'CAFE', 'LUGGAGE', 'RESTROOMS', 'TICKETS', 'SHOP'];
    shops.forEach((t, k) => {
      const x = k * 4 * m + 0.35 * m, ww = 3.3 * m;
      g.fillStyle = '#20262c'; g.beginPath(); g.moveTo(x, Y(0)); g.lineTo(x, Y(2.6)); g.quadraticCurveTo(x + ww / 2, Y(3.6), x + ww, Y(2.6)); g.lineTo(x + ww, Y(0)); g.fill();
      if (k % 3 === 2) { g.fillStyle = '#6c7a86'; for (let r = 0; r < 12; r++) g.fillRect(x + 6, Y(2.4) + r * 14, ww - 12, 7); }
      else { g.fillStyle = 'rgba(255,214,140,0.55)'; g.fillRect(x + 8, Y(2.5), ww - 16, Y(0.9) - Y(2.5)); g.fillStyle = '#20262c'; g.fillRect(x + 8, Y(1.05), ww - 16, 8); }
      g.fillStyle = k % 2 ? '#1b5e20' : '#0d47a1'; g.fillRect(x, Y(3.95), ww, 0.5 * (h / bh));
      g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + ww / 2, Y(3.7), ww - 8);
    });
    for (let k = 0; k < 16; k++) {
      const x = k * 2 * m + 0.4 * m;
      g.fillStyle = '#c9cfd4'; g.fillRect(x - 4, Y(7.2) - 4, 1.2 * m + 8, Y(5) - Y(7.2) + 8);
      const gr = g.createLinearGradient(0, Y(7.2), 0, Y(5)); gr.addColorStop(0, '#5b7a92'); gr.addColorStop(1, '#22323f');
      g.fillStyle = gr; g.fillRect(x, Y(7.2), 1.2 * m, Y(5) - Y(7.2));
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 6, Y(5), 1.2 * m + 12, 8);
    }
  });
  const wallMat = glow(std({ map: fac, roughness: 0.85, side: THREE.DoubleSide }), fac, 0.4);
  if (night) { const L = new THREE.PointLight(0xffe2b0, 420, 60, 1.7); put(L, sT, 12, 6.5); const L2 = new THREE.PointLight(0xfff0d8, 260, 50, 1.7); put(L2, sT + 30 * side, 6, 12); }
  const bd0 = plat1;
  scene.add(mesh(strip(road, side, B0, B1, bd0, bd0, py, bh, (s, j) => [(s - B0) / (B1 - B0), j]), wallMat));
  const plain = MAT.ds(india ? 0xe8d9bc : 0xd8dce0);
  scene.add(mesh(strip(road, side, B0, B1, bd1, bd1, 0, bh, () => [0, 0]), plain));
  scene.add(mesh(strip(road, side, B0, B1, bd0, bd1, bh, bh, () => [0, 0]), MAT.matte(0x8a8d90)));
  scene.add(mesh(strip(road, side, B0, B1, bd0 - 0.05, bd0 - 0.05, bh, bh + 0.7, () => [0, 0]), MAT.ds(new THREE.Color(accent).getHex())));
  for (const s of [B0, B1]) put(mesh(new THREE.BoxGeometry(0.3, bh, bd1 - bd0), plain), s, (bd0 + bd1) / 2, bh / 2);
  const title = (name + (india ? ' BUS STAND' : ' BUS TERMINAL')).toUpperCase();
  const signTex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#0b1b2b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4c20d'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#ffffff'; g.font = 'bold 66px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title, w / 2, h / 2 + 3, w - 30); });
  put(mesh(new THREE.PlaneGeometry(18, 2.2), new THREE.MeshBasicMaterial({ map: signTex })), sT, bd0 - 0.15, bh + 1.6, Math.PI);
  for (const dd of [-8.6, 8.6]) put(mesh(new THREE.BoxGeometry(0.15, 2.4, 0.15), MAT.trim()), sT + dd * side, bd0 - 0.1, bh + 1.2);
  // roadside name board at the entry
  put(mesh(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })), sT - gate1 - 6, front + 0.5, 4.2, Math.PI);
  for (const dd of [-4, 4]) put(mesh(new THREE.BoxGeometry(0.15, 4.2, 0.15).translate(0, 2.1, 0), MAT.trim()), sT - gate1 - 6 + dd, front + 0.5, 0);
  const tower = new THREE.Group();
  tower.add(mesh(new THREE.BoxGeometry(3.2, 5, 3.2).translate(0, 2.5, 0), MAT.matte(india ? 0xe8d9bc : 0xd0d4d8)));
  tower.add(mesh(new THREE.ConeGeometry(2.6, 1.6, 4).rotateY(Math.PI / 4).translate(0, 5.8, 0), MAT.matte(0x8d3b2a)));
  const clock = canvasTex(256, 256, (g, w) => {
    const c = w / 2; g.fillStyle = '#f8f5ea'; g.beginPath(); g.arc(c, c, c - 4, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 8; g.stroke();
    g.lineWidth = 6; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.beginPath(); g.moveTo(c + Math.cos(a) * (c - 16), c + Math.sin(a) * (c - 16)); g.lineTo(c + Math.cos(a) * (c - 34), c + Math.sin(a) * (c - 34)); g.stroke(); }
    const now = new Date(), hA = ((now.getHours() % 12) + now.getMinutes() / 60) * Math.PI / 6 - Math.PI / 2, mA = now.getMinutes() * Math.PI / 30 - Math.PI / 2;
    g.lineWidth = 10; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(hA) * 60, c + Math.sin(hA) * 60); g.stroke();
    g.lineWidth = 6; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(mA) * 92, c + Math.sin(mA) * 92); g.stroke();
  });
  const face = mesh(new THREE.CircleGeometry(1.15, 32), new THREE.MeshBasicMaterial({ map: clock })); face.position.set(0, 3.1, -1.62); face.rotation.y = Math.PI; tower.add(face);
  put(tower, sT + 11 * side, (bd0 + bd1) / 2, bh);

  // ---- platform furniture ----
  const lcd = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#050505'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb020'; g.font = 'bold 26px monospace'; g.textBaseline = 'top';
    const rows = origin ? [['PF', 'DESTINATION', 'DEP'], ['1', opt.dest || 'EXPRESS', 'NOW'], ['2', 'CITY CIRCLE', '10:40'], ['3', 'AIRPORT', '10:55']] : [['PF', 'ARRIVALS', 'TIME'], ['1', opt.from || 'EXPRESS', 'DUE'], ['2', 'CITY CIRCLE', '10:42'], ['3', 'AIRPORT', '11:05']];
    rows.forEach((r, k) => { g.fillStyle = k ? '#ffb020' : '#66d9ff'; g.fillText(r[0], 12, 12 + k * 36); g.fillText(r[1].toUpperCase().slice(0, 18), 70, 12 + k * 36); g.fillText(r[2], 420, 12 + k * 36); });
  });
  for (const s of [sT - 8, sT + 9]) {
    put(mesh(new THREE.BoxGeometry(2.6, 0.85, 0.1), MAT.trim()), s, plat0 + 1.6, 3.85);
    put(mesh(new THREE.PlaneGeometry(2.45, 0.76), new THREE.MeshBasicMaterial({ map: lcd })), s, plat0 + 1.54, 3.85, Math.PI);
    for (const e of [-0.9, 0.9]) put(mesh(new THREE.BoxGeometry(0.04, 1.4, 0.04), MAT.trim()), s + e, plat0 + 1.6, 4.5);
  }
  // platform number boards
  const pfTex = (t) => canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#0d47a1'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2); });
  [[bayS, 'PLATFORM 1'], [parkS, 'PLATFORM 2']].forEach(([s, t]) => put(mesh(new THREE.PlaneGeometry(2.2, 0.8), new THREE.MeshBasicMaterial({ map: pfTex(t), side: THREE.DoubleSide })), s - 3, plat0 + 0.9, 4.2, Math.PI));
  const benchSeat = new THREE.BoxGeometry(2.2, 0.08, 0.45), benchBack = new THREE.BoxGeometry(2.2, 0.45, 0.06), benchMat = MAT.paint(0x2f6f8f, false);
  for (let s = P0 + 4; s < P1 - 2; s += 5) { if (Math.abs(s - sT) < 3) continue; const b = new THREE.Group(); b.add(mesh(benchSeat, benchMat).translateY(0.45), mesh(benchBack, benchMat).translateY(0.72).translateZ(0.22)); for (const x of [-0.9, 0.9]) b.add(mesh(new THREE.BoxGeometry(0.06, 0.45, 0.4), MAT.trim()).translateX(x).translateY(0.22)); put(b, s, plat1 - 1.2, py); }
  for (let s = P0 + 2; s < P1; s += 9) put(mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.75, 12).translate(0, 0.375, 0), MAT.paint(0x2e7d32, false)), s, plat0 + 0.9, py);
  if (india) { // chai stall
    const st = new THREE.Group();
    st.add(mesh(new THREE.BoxGeometry(1.8, 1.0, 0.9).translate(0, 0.5, 0), MAT.matte(0x8d5a2b)));
    st.add(mesh(new THREE.BoxGeometry(1.9, 0.08, 1.0).translate(0, 1.04, 0), MAT.matte(0xd9cbb0)));
    st.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 12).translate(-0.5, 1.23, 0), MAT.chrome()));
    st.add(mesh(new THREE.ConeGeometry(1.4, 0.5, 8, 1, true).translate(0, 2.35, 0), MAT.ds(0xd32f2f)));
    st.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6).translate(0, 1.05, 0.48), MAT.trim()));
    put(st, P1 - 3, plat1 - 1.4, py);
  }
  // crowd on the platform (baked: one draw call each): standing, on the phone, and seated on the benches
  for (let k = 0; k < (opt.quality === 'low' ? 10 : 18); k++) {
    let s = P0 + 2 + R() * (P1 - P0 - 4); if (Math.abs(s - bayS) < 5) s += 10;
    const p = bakedPerson(R, india, R() < 0.25 ? 'phone' : 'stand'); put(p, s, plat0 + 1.5 + R() * 3.2, py, R() * 6.28);
  }
  for (let s = P0 + 4; s < P1 - 2; s += 5) { if (Math.abs(s - sT) < 3) continue; for (const e of [-0.55, 0.55]) if (R() < 0.6) put(bakedPerson(R, india, 'sit'), s + e, plat1 - 1.32, py, Math.PI); }

  // ---- buses: one waiting on platform 2, others on the angled bays ----
  const parked = buildVehicle('bus', R, india, night);
  at(parkS, bayD); parked.position.set(tmp.x, tmp.y + 0.075, tmp.z); parked.rotation.y = tmp.h; scene.add(parked);
  rects.push({ s0: parkS - parked.userData.L / 2 - 0.2, s1: parkS + parked.userData.L / 2 + 0.2, d0: bayD - parked.userData.W / 2 - 0.15, d1: bayD + parked.userData.W / 2 + 0.15, kind: 'bus' });
  for (const dir of [-1, 1]) for (let k = 0; k < 2; k++) {
    if (R() < (opt.quality === 'low' ? 0.6 : 0.2)) continue;
    const bus = buildVehicle('bus', R, india, night), sc = sT + dir * (25 + k * 6.4);
    at(sc, 18.2);
    bus.position.set(tmp.x, tmp.y + 0.075, tmp.z); bus.rotation.y = tmp.h - side * Math.PI / 4; scene.add(bus);
    rects.push({ s0: sc - 4.8, s1: sc + 4.8, d0: 13.6, d1: 22.8, kind: 'bus' });
  }
  for (let k = 0; k < (opt.quality === 'low' ? 4 : 8); k++) {
    const v = buildVehicle(india && R() < 0.6 ? 'auto' : R() < 0.3 ? 'suv' : 'car', R, india, false);
    at(B0 - 4 + k * 5.2 + R(), 33 + R() * 2);
    v.position.set(tmp.x, tmp.y + 0.075, tmp.z); v.rotation.y = tmp.h - side * Math.PI / 2 + (R() - 0.5) * 0.2; scene.add(v);
  }
  // ---- floodlight masts ----
  for (const s of [sT - 37, sT + 37]) {
    const m = new THREE.Group();
    m.add(mesh(new THREE.CylinderGeometry(0.16, 0.28, 16, 10).translate(0, 8, 0), MAT.matte(0x8a9097)));
    m.add(mesh(new THREE.TorusGeometry(0.9, 0.08, 6, 16).rotateX(Math.PI / 2).translate(0, 16, 0), MAT.trim()));
    for (let a = 0; a < 6; a++) m.add(mesh(new THREE.BoxGeometry(0.45, 0.2, 0.3).translate(Math.cos(a) * 0.9, 15.85, Math.sin(a) * 0.9), lampMat));
    put(m, s, 30);
    rects.push({ s0: s - 0.6, s1: s + 0.6, d0: 29.4, d1: 30.6, kind: 'wall' });
  }
  // stop group (waiting passengers stand on the platform next to bay 1; local +z faces the road)
  at(bayS, plat0 + 1.4);
  const stopGroup = new THREE.Group(); stopGroup.position.set(tmp.x, tmp.y + py - 0.08, tmp.z); stopGroup.rotation.y = tmp.h + (side < 0 ? -Math.PI / 2 : Math.PI / 2); scene.add(stopGroup);
  return { sT, S0, S1, side, front, gates, rects, depth, bayS, bayLat: side * (H + bayD), stopGroup, pos: stopGroup.position.clone(), origin, name };
}

// is road-space point (s, d) inside a terminus obstacle? returns the obstacle or null
// (the low platform kerb only stops wheels: the body overhang passes above it)
export function termHit(T, s, d, wheel = true) {
  if (s < T.S0 - 6 || s > T.S1 + 6) return null;
  for (const r of T.rects) if ((wheel || r.kind !== 'kerb') && s > r.s0 && s < r.s1 && d > r.d0 && d < r.d1) return r;
  return null;
}
// does the bus outline edge (s0,d0)-(s1,d1) cross the front wall line (d = front) outside a gate opening?
export function termWallCross(T, s0, d0, s1, d1) {
  const f = T.front;
  if ((d0 - f) * (d1 - f) > 0 || d0 === d1) return false;
  const s = s0 + (s1 - s0) * (f - d0) / (d1 - d0);
  if (s < T.S0 || s > T.S1) return false;
  return !T.gates.some(([g0, g1]) => s > g0 + 0.3 && s < g1 - 0.3);
}
