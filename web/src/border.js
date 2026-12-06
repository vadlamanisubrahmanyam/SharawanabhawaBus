// International border post on the route: exit immigration, the border line, entry immigration and customs.
// Stations sit across the carriageway like toll lanes; each has a barrier the bus must stop at.
import * as THREE from 'three';
import { canvasTex } from './util.js';
import { COUNTRIES } from './data.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const tex = (lines, bg, fg = '#fff', w = 512, h = 128) => canvasTex(w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const fs = Math.min(46, (h - 20) / lines.length * 0.72); g.font = 'bold ' + fs + 'px sans-serif';
  lines.forEach((t, i) => g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.22, w - 24));
});
const flagTex = (c) => canvasTex(128, 84, (g, w, h) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h); g.font = '64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(c.flag, w / 2, h / 2 + 4); });

// time (game seconds) each check takes, and whether passengers must get off
export const CHECKS = {
  exit: { label: 'Exit immigration', doors: true, dur: 22, icon: '🛂' },
  entry: { label: 'Entry immigration', doors: true, dur: 30, icon: '🛂' },
  customs: { label: 'Customs inspection', doors: true, dur: 20, icon: '🛃' },
  bhansar: { label: 'ID check + vehicle customs permit', doors: false, dur: 14, icon: '🛃' },
  police: { label: 'Police spot check', doors: false, dur: 12, icon: '👮' },
};

// stations relative to the border line (m along the road, forward direction)
// North American land borders have no exit passport control; India / Bangladesh have exit immigration
export const NO_EXIT = ['usa', 'canada', 'mexico'];
export function borderLayout(kind, spot, scale, from) {
  const k = Math.max(0.5, Math.min(1, scale * 4)); // compress on very short Quick trips
  if (kind === 'full' && NO_EXIT.includes(from)) return [{ type: 'entry', ds: 160 * k, side: 'b' }, { type: 'customs', ds: 250 * k, side: 'b' }];
  if (kind === 'full') return [{ type: 'exit', ds: -230 * k, side: 'a' }, { type: 'entry', ds: 160 * k, side: 'b' }, { type: 'customs', ds: 250 * k, side: 'b' }];
  if (kind === 'open') return [{ type: 'bhansar', ds: 140 * k, side: 'b' }];
  return spot ? [{ type: 'police', ds: 150 * k, side: 'b' }] : [];
}

