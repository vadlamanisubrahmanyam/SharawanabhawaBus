// People: proportioned, articulated low-poly humans with regional clothing and luggage.
//  - buildHuman(spec): a rig (hips / torso / head / arms / thighs / shins) that can walk, stand idle, sit, climb
//  - bakeHuman(spec, pose): the same figure merged into ONE vertex-coloured mesh (crowds, seated passengers)
// Specs are plain data so a crowd figure and its walking twin look identical.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SKIN = [0x5c3a1e, 0x7a4a26, 0x8d5524, 0xa86b3c, 0xc68642, 0xd9a066, 0xe0ac69, 0xf1c27d, 0xf6d5b5];
const HAIR = [0x0d0b0a, 0x1a1410, 0x2b1d14, 0x3b2a1a, 0x5a3a22, 0x8a8a8a, 0xd8d0c0, 0x6b4423, 0xb88a50];
const TOP_IN = [0xd32f2f, 0xf9a825, 0x7b1fa2, 0x00897b, 0x1565c0, 0xef6c00, 0xc2185b, 0xffffff, 0xf5f0e1, 0x2e7d32, 0xff7043, 0x5d4037, 0x90caf9];
const TOP_W = [0x263238, 0x37474f, 0x1e3a5f, 0x5d4037, 0x8d6e63, 0xb0bec5, 0xffffff, 0x2e7d32, 0x7b1f1f, 0xc9b79c, 0x455a64, 0x283593];
const BOTTOM = [0x1f2a44, 0x263238, 0x3e2723, 0x212121, 0x4e5b6e, 0xc9b79c, 0x5d4037, 0x37474f];
const SAREE = [0xc2185b, 0xd84315, 0x6a1b9a, 0x00695c, 0xf9a825, 0x1565c0, 0xad1457, 0x2e7d32];

const matCache = new Map();
const mat = (c) => { let m = matCache.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0 }); matCache.set(c, m); } return m; };
const dsCache = new Map();
const matDS = (c) => { let m = dsCache.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }); dsCache.set(c, m); } return m; };
// South-Asian clothing (saree / kurta) vs. western; set per trip by the game
let REGION_SA = true;
export function setPeopleRegion(southAsia) { REGION_SA = !!southAsia; }
export const personSpec = (R, opt) => humanSpec(R, REGION_SA, opt);
export const BAKED_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });

export function humanSpec(R, india = true, opt = {}) {
  const female = R() < 0.48, child = !opt.adult && R() < 0.08, old = !child && R() < 0.15;
  const h = (child ? 0.68 + R() * 0.12 : female ? 0.93 + R() * 0.07 : 0.98 + R() * 0.08);
  let style = 'shirt';
  if (india && female && !child) style = R() < 0.55 ? 'saree' : R() < 0.6 ? 'kurta' : 'shirt';
  else if (india && !female && R() < 0.22) style = 'kurta';
  else if (!india && R() < 0.35) style = female && R() < 0.5 ? 'dress' : 'jacket';
  const pick = (a) => a[Math.floor(R() * a.length)];
  const lug = opt.luggage === false ? 'none' : (() => { const r = R(); return r < 0.28 ? 'backpack' : r < 0.45 ? 'suitcase' : r < 0.62 ? 'bag' : 'none'; })();
  return {
    h, female, child, old, style, lug,
    skin: india ? pick(SKIN.slice(0, 7)) : pick(SKIN),
    hair: old ? pick([0x8a8a8a, 0xd8d0c0, 0xbdbdbd]) : pick(HAIR.slice(0, india ? 5 : 9)),
    top: style === 'saree' ? pick(SAREE) : pick(india ? TOP_IN : TOP_W),
    bottom: style === 'kurta' && female ? pick([0xffffff, 0xf5f0e1, 0x212121]) : pick(BOTTOM),
    accent: pick([0xffd54f, 0xffffff, 0x212121, 0xc62828, 0x1565c0]),
    shoe: pick([0x111111, 0x3e2723, 0x5d4037, 0xeeeeee]),
    lugC: pick([0x263238, 0x1565c0, 0xb71c1c, 0x37474f, 0x6d4c41, 0x2e7d32, 0x4a148c]),
    longHair: female && R() < 0.8,
  };
}

const cap = (r, len, seg = 6) => new THREE.CapsuleGeometry(r, len, 2, seg);

