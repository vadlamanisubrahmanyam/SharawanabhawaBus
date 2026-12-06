// Roadside world: trees, buildings, stops, tolls, fuel stations, signs, cameras, speed breakers.
import * as THREE from 'three';
import { rng, canvasTex } from './util.js';
import { DS } from './road.js';
import { buildTerminus, inTerminus } from './terminus.js';

const lam = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();

class Batch {
  constructor(geo, mat, max) { this.geo = geo; this.mat = mat; this.list = []; this.max = max; }
  add(x, y, z, rotY, sx, sy, sz, color) { if (this.list.length < this.max) this.list.push([x, y, z, rotY, sx, sy, sz, color]); }
  build(scene, shadow) {
    if (!this.list.length) return;
    const im = new THREE.InstancedMesh(this.geo, this.mat, this.list.length);
    this.list.forEach((a, i) => {
      _e.set(0, a[3], 0); _q.setFromEuler(_e); _p.set(a[0], a[1], a[2]); _s.set(a[4], a[5], a[6]);
      _m.compose(_p, _q, _s); im.setMatrixAt(i, _m);
      if (a[7] !== undefined && a[7] !== null) im.setColorAt(i, new THREE.Color(a[7]));
    });
    im.castShadow = !!shadow; im.receiveShadow = false;
    scene.add(im);
  }
}

function signTex(lines, bg = '#1b5e20', fg = '#fff', w = 256, h = 128) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fs = Math.min(40, (h - 20) / lines.length * 0.75);
    g.font = 'bold ' + fs + 'px sans-serif';
    lines.forEach((t, i) => g.fillText(t, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.2, w - 20));
  });
}

function buildingTex() {
  return canvasTex(128, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    for (let y = 8; y < h - 30; y += 28) for (let x = 8; x < w - 8; x += 30) {
      g.fillStyle = Math.random() < 0.3 ? '#6b5b3a' : '#2a3540'; g.fillRect(x, y, 18, 16);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 2, y + 16, 22, 3);
    }
    g.fillStyle = '#3a3a3a'; g.fillRect(0, h - 26, w, 26);
    g.fillStyle = '#c96'; g.fillRect(10, h - 22, 40, 22);
  });
}