export function buildBorder(scene, road, sB, info, opt = {}) {
  const A = COUNTRIES[info.from], B = COUNTRIES[info.into];
  const spot = info.kind === 'schengen' && opt.rnd() < 0.4;
  const out = { s: sB, info, A, B, kind: info.kind, spot, stations: [], crossed: false, tip: 0, secondary: info.kind === 'full' && opt.rnd() < 0.3, fee: info.fee || 0 };
  const W = road.H * 2 + 8;
  // ---- the border line: gantry "Welcome to B", flags, painted line
  {
    const t = {}; road.pointAt(sB, 0, t);
    const g = new THREE.Group();
    for (const x of [-W / 2, W / 2]) { const p = box(0.7, 8, 0.7, lam(0xe0e0e0)); p.position.set(x, 4, 0); g.add(p); }
    const beam = box(W, 1.6, 0.6, lam(0x37474f)); beam.position.y = 8.2; g.add(beam);
    const front = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.92, 1.4), new THREE.MeshBasicMaterial({ map: tex([`${B.flag}  WELCOME TO ${B.name.toUpperCase()}`], '#0d47a1', '#fff', 1024, 96) }));
    front.position.set(0, 8.2, -0.31); front.rotation.y = Math.PI; g.add(front);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.92, 1.4), new THREE.MeshBasicMaterial({ map: tex([`${A.flag}  WELCOME TO ${A.name.toUpperCase()}`], '#0d47a1', '#fff', 1024, 96) }));
    back.position.set(0, 8.2, 0.31); g.add(back);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(W - 6, 0.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    line.position.set(0, 0.07, 0); g.add(line);
    // flag poles either side, A behind the line and B ahead
    const fl = (c, x, z) => { const p = box(0.12, 9, 0.12, lam(0xbdbdbd)); p.position.set(x, 4.5, z); g.add(p);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), new THREE.MeshLambertMaterial({ map: flagTex(c), side: THREE.DoubleSide })); f.position.set(x + 1.25 * Math.sign(x), 8.1, z); f.rotation.y = Math.PI / 2; g.add(f); };
    fl(A, -W / 2 - 4, 8); fl(A, W / 2 + 4, 8); fl(B, -W / 2 - 4, -8); fl(B, W / 2 + 4, -8);
    g.position.set(t.x, t.y, t.z); g.rotation.y = t.h; scene.add(g);
  }
  // ---- stations
  for (const L of borderLayout(info.kind, spot, opt.scale || 1, info.from)) {
    const C = CHECKS[L.type], s = sB + L.ds, cty = L.side === 'a' ? A : B;
    const t = {}; road.pointAt(s, 0, t);
    const g = new THREE.Group();
    const can = box(W + 4, 0.9, 14, lam(0xf5f5f5)); can.position.y = 6.6; g.add(can);
    const band = new THREE.Mesh(new THREE.BoxGeometry(W + 4, 1, 0.1), new THREE.MeshBasicMaterial({ map: tex([`${C.icon} ${cty.name.toUpperCase()} · ${C.label.toUpperCase()}`, L.type === 'police' ? 'STOP WHEN SIGNALLED' : 'ALL BUSES STOP'], L.type === 'police' ? '#1a237e' : '#b71c1c', '#fff', 1024, 128) }));
    band.position.set(0, 6.6, -7.06); band.rotation.y = Math.PI; g.add(band);
    // booths between the lanes + a hall for passengers on the kerb side
    // slim booth islands on the lane boundaries, so a 2.6 m coach clears them in any lane
    const booths = [];
    for (let k = 0; k <= road.lanes; k++) for (const sg of [1, -1]) booths.push(sg * (road.median / 2 + 3.5 * k));
    for (const b of new Set(booths.map((v) => +v.toFixed(2)))) {
      const x = -b; const bo = box(0.5, 2.4, 3.4, lam(cty === A ? 0x90caf9 : 0xffe082)); bo.position.set(x, 1.2, 0); g.add(bo);
      const p = box(0.3, 6.2, 0.3, lam(0xcccccc)); p.position.set(x, 3.1, -1.4); g.add(p);
    }
    const kerb = road.fwdSign; // +lat is local -x
    const hallX = -kerb * (road.H + 9);
    const hall = box(10, 4.2, 18, lam(0xeceff1)); hall.position.set(hallX, 2.1, 0); g.add(hall);
    const roof = box(11, 0.4, 19, lam(0x546e7a)); roof.position.set(hallX, 4.4, 0); g.add(roof);
    const hs = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.1), new THREE.MeshBasicMaterial({ map: tex([C.doors ? 'PASSENGER HALL · PASSPORTS' : 'VEHICLE PERMITS · DOCUMENTS'], '#263238', '#fff', 512, 72), side: THREE.DoubleSide }));
    hs.position.set(hallX + kerb * 5.05, 3.2, 0); hs.rotation.y = Math.PI / 2; g.add(hs);
    const apron = box(14, 0.18, 22, lam(0x9e9e9e)); apron.position.set(hallX + kerb * 1.5, 0.02, 0); g.add(apron);
    // barrier arms across the forward lanes (pivot at the kerb side)
    const arms = [];
    for (let k = 0; k < road.lanes; k++) {
      const c = road.laneLat(1, k), sg = Math.sign(c);
      const piv = new THREE.Group(); piv.position.set(-(c + 1.7 * sg), 1.1, 2.2);
      const arm = box(3.2, 0.15, 0.15, lam(0xd32f2f)); arm.position.x = 1.6 * sg; piv.add(arm);
      for (let q = 0; q < 3; q++) { const st = box(0.32, 0.16, 0.16, lam(0xffffff)); st.position.x = (0.6 + q * 0.9) * sg; piv.add(st); }
      g.add(piv); arms.push({ piv, sgn: sg });
    }
    // STOP line
    const sl = new THREE.Mesh(new THREE.PlaneGeometry(road.H, 0.45).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    sl.position.set(-kerb * road.H / 2, 0.08, 1.2); g.add(sl);
    // an officer at the kerb-side booth
    const off = new THREE.Group();
    const body = box(0.5, 1.1, 0.3, lam(L.type === 'customs' || L.type === 'bhansar' ? 0x5d4037 : 0x1a237e)); body.position.y = 1.05; off.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lam(0xc68642)); head.position.y = 1.75; off.add(head);
    const cap = box(0.34, 0.08, 0.34, lam(0x111111)); cap.position.y = 1.9; off.add(cap);
    for (const x of [-0.12, 0.12]) { const lg = box(0.16, 0.5, 0.18, lam(0x222222)); lg.position.set(x, 0.25, 0); off.add(lg); }
    off.position.set(-kerb * (road.H + 1.2), 0, 3); g.add(off);
    g.position.set(t.x, t.y, t.z); g.rotation.y = t.h; scene.add(g);
    const hallW = g.localToWorld(new THREE.Vector3(hallX + kerb * 5.5, 0.1, 0));
    out.stations.push({ ...L, ...C, s, s0: s + 2.2 - 16, s1: s + 2.2, arms, open: 0, t: 0, stage: 0, done: false, passed: false, hall: hallW, group: g, officer: off, country: cty });
  }
  // ---- advance boards
  const first = out.stations.length ? Math.min(sB, out.stations[0].s) : sB;
  const lab = BORDER_LAB(info.kind);
  for (const [d, txt] of [[3000, '3 km'], [1000, '1 km'], [300, '300 m']]) {
    const s = first - d; if (s < 200) continue;
    const st = {}; road.pointAt(s, road.fwdSign * (road.H + 1.6), st);
    const g = new THREE.Group();
    const p = box(0.1, 2.6, 0.1, lam(0x888888)); p.position.y = 1.3; g.add(p);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.6), new THREE.MeshLambertMaterial({ map: tex([`${A.flag} ${A.name.toUpperCase()} – ${B.name.toUpperCase()} ${B.flag}`, `BORDER ${txt}`, lab], '#004d40', '#fff', 512, 228), side: THREE.DoubleSide }));
    f.position.y = 3.3; g.add(f);
    g.position.set(st.x, st.y, st.z); g.rotation.y = st.h + Math.PI; scene.add(g);
  }
  out.s0 = (out.stations[0] ? Math.min(out.stations[0].s0, sB) : sB) - 40;
  out.s1 = (out.stations.length ? Math.max(out.stations[out.stations.length - 1].s1, sB) : sB) + 40;
  return out;
}
const BORDER_LAB = (k) => (k === 'full' ? 'CUSTOMS · IMMIGRATION · ALL BUSES STOP' : k === 'open' ? 'CUSTOMS · VEHICLE PERMIT · BUSES STOP' : 'SCHENGEN · SLOW 30 · POLICE CHECKS');

// total time the border adds to the timetable (s)
export function borderTime(kind) { return kind === 'full' ? 110 : kind === 'open' ? 40 : 25; }
