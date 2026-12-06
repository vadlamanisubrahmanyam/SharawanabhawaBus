// Procedural route: centreline, lanes, terrain heightfield, road meshes and road-space projection.
import * as THREE from 'three';
import { rng, clamp, smooth, fbm, canvasTex } from './util.js';

export const DS = 4; // metres between centreline samples
const LANE_W = 3.5;

const PROFILE = {
  expressway: { seg: [300, 650], turn: [8, 30], rad: [700, 1400], straight: 0.45, maxDev: 50 },
  highway:    { seg: [120, 300], turn: [15, 55], rad: [180, 420], straight: 0.35, maxDev: 60 },
  city:       { city: true },
  village:    { seg: [40, 120], turn: [20, 70], rad: [45, 110], straight: 0.2, maxDev: 70 },
  desert:     { seg: [350, 800], turn: [6, 22], rad: [900, 1600], straight: 0.55, maxDev: 40 },
  ghat:       { seg: [20, 60], turn: [50, 120], rad: [26, 48], straight: 0.1, maxDev: 55, hairpin: 0.35 },
  coastal:    { seg: [80, 200], turn: [20, 60], rad: [140, 280], straight: 0.3, maxDev: 45 },
  snow:       { seg: [30, 80], turn: [40, 100], rad: [35, 70], straight: 0.15, maxDev: 55, hairpin: 0.25 },
};

function elevation(type, s) {
  switch (type) {
    case 'expressway': return 8 * Math.sin(s / 700) + 4 * Math.sin(s / 260 + 1);
    case 'highway': return 6 * Math.sin(s / 500) + 3 * Math.sin(s / 180 + 2);
    case 'city': return 2 * Math.sin(s / 400);
    case 'village': return 3 * Math.sin(s / 300) + 1.2 * Math.sin(s / 90);
    case 'desert': return 5 * Math.sin(s / 800) + 2 * Math.sin(s / 230);
    case 'ghat': return s * 0.055 + 4 * Math.sin(s / 200);
    case 'coastal': return 7 + 3 * Math.sin(s / 350);
    case 'snow': return s * 0.05 + 5 * Math.sin(s / 250);
  }
  return 0;
}

export class Road {
  constructor(type, typeDef, seed, side) {
    this.type = type; this.def = typeDef; this.side = side; // side: 'left' | 'right' traffic
    this.fwdSign = side === 'left' ? -1 : 1; // lateral sign of forward-direction lanes
    this.lanes = typeDef.lanes;
    this.median = typeDef.median;
    this.H = this.lanes * LANE_W + this.median / 2 + typeDef.shoulder; // half width
    this.len = typeDef.len;
    const R = rng(seed);
    this.R = R;
    this.build(R);
  }

  laneLat(dir, k) { // dir +1 forward, -1 oncoming; k 0=inner lane
    const sgn = dir > 0 ? this.fwdSign : -this.fwdSign;
    return sgn * (this.median / 2 + LANE_W * (k + 0.5));
  }
  curbLat() { return this.fwdSign * (this.H + 1.6); }

