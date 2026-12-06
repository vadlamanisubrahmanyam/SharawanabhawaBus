// World streaming: real routes are tens to hundreds of km long, so road chunks (road + roadside dressing)
// and terrain tiles are built around the bus as it drives and dropped behind it.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _v = new THREE.Vector3();

// Move world-space geometry of static meshes to a local origin, so float32 GPU maths stays precise far from 0,0.
export function rebase(root) {
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noRebase) return;
    if (o.isInstancedMesh) {
      if (o.count === 0) return;
      o.getMatrixAt(0, _m); _v.setFromMatrixPosition(_m);
      if (Math.abs(_v.x) + Math.abs(_v.z) < 1500 || o.position.lengthSq() > 0.01) return;
      const ox = Math.round(_v.x), oz = Math.round(_v.z);
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, _m); _m.elements[12] -= ox; _m.elements[14] -= oz; o.setMatrixAt(i, _m); }
      o.instanceMatrix.needsUpdate = true; o.position.set(ox, 0, oz);
      o.computeBoundingSphere?.();
      return;
    }
    const g = o.geometry; if (!g || g.userData.rebased) return;
    if (o.position.lengthSq() > 0.01 || o.rotation.x || o.rotation.y || o.rotation.z) return;
    if (o.parent && o.parent !== root && (o.parent.position.lengthSq() > 0.01)) return;
    g.computeBoundingSphere();
    const c = g.boundingSphere.center;
    if (Math.abs(c.x) + Math.abs(c.z) < 1500) return;
    const ox = Math.round(c.x), oz = Math.round(c.z);
    g.translate(-ox, 0, -oz); g.userData.rebased = true;
    o.position.set(ox, 0, oz);
  });
}

function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    if (o.material) for (const m of [].concat(o.material)) if (m.userData.own) { if (m.map) m.map.dispose(); m.dispose(); }
  });
}

export class Streamer {
  constructor(scene, road, dress, quality, radius) {
    this.scene = scene; this.road = road; this.dress = dress; this.quality = quality;
    this.R = radius; // build radius (m)
    this.chunks = new Map(); // c -> group
    this.version = 0;
  }
  boxDist(b, x, z) {
    const dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ);
    return Math.hypot(dx, dz);
  }
  // list what should exist around (x, z), nearest first
  wanted(x, z) {
    const road = this.road, out = [];
    for (let c = 0; c < road.nChunks; c++) { const d = this.boxDist(road.chunkBox[c], x, z); if (d < this.R) out.push({ kind: 'c', c, d }); }
    const T = road.tileSize(), r = Math.ceil(this.R / T) + 1, tx0 = Math.floor(x / T), tz0 = Math.floor(z / T);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      const tx = tx0 + a, tz = tz0 + b;
      const d = this.boxDist({ minX: tx * T, maxX: tx * T + T, minZ: tz * T, maxZ: tz * T + T }, x, z);
      if (d < this.R) out.push({ kind: 't', tx, tz, d });
    }
    out.sort((p, q) => p.d - q.d);
    return out;
  }
  build(it) {
    const road = this.road;
    if (it.kind === 'c') {
      if (this.chunks.has(it.c)) return false;
      const g = road.buildChunk(it.c, this.quality);
      if (this.dress) this.dress(it.c, g);
      rebase(g);
      this.scene.add(g); this.chunks.set(it.c, g); this.version++;
      return true;
    }
    if (road.tiles.has(road.key(it.tx, it.tz)) || (this.job && this.job.tx === it.tx && this.job.tz === it.tz)) return false;
    if (it.sync) { const t = road.buildTile(it.tx, it.tz, this.quality); this.scene.add(t.mesh); this.version++; return true; }
    this.job = { gen: road.tileJob(it.tx, it.tz, this.quality), tx: it.tx, tz: it.tz };
    return 'job';
  }
  stepJob(t0, budget) {
    while (this.job) {
      const r = this.job.gen.next();
      if (r.done) { this.scene.add(r.value.mesh); this.version++; this.job = null; return true; }
      if (performance.now() - t0 > budget) return false;
    }
    return true;
  }
  // build everything needed around (x, z) right now (loading screen)
  prime(x, z) { this.job = null; for (const it of this.wanted(x, z)) this.build({ ...it, sync: true }); this.drop(x, z); }
  // incremental: spend at most `budget` ms per frame
  update(x, z, budget = 5) {
    this.t = (this.t || 0) + 1;
    if (this.queue && this.t % 30 !== 0) { /* reuse */ } else { this.queue = this.wanted(x, z); this.drop(x, z); }
    const t0 = performance.now();
    if (!this.stepJob(t0, budget)) return;
    while (this.queue.length) {
      const it = this.queue.shift();
      const r = this.build(it);
      if (r === 'job' && !this.stepJob(t0, budget)) return;
      if (r && performance.now() - t0 > budget) break;
    }
  }
  drop(x, z) {
    const road = this.road, far = this.R + 450;
    for (const [c, g] of this.chunks) if (this.boxDist(road.chunkBox[c], x, z) > far) { this.scene.remove(g); disposeTree(g); this.chunks.delete(c); this.version++; }
    const T = road.tileSize();
    for (const t of [...road.tiles.values()]) {
      if (this.boxDist({ minX: t.x0, maxX: t.x0 + T, minZ: t.z0, maxZ: t.z0 + T }, x, z) > far) { this.scene.remove(t.mesh); road.dropTile(t); this.version++; }
    }
  }
  // features (trees / buildings) of loaded chunks, for the map
  features() {
    const trees = [], bldg = [];
    for (const g of this.chunks.values()) { const f = g.userData.feat; if (f) { trees.push(...f.trees); bldg.push(...f.bldg); } }
    return { trees, bldg };
  }
}