export function buildScenery(scene, road, ctx) {
  const { quality, country, route, seed, india } = ctx;
  const R = rng(seed * 7 + 3);
  const H = road.H, biome = road.def.biome, total = (road.N - 1) * DS;
  const dens = quality === 'low' ? 0.45 : quality === 'high' ? 1.25 : 0.8;
  const tmp = {};
  const free = (x, z, clear) => Math.sqrt(road.nearest(x, z).d2) > H + clear;
  const ground = (x, z) => road.terrainH(x, z);

  // instanced batches
  const trunk = new Batch(new THREE.CylinderGeometry(0.18, 0.28, 1, 6).translate(0, 0.5, 0), lam(0x5d4037), 3000);
  const crown = new Batch(new THREE.IcosahedronGeometry(1, 0), lam(0xffffff), 3000);
  const pine = new Batch(new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0), lam(0xffffff), 3000);
  const palmLeaf = new Batch(new THREE.ConeGeometry(1, 0.35, 7).translate(0, 0.175, 0), lam(0x2e7d32), 1500);
  const rock = new Batch(new THREE.DodecahedronGeometry(1, 0), lam(0xffffff), 1500);
  const cactus = new Batch(new THREE.CylinderGeometry(0.25, 0.3, 1, 7).translate(0, 0.5, 0), lam(0x3f7d3a), 1500);
  const bTex = buildingTex();
  const bldg = new Batch(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lam(0xffffff, { map: bTex }), 1500);
  const hut = new Batch(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), lam(0xffffff), 600);
  const roof = new Batch(new THREE.ConeGeometry(0.8, 0.6, 4).rotateY(Math.PI / 4).translate(0, 0.3, 0), lam(0xffffff), 600);
  const pole = new Batch(new THREE.CylinderGeometry(0.08, 0.1, 1, 5).translate(0, 0.5, 0), lam(0x777777), 1500);
  const lamp = new Batch(new THREE.BoxGeometry(0.5, 0.15, 0.25), new THREE.MeshBasicMaterial({ color: 0xffeeaa }), 800);
  const lampArm = new Batch(new THREE.BoxGeometry(1, 0.08, 0.08), lam(0x777777), 800);
  const haystack = new Batch(new THREE.ConeGeometry(1.4, 2.2, 8).translate(0, 1.1, 0), lam(0xc9a64a), 300);

  const place = (fn, step, minOff, maxOff, both = true) => {
    for (let s = 30; s < total - 10; s += step * (0.6 + R() * 0.8) / dens) {
      const sides = both ? [1, -1] : [R() < 0.5 ? 1 : -1];
      for (const sd of sides) {
        const lat = sd * (H + minOff + R() * (maxOff - minOff));
        if (inTerminus(road, s, lat, 10)) continue;
        road.pointAt(s, lat, tmp);
        if (!free(tmp.x, tmp.z, minOff * 0.8)) continue;
        if (biome === 'coastal' && sd < 0 && minOff > 6) continue; // sea side
        const y = ground(tmp.x, tmp.z);
        if (biome === 'coastal' && y < 1.2) continue;
        fn(tmp.x, y, tmp.z, tmp.h, sd, s);
      }
    }
  };
  // footprints for the map: trees [x,z,r,kind], buildings [x,z,w,d,rot,color]
  const feat = { trees: [], bldg: [] };
  const tree = (x, y, z, big = 1, col) => {
    const h = (2.5 + R() * 3) * big;
    trunk.add(x, y, z, 0, 1, h, 1);
    const r = (1.6 + R() * 1.6) * big;
    crown.add(x, y + h + r * 0.6, z, R() * 3, r, r * 0.85, r, col || new THREE.Color().setHSL(0.25 + R() * 0.08, 0.45 + R() * 0.2, 0.22 + R() * 0.12));
    feat.trees.push([x, z, r, 0]);
  };
  const pineTree = (x, y, z, snowy) => {
    const h = 6 + R() * 9; trunk.add(x, y, z, 0, 0.8, 1.5, 0.8); feat.trees.push([x, z, h * 0.28, snowy ? 2 : 1]);
    pine.add(x, y + 1, z, 0, h * 0.28, h, h * 0.28, snowy ? new THREE.Color().setHSL(0.35, 0.15, 0.55 + R() * 0.2) : new THREE.Color().setHSL(0.33, 0.45, 0.16 + R() * 0.08));
  };
  const palm = (x, y, z) => {
    const h = 6 + R() * 5, lean = (R() - 0.5) * 0.3;
    trunk.add(x, y, z, 0, 0.7, h, 0.7);
    palmLeaf.add(x, y + h, z, R() * 3, 3 + R(), 1, 3 + R());
    feat.trees.push([x, z, 3, 0]);
  };
  const building = (x, y, z, rot, sd, tall) => {
    const w = 7 + R() * 10, d = 7 + R() * 8, h = tall ? 8 + R() * R() * 45 : 4 + R() * 9;
    const cols = india ? ['#f5cba7', '#f9e79f', '#aed6f1', '#d7bde2', '#f5b7b1', '#a9dfbf', '#fdfefe', '#e5e8e8'] : ['#d5d8dc', '#f2f3f4', '#cacfd2', '#d6c7b0', '#e8dccb'];
    const c = cols[Math.floor(R() * cols.length)];
    bldg.add(x, y - 0.5, z, rot, w, h, d, c); feat.bldg.push([x, z, w, d, rot, c]);
  };
  const hutAt = (x, y, z, rot) => {
    const w = 3 + R() * 2.5;
    const cols = ['#e8d5b0', '#d9b38c', '#f0e0c0', '#b0c4de', '#f4d03f'];
    hut.add(x, y - 0.2, z, rot, w, 2.4, w * 0.8, cols[Math.floor(R() * cols.length)]);
    const rc = R() < 0.5 ? '#8d6e63' : '#b71c1c';
    roof.add(x, y + 2.2, z, rot, w * 0.95, 2.2, w * 0.8, rc); feat.bldg.push([x, z, w, w * 0.8, rot, rc]);
  };

  // ---- biome dressing ----
  if (biome === 'plains') {
    place((x, y, z) => tree(x, y, z, 1.1), 22, 6, 60);
    place((x, y, z) => tree(x, y, z, 1.3), 45, 60, 200);
    place((x, y, z, h) => hutAt(x, y, z, -h + Math.PI / 2), 180, 12, 50, false);
    if (india) place((x, y, z) => haystack.add(x, y, z, 0, 1, 1, 1), 200, 18, 70, false);
  } else if (biome === 'city') {
    place((x, y, z, h) => building(x, y, z, -h, 0, true), 14, 9, 13);
    place((x, y, z, h) => building(x, y, z, -h, 0, true), 20, 24, 40);
    place((x, y, z) => tree(x, y, z, 0.6), 40, 2.0, 2.6);
  } else if (biome === 'village') {
    place((x, y, z, h) => hutAt(x, y, z, -h), 55, 7, 30);
    place((x, y, z) => tree(x, y, z, 1.2), 16, 5, 70);
    place((x, y, z) => palm(x, y, z), 60, 6, 40);
    place((x, y, z) => haystack.add(x, y, z, 0, 0.8 + R() * 0.6, 0.8 + R() * 0.6, 0.8 + R() * 0.6), 70, 8, 45);
  } else if (biome === 'desert') {
    place((x, y, z) => { if (R() < 0.5) cactus.add(x, y, z, 0, 1, 1.5 + R() * 3, 1); else tree(x, y, z, 0.6, new THREE.Color(0x7d8f3a)); }, 40, 5, 90);
    place((x, y, z) => rock.add(x, y + 0.3, z, R() * 3, 0.6 + R() * 2, 0.4 + R(), 0.6 + R() * 2, '#a1887f'), 60, 6, 120);
  } else if (biome === 'mountain') {
    place((x, y, z, h, sd) => { if (sd > 0 || R() < 0.6) (R() < 0.5 ? pineTree(x, y, z, false) : tree(x, y, z, 1.2)); }, 9, 4, 80);
    place((x, y, z) => rock.add(x, y + 0.5, z, R() * 3, 1 + R() * 3, 1 + R() * 2, 1 + R() * 3, '#7f7f7f'), 30, 3, 25);
  } else if (biome === 'snow') {
    place((x, y, z) => pineTree(x, y, z, true), 12, 5, 90);
    place((x, y, z) => rock.add(x, y + 0.5, z, R() * 3, 1 + R() * 3, 1 + R() * 2, 1 + R() * 3, '#5d6d7e'), 35, 3, 40);
  } else if (biome === 'coastal') {
    place((x, y, z, h, sd) => { if (sd > 0) palm(x, y, z); }, 9, 5, 70);
    place((x, y, z, h, sd) => { if (sd > 0) hutAt(x, y, z, -h); }, 120, 10, 40);
    // boats
    for (let s = 200; s < total; s += 400) {
      road.pointAt(s, -H - 70 - R() * 80, tmp);
      if (ground(tmp.x, tmp.z) > 0.2) continue;
      const b = box(2, 0.8, 7, lam([0x2e86c1, 0xe74c3c, 0xf4d03f][Math.floor(R() * 3)])); b.position.set(tmp.x, 0.6, tmp.z); b.rotation.y = R() * 3; scene.add(b);
    }
  }
  // utility poles / street lights
  const lightsOn = biome === 'city' || road.type === 'expressway';
  for (let s = 20; s < total; s += lightsOn ? 38 : 55) {
    const sd = lightsOn ? ((s / 38) % 2 < 1 ? 1 : -1) : road.fwdSign;
    const lat = sd * (H + (lightsOn ? 1.2 : 3.5));
    if (inTerminus(road, s, lat)) continue;
    road.pointAt(s, lat, tmp);
    const y = lightsOn ? tmp.y : ground(tmp.x, tmp.z);
    const ph = lightsOn ? 9 : 7.5;
    pole.add(tmp.x, y, tmp.z, 0, 1, ph, 1);
    if (lightsOn) {
      const rx = -Math.cos(tmp.h), rz = Math.sin(tmp.h);
      lampArm.add(tmp.x - rx * sd * 1.2, y + ph, tmp.z - rz * sd * 1.2, -tmp.h + Math.PI / 2, 2.4, 1, 1);
      lamp.add(tmp.x - rx * sd * 2.3, y + ph - 0.1, tmp.z - rz * sd * 2.3, -tmp.h);
    }
  }
  for (const b of [trunk, crown, pine, palmLeaf, rock, cactus, bldg, hut, roof, pole, lamp, lampArm, haystack]) b.build(scene, quality === 'high');

  // ---- gameplay landmarks ----
  const out = { stops: [], tolls: [], fuels: [], cameras: [], breakers: [], potholes: [], signs: [], lampsMat: lamp.mat, feat };
  const nStops = route.stops.length;
  const first = 70, last = total - 70;
  route.stops.forEach((name, k) => {
    const s = first + (last - first) * (k / (nStops - 1));
    const term = k === 0 || k === nStops - 1;
    if (term) buildTerminus(scene, road, s, name, { india, quality, night: ctx.night, lampMat: lamp.mat, seed: seed + k * 31, origin: k === 0, dest: route.to, from: route.from });
    const st = buildStop(scene, road, s, name, k === nStops - 1, k === 0);
    out.stops.push({ s, name, ...st });
  });
  // fuel station near middle
  const fs = (out.stops[Math.floor(nStops / 2)].s + out.stops[Math.floor(nStops / 2) - 1].s) / 2;
  out.fuels.push({ s: fs, ...buildFuel(scene, road, fs, india) });
  // toll plaza
  if (road.type === 'expressway' || road.type === 'highway') {
    const ts = (out.stops[1].s + out.stops[2].s) / 2;
    out.tolls.push(buildToll(scene, road, ts));
  }
  // speed cameras
  for (let s = 600; s < total - 200; s += 1300 + R() * 600) {
    if (out.stops.some((st) => Math.abs(st.s - s) < 120) || out.tolls.some((t) => Math.abs(t.s - s) < 150) || Math.abs(fs - s) < 120) continue;
    out.cameras.push({ s, ...buildCamera(scene, road, s) });
  }
  // speed breakers (village / city) and potholes
  if (biome === 'village' || biome === 'city') {
    for (let s = 250; s < total - 100; s += 280 + R() * 300) {
      if (out.stops.some((st) => Math.abs(st.s - s) < 50)) continue;
      out.breakers.push({ s }); buildBreaker(scene, road, s);
    }
  }
  if (road.def.surface === 'dirt' || road.type === 'highway' || road.type === 'snow') {
    const pm = new THREE.MeshLambertMaterial({ color: road.def.surface === 'dirt' ? 0x3e2b1a : 0x232323 });
    const geo = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    const cnt = road.def.surface === 'dirt' ? 60 : 22;
    for (let k = 0; k < cnt; k++) {
      const s = 120 + R() * (total - 200), lat = (R() - 0.5) * 2 * (H - 1.5);
      if (out.stops.some((st) => Math.abs(st.s - s) < 30)) continue;
      road.pointAt(s, lat, tmp);
      const r = 0.5 + R() * 0.7;
      const m = new THREE.Mesh(geo, pm); m.scale.set(r, 1, r * 1.3); m.position.set(tmp.x, tmp.y + 0.075, tmp.z); m.rotation.y = R() * 3; scene.add(m);
      out.potholes.push({ s, lat, r });
    }
  }
  // milestones, limit signs, curve warnings, billboards
  const destName = route.to;
  for (let s = 150; s < total; s += 500) {
    if (inTerminus(road, s, road.fwdSign * (H + 1.8))) continue;
    road.pointAt(s, road.fwdSign * (H + 1.8), tmp);
    const left = Math.max(0, Math.round((total - s) / 100) / 10);
    const ms = new THREE.Group();
    const top = india ? (road.type === 'expressway' || road.type === 'highway' ? '#f9d71c' : '#2e7d32') : '#ffffff';
    const tex = canvasTex(128, 192, (g) => {
      g.fillStyle = '#fafafa'; g.fillRect(0, 0, 128, 192); g.fillStyle = top; g.fillRect(0, 0, 128, 64);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 22px sans-serif'; g.fillText(destName.slice(0, 10).toUpperCase(), 64, 110); g.font = 'bold 30px sans-serif'; g.fillText(left.toFixed(1), 64, 150); g.font = '18px sans-serif'; g.fillText('km', 64, 176);
    });
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.9, 0.2), [lam(0xfafafa), lam(0xfafafa), lam(top), lam(0xfafafa), lam(0xffffff, { map: tex }), lam(0xffffff, { map: tex })]);
    stone.position.y = 0.45; ms.add(stone);
    ms.position.set(tmp.x, tmp.y, tmp.z); ms.rotation.y = tmp.h + Math.PI / 2 * road.fwdSign * 0; scene.add(ms);
  }
  const limitTex = canvasTex(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#d00'; g.lineWidth = 14; g.beginPath(); g.arc(64, 64, 54, 0, 7); g.stroke(); g.fillStyle = '#000'; g.font = 'bold 48px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(road.def.limit), 64, 68); });
  for (let s = 40; s < total; s += 900) if (!inTerminus(road, s, road.fwdSign * H)) addSign(scene, road, s, limitTex, 1.0);
  const curveTex = canvasTex(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 4); g.lineTo(124, 120); g.lineTo(4, 120); g.closePath(); g.fill(); g.strokeStyle = '#d00'; g.lineWidth = 10; g.stroke(); g.strokeStyle = '#000'; g.lineWidth = 9; g.beginPath(); g.moveTo(50, 105); g.lineTo(50, 70); g.quadraticCurveTo(50, 45, 75, 45); g.stroke(); });
  const hornTex = signTex(['BLOW', 'HORN'], '#fff', '#c00', 128, 128);
  let lastCurve = -999;
  for (let i = 10; i < road.N - 10; i++) {
    if (Math.abs(road.k[i]) > 1 / 70 && i * DS - lastCurve > 160) {
      const s = Math.max(10, i * DS - 70); lastCurve = i * DS;
      addSign(scene, road, s, india && (road.type === 'ghat' || road.type === 'snow') && R() < 0.6 ? hornTex : curveTex, 0.9);
    }
  }
  const ads = india
    ? [['CHAI ☕ ₹10', 'DHABA 2 KM'], ['SHIV DHABA', 'PURE VEG'], ['DRIVE SLOW', 'LIVE LONG'], ['SHARAWANABHAWA BUS', 'BOOK NOW'], ['MASALA DOSA', 'NEXT EXIT'], ['SPEED THRILLS', 'BUT KILLS']]
    : [['DINER', 'NEXT EXIT'], ['MOTEL', '2 KM'], ['DRIVE SAFE'], ['SHARAWANABHAWA BUS', 'BOOK NOW']];
  const adCols = ['#c62828', '#1565c0', '#2e7d32', '#ef6c00', '#6a1b9a'];
  for (let s = 350; s < total - 100; s += 700 + R() * 500) {
    const sd = R() < 0.5 ? 1 : -1; if (biome === 'coastal' && sd < 0) continue;
    if (inTerminus(road, s, sd * (H + 10), 20)) continue;
    road.pointAt(s, sd * (H + 10), tmp);
    if (!free(tmp.x, tmp.z, 7)) continue;
    const y = ground(tmp.x, tmp.z);
    const a = ads[Math.floor(R() * ads.length)];
    const bb = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshLambertMaterial({ map: signTex(a, adCols[Math.floor(R() * adCols.length)], '#fff', 256, 128), side: THREE.DoubleSide }));
    face.position.y = 6; bb.add(face);
    for (const x of [-2.5, 2.5]) { const p = box(0.2, 6, 0.2, lam(0x555555)); p.position.set(x, 3, 0); bb.add(p); }
    bb.position.set(tmp.x, y, tmp.z); bb.rotation.y = tmp.h + Math.PI + (sd > 0 ? 0.5 : -0.5); scene.add(bb);
  }
  return out;
}