  build(R) {
    const N = Math.ceil(this.len / DS) + 1;
    this.N = N;
    const P = PROFILE[this.type];
    const curv = new Float32Array(N);
    // ---- curvature plan ----
    let i = 0, heading = 0, flip = R() < 0.5 ? 1 : -1;
    const startStraight = Math.round(90 / DS);
    i = startStraight;
    const deg = Math.PI / 180;
    while (i < N) {
      if (P.city) {
        const st = Math.round((110 + R() * 120) / DS);
        i += st;
        // 90 degree turn, R = 24
        let sgn = heading > 0.1 ? -1 : heading < -0.1 ? 1 : (R() < 0.5 ? 1 : -1);
        const rad = 24, n = Math.round((Math.PI / 2 * rad) / DS);
        for (let k = 0; k < n && i < N; k++, i++) curv[i] = sgn / rad;
        heading += sgn * Math.PI / 2;
        continue;
      }
      if (R() < P.straight) { i += Math.round((P.seg[0] + R() * (P.seg[1] - P.seg[0])) / DS); continue; }
      let turn = (P.turn[0] + R() * (P.turn[1] - P.turn[0])) * deg;
      let rad = P.rad[0] + R() * (P.rad[1] - P.rad[0]);
      let sgn;
      const max = P.maxDev * deg;
      if (P.hairpin && Math.abs(heading) > 40 * deg && R() < P.hairpin) { turn = Math.PI; rad = 20; sgn = heading > 0 ? -1 : 1; }
      else if (heading > max) sgn = -1;
      else if (heading < -max) sgn = 1;
      else { flip = -flip; sgn = R() < 0.75 ? flip : -flip; }
      if (Math.abs(heading + sgn * turn) > (P.maxDev + 50) * deg && turn < Math.PI) turn *= 0.4;
      const n = Math.max(2, Math.round(turn * rad / DS));
      for (let k = 0; k < n && i < N; k++, i++) curv[i] = sgn / rad;
      heading += sgn * turn;
      i += Math.round((P.seg[0] * 0.5 + R() * P.seg[0]) / DS);
    }
    // smooth curvature (transition spirals)
    const sm = new Float32Array(N), W = this.type === 'city' ? 2 : 4;
    for (let j = 0; j < N; j++) { let a = 0, c = 0; for (let k = -W; k <= W; k++) { const q = j + k; if (q >= 0 && q < N) { a += curv[q]; c++; } } sm[j] = a / c; }
    // ---- integrate ----
    this.x = new Float32Array(N); this.z = new Float32Array(N); this.y = new Float32Array(N);
    this.h = new Float32Array(N); this.k = sm;
    let x = 0, z = 0, th = 0;
    for (let j = 0; j < N; j++) {
      this.x[j] = x; this.z[j] = z; this.h[j] = th;
      th -= sm[j] * DS; // positive curvature = right turn
      x += Math.sin(th) * DS; z += Math.cos(th) * DS;
    }
    // elevation with smoothing
    const raw = new Float32Array(N);
    for (let j = 0; j < N; j++) raw[j] = elevation(this.type, j * DS);
    for (let j = 0; j < N; j++) { let a = 0, c = 0; for (let k = -6; k <= 6; k++) { const q = j + k; if (q >= 0 && q < N) { a += raw[q]; c++; } } this.y[j] = a / c; }
    // spatial hash
    this.cell = 24;
    this.hash = new Map();
    for (let j = 0; j < N; j++) {
      const key = this.key(Math.floor(this.x[j] / this.cell), Math.floor(this.z[j] / this.cell));
      let arr = this.hash.get(key); if (!arr) this.hash.set(key, arr = []); arr.push(j);
    }
    let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9, minY = 1e9, maxY = -1e9;
    for (let j = 0; j < N; j++) {
      minX = Math.min(minX, this.x[j]); maxX = Math.max(maxX, this.x[j]);
      minZ = Math.min(minZ, this.z[j]); maxZ = Math.max(maxZ, this.z[j]);
      minY = Math.min(minY, this.y[j]); maxY = Math.max(maxY, this.y[j]);
    }
    this.bounds = { minX, maxX, minZ, maxZ, minY, maxY };
  }

  key(cx, cz) { return cx * 73856093 ^ cz * 19349663; }

