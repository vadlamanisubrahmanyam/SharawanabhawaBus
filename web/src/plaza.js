// Highway food plaza (dhaba / food court + fuel forecourt): the mandatory meal-and-fuel halt on long routes.
// Laid out in road space like the bus stand (s along the road, d = distance out from the road edge on the
// bay side): ENTRY / EXIT gates, a fuel canopy with two pump islands, bus parking bays in front of the
// restaurant and its veranda, truck and car parking, a tall roadside pylon sign and floodlights.
import * as THREE from 'three';
import { canvasTex, rng } from './util.js';
import { buildVehicle, MAT } from './vehicles.js';
import { bakedPerson } from './people.js';
import { strip } from './terminus.js';

export const PLZ = { half: 62, depth: 44, gate0: 40, gate1: 60, break: 20 };
const std = (o) => new THREE.MeshStandardMaterial(o);

const NAMES_IN = ['Annapurna Dhaba', 'Highway Treat Food Court', 'Sher-e-Punjab Dhaba', 'Midway Veg Restaurant', 'Shree Krishna Bhavan', 'Green Leaf Food Plaza', 'Highway Rasoi', 'Sagar Food Court'];
const NAMES_W = ['Midway Services', 'Roadhouse Diner', 'Travel Stop Cafe', 'Highway Rest Area', 'Junction Food Court', 'Sunrise Services'];
export const plazaName = (india, seed) => { const L = india ? NAMES_IN : NAMES_W; return L[Math.abs(Math.floor(seed)) % L.length]; };