function addSign(scene, road, s, tex, size) {
  const t = {}; road.pointAt(s, road.fwdSign * (road.H + 1.4), t);
  const g = new THREE.Group();
  const p = box(0.08, 2.4, 0.08, lam(0x888888)); p.position.y = 1.2; g.add(p);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })); f.position.y = 2.4 + size / 2 - 0.2; g.add(f);
  g.position.set(t.x, t.y, t.z); g.rotation.y = t.h + Math.PI; scene.add(g);
}

function buildStop(scene, road, s, name, terminus, origin) {
  const t = {}; const lat = road.fwdSign * (road.H + 4.2);
  road.pointAt(s, lat, t);
  const g = new THREE.Group();
  if (terminus || origin) {
    // the terminal building provides the shelter; just hang the platform sign and lift onto the platform
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.5), new THREE.MeshBasicMaterial({ map: signTex(['PLATFORM 1'], '#0d47a1', '#fff', 256, 64), side: THREE.DoubleSide }));
    pf.position.set(0, 3.7, 0.6); g.add(pf);
    g.position.set(t.x, t.y + 0.25, t.z);
    g.rotation.y = t.h + (road.fwdSign < 0 ? -Math.PI / 2 : Math.PI / 2);
    scene.add(g);
    return { group: g, pos: new THREE.Vector3(t.x, t.y, t.z), bayLat: road.fwdSign * (road.H + 0.9) };
  }
  const roofM = lam(terminus || origin ? 0x1565c0 : 0x2e7d32), postM = lam(0x777777);
  const roofW = terminus || origin ? 10 : 5;
  const rf = box(roofW, 0.15, 2.4, roofM); rf.position.y = 2.8; g.add(rf);
  for (const x of [-roofW / 2 + 0.2, roofW / 2 - 0.2]) for (const z of [-0.9, 0.9]) { const p = box(0.1, 2.8, 0.1, postM); p.position.set(x, 1.4, z); g.add(p); }
  const back = box(roofW, 1.8, 0.06, lam(0xb0bec5, { transparent: true, opacity: 0.6 })); back.position.set(0, 1.5, -1.0 * road.fwdSign * 0 - 1.1); g.add(back);
  const bench = box(roofW * 0.7, 0.1, 0.5, lam(0x8d6e63)); bench.position.set(0, 0.5, -0.6); g.add(bench);
  const board = new THREE.Mesh(new THREE.BoxGeometry(roofW, 0.6, 0.08), [lam(0x333333), lam(0x333333), lam(0x333333), lam(0x333333), lam(0xffffff, { map: signTex([name.toUpperCase()], terminus || origin ? '#0d47a1' : '#1b5e20', '#fff', 512, 64) }), lam(0xffffff, { map: signTex([name.toUpperCase()], '#1b5e20', '#fff', 512, 64) })]);
  board.position.set(0, 3.25, 1.0); g.add(board);
  const pad = box(roofW + 6, 0.22, 4.5, lam(0x9e9e9e)); pad.position.set(0, 0.0, 0); g.add(pad);
  g.position.set(t.x, t.y, t.z);
  // face the road: local +z toward the road centre
  g.rotation.y = t.h + (road.fwdSign < 0 ? -Math.PI / 2 : Math.PI / 2);
  scene.add(g);
  // bay marking on road
  const bt = {}; road.pointAt(s, road.fwdSign * (road.H + 0.9), bt);
  const bay = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd600, transparent: true, opacity: 0.45, depthWrite: false }));
  bay.position.set(bt.x, bt.y + 0.09, bt.z); bay.rotation.y = bt.h; scene.add(bay);
  return { group: g, pos: new THREE.Vector3(t.x, t.y, t.z), bayLat: road.fwdSign * (road.H + 0.9) };
}