// returns a Group; rig in userData.rig. Origin at the feet, facing +z.
export function buildHuman(spec) {
  const S = spec, root = new THREE.Group();
  const body = new THREE.Group(); body.scale.setScalar(S.h); root.add(body);
  const M = (g, c) => new THREE.Mesh(g, mat(c));
  const hips = new THREE.Group(); hips.position.y = 0.93; body.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  // torso (shoulders wider than waist), pelvis
  const chest = M(cap(0.155, 0.3, 8), S.top); chest.scale.set(1.18, 1, 0.7); chest.position.y = 0.3; torso.add(chest);
  const pelvis = M(cap(0.14, 0.06, 8), S.style === 'saree' || S.style === 'dress' ? S.top : S.bottom); pelvis.scale.set(1.15, 1, 0.75); pelvis.position.y = 0.04; torso.add(pelvis);
  if (S.style === 'kurta') { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.5, 10, 1, true), matDS(S.top)); k.position.y = -0.12; torso.add(k); }
  if (S.style === 'jacket') { const j = M(cap(0.165, 0.28, 8), S.accent === 0xffffff ? 0x263238 : S.top); j.scale.set(1.2, 1.02, 0.74); j.position.y = 0.31; torso.add(j); }
  // neck + head + hair
  const neck = M(new THREE.CylinderGeometry(0.045, 0.05, 0.09, 8), S.skin); neck.position.y = 0.53; torso.add(neck);
  const head = new THREE.Group(); head.position.y = 0.66; torso.add(head);
  const skull = M(new THREE.SphereGeometry(0.105, 14, 10), S.skin); skull.scale.set(0.92, 1.12, 1); head.add(skull);
  const nose = M(new THREE.ConeGeometry(0.018, 0.04, 5), S.skin); nose.rotation.x = Math.PI / 2; nose.position.set(0, -0.005, 0.105); head.add(nose);
  for (const x of [-0.035, 0.035]) { const e = M(new THREE.SphereGeometry(0.012, 6, 4), 0x111111); e.position.set(x, 0.025, 0.093); head.add(e); }
  const hairM = M(new THREE.SphereGeometry(0.112, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), S.hair); hairM.scale.set(0.95, 1.12, 1.04); hairM.position.y = 0.012; hairM.rotation.x = -0.25; head.add(hairM);
  if (S.longHair) { const lh = M(cap(0.075, 0.16, 6), S.hair); lh.position.set(0, -0.08, -0.06); lh.scale.set(1.25, 1, 0.6); head.add(lh); }
  if (S.style === 'saree') { // drape: skirt cone to the ankles + pallu over the left shoulder
    const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.27, 0.86, 12, 1, true), matDS(S.top)); sk.position.y = -0.43; hips.add(sk);
    const pallu = M(new THREE.BoxGeometry(0.16, 0.6, 0.27), S.top); pallu.position.set(0.1, 0.27, -0.02); pallu.rotation.z = -0.35; torso.add(pallu);
    const border = M(new THREE.CylinderGeometry(0.272, 0.272, 0.05, 12, 1, true), S.accent); border.position.y = -0.84; hips.add(border);
  }
  if (S.style === 'dress') { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.55, 12, 1, true), matDS(S.top)); d.position.y = -0.26; hips.add(d); }
  // arms (pivot at the shoulder), with hands
  const arms = [];
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * 0.2, 0.43, 0); torso.add(sh);
    const up = M(cap(0.048, 0.24, 6), S.style === 'saree' ? S.skin : S.top); up.position.y = -0.15; sh.add(up);
    const elbow = new THREE.Group(); elbow.position.y = -0.3; sh.add(elbow);
    const fo = M(cap(0.042, 0.22, 6), S.style === 'jacket' || (S.style === 'kurta' && !S.female) ? S.top : S.skin); fo.position.y = -0.13; elbow.add(fo);
    const hand = M(new THREE.SphereGeometry(0.045, 8, 6), S.skin); hand.scale.set(0.8, 1.2, 0.6); hand.position.y = -0.27; elbow.add(hand);
    sh.rotation.z = s * 0.08;
    arms.push({ sh, elbow, hand });
  }
  // legs (pivot at the hip), knees, shoes
  const legs = [];
  for (const s of [-1, 1]) {
    const hp = new THREE.Group(); hp.position.set(s * 0.09, 0, 0); hips.add(hp);
    const th = M(cap(0.068, 0.32, 6), S.style === 'dress' ? S.skin : S.bottom); th.position.y = -0.22; hp.add(th);
    const knee = new THREE.Group(); knee.position.y = -0.45; hp.add(knee);
    const sn = M(cap(0.055, 0.32, 6), S.style === 'dress' || S.style === 'saree' ? S.skin : S.bottom); sn.position.y = -0.2; knee.add(sn);
    const shoe = M(new THREE.BoxGeometry(0.09, 0.07, 0.22), S.shoe); shoe.position.set(0, -0.44, 0.04); knee.add(shoe);
    legs.push({ hp, knee });
  }
  // luggage
  let lug = null;
  if (S.lug === 'backpack') { lug = M(new THREE.BoxGeometry(0.3, 0.4, 0.17), S.lugC); lug.position.set(0, 0.3, -0.19); torso.add(lug); }
  else if (S.lug === 'bag') { lug = M(new THREE.BoxGeometry(0.08, 0.26, 0.34), S.lugC); lug.position.set(-0.07, -0.33, 0); arms[0].elbow.add(lug); }
  else if (S.lug === 'suitcase') {
    lug = new THREE.Group();
    const c = M(new THREE.BoxGeometry(0.4, 0.56, 0.24), S.lugC); c.position.y = 0.32; lug.add(c);
    const handle = M(new THREE.BoxGeometry(0.03, 0.5, 0.03), 0x333333); handle.position.set(0, 0.82, 0); lug.add(handle);
    for (const x of [-0.14, 0.14]) { const w = M(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 8), 0x111111); w.rotation.z = Math.PI / 2; w.position.set(x, 0.03, -0.08); lug.add(w); }
    lug.position.set(0.32, 0, -0.25); body.add(lug);
  }
  if (S.old && !S.lug.startsWith('s')) { const stick = M(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 5), 0x5d4037); stick.position.set(0, -0.62, 0.08); arms[1].elbow.add(stick); }
  root.userData.rig = { body, hips, torso, head, arms, legs, lug, spec: S, phase: Math.random() * 6, idleT: Math.random() * 10 };
  root.userData.human = true;
  idlePose(root, 0);
  return root;
}