export function buildPlaza(scene, road, sP, opt) {
  const { india, night, lampMat, seed, name } = opt;
  const R = rng(seed);
  const side = road.fwdSign, H = road.H, { half, depth, gate0, gate1 } = PLZ;
  const S0 = sP - half, S1 = sP + half, tmp = {};
  const at = (s, d) => road.pointAt(s, side * (H + d), tmp);
  const put = (o, s, d, y = 0, rot = 0) => { at(s, d); o.position.set(tmp.x, tmp.y + y, tmp.z); o.rotation.y = tmp.h - side * Math.PI / 2 + rot; scene.add(o); return o; };
  const mesh = (g, m) => new THREE.Mesh(g, m);
  const kerbRoad = road.def.rails === 'kerb';
  const front = kerbRoad ? 3.3 : 0.45;
  const railHere = road.def.rails === 'both' || ((road.def.rails === 'drop' || road.def.rails === 'sea') && side < 0);
  const gates = [[sP - gate1, sP - gate0, 'ENTRY'], [sP + gate0, sP + gate1, 'EXIT']];
  for (const [g0, g1] of gates) road.gaps.push({ s0: g0, s1: g1, side });
  const brand = india ? '#e65100' : '#00695c', brandHex = new THREE.Color(brand).getHex();
  const glow = (m, map, k) => { if (night) { m.emissive.set(0xffffff); m.emissiveMap = map; m.emissiveIntensity = k; } return m; };

  // fuel canopy (s -36..-10), islands at d 9.6 and 15.4; restaurant d 27..39 (s +2..+46) with veranda d 22..27
  const F0 = sP - 36, F1 = sP - 10, I0 = sP - 30, I1 = sP - 16, islands = [9.6, 15.4];
  const B0 = sP + 2, B1 = sP + 46, bd0 = 27, bd1 = 39, bh = 6.2, V0 = 22;
  const rects = [
    { s0: S0, s1: S1, d0: depth - 0.6, d1: depth + 5, kind: 'wall' },
    { s0: S0 - 5, s1: S0 + 0.3, d0: front, d1: depth + 5, kind: 'wall' },
    { s0: S1 - 0.3, s1: S1 + 5, d0: front, d1: depth + 5, kind: 'wall' },
    { s0: B0 - 1, s1: B1 + 1, d0: V0, d1: depth, kind: 'wall' },
  ];
  for (const d of islands) rects.push({ s0: I0, s1: I1, d0: d - 0.7, d1: d + 0.7, kind: 'wall' });

  // ---- apron with markings ----
  const PX = 16, PY = 18;
  const apronTex = canvasTex(Math.round(half * 2 * PX), Math.round(depth * PY), (g, w, h) => {
    const X = (s) => (s - S0) * PX, Y = (d) => h - d * PY;
    g.fillStyle = '#55585b'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2200; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,20,20' : '130,130,130'},${0.05 + R() * 0.08})`; g.fillRect(R() * w, R() * h, 2 + R() * 4, 2 + R() * 4); }
    for (let k = 0; k < 18; k++) { g.fillStyle = 'rgba(15,15,15,0.2)'; g.beginPath(); g.ellipse(R() * w, h - (3 + R() * 16) * PY, 20 + R() * 40, 10 + R() * 18, R() * 3, 0, 7); g.fill(); }
    g.fillStyle = '#f2f2f2'; g.strokeStyle = '#f2f2f2'; g.lineWidth = 4; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const s of [sP - 50, sP - 4, sP + 30]) {
      const x = X(s), y = Y(5.5);
      g.beginPath(); g.moveTo(x - 50, y - 8); g.lineTo(x + 20, y - 8); g.lineTo(x + 20, y - 22); g.lineTo(x + 55, y); g.lineTo(x + 20, y + 22); g.lineTo(x + 20, y + 8); g.lineTo(x - 50, y + 8); g.fill();
    }
    // fuel lanes
    g.strokeStyle = '#f4c20d'; g.lineWidth = 5;
    for (const d of [4.2, 10.4, 14.6, 20.4]) { g.beginPath(); g.moveTo(X(F0 + 1), Y(d)); g.lineTo(X(F1 - 1), Y(d)); g.stroke(); }
    g.fillStyle = '#f4c20d'; g.font = 'bold 34px sans-serif';
    g.fillText('DIESEL · BUS / TRUCK', X(sP - 23), Y(12.5)); g.fillText('DIESEL · PETROL', X(sP - 23), Y(6.5)); g.fillText('CARS', X(sP - 23), Y(18.2));
    // bus parking bays
    g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.fillStyle = '#ffffff'; g.font = 'bold 40px sans-serif';
    for (let k = 0; k <= 3; k++) { const s = sP + 4 + k * 14; g.beginPath(); g.moveTo(X(s), Y(12)); g.lineTo(X(s), Y(19)); g.stroke(); }
    g.beginPath(); g.moveTo(X(sP + 4), Y(19)); g.lineTo(X(sP + 46), Y(19)); g.stroke();
    for (let k = 0; k < 3; k++) g.fillText('BUS', X(sP + 11 + k * 14), Y(15.5));
    g.font = 'bold 52px sans-serif'; g.fillText('BUS PARKING', X(sP + 25), Y(10.4));
    // truck / car parking behind the canopy
    g.lineWidth = 4;
    for (let k = 0; k < 6; k++) { const s = sP - 58 + k * 8; g.beginPath(); g.moveTo(X(s), Y(depth - 1.5)); g.lineTo(X(s + 3), Y(27)); g.stroke(); }
    g.font = 'bold 40px sans-serif'; g.fillText('TRUCKS', X(sP - 36), Y(25));
    g.font = 'bold 48px sans-serif'; g.fillText('IN', X(sP - 52), Y(2.6)); g.fillText('EXIT ➜', X(sP + 50), Y(2.6));
    // zebra from the bus bays to the veranda
    for (let k = 0; k < 5; k++) g.fillRect(X(sP + 18 + k * 1.1), Y(21.8), PX * 0.6, PY * 2.6);
    g.fillStyle = 'rgba(244,194,13,0.9)'; for (const [g0, g1] of gates) for (let s = g0 + 0.5; s < g1; s += 1.6) g.fillRect(X(s), Y(front + 0.05) - 6, PX * 0.8, 6);
  });
  scene.add(mesh(strip(road, side, S0, S1, 0, depth, 0.075, 0.075, (s, j) => [(s - S0) / (2 * half), j]), glow(std({ map: apronTex, roughness: 0.92 }), apronTex, 0.2)));
  for (const [g0, g1] of gates) scene.add(mesh(strip(road, side, g0, g1, -0.2, front + 0.2, 0.07, 0.076, () => [0.5, 0.5]), MAT.matte(0x55585c)));

  // ---- boundary: hedge along the road (rails / kerb rails do the job elsewhere), compound wall at the back ----
  const runs = [[S0, gates[0][0]], [gates[0][1], gates[1][0]], [gates[1][1], S1]];
  const hedgeTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#2f5d27'; g.fillRect(0, 0, w, h); for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(${40 + R() * 60},${90 + R() * 70},${30 + R() * 30},0.7)`; g.fillRect(R() * w, R() * h, 3, 3); } }, { repeat: true });
  const hedge = new THREE.MeshLambertMaterial({ map: hedgeTex, side: THREE.DoubleSide });
  if (!railHere && !kerbRoad) for (const [a, b] of runs) { scene.add(mesh(strip(road, side, a, b, 0.3, 0.3, 0.075, 1.0, (s, j) => [s / 6, j]), hedge)); scene.add(mesh(strip(road, side, a, b, 0.3, 1.1, 1.0, 1.0, (s, j) => [s / 6, j * 0.3]), hedge)); }
  if (kerbRoad) for (const [a, b] of runs) scene.add(mesh(strip(road, side, a, b, 3.25, 3.25, 0.25, 1.15, () => [0, 0]), new THREE.MeshLambertMaterial({ color: 0x3b4046, side: THREE.DoubleSide, transparent: true, opacity: 0.6 })));
  const wallTex = canvasTex(512, 64, (g, w, h) => { g.fillStyle = india ? '#e6d3a8' : '#c9cdd1'; g.fillRect(0, 0, w, h); g.fillStyle = brand; g.fillRect(0, 0, w, 8); }, { repeat: true });
  const wm = new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide });
  scene.add(mesh(strip(road, side, S0, S1, depth - 0.3, depth - 0.3, 0, 2.2, (s, j) => [s / 8, j]), wm));
  for (const s of [S0, S1]) put(mesh(new THREE.BoxGeometry(0.3, 2.2, depth - front), wm), s, front + (depth - front) / 2, 1.1);

  // ---- fuel forecourt ----
  const isl = MAT.matte(0xd8d8d0);
  for (const d of islands) {
    scene.add(mesh(strip(road, side, I0, I1, d - 0.7, d + 0.7, 0.25, 0.25, () => [0, 0]), isl));
    for (const dd of [d - 0.7, d + 0.7]) scene.add(mesh(strip(road, side, I0, I1, dd, dd, 0.07, 0.25, () => [0, 0]), MAT.ds(0xf4c20d)));
    for (const s of [I0, I1]) put(mesh(new THREE.BoxGeometry(0.2, 0.25, 1.4).translate(0, 0.125, 0), MAT.ds(0xf4c20d)), s, d, 0.07);
  }
  const pumpTex = canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, w, h); g.fillStyle = brand; g.fillRect(0, 0, w, 46); g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText(india ? 'HSD' : 'DIESEL', w / 2, 32);
    g.fillStyle = '#0b1b2b'; g.fillRect(14, 62, w - 28, 64); g.fillStyle = '#7CFC00'; g.font = 'bold 22px monospace'; g.fillText(india ? '₹ 92.40' : '1.79', w / 2, 88); g.fillText('0000.0', w / 2, 114);
    g.fillStyle = '#333'; g.fillRect(20, 150, w - 40, 6); g.fillRect(20, 170, w - 40, 6); g.fillStyle = '#888'; g.fillRect(0, h - 30, w, 30);
  });
  const pumpMat = std({ map: pumpTex, roughness: 0.5 }), pumpGeo = new THREE.BoxGeometry(0.9, 1.9, 0.55).translate(0, 0.95, 0);
  for (const d of islands) for (const s of [sP - 27, sP - 19]) {
    const p = new THREE.Group();
    p.add(mesh(pumpGeo, [MAT.matte(0xdddddd), MAT.matte(0xdddddd), MAT.matte(0xdddddd), MAT.matte(0x999999), pumpMat, pumpMat]));
    p.add(mesh(new THREE.TorusGeometry(0.35, 0.03, 6, 12, Math.PI).rotateY(Math.PI / 2).translate(0.5, 1.1, 0), MAT.rubber()));
    put(p, s, d, 0.25, Math.PI / 2);
  }
  const colMat = MAT.paint(0xeeeeee, false), colGeo = new THREE.BoxGeometry(0.5, 5.4, 0.5).translate(0, 2.7, 0);
  for (const d of islands) for (const s of [I0 + 1.2, I1 - 1.2]) put(mesh(colGeo, colMat), s, d, 0.25);
  const cy = 5.65;
  scene.add(mesh(strip(road, side, F0, F1, 4.6, 20.2, cy, cy, () => [0, 0]), std({ color: night ? 0xffffff : 0xf0f0f0, emissive: night ? 0xc8c8c0 : 0x000000, roughness: 0.6, side: THREE.DoubleSide })));
  scene.add(mesh(strip(road, side, F0, F1, 4.6, 20.2, cy + 0.9, cy + 0.9, () => [0, 0]), MAT.ds(0xe0e0e0)));
  const fasciaTex = canvasTex(1024, 96, (g, w, h) => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = brand; g.fillRect(0, h * 0.62, w, h * 0.38); g.fillStyle = '#0b1b2b'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.fillText(india ? 'HIGHWAY FUELS · 24 HRS · DIESEL · PETROL · AIR' : 'FUEL · 24 HOURS · DIESEL · AIR', w / 2, 52); }, { repeat: true });
  const fascia = glow(std({ map: fasciaTex, roughness: 0.5, side: THREE.DoubleSide }), fasciaTex, 0.6);
  for (const d of [4.6, 20.2]) scene.add(mesh(strip(road, side, F0, F1, d, d, cy - 0.05, cy + 0.95, (s, j) => [(s - F0) / (F1 - F0), j]), fascia));
  for (const s of [F0, F1]) put(mesh(new THREE.BoxGeometry(0.1, 1.0, 15.6), fascia), s, 12.4, cy + 0.45);
  const tube = new THREE.BoxGeometry(1.6, 0.05, 0.4);
  for (let s = F0 + 3; s < F1 - 1; s += 5) for (const d of [7, 12.5, 18]) put(mesh(tube, lampMat), s, d, cy - 0.04);
  // price board + air/water point
  const priceTex = canvasTex(256, 384, (g, w, h) => { g.fillStyle = brand; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText('TODAY', w / 2, 50); g.fillStyle = '#0b1b2b'; g.fillRect(16, 80, w - 32, 280); g.fillStyle = '#ffb020'; g.font = 'bold 30px monospace'; const rows = india ? [['DIESEL', '92.40'], ['PETROL', '102.6'], ['CNG', '79.00']] : [['DIESEL', '1.79'], ['UNLEAD', '1.62'], ['LPG', '0.89']]; rows.forEach((r, k) => { g.textAlign = 'left'; g.fillText(r[0], 30, 130 + k * 80); g.textAlign = 'right'; g.fillText(r[1], w - 30, 130 + k * 80); }); });
  const pb = new THREE.Group(); pb.add(mesh(new THREE.BoxGeometry(0.2, 3.6, 0.2).translate(0, 1.8, 0), MAT.trim())); pb.add(mesh(new THREE.PlaneGeometry(1.6, 2.4).translate(0, 4.6, 0.11), new THREE.MeshBasicMaterial({ map: priceTex })));
  pb.add(mesh(new THREE.BoxGeometry(1.7, 2.5, 0.2).translate(0, 4.6, 0), MAT.trim()));
  put(pb, F0 - 3, 3.0, 0, Math.PI);
  rects.push({ s0: F0 - 3.4, s1: F0 - 2.6, d0: 2.6, d1: 3.4, kind: 'wall' });

  // ---- restaurant ----
  const fac = canvasTex(2048, 384, (g, w, h) => {
    const m = w / (B1 - B0), Y = (y) => h - y * (h / bh);
    g.fillStyle = india ? '#f3e7cf' : '#e9ecef'; g.fillRect(0, 0, w, h);
    g.fillStyle = brand; g.fillRect(0, Y(bh), w, h * 0.08);
    const bays = india ? ['RESTAURANT', 'SWEETS', 'TEA · COFFEE', 'SNACKS', 'TOILETS', 'RESTAURANT', 'JUICE', 'GIFTS'] : ['RESTAURANT', 'COFFEE', 'BAKERY', 'RESTROOMS', 'SHOP', 'DINER', 'COFFEE', 'ATM'];
    bays.forEach((t, k) => {
      const x = k * 5.5 * m + 0.3 * m, ww = 4.9 * m;
      const gr = g.createLinearGradient(0, Y(3.2), 0, Y(0)); gr.addColorStop(0, '#ffe2a8'); gr.addColorStop(1, '#c98f3d');
      g.fillStyle = '#20262c'; g.fillRect(x - 4, Y(3.3), ww + 8, Y(0) - Y(3.3));
      g.fillStyle = gr; g.fillRect(x, Y(3.15), ww, Y(0.05) - Y(3.15));
      g.fillStyle = 'rgba(40,30,20,0.55)'; for (let q = 0; q < 4; q++) g.fillRect(x + 10 + q * ww / 4, Y(1.2), ww / 6, Y(0.05) - Y(1.2));
      g.fillStyle = '#20262c'; g.fillRect(x + ww / 2 - 2, Y(3.15), 4, Y(0) - Y(3.15));
      g.fillStyle = k % 2 ? '#7b1f1f' : '#0d3b66'; g.fillRect(x, Y(4.35), ww, 0.7 * (h / bh));
      g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x + ww / 2, Y(4.0), ww - 10);
    });
  });
  const wallMat = glow(std({ map: fac, roughness: 0.85, side: THREE.DoubleSide }), fac, 0.45);
  scene.add(mesh(strip(road, side, B0, B1, bd0, bd0, 0.32, bh, (s, j) => [(s - B0) / (B1 - B0), j]), wallMat));
  const plain = MAT.ds(india ? 0xeadbc0 : 0xdadfe3);
  scene.add(mesh(strip(road, side, B0, B1, bd1, bd1, 0, bh, () => [0, 0]), plain));
  scene.add(mesh(strip(road, side, B0, B1, bd0, bd1, bh, bh, () => [0, 0]), MAT.matte(0x8a8d90)));
  scene.add(mesh(strip(road, side, B0, B1, bd0 - 0.05, bd0 - 0.05, bh, bh + 0.6, () => [0, 0]), MAT.ds(brandHex)));
  for (const s of [B0, B1]) put(mesh(new THREE.BoxGeometry(0.3, bh, bd1 - bd0), plain), s, (bd0 + bd1) / 2, bh / 2);
  // raised walkway + veranda roof on columns, tables under it
  const tile = canvasTex(256, 256, (g, w) => { g.fillStyle = '#c8b9a0'; g.fillRect(0, 0, w, w); g.strokeStyle = '#a08f74'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, w); g.stroke(); g.beginPath(); g.moveTo(0, k * w / 4); g.lineTo(w, k * w / 4); g.stroke(); } }, { repeat: true });
  scene.add(mesh(strip(road, side, B0 - 1, B1 + 1, V0, bd0, 0.32, 0.32, (s, j) => [s / 2, j * 2.5]), glow(std({ map: tile, roughness: 0.8 }), tile, 0.4)));
  scene.add(mesh(strip(road, side, B0 - 1, B1 + 1, V0, V0, 0.07, 0.32, () => [0, 0]), MAT.ds(0x9a9a92)));
  scene.add(mesh(strip(road, side, B0 - 1, B1 + 1, V0 - 0.3, bd0, 3.5, 3.5, () => [0, 0]), MAT.ds(0x7b3f2a)));
  scene.add(mesh(strip(road, side, B0 - 1, B1 + 1, V0 - 0.3, V0 - 0.3, 3.15, 3.55, () => [0, 0]), MAT.ds(brandHex)));
  const vcol = new THREE.CylinderGeometry(0.12, 0.12, 3.2, 10).translate(0, 1.6, 0);
  for (let s = B0; s <= B1 + 0.1; s += 5.5) put(mesh(vcol, MAT.paint(0xeeeeee, false)), s, V0 + 0.3, 0.32);
  const tableTop = new THREE.CylinderGeometry(0.55, 0.55, 0.05, 16).translate(0, 0.74, 0), tableLeg = new THREE.CylinderGeometry(0.05, 0.05, 0.74, 6).translate(0, 0.37, 0);
  const chair = new THREE.BoxGeometry(0.42, 0.05, 0.42).translate(0, 0.44, 0), chairBack = new THREE.BoxGeometry(0.42, 0.45, 0.04).translate(0, 0.68, -0.2);
  const plastic = MAT.paint(india ? 0xd32f2f : 0x37474f, false), white = MAT.paint(0xf4f4f4, false);
  for (let s = B0 + 2.5; s < B1 - 1; s += 4.2) for (const d of [23.6, 25.6]) {
    const t = new THREE.Group(); t.add(mesh(tableTop, white), mesh(tableLeg, MAT.trim()));
    for (let a = 0; a < 4; a++) { const c = new THREE.Group(); c.add(mesh(chair, plastic), mesh(chairBack, plastic)); c.position.set(Math.sin(a * Math.PI / 2) * 0.75, 0, Math.cos(a * Math.PI / 2) * 0.75); c.rotation.y = a * Math.PI / 2 + Math.PI; t.add(c); }
    put(t, s, d, 0.32, R());
    if (R() < 0.6) put(bakedPerson(R, india, 'sit'), s + 0.75, d, 0.32, -Math.PI / 2);
    if (R() < 0.4) put(bakedPerson(R, india, 'sit'), s - 0.75, d, 0.32, Math.PI / 2);
  }
  // tandoor / chai counter on the veranda, toilets sign
  if (india) {
    const st = new THREE.Group();
    st.add(mesh(new THREE.BoxGeometry(2.6, 1.0, 0.9).translate(0, 0.5, 0), MAT.matte(0x8d5a2b)));
    st.add(mesh(new THREE.BoxGeometry(2.7, 0.08, 1.0).translate(0, 1.04, 0), MAT.matte(0xd9cbb0)));
    for (const x of [-0.8, 0, 0.8]) st.add(mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.3, 12).translate(x, 1.23, 0), MAT.chrome()));
    put(st, B1 - 2.5, bd0 - 1.2, 0.32);
  }
  // name board on the roof
  const title = name.toUpperCase();
  const signTex = canvasTex(1024, 160, (g, w, h) => {
    g.fillStyle = '#0b1b2b'; g.fillRect(0, 0, w, h); g.strokeStyle = brand; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#ffd54f'; g.font = 'bold 70px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title, w / 2, 62, w - 40);
    g.fillStyle = '#fff'; g.font = 'bold 32px sans-serif'; g.fillText(india ? 'PURE VEG · NON-VEG · FAMILY RESTAURANT · A/C' : 'FOOD · COFFEE · RESTROOMS · OPEN 24 H', w / 2, 128, w - 40);
  });
  const signMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide });
  put(mesh(new THREE.PlaneGeometry(24, 3.75), signMat), (B0 + B1) / 2, bd0 + 0.6, bh + 2.4, Math.PI);
  for (const dd of [-10, 0, 10]) put(mesh(new THREE.BoxGeometry(0.15, 2.6, 0.15), MAT.trim()), (B0 + B1) / 2 + dd, bd0 + 0.75, bh + 1.3);
  // roadside pylon (tall, seen from far)
  const pyl = new THREE.Group();
  pyl.add(mesh(new THREE.BoxGeometry(0.5, 12, 0.5).translate(0, 6, 0), MAT.trim()));
  const pylTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#0b1b2b'; g.fillRect(0, 0, w, h); g.fillStyle = brand; g.fillRect(0, 0, w, 150);
    g.fillStyle = '#fff'; g.font = 'bold 90px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('🍽', w / 2 - 55, 78); g.fillText('⛽', w / 2 + 55, 78);
    g.fillStyle = '#ffd54f'; g.font = 'bold 44px sans-serif'; const words = title.split(' '); words.slice(0, 4).forEach((t, k) => g.fillText(t, w / 2, 210 + k * 56, w - 20));
    g.fillStyle = '#fff'; g.font = 'bold 30px sans-serif'; g.fillText(india ? 'BUS HALT 20 MIN' : 'COACH STOP', w / 2, 470);
  });
  const pm = glow(std({ map: pylTex, roughness: 0.5, side: THREE.DoubleSide }), pylTex, 0.9);
  pyl.add(mesh(new THREE.BoxGeometry(3, 6, 0.5).translate(0, 12.5, 0), [MAT.trim(), MAT.trim(), MAT.trim(), MAT.trim(), pm, pm]));
  put(pyl, S0 - 6, front + 2.5, 0, Math.PI / 2);

  // ---- vehicles parked ----
  const busBays = [sP + 11, sP + 25, sP + 39];
  const freeBay = Math.floor(R() * 3);
  busBays.forEach((s, k) => {
    if (k === freeBay || R() < 0.35) return;
    const bus = buildVehicle('bus', R, india, night); at(s, 15.5);
    bus.position.set(tmp.x, tmp.y + 0.075, tmp.z); bus.rotation.y = tmp.h; scene.add(bus);
    rects.push({ s0: s - bus.userData.L / 2 - 0.2, s1: s + bus.userData.L / 2 + 0.2, d0: 15.5 - bus.userData.W / 2 - 0.15, d1: 15.5 + bus.userData.W / 2 + 0.15, kind: 'bus' });
  });
  for (let k = 0; k < 5; k++) {
    if (R() < 0.3) continue;
    const s = sP - 56 + k * 8 + 1.5, tr = buildVehicle('truck', R, india, night);
    at(s, 34); tr.position.set(tmp.x, tmp.y + 0.075, tmp.z); tr.rotation.y = tmp.h - side * (Math.PI / 2 - 0.35); scene.add(tr);
    rects.push({ s0: s - 3, s1: s + 3, d0: 27.5, d1: depth, kind: 'bus' });
  }
  for (let k = 0; k < (opt.quality === 'low' ? 3 : 6); k++) {
    if (R() < 0.25) continue;
    const v = buildVehicle(india && R() < 0.3 ? 'suv' : 'car', R, india, false);
    at(sP - 7 - k * 3.1, 24.5); v.position.set(tmp.x, tmp.y + 0.075, tmp.z); v.rotation.y = tmp.h - side * Math.PI / 2; scene.add(v);
  }
  rects.push({ s0: sP - 6 - 5 * 3.1 - 1.5, s1: sP - 4.5, d0: 22.3, d1: 26.8, kind: 'bus' });
  // people around
  for (let k = 0; k < 12; k++) { const p = bakedPerson(R, india, R() < 0.3 ? 'phone' : R() < 0.5 ? 'walk' : 'stand'); put(p, B0 + R() * (B1 - B0), V0 + 0.6 + R() * 4, 0.32, R() * 6.28); }
  for (let k = 0; k < 2; k++) { const p = bakedPerson(R, india, 'stand', { luggage: false, adult: true }); put(p, sP - 23 + (k ? 4 : -4), islands[k] + 1.2, 0.25, R() * 6.28); }
  // floodlights
  for (const s of [sP - 48, sP + 52]) {
    const m = new THREE.Group();
    m.add(mesh(new THREE.CylinderGeometry(0.14, 0.24, 13, 10).translate(0, 6.5, 0), MAT.matte(0x8a9097)));
    for (let a = 0; a < 4; a++) m.add(mesh(new THREE.BoxGeometry(0.45, 0.2, 0.3).translate(Math.cos(a * 1.57) * 0.7, 12.9, Math.sin(a * 1.57) * 0.7), lampMat));
    put(m, s, 21);
    rects.push({ s0: s - 0.5, s1: s + 0.5, d0: 20.5, d1: 21.5, kind: 'wall' });
  }
  if (night) { const L = new THREE.PointLight(0xfff0d8, 380, 60, 1.7); put(L, sP - 23, 12, 5); const L2 = new THREE.PointLight(0xffe2b0, 380, 60, 1.7); put(L2, sP + 24, 20, 5); }

  // where diners walk to (the restaurant door) and where the stop marker sits
  at(sP + 24, V0 + 1.5); const diner = new THREE.Vector3(tmp.x, tmp.y + 0.32, tmp.z);
  at(sP, 12); const pos = new THREE.Vector3(tmp.x, tmp.y, tmp.z);
  return {
    s: sP, S0, S1, side, front, gates, rects, depth, name, diner, pos,
    pump: { s0: F0 + 2, s1: F1 - 2, d0: 3.5, d1: 21 },
    brk: 0, done: false, fuelled: false, passed: false, tip: 0,
  };
}