  // nearest centreline point (global, via hash). returns {i, d2}
  nearest(px, pz) {
    const cx = Math.floor(px / this.cell), cz = Math.floor(pz / this.cell);
    let best = -1, bd = 1e18;
    for (let r = 0; r < 8; r++) {
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
        const arr = this.hash.get(this.key(cx + a, cz + b)); if (!arr) continue;
        for (const j of arr) { const dx = this.x[j] - px, dz = this.z[j] - pz, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j; } }
      }
      if (best >= 0 && Math.sqrt(bd) < (r - 0.5) * this.cell) break;
    }
    if (best < 0) { for (let j = 0; j < this.N; j += 10) { const dx = this.x[j] - px, dz = this.z[j] - pz, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j; } } }
    return { i: best, d2: bd };
  }

  // project world point into road coords; hint = previous index (or -1)
  project(px, pz, hint = -1, out = {}) {
    let i;
    if (hint < 0) i = this.nearest(px, pz).i;
    else {
      let bd = 1e18; i = hint;
      const a = Math.max(0, hint - 25), b = Math.min(this.N - 1, hint + 25);
      for (let j = a; j <= b; j++) { const dx = this.x[j] - px, dz = this.z[j] - pz, d = dx * dx + dz * dz; if (d < bd) { bd = d; i = j; } }
    }
    const fx = Math.sin(this.h[i]), fz = Math.cos(this.h[i]);
    const dx = px - this.x[i], dz = pz - this.z[i];
    let along = dx * fx + dz * fz;
    if (along < 0 && i > 0) { i--; }
    const fx2 = Math.sin(this.h[i]), fz2 = Math.cos(this.h[i]);
    const dx2 = px - this.x[i], dz2 = pz - this.z[i];
    along = clamp(dx2 * fx2 + dz2 * fz2, 0, DS);
    const rx = -fz2, rz = fx2; // right vector = (-cos, sin)
    out.i = i; out.t = along / DS; out.s = i * DS + along;
    out.lat = dx2 * rx + dz2 * rz;
    const j = Math.min(this.N - 1, i + 1);
    out.y = this.y[i] + (this.y[j] - this.y[i]) * out.t;
    out.h = this.h[i];
    return out;
  }

  // point on road at arc length s, lateral offset lat
  pointAt(s, lat, out = {}) {
    s = clamp(s, 0, (this.N - 1) * DS - 0.001);
    const i = Math.floor(s / DS), t = s / DS - i, j = Math.min(this.N - 1, i + 1);
    const x = this.x[i] + (this.x[j] - this.x[i]) * t, z = this.z[i] + (this.z[j] - this.z[i]) * t;
    let h1 = this.h[i], h2 = this.h[j];
    const hh = h1 + (h2 - h1) * t;
    out.x = x - Math.cos(hh) * lat; out.z = z + Math.sin(hh) * lat;
    out.y = this.y[i] + (this.y[j] - this.y[i]) * t;
    out.h = hh;
    return out;
  }

  // ---------- terrain ----------
  biomeHeight(base, d, lat, x, z) {
    const H = this.H;
    const t = smooth(H + 3, H + 45, d);
    const n = fbm(x / 160, z / 160, 4);
    switch (this.def.biome) {
      case 'plains': return base - 0.6 + t * (n * 16 - 4);
      case 'city': return base - 0.6 + t * (n * 5);
      case 'village': return base - 0.6 + t * (n * 7 - 1.5);
      case 'desert': { const dune = (Math.sin(x / 41 + n * 4) * 0.5 + 0.5) * (Math.cos(z / 57 + n * 3) * 0.5 + 0.5); return base - 0.6 + t * (dune * 14 + n * 10 - 3); }
      case 'mountain': case 'snow': {
        if (lat > 0) return base - 0.6 + t * ((d - H) * 0.8 + n * 34);
        return base - 0.6 - t * Math.min((d - H) * 0.65, 140) + t * n * 12;
      }
      case 'coastal': {
        if (lat > 0) return base - 0.6 + t * (n * 18);
        return base - 0.6 - t * Math.min((d - H) * 0.5, 16);
      }
    }
    return base;
  }

  buildTerrain(quality) {
    const b = this.bounds, M = 380;
    const x0 = b.minX - M, z0 = b.minZ - M, x1 = b.maxX + M, z1 = b.maxZ + M;
    const maxCells = quality === 'low' ? 170 : quality === 'high' ? 300 : 230;
    const cs = Math.max(5, Math.max(x1 - x0, z1 - z0) / maxCells);
    const nx = Math.ceil((x1 - x0) / cs) + 1, nz = Math.ceil((z1 - z0) / cs) + 1;
    this.tg = { x0, z0, cs, nx, nz, h: new Float32Array(nx * nz) };
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3);
    const C = biomeColors(this.def.biome);
    const tmp = {};
    for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) {
      const x = x0 + ix * cs, z = z0 + iz * cs;
      const nr = this.nearest(x, z);
      this.project(x, z, nr.i, tmp);
      const d = Math.abs(tmp.lat) > Math.sqrt(nr.d2) ? Math.abs(tmp.lat) : Math.sqrt(nr.d2);
      let hgt = this.biomeHeight(tmp.y, d, tmp.lat, x, z);
      // level ground under the bus terminals
      if (this.flats) for (const f of this.flats) {
        const ds = Math.abs(tmp.s - f.s), li = tmp.lat * f.side;
        if (ds < f.half + 30 && li > 0 && li < this.H + f.depth + 30) {
          const w = smooth(f.half + 30, f.half + 4, ds) * smooth(this.H + f.depth + 30, this.H + f.depth + 4, li);
          hgt = hgt + (tmp.y - 0.15 - hgt) * w;
        }
      }
      const k = iz * nx + ix;
      this.tg.h[k] = hgt;
      pos[k * 3] = x; pos[k * 3 + 1] = hgt; pos[k * 3 + 2] = z;
      const c = C(hgt, tmp.y, d, this.H, x, z, tmp.lat);
      col[k * 3] = c[0]; col[k * 3 + 1] = c[1]; col[k * 3 + 2] = c[2];
    }
    this.tg.col = col;
    const idx = [];
    for (let iz = 0; iz < nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix, b2 = a + 1, c = a + nx, d = c + 1;
      idx.push(a, c, b2, b2, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    m.receiveShadow = true;
    return m;
  }

  terrainH(x, z) {
    const g = this.tg; if (!g) return 0;
    const fx = clamp((x - g.x0) / g.cs, 0, g.nx - 1.001), fz = clamp((z - g.z0) / g.cs, 0, g.nz - 1.001);
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz;
    const h = g.h, n = g.nx;
    const a = h[iz * n + ix], b = h[iz * n + ix + 1], c = h[(iz + 1) * n + ix], d = h[(iz + 1) * n + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  // ribbon between lateral offsets la..lb with heights (relative) ya..yb
  ribbon(la, lb, ya, yb, step = 1, uvScale = 0, color = null) {
    const n = Math.ceil(this.N / step);
    const pos = new Float32Array(n * 2 * 3), uv = new Float32Array(n * 2 * 2);
    const col = color ? new Float32Array(n * 2 * 3) : null;
    let v = 0;
    for (let k = 0; k < n; k++) {
      const i = Math.min(this.N - 1, k * step);
      const rx = -Math.cos(this.h[i]), rz = Math.sin(this.h[i]);
      const X = this.x[i], Z = this.z[i], Y = this.y[i];
      pos.set([X + rx * la, Y + ya, Z + rz * la, X + rx * lb, Y + yb, Z + rz * lb], k * 6);
      const vv = uvScale ? (i * DS) / uvScale : 0;
      uv.set([0, vv, 1, vv], k * 4);
      if (col) col.set([color[0], color[1], color[2], color[0] * 0.85, color[1] * 0.85, color[2] * 0.85], k * 6);
      v++;
    }
    const idx = [];
    for (let k = 0; k < n - 1; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }

  buildMeshes(scene, quality) {
    const H = this.H;
    const tex = roadTexture(this);
    tex.anisotropy = quality === 'low' ? 2 : 8;
    const roadMat = new THREE.MeshLambertMaterial({ map: tex });
    // road ribbon: ensure winding faces up -> lateral from +H to -H
    const rg = this.ribbon(-H, H, 0.06, 0.06, 1, 16);
    const road = new THREE.Mesh(rg, roadMat); road.receiveShadow = true; scene.add(road);
    // verges
    const vc = vergeColor(this.def.biome);
    const vm = new THREE.MeshLambertMaterial({ vertexColors: true });
    scene.add(new THREE.Mesh(this.ribbon(H, H + 5, 0.05, -0.9, 1, 0, vc), vm));
    scene.add(new THREE.Mesh(this.ribbon(-H - 5, -H, -0.9, 0.05, 1, 0, vc), vm));
    const rails = this.def.rails;
    const railMat = new THREE.MeshLambertMaterial({ color: 0xc8ccd0, side: THREE.DoubleSide });
    const addRail = (lat) => {
      const g = this.ribbon(lat, lat, 0.45, 0.85, 1, 0);
      scene.add(new THREE.Mesh(g, railMat));
    };
    if (rails === 'both') { addRail(H + 0.4); addRail(-H - 0.4); }
    if (rails === 'drop') addRail(-H - 0.4);
    if (rails === 'sea') addRail(-H - 0.6);
    if (rails === 'kerb') {
      const sw = new THREE.MeshLambertMaterial({ color: 0x9a9a92 });
      scene.add(new THREE.Mesh(this.ribbon(H + 0.1, H + 3.2, 0.25, 0.25, 1, 0), sw));
      scene.add(new THREE.Mesh(this.ribbon(-H - 3.2, -H - 0.1, 0.25, 0.25, 1, 0), sw));
      const kerb = new THREE.MeshLambertMaterial({ color: 0xdddd55, side: THREE.DoubleSide });
      scene.add(new THREE.Mesh(this.ribbon(H + 0.1, H + 0.1, 0.0, 0.25, 1, 0), kerb));
      scene.add(new THREE.Mesh(this.ribbon(-H - 0.1, -H - 0.1, 0.0, 0.25, 1, 0), kerb));
    }
    if (this.median > 1) {
      const med = new THREE.MeshLambertMaterial({ color: 0xb8b8b0, side: THREE.DoubleSide });
      const w = this.median / 2 - 0.4;
      scene.add(new THREE.Mesh(this.ribbon(w, w, 0.06, 0.9, 1, 0), med));
      scene.add(new THREE.Mesh(this.ribbon(-w, -w, 0.06, 0.9, 1, 0), med));
      scene.add(new THREE.Mesh(this.ribbon(-w, w, 0.9, 0.9, 1, 0), new THREE.MeshLambertMaterial({ color: 0x4f7a2f })));
    }
    const terrain = this.buildTerrain(quality);
    scene.add(terrain);
    // far ground plane
    const b = this.bounds, C = biomeColors(this.def.biome)(this.bounds.minY - 20, this.bounds.minY, 999, H, 0, 0, 1);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshLambertMaterial({ color: new THREE.Color(C[0], C[1], C[2]) }));
    far.rotation.x = -Math.PI / 2; far.position.set((b.minX + b.maxX) / 2, b.minY - 30, (b.minZ + b.maxZ) / 2);
    scene.add(far);
    if (this.def.biome === 'coastal') {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshPhongMaterial({ color: 0x1f6f9f, shininess: 90, specular: 0x88aacc, transparent: true, opacity: 0.92 }));
      sea.rotation.x = -Math.PI / 2; sea.position.set((b.minX + b.maxX) / 2, 0.5, (b.minZ + b.maxZ) / 2);
      scene.add(sea); this.sea = sea;
    }
  }
}

function vergeColor(biome) {
  return { plains: [0.55, 0.47, 0.33], city: [0.5, 0.48, 0.44], village: [0.55, 0.42, 0.28], desert: [0.86, 0.73, 0.5], mountain: [0.45, 0.42, 0.36], snow: [0.85, 0.87, 0.9], coastal: [0.8, 0.72, 0.52] }[biome];
}

function biomeColors(biome) {
  return (h, base, d, H, x, z, lat) => {
    const n = fbm(x / 60, z / 60, 3), m = fbm(x / 400 + 9, z / 400, 2);
    let c;
    switch (biome) {
      case 'plains': c = m > 0.55 ? [0.62 + n * 0.2, 0.55 + n * 0.1, 0.25] : [0.28 + n * 0.15, 0.45 + n * 0.15, 0.18]; break;
      case 'city': c = [0.42 + n * 0.1, 0.42 + n * 0.08, 0.36]; break;
      case 'village': c = (Math.floor(x / 40) + Math.floor(z / 40)) % 3 === 0 ? [0.5 + n * 0.2, 0.62, 0.2] : m > 0.5 ? [0.55, 0.42, 0.26] : [0.3, 0.5 + n * 0.15, 0.18]; break;
      case 'desert': c = [0.86 + n * 0.08, 0.7 + n * 0.08, 0.45 + n * 0.05]; break;
      case 'mountain': {
        const steep = h - base;
        c = steep > 60 ? [0.9, 0.92, 0.95] : steep > 18 ? [0.42 + n * 0.1, 0.4 + n * 0.1, 0.36] : [0.22 + n * 0.12, 0.42 + n * 0.15, 0.18];
        break;
      }
      case 'snow': { const steep = h - base; c = steep > 25 && n > 0.55 ? [0.45, 0.45, 0.48] : [0.88 + n * 0.1, 0.9 + n * 0.08, 0.95]; break; }
      case 'coastal': c = h < 2.5 ? [0.86, 0.78, 0.55] : [0.25 + n * 0.12, 0.5 + n * 0.12, 0.2]; break;
      default: c = [0.4, 0.5, 0.3];
    }
    if (d < H + 7) { const v = vergeColor(biome); const t = (d - H) / 7; c = [v[0] + (c[0] - v[0]) * t, v[1] + (c[1] - v[1]) * t, v[2] + (c[2] - v[2]) * t]; }
    return c;
  };
}

function roadTexture(road) {
  const surf = road.def.surface, H = road.H, lanes = road.lanes, med = road.median;
  return canvasTex(512, 512, (g, w, h) => {
    const px = (lat) => ((lat + H) / (2 * H)) * w; // lateral -> u (u=0 at -H)
    const base = surf === 'dirt' ? '#7a5a3a' : surf === 'desertAsphalt' ? '#5b554c' : surf === 'snow' ? '#4a4d52' : '#3c3d40';
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = Math.random();
      g.fillStyle = surf === 'dirt' ? `rgba(${60 + v * 80},${40 + v * 50},${20 + v * 30},0.5)` : `rgba(${v * 110},${v * 110},${v * 110},0.25)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    if (surf === 'dirt') {
      g.fillStyle = 'rgba(60,40,25,0.5)';
      for (const lat of [-2.2, -0.9, 0.9, 2.2]) g.fillRect(px(lat) - 7, 0, 14, h);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(40,30,20,0.6)'; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 12 + Math.random() * 14, 8 + Math.random() * 10, 0, 0, 7); g.fill(); }
      return;
    }
    // tyre wear
    g.fillStyle = 'rgba(20,20,20,0.18)';
    for (let k = 0; k < lanes; k++) for (const sg of [1, -1]) {
      const c = sg * (med / 2 + 3.5 * (k + 0.5));
      g.fillRect(px(c - 0.9) - 10, 0, 20, h); g.fillRect(px(c + 0.9) - 10, 0, 20, h);
    }
    const lineW = Math.max(4, w * 0.15 / (2 * H));
    g.fillStyle = '#e8e8e0';
    const edge = H - road.def.shoulder;
    g.fillRect(px(edge) - lineW / 2, 0, lineW, h); g.fillRect(px(-edge) - lineW / 2, 0, lineW, h);
    if (med > 0.5) {
      g.fillStyle = '#e0c020';
      g.fillRect(px(med / 2) - lineW / 2, 0, lineW, h); g.fillRect(px(-med / 2) - lineW / 2, 0, lineW, h);
    } else {
      g.fillStyle = road.type === 'ghat' || road.type === 'snow' ? '#e0c020' : '#e8e8e0';
      if (road.type === 'ghat' || road.type === 'snow') { g.fillRect(px(0.15) - lineW / 2, 0, lineW, h); g.fillRect(px(-0.15) - lineW / 2, 0, lineW, h); }
      else g.fillRect(px(0) - lineW / 2, 0, lineW, h * 0.5);
    }
    g.fillStyle = '#e8e8e0';
    for (let k = 1; k < lanes; k++) for (const sg of [1, -1]) {
      const c = sg * (med / 2 + 3.5 * k);
      g.fillRect(px(c) - lineW / 2, h * 0.1, lineW, h * 0.35);
      g.fillRect(px(c) - lineW / 2, h * 0.6, lineW, h * 0.35);
    }
    if (surf === 'desertAsphalt') { g.fillStyle = 'rgba(214,180,120,0.55)'; g.fillRect(0, 0, w * 0.06, h); g.fillRect(w * 0.94, 0, w * 0.06, h); }
    if (surf === 'snow') { g.fillStyle = 'rgba(240,244,250,0.85)'; g.fillRect(0, 0, w * 0.09, h); g.fillRect(w * 0.91, 0, w * 0.09, h); g.fillStyle = 'rgba(230,235,245,0.25)'; g.fillRect(w * 0.45, 0, w * 0.1, h); }
  }, { repeat: true });
}