function buildFuel(scene, road, s, india) {
  const t = {}; road.pointAt(s, road.fwdSign * (road.H + 11), t);
  const g = new THREE.Group();
  const can = box(14, 0.4, 9, lam(0xffffff)); can.position.y = 5.5; g.add(can);
  const stripe = box(14.1, 0.3, 9.1, lam(0xe53935)); stripe.position.y = 5.3; g.add(stripe);
  for (const x of [-5, 5]) { const p = box(0.4, 5.3, 0.4, lam(0xdddddd)); p.position.set(x, 2.65, 0); g.add(p); }
  for (const x of [-2.5, 2.5]) { const pu = box(0.8, 1.6, 0.6, lam(0x1565c0)); pu.position.set(x, 0.8, 0); g.add(pu); }
  const pad = box(30, 0.2, 16, lam(0x8a8a8a)); g.add(pad);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshLambertMaterial({ map: signTex(['FUEL', india ? 'DIESEL ₹90' : 'DIESEL'], '#c62828', '#fff'), side: THREE.DoubleSide }));
  sign.position.set(9, 6.5, 3); g.add(sign);
  const sp = box(0.3, 6, 0.3, lam(0x999999)); sp.position.set(9, 3, 3); g.add(sp);
  g.position.set(t.x, t.y, t.z); g.rotation.y = t.h; scene.add(g);
  const sign2 = signTex(['⛽ FUEL', '300 m'], '#1565c0', '#fff', 128, 128);
  addSign(scene, road, s - 300, sign2, 1.4);
  return { s, pos: new THREE.Vector3(t.x, t.y, t.z) };
}

