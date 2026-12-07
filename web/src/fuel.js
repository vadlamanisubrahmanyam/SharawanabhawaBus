// Roadside fuel station: concrete forecourt beside the carriageway, branded canopy with a lit fascia and
// recessed lights, two islands with multi-hose dispensers, price totem, convenience store with a glass front,
// air / water point, parked cars and an attendant. Laid out in road space (s along the road, d out from the edge).
import * as THREE from 'three';
import { canvasTex, rng } from './util.js';
import { buildVehicle, MAT } from './vehicles.js';
import { bakedPerson } from './people.js';
import { strip } from './terminus.js';

export const FUEL = { half: 24, depth: 26, island: [5.2, 12.2] };
const std = (o) => new THREE.MeshStandardMaterial(o);
const BRANDS_IN = [['BHARAT FUELS', '#f9c900', '#0d47a1'], ['INDIAN HIGHWAY OIL', '#f57c00', '#1a237e'], ['HP HIGHWAY', '#1565c0', '#d32f2f']];
const BRANDS_W = [['FUEL STOP', '#00897b', '#ffffff'], ['ROADSTAR', '#c62828', '#ffffff'], ['PETROWAY', '#2e7d32', '#ffd54f']];

export function buildFuelStation(scene, road, sF, opt) {
  const { india, night, seed } = opt, R = rng(seed);
  const cur = opt.cur || (india ? '₹' : ''), price = opt.price || (india ? 92 : 1.79);
  const pf = (v) => v.toFixed(2);
  const side = road.fwdSign, H = road.H, tmp = {};
  const [bname, bc, bc2] = (india ? BRANDS_IN : BRANDS_W)[Math.floor(R() * 3)];
  const at = (s, d) => road.pointAt(s, side * (H + d), tmp);
  const put = (o, s, d, y = 0, rot = 0) => { at(s, d); o.position.set(tmp.x, tmp.y + y, tmp.z); o.rotation.y = tmp.h - side * Math.PI / 2 + rot; scene.add(o); return o; };
  const mesh = (g, m) => new THREE.Mesh(g, m);
  const glow = (m, map, k) => { if (night) { m.emissive.set(0xffffff); m.emissiveMap = map; m.emissiveIntensity = k; } return m; };
  const S0 = sF - FUEL.half, S1 = sF + FUEL.half, D = FUEL.depth, y0 = 0.07;

  // ---- forecourt: concrete slabs with joints, oil stains, lane arrows ----
  const PX = 18;
  const slab = canvasTex(Math.round(FUEL.half * 2 * PX), Math.round(D * PX), (g, w, h) => {
    g.fillStyle = '#9a9a94'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 1800; k++) { g.fillStyle = `rgba(${R() < 0.5 ? '60,60,60' : '200,200,195'},${0.06 + R() * 0.08})`; g.fillRect(R() * w, R() * h, 2 + R() * 3, 2 + R() * 3); }
    g.strokeStyle = 'rgba(60,60,60,0.55)'; g.lineWidth = 2;
    for (let x = 0; x < w; x += 4 * PX) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 4 * PX) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let k = 0; k < 16; k++) { g.fillStyle = 'rgba(20,20,20,0.22)'; g.beginPath(); g.ellipse(R() * w, h - (3 + R() * 14) * PX, 10 + R() * 26, 6 + R() * 12, R() * 3, 0, 7); g.fill(); }
    const X = (s) => (s - S0) * PX, Y = (d) => h - d * PX;
    g.strokeStyle = '#f4c20d'; g.lineWidth = 5;
    for (const d of [FUEL.island[0] - 3.4, FUEL.island[1] - 3.4, FUEL.island[1] + 3.4]) { g.setLineDash([24, 18]); g.beginPath(); g.moveTo(X(S0 + 3), Y(d)); g.lineTo(X(S1 - 3), Y(d)); g.stroke(); }
    g.setLineDash([]); g.fillStyle = '#ffffff';
    for (const [s, d] of [[sF - 14, 2], [sF - 14, 8.7], [sF + 12, 2], [sF + 12, 8.7]]) { const x = X(s), y = Y(d); g.beginPath(); g.moveTo(x - 40, y - 7); g.lineTo(x + 16, y - 7); g.lineTo(x + 16, y - 18); g.lineTo(x + 44, y); g.lineTo(x + 16, y + 18); g.lineTo(x + 16, y + 7); g.lineTo(x - 40, y + 7); g.fill(); }
    g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#f4c20d';
    g.fillText(india ? 'BUS / TRUCK · HSD' : 'BUS · TRUCK · DIESEL', X(sF), Y(1.4));
  });
  scene.add(mesh(strip(road, side, S0, S1, 0, D, y0, y0, (s, j) => [(s - S0) / (2 * FUEL.half), j]), glow(std({ map: slab, roughness: 0.9 }), slab, 0.25)));
  // kerbed islands with yellow-black bumpers
  const isl = MAT.matte(0xdedbd2);
  for (const d of FUEL.island) {
    scene.add(mesh(strip(road, side, sF - 9, sF + 9, d - 0.65, d + 0.65, y0 + 0.18, y0 + 0.18, () => [0, 0]), isl));
    for (const dd of [d - 0.65, d + 0.65]) scene.add(mesh(strip(road, side, sF - 9, sF + 9, dd, dd, y0, y0 + 0.18, () => [0, 0]), MAT.ds(0xf4c20d)));
    for (const s of [sF - 9.4, sF + 9.4]) put(mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.0, 10).translate(0, 0.5, 0), MAT.paint(0xf4c20d, false)), s, d, y0);
  }
  // dispensers: two per island, both sides, with screens, nozzles and hoses
  const dispTex = canvasTex(160, 320, (g, w, h) => {
    g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, w, h); g.fillStyle = bc; g.fillRect(0, 0, w, 58); g.fillStyle = bc2; g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.fillText(india ? 'HSD · DIESEL' : 'DIESEL', w / 2, 38);
    g.fillStyle = '#0b1b2b'; g.fillRect(16, 74, w - 32, 92);
    g.fillStyle = '#ccc'; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(36 + c * 30, 184 + r * 24, 22, 16);
    g.fillStyle = '#888'; g.fillRect(0, h - 40, w, 40); g.fillStyle = bc; g.fillRect(0, h - 46, w, 6);
  });
  // live meter (shared by this station's pumps): sale amount, litres, unit price — counts up while the bus fills
  const mc = document.createElement('canvas'); mc.width = 256; mc.height = 184;
  const mg = mc.getContext('2d'), meterTex = new THREE.CanvasTexture(mc); meterTex.colorSpace = THREE.SRGBColorSpace;
  const drawMeter = (L, amt) => {
    mg.fillStyle = '#06121c'; mg.fillRect(0, 0, 256, 184); mg.textBaseline = 'middle';
    mg.fillStyle = '#5f7d8c'; mg.font = 'bold 20px sans-serif'; mg.textAlign = 'left';
    mg.fillText('SALE ' + cur, 10, 30); mg.fillText('LITRES', 10, 90); mg.fillText('PRICE/L', 10, 150);
    mg.textAlign = 'right'; mg.font = 'bold 40px monospace';
    mg.fillStyle = '#7CFC00'; mg.fillText(pf(amt), 248, 32); mg.fillText(pf(L), 248, 92);
    mg.fillStyle = '#ffd54f'; mg.font = 'bold 32px monospace'; mg.fillText(pf(price), 248, 152);
    meterTex.needsUpdate = true;
  };
  drawMeter(0, 0);
  const meterMat = new THREE.MeshBasicMaterial({ map: meterTex, toneMapped: false });
  const meterGeo = new THREE.PlaneGeometry(0.86, 0.6);
  const meter = { L: 0, amt: 0, shown: -1,
    add(l, a) { this.L += l; this.amt += a; if (Math.abs(this.L - this.shown) > 0.05) { this.shown = this.L; drawMeter(this.L, this.amt); } },
    reset() { if (this.L) { this.L = this.amt = 0; this.shown = 0; drawMeter(0, 0); } } };
  const dispMat = glow(std({ map: dispTex, roughness: 0.45 }), dispTex, 0.35), dispSide = MAT.matte(0xe8e8e4);
  const dispGeo = new THREE.BoxGeometry(1.1, 2.1, 0.6).translate(0, 1.05, 0);
  for (const d of FUEL.island) for (const s of [sF - 4.2, sF + 4.2]) {
    const p = new THREE.Group();
    p.add(mesh(dispGeo, [dispSide, dispSide, MAT.matte(0x666666), dispSide, dispMat, dispMat]));
    for (const zs of [-1, 1]) { const sc = mesh(meterGeo, meterMat); sc.position.set(0, 1.31, zs * 0.302); if (zs < 0) sc.rotation.y = Math.PI; p.add(sc); }
    for (const zs of [-1, 1]) {
      const hose = mesh(new THREE.TorusGeometry(0.42, 0.025, 6, 14, Math.PI * 1.1).rotateY(Math.PI / 2).translate(0, 1.35, zs * 0.34), MAT.rubber()); p.add(hose);
      const noz = mesh(new THREE.BoxGeometry(0.07, 0.22, 0.12).translate(0.5, 1.5, zs * 0.33), MAT.paint(0x2e7d32, false)); p.add(noz);
    }
    put(p, s, d, y0 + 0.18, Math.PI / 2);
  }
  // ---- canopy ----
  const cy = 6.0, cs0 = sF - 13, cs1 = sF + 13, cd0 = FUEL.island[0] - 3.8, cd1 = FUEL.island[1] + 3.8;
  const colMat = MAT.paint(0xf2f2f2, true), colGeo = new THREE.BoxGeometry(0.55, cy, 0.55).translate(0, cy / 2, 0);
  for (const d of FUEL.island) for (const s of [sF - 7.2, sF + 7.2]) put(mesh(colGeo, colMat), s, d, y0 + 0.18);
  scene.add(mesh(strip(road, side, cs0, cs1, cd0, cd1, cy, cy, () => [0, 0]), std({ color: night ? 0xffffff : 0xf4f4f4, emissive: night ? 0xd8d8d0 : 0, emissiveIntensity: 0.9, roughness: 0.55, side: THREE.DoubleSide })));
  scene.add(mesh(strip(road, side, cs0, cs1, cd0, cd1, cy + 1.05, cy + 1.05, () => [0, 0]), MAT.ds(0xdadada)));
  const fasciaTex = canvasTex(1024, 104, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = bc; g.fillRect(0, h * 0.66, w, h * 0.34); g.fillStyle = bc2 === '#ffffff' ? bc : bc2; g.fillRect(0, 0, w, 6);
    g.fillStyle = '#10202e'; g.font = 'bold 52px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${bname}  ·  24 × 7`, w / 2, h * 0.36);
  }, { repeat: true });
  const fascia = glow(std({ map: fasciaTex, roughness: 0.4, side: THREE.DoubleSide }), fasciaTex, 0.9);
  for (const d of [cd0, cd1]) scene.add(mesh(strip(road, side, cs0, cs1, d, d, cy - 0.02, cy + 1.08, (s, j) => [(s - cs0) / (cs1 - cs0), j]), fascia));
  for (const s of [cs0, cs1]) put(mesh(new THREE.BoxGeometry(0.1, 1.1, cd1 - cd0), fascia), s, (cd0 + cd1) / 2, cy + 0.53);
  const lampMat = new THREE.MeshBasicMaterial({ color: night ? 0xffffff : 0xeeeeee }), lampGeo = new THREE.BoxGeometry(0.9, 0.04, 0.9);
  for (let s = cs0 + 2.5; s < cs1 - 1; s += 5) for (const d of [FUEL.island[0] - 1.8, FUEL.island[0] + 1.8, FUEL.island[1] - 1.8, FUEL.island[1] + 1.8]) put(mesh(lampGeo, lampMat), s, d, cy - 0.03);
  if (night) { const L = new THREE.PointLight(0xffffff, 360, 34, 1.6); put(L, sF, (cd0 + cd1) / 2, cy - 0.8); }
  // ---- convenience store ----
  const st0 = sF + 2, st1 = sF + 20, sd0 = 17.5, sd1 = 24.5, sh = 4.2;
  const shopTex = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#e8e6e0'; g.fillRect(0, 0, w, h);
    g.fillStyle = bc; g.fillRect(0, 0, w, 56); g.fillStyle = bc2 === '#ffffff' ? '#fff' : bc2; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(india ? 'IN & OUT  ·  SNACKS · ATM · RESTROOMS' : 'SHOP  ·  COFFEE · ATM · RESTROOMS', w / 2, 30);
    // glass front with the lit interior (shelves, counter, people)
    const gr = g.createLinearGradient(0, 70, 0, h); gr.addColorStop(0, night ? '#fff1c4' : '#9fb6c4'); gr.addColorStop(1, night ? '#f2d58c' : '#5d7482');
    g.fillStyle = gr; g.fillRect(14, 70, w - 28, h - 84);
    g.fillStyle = 'rgba(40,40,40,0.55)'; for (let k = 0; k < 7; k++) { const x = 60 + k * 130; g.fillRect(x, 120, 90, 110); g.fillStyle = ['#e53935', '#fdd835', '#43a047', '#1e88e5'][k % 4]; for (let r = 0; r < 4; r++) g.fillRect(x + 4, 126 + r * 27, 82, 8); g.fillStyle = 'rgba(40,40,40,0.55)'; }
    g.fillStyle = '#263238'; for (let x = 14; x < w; x += 128) g.fillRect(x, 70, 6, h - 84);
    g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(80, 70); g.lineTo(200, 70); g.lineTo(120, h); g.lineTo(0, h); g.fill();
  });
  const shopFront = glow(std({ map: shopTex, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide }), shopTex, 0.55);
  scene.add(mesh(strip(road, side, st0, st1, sd0, sd0, y0, sh, (s, j) => [(s - st0) / (st1 - st0), j]), shopFront));
  const shopWall = MAT.ds(0xd8d4cc);
  scene.add(mesh(strip(road, side, st0, st1, sd1, sd1, y0, sh, () => [0, 0]), shopWall));
  for (const s of [st0, st1]) put(mesh(new THREE.BoxGeometry(0.25, sh, sd1 - sd0), shopWall), s, (sd0 + sd1) / 2, y0 + sh / 2);
  scene.add(mesh(strip(road, side, st0 - 0.4, st1 + 0.4, sd0 - 1.2, sd1 + 0.3, sh, sh, () => [0, 0]), MAT.matte(0x5f6468)));
  scene.add(mesh(strip(road, side, st0 - 0.4, st1 + 0.4, sd0 - 1.2, sd0 - 1.2, sh - 0.5, sh + 0.05, () => [0, 0]), MAT.ds(new THREE.Color(bc).getHex())));
  // ---- price totem by the road ----
  const priceTex = canvasTex(256, 640, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = bc; g.fillRect(0, 0, w, 150); g.fillStyle = bc2 === '#ffffff' ? '#fff' : bc2; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    bname.split(' ').slice(0, 2).forEach((t, i) => g.fillText(t, w / 2, 50 + i * 50));
    const rows = india ? [['DIESEL', pf(price)], ['PETROL', pf(price * 1.1)], ['CNG', pf(price * 0.83)]] : [['DIESEL', pf(price)], ['UNLEADED', pf(price * 0.95)], ['PREMIUM', pf(price * 1.06)]];
    rows.forEach(([n, p], i) => { g.fillStyle = '#10202e'; g.fillRect(14, 180 + i * 140, w - 28, 120); g.fillStyle = '#ffffff'; g.font = 'bold 28px sans-serif'; g.fillText(n, w / 2, 210 + i * 140); g.fillStyle = '#ff5252'; g.font = 'bold 56px monospace'; g.fillText(p, w / 2, 262 + i * 140); });
  });
  const totem = new THREE.Group();
  totem.add(mesh(new THREE.BoxGeometry(1.9, 6.4, 0.5).translate(0, 3.5, 0), [MAT.matte(0x666666), MAT.matte(0x666666), MAT.matte(0x666666), MAT.matte(0x666666), glow(std({ map: priceTex, roughness: 0.4 }), priceTex, 0.9), glow(std({ map: priceTex, roughness: 0.4 }), priceTex, 0.9)]));
  totem.add(mesh(new THREE.BoxGeometry(2.3, 0.3, 0.8).translate(0, 0.15, 0), MAT.matte(0x55585c)));
  put(totem, sF - 20, 1.6, y0, Math.PI / 2);
  // air / water point, bins, plants
  const air = new THREE.Group(); air.add(mesh(new THREE.BoxGeometry(0.5, 1.3, 0.35).translate(0, 0.65, 0), MAT.paint(0x1565c0, false))); air.add(mesh(new THREE.TorusGeometry(0.22, 0.02, 6, 12).translate(0, 0.8, 0.2), MAT.rubber()));
  put(air, sF - 16, 18, y0);
  for (const s of [st0 - 1.2, st1 + 1.2]) put(mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.85, 12).translate(0, 0.425, 0), MAT.matte(0x2e7d32)), s, sd0 - 0.6, y0);
  for (let k = 0; k < 3; k++) { const pot = new THREE.Group(); pot.add(mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.6, 10).translate(0, 0.3, 0), MAT.matte(0x8d6e63))); pot.add(mesh(new THREE.SphereGeometry(0.62, 10, 8).translate(0, 1.05, 0), MAT.matte(0x2e7d32))); put(pot, st0 + 4 + k * 5, sd0 - 0.9, y0); }
  // parked cars by the shop, a customer and an attendant
  for (let k = 0; k < 2; k++) { const v = buildVehicle(R() < 0.5 ? 'car' : 'suv', R, india, false); at(st0 + 3 + k * 5.5, 15.5); v.position.set(tmp.x, tmp.y + y0, tmp.z); v.rotation.y = tmp.h - side * Math.PI / 2; scene.add(v); }
  put(bakedPerson(R, india, 'stand', { luggage: false, adult: true }), sF - 3, FUEL.island[0] - 1.3, y0, Math.PI);
  put(bakedPerson(R, india, 'phone', { luggage: false, adult: true }), st0 + 8, sd0 - 2, y0, R() * 6);
  // advance sign
  return { s: sF, pos: (at(sF, 10), new THREE.Vector3(tmp.x, tmp.y, tmp.z)), name: bname, meter };
}