// ---- poses ----
export function walkPose(m, dist) {
  const r = m.userData.rig; if (!r) return;
  r.phase += dist / (0.62 * r.spec.h) * Math.PI;
  const p = r.phase, sw = 0.42, k = Math.sin(p);
  r.legs[0].hp.rotation.x = k * sw; r.legs[1].hp.rotation.x = -k * sw;
  r.legs[0].knee.rotation.x = Math.max(0, -Math.cos(p)) * 0.75 + 0.05; r.legs[1].knee.rotation.x = Math.max(0, Math.cos(p)) * 0.75 + 0.05;
  r.arms[0].sh.rotation.x = -k * 0.35; r.arms[1].sh.rotation.x = k * 0.35;
  r.arms[0].elbow.rotation.x = -0.25; r.arms[1].elbow.rotation.x = -0.25;
  r.hips.position.y = 0.93 - Math.abs(Math.cos(p)) * 0.025;
  r.torso.rotation.y = k * 0.06; r.torso.rotation.x = 0.04;
  if (r.spec.lug === 'suitcase' && r.lug) { r.lug.rotation.x = -0.35; r.arms[1].sh.rotation.x = 0.2; r.arms[1].elbow.rotation.x = 0; }
}
export function idlePose(m, dt) {
  const r = m.userData.rig; if (!r) return;
  r.idleT += dt;
  const b = Math.sin(r.idleT * 1.3) * 0.02;
  for (const l of r.legs) { l.hp.rotation.x = 0; l.knee.rotation.x = 0.02; }
  r.legs[0].hp.rotation.z = 0.03; r.legs[1].hp.rotation.z = -0.03;
  r.arms[0].sh.rotation.x = 0.05 + b; r.arms[1].sh.rotation.x = 0.05 - b;
  r.arms[0].elbow.rotation.x = -0.12; r.arms[1].elbow.rotation.x = r.spec.lug === 'suitcase' ? 0 : -0.12;
  r.hips.position.y = 0.93; r.torso.rotation.set(0.01, Math.sin(r.idleT * 0.4) * 0.05, 0);
  r.head.rotation.y = Math.sin(r.idleT * 0.31) * 0.35;
  if (r.lug && r.spec.lug === 'suitcase') r.lug.rotation.x = 0;
}
export function sitPose(m) {
  const r = m.userData.rig; if (!r) return;
  r.hips.position.y = 0.52 / r.spec.h * 1.0 + 0.02;
  for (const l of r.legs) { l.hp.rotation.x = -Math.PI / 2 + 0.08; l.knee.rotation.x = Math.PI / 2 - 0.05; }
  r.arms[0].sh.rotation.x = -0.45; r.arms[1].sh.rotation.x = -0.45; r.arms[0].elbow.rotation.x = -0.9; r.arms[1].elbow.rotation.x = -0.9;
  r.torso.rotation.set(-0.12, 0, 0);
  if (r.lug && r.spec.lug === 'suitcase') r.lug.visible = false;
  if (r.lug && r.spec.lug === 'backpack') r.lug.position.set(0, -0.15, 0.32);
}
// phone in hand (idle crowd variety)
export function phonePose(m) {
  const r = m.userData.rig; if (!r) return;
  r.arms[1].sh.rotation.x = -0.35; r.arms[1].elbow.rotation.x = -1.5; r.head.rotation.x = 0.35;
}

// ---- bake: one vertex-coloured geometry for a posed figure ----
const _m4 = new THREE.Matrix4();
export function bakeHuman(spec, pose = 'stand', R = Math.random) {
  const h = buildHuman(spec);
  if (pose === 'sit') sitPose(h); else if (pose === 'phone') phonePose(h); else if (pose === 'walk') walkPose(h, 0.25 + R());
  h.updateMatrixWorld(true);
  const parts = [];
  h.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    let g = o.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    _m4.copy(o.matrixWorld); g.applyMatrix4(_m4);
    const c = new THREE.Color(o.material.color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  });
  const geo = mergeGeometries(parts, false);
  h.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  geo.computeBoundingSphere();
  return geo;
}
export function bakedPerson(R, india, pose = 'stand', opt = {}) {
  const m = new THREE.Mesh(bakeHuman(humanSpec(R, india == null ? REGION_SA : india, opt), pose, R), BAKED_MAT);
  m.castShadow = true;
  m.userData.baked = true;
  return m;
}