function buildToll(scene, road, s) {
  const t = {}; road.pointAt(s, 0, t);
  const g = new THREE.Group(), W = road.H * 2 + 6;
  const can = box(W, 0.8, 10, lam(0xf5f5f5)); can.position.y = 7; g.add(can);
  const band = new THREE.Mesh(new THREE.BoxGeometry(W, 0.9, 0.1), new THREE.MeshLambertMaterial({ map: signTex(['TOLL PLAZA  ·  ' + (road.def.limit > 90 ? 'EXPRESSWAY' : 'NATIONAL HIGHWAY')], '#0d47a1', '#fff', 1024, 64) }));
  band.position.set(0, 7, 5.06); g.add(band);
  const lanes = [];
  for (let k = 0; k < road.lanes; k++) for (const d of [1, -1]) lanes.push(road.laneLat(d, k));
  const booths = new Set();
  for (const c of lanes) { booths.add(c - 1.75 * Math.sign(c || 1)); booths.add(c + 1.75 * Math.sign(c || 1)); }
  for (const b of booths) {
    const bx = -b; // local x = -lat (right vector at heading 0 is -x)
    const bo = box(1.2, 2.6, 3, lam(0xffca28)); bo.position.set(bx, 1.3, 0); g.add(bo);
    const p = box(0.4, 7, 0.4, lam(0xcccccc)); p.position.set(bx, 3.5, 0); g.add(p);
  }
  const arms = [];
  for (let k = 0; k < road.lanes; k++) {
    const c = road.laneLat(1, k), sg = Math.sign(c);
    const piv = new THREE.Group(); piv.position.set(-(c + 1.6 * sg), 1.1, 2);
    const arm = box(2.9, 0.14, 0.14, lam(0xd32f2f)); arm.position.x = 1.45 * sg; piv.add(arm);
    for (let q = 0; q < 3; q++) { const st = box(0.3, 0.15, 0.15, lam(0xffffff)); st.position.x = (0.6 + q * 0.8) * sg; piv.add(st); }
    g.add(piv); arms.push({ piv, sgn: sg });
  }
  g.position.set(t.x, t.y, t.z); g.rotation.y = t.h; scene.add(g);
  addSign(scene, road, s - 500, signTex(['TOLL', '500 m'], '#0d47a1', '#fff', 128, 128), 1.4);
  return { s, arms, open: 0, paid: false };
}

