// Bus terminus (route start and end): a level apron with painted angled bays and parked buses, a raised
// passenger platform under a vaulted canopy, a two-storey station building with counters and a clock,
// floodlights, boundary wall, waiting people. Everything is laid out in road space (s along the road,
// d = distance out from the road edge on the bay side) so it follows any bend in the road.
import * as THREE from 'three';
import { DS } from './road.js';
import { canvasTex, rng } from './util.js';
import { buildVehicle, MAT } from './vehicles.js';
import { buildPerson } from './models.js';

export const TERM = { half: 46, depth: 40, edge: 70 };
export const terminusSpots = (road) => [TERM.edge, (road.N - 1) * DS - TERM.edge];
export function inTerminus(road, s, lat, pad = 6) {
  for (const t of terminusSpots(road)) {
    if (Math.abs(s - t) < TERM.half + pad && lat * road.fwdSign > 0 && Math.abs(lat) < road.H + TERM.depth + pad) return true;
  }
  return false;
}

const std = (o) => new THREE.MeshStandardMaterial(o);

// strip between distances d0..d1 (heights y0..y1) along s0..s1; uv(s, j) -> [u, v]
function strip(road, side, s0, s1, d0, d1, y0, y1, uv) {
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
  const side = road.fwdSign, H = road.H, { half, depth } = TERM;
  const S0 = sT - half, S1 = sT + half;
  const tmp = {};
  const at = (s, d) => road.pointAt(s, side * (H + d), tmp);
  // place an object: local +z points away from the road, local +x along +s (mirrored on the other side)
  const put = (o, s, d, y = 0, rot = 0) => { at(s, d); o.position.set(tmp.x, tmp.y + y, tmp.z); o.rotation.y = tmp.h - side * Math.PI / 2 + rot; scene.add(o); return o; };
  const mesh = (g, m) => new THREE.Mesh(g, m);
  const accent = india ? '#c62828' : '#1565c0';

  // ---- apron with painted markings ----
  const PX = 22, PY = 24;
  const apronTex = canvasTex(Math.round(half * 2 * PX), Math.round(depth * PY), (g, w, h) => {
    const X = (s) => (s - S0) * PX, Y = (d) => h - d * PY;
    g.fillStyle = '#505357'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '20,20,20' : '120,120,120'},${0.05 + R() * 0.08})`; g.fillRect(R() * w, R() * h, 2 + R() * 4, 2 + R() * 4); }
    for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(15,15,15,0.18)'; g.beginPath(); g.ellipse(R() * w, h - (5 + R() * 15) * PY, 20 + R() * 40, 10 + R() * 18, R() * 3, 0, 7); g.fill(); }
    // angled bays (45°) either side of the platform
    g.lineWidth = 4; g.strokeStyle = '#f2f2f2'; g.fillStyle = '#f2f2f2'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let n = 1;
    for (const dir of [-1, 1]) for (let k = 0; k < 4; k++) {
      const sc = sT + dir * (23 + k * 6.2);
      for (const e of [-3.1, 3.1]) { g.beginPath(); g.moveTo(X(sc + e - 5.5), Y(4.5)); g.lineTo(X(sc + e + 5.5), Y(15.5)); g.stroke(); }
      g.fillText(String(n++), X(sc + 6), Y(16.6));
    }
    // circulation arrows + "BUS ONLY"
    g.fillStyle = '#f2f2f2';
    for (const s of [sT - 38, sT + 38]) {
      const x = X(s), y = Y(19.5);
      g.beginPath(); g.moveTo(x - 50, y - 8); g.lineTo(x + 20, y - 8); g.lineTo(x + 20, y - 22); g.lineTo(x + 55, y); g.lineTo(x + 20, y + 22); g.lineTo(x + 20, y + 8); g.lineTo(x - 50, y + 8); g.fill();
    }
    g.font = 'bold 54px sans-serif'; g.fillText('BUS ONLY', X(sT), Y(19.5));
    // yellow no-parking hatch at the platform ends
    g.strokeStyle = '#f4c20d'; g.lineWidth = 5;
    for (const s of [sT - 19.5, sT + 18.5]) { g.strokeRect(X(s), Y(7), PX * 1.5, PY * 4.5); for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(X(s), Y(2.5 + k)); g.lineTo(X(s + 1.5), Y(3.5 + k)); g.stroke(); } }
    // zebra crossing from the platform to the yard
    g.fillStyle = '#f2f2f2'; for (let k = 0; k < 7; k++) g.fillRect(X(sT - 21.5) + 2, Y(7.2 + k * 1.3), PX * 2.5, PY * 0.6);
    // kerb line along the road edge
    g.fillStyle = '#f2f2f2'; g.fillRect(0, Y(0.35), w, 5);
  });
  const glow = (m, map, k) => { if (night) { m.emissive.set(0xffffff); m.emissiveMap = map; m.emissiveIntensity = k; } return m; };
  const apronMat = glow(std({ map: apronTex, roughness: 0.92, metalness: 0 }), apronTex, 0.22);
  scene.add(mesh(strip(road, side, S0, S1, 0, depth, 0.075, 0.075, (s, j) => [(s - S0) / (2 * half), j]), apronMat));

  // ---- raised platform ----
  const P0 = sT - 18, P1 = sT + 18, pd0 = 2.45, pd1 = 7.2, py = 0.32;
  const tile = canvasTex(256, 256, (g, w) => { g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, w, w); g.strokeStyle = '#8f8a80'; g.lineWidth = 3; for (let k = 0; k <= 4; k++) { g.beginPath(); g.moveTo(k * w / 4, 0); g.lineTo(k * w / 4, w); g.stroke(); g.beginPath(); g.moveTo(0, k * w / 4); g.lineTo(w, k * w / 4); g.stroke(); } }, { repeat: true });
  scene.add(mesh(strip(road, side, P0, P1, pd0, pd1, py, py, (s, j) => [s / 2, j * (pd1 - pd0) / 2]), glow(std({ map: tile, roughness: 0.8 }), tile, 0.5)));
  const kerbTex = canvasTex(128, 32, (g, w, h) => { for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#111' : '#f4c20d'; g.fillRect(k * w / 4, 0, w / 4, h); } }, { repeat: true });
  scene.add(mesh(strip(road, side, P0, P1, pd0, pd0, 0.07, py, (s, j) => [s / 2, j]), new THREE.MeshLambertMaterial({ map: kerbTex, side: THREE.DoubleSide })));
  scene.add(mesh(strip(road, side, P0, P1, pd0 + 0.15, pd0 + 0.5, py + 0.004, py + 0.004, () => [0, 0]), new THREE.MeshLambertMaterial({ color: 0xf4c20d })));
  for (const s of [P0, P1]) { const k = mesh(new THREE.BoxGeometry(0.3, py, pd1 - pd0), MAT.matte(0x8d8a84)); put(k, s, (pd0 + pd1) / 2, py / 2); }

  // ---- vaulted canopy on steel columns ----
  const cmat = std({ color: 0xd9dde1, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide, emissive: night ? 0x8a8478 : 0 }), seg = 7, cd0 = 1.9, cd1 = 7.6;
  for (let k = 0; k < seg; k++) {
    const t0 = k / seg, t1 = (k + 1) / seg, yA = 4.4 + 0.75 * Math.sin(Math.PI * t0), yB = 4.4 + 0.75 * Math.sin(Math.PI * t1);
    scene.add(mesh(strip(road, side, P0 - 1, P1 + 1, cd0 + (cd1 - cd0) * t0, cd0 + (cd1 - cd0) * t1, yA, yB, () => [0, 0]), cmat));
  }
  scene.add(mesh(strip(road, side, P0 - 1, P1 + 1, cd0, cd0, 4.0, 4.42, () => [0, 0]), MAT.ds(new THREE.Color(accent).getHex())));
  const colGeo = new THREE.CylinderGeometry(0.12, 0.12, 4.3, 10).translate(0, 2.15, 0), colMat = MAT.paint(new THREE.Color(accent).getHex(), false);
  for (let s = P0 + 1; s <= P1 - 0.5; s += 6) for (const d of [3.0, 6.7]) put(mesh(colGeo, colMat), s, d, py);
  // strip lights under the canopy
  const tube = new THREE.BoxGeometry(1.4, 0.05, 0.12);
  for (let s = P0 + 3; s < P1; s += 4) put(mesh(tube, lampMat), s, 4.8, 4.75);

  // ---- station building ----
  const B0 = sT - 16, B1 = sT + 16, bd0 = pd1, bd1 = 15.5, bh = 8;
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
  if (night) { const L = new THREE.PointLight(0xffe2b0, 420, 60, 1.7); put(L, sT, 2.5, 6.5); const L2 = new THREE.PointLight(0xfff0d8, 260, 50, 1.7); put(L2, sT + 25 * side, 10, 12); }
  scene.add(mesh(strip(road, side, B0, B1, bd0, bd0, py, bh, (s, j) => [(s - B0) / (B1 - B0), j]), wallMat));
  const plain = MAT.ds(india ? 0xe8d9bc : 0xd8dce0);
  scene.add(mesh(strip(road, side, B0, B1, bd1, bd1, 0, bh, () => [0, 0]), plain));
  scene.add(mesh(strip(road, side, B0, B1, bd0, bd1, bh, bh, () => [0, 0]), MAT.matte(0x8a8d90)));
  scene.add(mesh(strip(road, side, B0, B1, bd0 - 0.05, bd0 - 0.05, bh, bh + 0.7, () => [0, 0]), MAT.ds(new THREE.Color(accent).getHex())));
  for (const s of [B0, B1]) put(mesh(new THREE.BoxGeometry(0.3, bh, bd1 - bd0), plain), s, (bd0 + bd1) / 2, bh / 2);
  // big name sign + clock tower
  const title = (name + (india ? ' BUS STAND' : ' BUS TERMINAL')).toUpperCase();
  const signTex = canvasTex(1024, 128, (g, w, h) => { g.fillStyle = '#0b1b2b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f4c20d'; g.lineWidth = 6; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#ffffff'; g.font = 'bold 66px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(title, w / 2, h / 2 + 3, w - 30); });
  put(mesh(new THREE.PlaneGeometry(18, 2.2), new THREE.MeshBasicMaterial({ map: signTex })), sT, bd0 - 0.15, bh + 1.6, Math.PI);
  for (const dd of [-8.6, 8.6]) put(mesh(new THREE.BoxGeometry(0.15, 2.4, 0.15), MAT.trim()), sT + dd * side, bd0 - 0.1, bh + 1.2);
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
  for (const s of [sT - 9, sT + 9]) {
    put(mesh(new THREE.BoxGeometry(2.6, 0.85, 0.1), MAT.trim()), s, 4.4, 3.55);
    put(mesh(new THREE.PlaneGeometry(2.45, 0.76), new THREE.MeshBasicMaterial({ map: lcd })), s, 4.34, 3.55, Math.PI);
    put(mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), MAT.trim()), s - 0.9, 4.4, 4.3);
    put(mesh(new THREE.BoxGeometry(0.04, 0.7, 0.04), MAT.trim()), s + 0.9, 4.4, 4.3);
  }
  const benchSeat = new THREE.BoxGeometry(2.2, 0.08, 0.45), benchBack = new THREE.BoxGeometry(2.2, 0.45, 0.06), benchMat = MAT.paint(0x2f6f8f, false);
  for (let s = P0 + 4; s < P1 - 2; s += 5) { if (Math.abs(s - sT) < 3) continue; const b = new THREE.Group(); b.add(mesh(benchSeat, benchMat).translateY(0.45), mesh(benchBack, benchMat).translateY(0.72).translateZ(0.22)); for (const x of [-0.9, 0.9]) b.add(mesh(new THREE.BoxGeometry(0.06, 0.45, 0.4), MAT.trim()).translateX(x).translateY(0.22)); put(b, s, 6.3, py); }
  for (let s = P0 + 2; s < P1; s += 9) put(mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.75, 12).translate(0, 0.375, 0), MAT.paint(0x2e7d32, false)), s, 3.3, py);
  if (india) { // chai stall
    const st = new THREE.Group();
    st.add(mesh(new THREE.BoxGeometry(1.8, 1.0, 0.9).translate(0, 0.5, 0), MAT.matte(0x8d5a2b)));
    st.add(mesh(new THREE.BoxGeometry(1.9, 0.08, 1.0).translate(0, 1.04, 0), MAT.matte(0xd9cbb0)));
    st.add(mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 12).translate(-0.5, 1.23, 0), MAT.chrome()));
    st.add(mesh(new THREE.ConeGeometry(1.4, 0.5, 8, 1, true).translate(0, 2.35, 0), MAT.ds(0xd32f2f)));
    st.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6).translate(0, 1.05, 0.48), MAT.trim()));
    put(st, P1 - 3, 5.4, py);
  }
  // ambient people (not the boarding queue) on the platform
  for (let k = 0; k < 12; k++) {
    let s = P0 + 2 + R() * (P1 - P0 - 4); if (Math.abs(s - sT) < 4) s += 8 * Math.sign(s - sT || 1);
    const p = buildPerson(R); put(p, s, 4 + R() * 2.6, py, R() * 6.28);
  }

  // ---- parked buses on the angled bays, cars / autos at the back ----
  for (const dir of [-1, 1]) for (let k = 0; k < 4; k++) {
    if (R() < (opt.quality === 'low' ? 0.6 : 0.25)) continue;
    const bus = buildVehicle('bus', R, india, night);
    at(sT + dir * (23 + k * 6.2), 10);
    bus.position.set(tmp.x, tmp.y + 0.075, tmp.z); bus.rotation.y = tmp.h - side * Math.PI / 4; scene.add(bus);
  }
  for (let k = 0; k < (opt.quality === 'low' ? 4 : 9); k++) {
    const v = buildVehicle(india && R() < 0.6 ? 'auto' : R() < 0.3 ? 'suv' : 'car', R, india, false);
    at(sT - 30 + k * 7.5 + R(), 30 + R() * 2);
    v.position.set(tmp.x, tmp.y + 0.075, tmp.z); v.rotation.y = tmp.h - side * Math.PI / 2 + (R() - 0.5) * 0.2; scene.add(v);
  }

  // ---- floodlight masts + boundary wall ----
  for (const s of [sT - 33, sT + 33]) {
    const m = new THREE.Group();
    m.add(mesh(new THREE.CylinderGeometry(0.16, 0.28, 16, 10).translate(0, 8, 0), MAT.matte(0x8a9097)));
    m.add(mesh(new THREE.TorusGeometry(0.9, 0.08, 6, 16).rotateX(Math.PI / 2).translate(0, 16, 0), MAT.trim()));
    for (let a = 0; a < 6; a++) m.add(mesh(new THREE.BoxGeometry(0.45, 0.2, 0.3).translate(Math.cos(a) * 0.9, 15.85, Math.sin(a) * 0.9), lampMat));
    put(m, s, 19);
  }
  const wallTex = canvasTex(512, 64, (g, w, h) => { g.fillStyle = india ? '#e6d3a8' : '#c9cdd1'; g.fillRect(0, 0, w, h); g.fillStyle = accent; g.fillRect(0, 0, w, 8); g.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 0; k < 8; k++) g.fillRect(k * 64, 0, 6, h); }, { repeat: true });
  const wm = new THREE.MeshLambertMaterial({ map: wallTex, side: THREE.DoubleSide });
  scene.add(mesh(strip(road, side, S0, S1, depth - 0.3, depth - 0.3, 0, 2.2, (s, j) => [s / 8, j]), wm));
  for (const s of [S0, S1]) put(mesh(new THREE.BoxGeometry(0.3, 2.2, depth - 20), wm), s, 20 + (depth - 20) / 2, 1.1);
  // entry / exit signs at the driveway openings
  const gateTex = (t) => canvasTex(256, 96, (g, w, h) => { g.fillStyle = t === 'ENTRY' ? '#1b5e20' : '#b71c1c'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 54px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2); });
  [[S0 + 2, 'ENTRY'], [S1 - 2, 'EXIT']].forEach(([s, t]) => {
    const gp = new THREE.Group();
    gp.add(mesh(new THREE.BoxGeometry(0.15, 3.2, 0.15).translate(0, 1.6, 0), MAT.trim()));
    const f = mesh(new THREE.PlaneGeometry(1.8, 0.7), new THREE.MeshBasicMaterial({ map: gateTex(origin ? t : t), side: THREE.DoubleSide })); f.position.y = 3.4; f.rotation.y = Math.PI / 2; gp.add(f);
    put(gp, s, 3.5);
  });
}