function buildCamera(scene, road, s) {
  const t = {}; road.pointAt(s, road.fwdSign * (road.H + 1.5), t);
  const g = new THREE.Group();
  const p = box(0.15, 5, 0.15, lam(0x777777)); p.position.y = 2.5; g.add(p);
  const c = box(0.5, 0.4, 0.8, lam(0x222222)); c.position.set(0, 5, 0); g.add(c);
  const l = box(0.2, 0.2, 0.05, new THREE.MeshBasicMaterial({ color: 0xff2222 })); l.position.set(0, 5, 0.42); g.add(l);
  g.position.set(t.x, t.y, t.z); g.rotation.y = t.h + Math.PI; scene.add(g);
  addSign(scene, road, s - 150, signTex(['SPEED', 'CHECK'], '#fff', '#c00', 128, 128), 1.1);
  return { fined: false };
}

function buildBreaker(scene, road, s) {
  const t = {}; road.pointAt(s, 0, t);
  const tex = canvasTex(256, 32, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#111' : '#f9d71c'; g.fillRect(i * 16, 0, 16, 32); } });
  const m = new THREE.Mesh(new THREE.BoxGeometry(road.H * 2, 0.13, 0.9), lam(0xffffff, { map: tex }));
  m.position.y = 0.065;
  const g = new THREE.Group(); g.add(m);
  g.position.set(t.x, t.y + 0.03, t.z); g.rotation.y = t.h; scene.add(g);
}
