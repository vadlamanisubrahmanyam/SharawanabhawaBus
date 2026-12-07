// AI traffic in road space (s, lateral): IDM car-following with per-driver temperament, lane changes on
// multi-lane roads, overtaking through the oncoming lane on two-lane roads (only with a clear view and gap),
// heavy vehicles crawling uphill, traffic buses pulling into bus stops, broken-down / parked vehicles with
// hazards, tractors with trolleys, pedestrians crossing at zebras in towns, and roaming animals.
import * as THREE from 'three';
import { buildVehicle, buildAnimal, buildPerson } from './models.js';
import { walkPose, idlePose } from './people.js';
import { rng, clamp, canvasTex } from './util.js';
import { DS } from './road.js';

const HEAVY = { truck: 1, bus: 1, tractor: 1 };
let zebraMat = null;
const getZebraMat = () => zebraMat || (zebraMat = new THREE.MeshLambertMaterial({
  map: canvasTex(256, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(245,245,240,0.92)'; for (let k = 0; k < 8; k++) g.fillRect(k * 32 + 4, 4, 22, h - 8); }, { repeat: true }),
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
}));
const rightOf = (dLat, dir) => dLat * dir > 0; // indicator side for a lateral move

export class Traffic {
  constructor(scene, road, ctx) {
    this.scene = scene; this.road = road; this.ctx = ctx;
    this.R = rng(ctx.seed * 13 + 5);
    this.list = []; this.animals = []; this.peds = []; this.cross = null;
    this.max = { off: 0, low: 8, med: 16, normal: 16, high: 26 }[ctx.density] ?? 16;
    this.total = (road.N - 1) * DS;
    this.limit = road.def.limit / 3.6;
    this.pos = {}; this.pos2 = {}; this.t = 0;
    this.spawnTimer = 0; this.pedTimer = 4;
    this.stops = ctx.stops || [];
    this.twoLane = road.lanes === 1 && road.median <= 1;
    const india = ctx.country.autos;
    const t = road.type;
    if (india) this.mix = t === 'expressway' ? [['car', 45], ['suv', 15], ['truck', 25], ['bus', 15]] : t === 'city' ? [['car', 30], ['auto', 30], ['bike', 25], ['bus', 10], ['truck', 5]] : t === 'village' ? [['car', 18], ['auto', 16], ['bike', 26], ['truck', 14], ['bus', 10], ['tractor', 16]] : [['car', 30], ['auto', 10], ['bike', 16], ['truck', 26], ['bus', 12], ['tractor', 6]];
    else this.mix = t === 'city' ? [['car', 60], ['suv', 20], ['bus', 12], ['bike', 8]] : [['car', 50], ['suv', 22], ['truck', 22], ['bus', 6]];
    if (ctx.country.cattle && ['village', 'highway', 'desert', 'ghat'].includes(t)) {
      const n = t === 'village' ? 9 : 5;
      for (let i = 0; i < n; i++) this.addAnimal(t === 'desert' ? 'camel' : 'cow', 200 + this.R() * Math.min(this.total - 300, 2500));
    }
  }
  pickType() {
    const tot = this.mix.reduce((a, b) => a + b[1], 0); let r = this.R() * tot;
    for (const [k, w] of this.mix) { if ((r -= w) <= 0) return k; } return 'car';
  }
  addAnimal(kind, s) {
    const m = buildAnimal(kind, this.R); this.scene.add(m);
    const lat = (this.R() - 0.5) * this.road.H * 2.6;
    this.animals.push({ mesh: m, s, lat, tlat: lat, heading: this.R() * 6.28, timer: this.R() * 8, L: m.userData.L, W: m.userData.W, scared: 0 });
  }
  // town = near an intermediate bus stop, or anywhere on a city road
  inTown(s) { return this.road.type === 'city' || this.stops.some((st) => !st.term && Math.abs(st.s - s) < 350); }
  nearStand(s, r) { return this.stops.some((st) => st.term && Math.abs(st.s - s) < r); }

  spawn(busS, prefill) {
    const R = this.R, road = this.road;
    const dir = R() < 0.5 ? 1 : -1;
    let s;
    if (prefill) s = busS + (R() * 700 - 200);
    else s = dir > 0 ? (R() < 0.7 ? busS + 350 + R() * 120 : busS - 220 - R() * 40) : busS + 380 + R() * 120;
    if (s < 10 || s > this.total - 10) return;
    if (Math.abs(s - busS) < 40) return;
    const type = this.pickType();
    // parked / broken-down vehicle on the nearside edge (more in towns), never on expressways or at bus stands
    const parked = road.type !== 'expressway' && R() < (this.inTown(s) ? 0.12 : 0.06) && type !== 'bike' && type !== 'tractor' && !this.nearStand(s, 90) && !this.stops.some((st) => Math.abs(st.s - s) < 30);
    const outer = road.lanes - 1;
    const lane = HEAVY[type] || type === 'auto' || type === 'bike' ? outer : Math.floor(R() * road.lanes);
    let lat = road.laneLat(dir, lane);
    const w0 = type === 'truck' ? 2.4 : type === 'bus' ? 2.5 : 1.8;
    if (parked) lat = Math.sign(lat) * (road.H - w0 / 2 - (road.def.rails === 'kerb' ? 0.65 : 0.15));
    for (const o of this.list) if (Math.abs(o.lat - lat) < 2.2 && Math.abs(o.s - s) < 28) return;
    const mesh = buildVehicle(type, R, this.ctx.country.truckArt, this.ctx.night); this.scene.add(mesh);
    const f = type === 'truck' ? 0.7 : type === 'auto' ? 0.55 : type === 'bus' ? 0.82 : type === 'bike' ? 0.85 : 0.88 + R() * 0.2;
    const vmax = type === 'auto' ? Math.min(this.limit * f, 13) : type === 'tractor' ? Math.min(7.5, this.limit * 0.5) : this.limit * f;
    // driver temperament (IDM): time headway T, comfortable accel a / decel b, jam gap s0, boldness
    const bold = R();
    const drv = {
      T: (HEAVY[type] ? 1.7 : 1.1) + (1 - bold) * 0.6, a: HEAVY[type] ? 0.7 + bold * 0.4 : type === 'bike' ? 2.2 : 1.3 + bold * 0.9,
      b: HEAVY[type] ? 1.8 : 2.4, s0: type === 'bike' ? 1.4 : 2.2, bold,
    };
    this.list.push({
      mesh, type, dir, lane, home: lane, lat, tlat: lat, s, v: parked ? 0 : vmax * 0.8, vmax, L: mesh.userData.L, W: mesh.userData.W,
      drv, parked, hazard: parked && (type === 'truck' || R() < 0.4), stop: 0, honk: 0, pitch: 0, brk: 0, blink: 0, blinkR: false,
      wob: R() * 6.28, ovt: null, ovtCd: 3 + R() * 4, lcCd: 2, bstop: null, served: new Set(),
    });
  }
  clear() {
    for (const o of this.list) this.scene.remove(o.mesh); this.list = [];
    for (const p of this.peds) this.scene.remove(p.mesh); this.peds = [];
    if (this.cross) { this.scene.remove(this.cross.mesh); this.cross = null; }
  }

  // nearest vehicle (other than o) ahead of / behind s within a lateral band around lat; returns bumper gap
  scan(o, lat, s, dir, ahead, band = 1.8) {
    let best = null, bd = 1e9;
    for (const q of this.list) {
      if (q === o || Math.abs(q.lat - lat) > band) continue;
      const d = (q.s - s) * dir * (ahead ? 1 : -1) - (q.L + o.L) / 2;
      if (d > -(q.L + o.L) && d < bd) { bd = d; best = q; }
    }
    return { q: best, d: bd };
  }
  // is there room in lane `lat` right beside o (with a margin for anything closing from behind)?
  laneFree(o, lat, bus) {
    const chk = (s, l, W, L, v, dir) => {
      if (Math.abs(l - lat) > (W + o.W) / 2 + 0.3) return true;
      const d = (s - o.s) * o.dir, m = (L + o.L) / 2 + 3;
      return !(d < m && d > -(m + Math.max(0, v * dir * o.dir - o.v) * 1.5));
    };
    for (const q of this.list) if (q !== o && !chk(q.s, q.lat, q.W, q.L, q.v, q.dir)) return false;
    return chk(bus.s, bus.lat, bus.W, bus.L, Math.abs(bus.v), bus.dirSign || 1);
  }
  maxCurv(s, dir, dist) {
    const road = this.road, i0 = Math.floor(s / DS); let k = 0;
    for (let j = 0; j <= dist / DS; j += 2) { const q = clamp(i0 + j * dir, 0, road.N - 1); k = Math.max(k, Math.abs(road.k[q])); }
    return k;
  }

  // ---- pedestrians crossing at a zebra in towns ----
  pedestrians(dt, bus) {
    const road = this.road, R = this.R;
    this.pedTimer -= dt;
    if (!this.cross && this.pedTimer <= 0 && this.max > 0) {
      this.pedTimer = 6 + R() * 8;
      const s = bus.s + (bus.dirSign >= 0 ? 1 : -1) * (130 + R() * 120);
      if (s > 60 && s < this.total - 60 && this.inTown(s) && !this.stops.some((st) => Math.abs(st.s - s) < 40) && !this.nearStand(s, 120)) {
        const P = road.pointAt(s, 0, this.pos);
        const mat = getZebraMat(); mat.map.repeat.set((road.H * 2 - 0.6) / 3.6, 1);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(road.H * 2 - 0.6, 3.2).rotateX(-Math.PI / 2), mat);
        mesh.position.set(P.x, P.y + 0.035, P.z); mesh.rotation.y = P.h; mesh.renderOrder = 1;
        mesh.visible = road.def.surface !== 'dirt'; // unpaved roads: people just cross, no markings
        this.scene.add(mesh);
        this.cross = { s, mesh };
        const n = 1 + Math.floor(R() * 3);
        for (let k = 0; k < n; k++) {
          const from = R() < 0.5 ? 1 : -1, m = buildPerson(R); this.scene.add(m);
          this.peds.push({ mesh: m, s: s + (R() - 0.5) * 2.2, lat: from * (road.H + 1.2 + R() * 1.5), to: -from * (road.H + 1.6), wait: k * 1.2 + R() * 2, v: 1.1 + R() * 0.4 });
        }
      }
    }
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      if (p.wait > 0) p.wait -= dt;
      else {
        // step off the kerb only if nothing will arrive in the next ~2 s; once on the road, keep walking
        let safe = true;
        if (Math.abs(p.lat) > road.H - 0.3) {
          const near = (s, lat, v, dir) => { const d = (p.s - s) * dir; return Math.abs(lat - (p.lat + Math.sign(p.to - p.lat) * 2)) < 2.4 && d > -2 && d < 6 + Math.abs(v) * 2.2 && Math.abs(v) > 1; };
          if (near(bus.s, bus.lat, bus.v, bus.dirSign || 1)) safe = false;
          for (const o of this.list) if (near(o.s, o.lat, o.v, o.dir)) { safe = false; break; }
        }
        if (safe) { const st = clamp(p.to - p.lat, -p.v * dt, p.v * dt); p.lat += st; walkPose(p.mesh, Math.abs(st)); } else idlePose(p.mesh, dt);
      }
      road.pointAt(p.s, p.lat, this.pos);
      p.mesh.position.set(this.pos.x, this.pos.y + 0.04, this.pos.z);
      p.mesh.rotation.y = this.pos.h + (p.to > p.lat ? -Math.PI / 2 : Math.PI / 2);
      if (Math.abs(p.to - p.lat) < 0.05 || Math.abs(p.s - bus.s) > 500) { this.scene.remove(p.mesh); this.peds.splice(i, 1); }
    }
    if (this.cross && ((!this.peds.length && Math.abs(this.cross.s - bus.s) > 60 && (this.cross.s - bus.s) * (bus.dirSign || 1) < 0) || Math.abs(this.cross.s - bus.s) > 600)) {
      for (const p of this.peds) this.scene.remove(p.mesh); this.peds = [];
      this.scene.remove(this.cross.mesh); this.cross = null;
    }
  }

  update(dt, bus, toll, audio) {
    const road = this.road, P = this.pos, R = this.R;
    this.t += dt;
    if (this.max > 0) {
      this.spawnTimer -= dt;
      if (this.list.length < this.max && this.spawnTimer <= 0) { this.spawn(bus.s, this.list.length < this.max * 0.5 && bus.v < 1); this.spawnTimer = 0.35; }
    }
    this.pedestrians(dt, bus);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      if (o.parked) { this.place(o, dt); if (o.s < bus.s - 300 || o.s > bus.s + 650) { this.scene.remove(o.mesh); this.list.splice(i, 1); } continue; }
      const home = road.laneLat(o.dir, o.lane);
      // ---- obstacles in my path: vehicles either way, the bus, animals, pedestrians, an occupied zebra ----
      let gap = 1e9, leadV = 0, lead = null;
      for (const q of this.list) {
        if (q === o || Math.abs(q.lat - o.lat) > (q.W + o.W) / 2 + 0.25) continue;
        const d = (q.s - o.s) * o.dir - (q.L + o.L) / 2;
        if (d > -0.5 && d < gap) { gap = d; leadV = q.v * q.dir * o.dir; lead = q; }
      }
      const margin = o.dir === bus.dirSign ? 0.4 : -0.15;
      if (Math.abs(bus.lat - o.lat) < (bus.W + o.W) / 2 + margin) {
        const d = (bus.s - o.s) * o.dir - (bus.L + o.L) / 2;
        if (d > -1 && d < gap) { gap = d; leadV = bus.v * o.dir * bus.dirSign; lead = null; if (d < 25 && o.honk <= 0 && Math.abs(bus.v) < 1) o.honk = 6; }
      }
      for (const a of this.animals) { if (Math.abs(a.lat - o.lat) > 1.8) continue; const d = (a.s - o.s) * o.dir - 2; if (d > 0 && d < gap) { gap = d; leadV = 0; lead = null; } }
      for (const p of this.peds) { if (Math.abs(p.lat) > road.H || Math.abs(p.lat - o.lat) > 2.6) continue; const d = (p.s - o.s) * o.dir - o.L / 2 - 1; if (d > -1 && d < gap) { gap = d; leadV = 0; lead = null; } }
      if (this.cross) { const d = (this.cross.s - o.s) * o.dir - o.L / 2 - 2.5; if (d > 0 && d < gap && this.peds.some((p) => Math.abs(p.lat) < road.H + 2 && Math.abs(p.to - p.lat) > 0.3)) { gap = d; leadV = 0; lead = null; } }
      // ---- desired speed: limit, bends ahead, grade, toll ----
      let v0 = o.vmax * (o.ovt ? 1.15 : 1);
      if (o.ovt && o.ovt.abort && this.list.includes(o.ovt.lead)) v0 = Math.max(0, o.ovt.lead.v - 3);
      const k = this.maxCurv(o.s - 6 * o.dir * DS, o.dir, 72);
      if (k > 1e-4) v0 = Math.min(v0, Math.sqrt(3.2 / k));
      const i0 = clamp(Math.floor(o.s / DS), 0, road.N - 1), i1 = clamp(i0 + 3 * o.dir, 0, road.N - 1);
      const grade = (road.y[i1] - road.y[i0]) / (3 * DS);
      if (HEAVY[o.type] && grade > 0.025) v0 *= clamp(1 - (grade - 0.025) * 11, 0.28, 1);
      if (toll && o.dir > 0) { const dd = toll.s - o.s; if (dd > -6 && dd < 60) v0 = Math.min(v0, 4 + Math.max(0, dd - 10) * 0.2); }
      // ---- traffic buses serve the intermediate stops on their side ----
      if (o.type === 'bus' && o.dir > 0 && !o.bstop && !o.ovt) {
        for (const st of this.stops) {
          if (st.term || o.served.has(st)) continue;
          const d = st.s - o.s;
          if (d > -5 && d < 25) { o.served.add(st); continue; }
          if (d > 25 && d < 90 && !(Math.abs(bus.s - st.s) < 30 && Math.abs(bus.lat - st.bayLat) < 4)) {
            o.bstop = { st, dwell: 6 + R() * 5 }; o.tlat = st.bayLat - Math.sign(st.bayLat) * 0.3; o.blink = 4; o.blinkR = rightOf(o.tlat - o.lat, o.dir); break;
          }
        }
      }
      if (o.bstop) {
        const bs = o.bstop, d = bs.st.s + 4 - o.s - o.L / 2;
        if (d < gap) { gap = Math.max(0, d); leadV = 0; lead = null; }
        if (o.v < 0.15 && d < 2.5) {
          bs.dwell -= dt;
          if (bs.dwell <= 0) { o.served.add(bs.st); o.bstop = null; o.tlat = home; o.blink = 3; o.blinkR = rightOf(home - o.lat, o.dir); gap = 1e9; }
        }
      }
      // ---- IDM acceleration ----
      const { T, a, b, s0 } = o.drv, v = o.v;
      let acc;
      if (o.stop > 0) { o.stop -= dt; acc = -6; }
      else {
        const free = 1 - Math.pow(v / Math.max(v0, 0.1), 4);
        if (gap < 250) {
          const sStar = s0 + Math.max(0, v * T + v * (v - leadV) / (2 * Math.sqrt(a * b)));
          acc = a * (free - Math.pow(sStar / Math.max(gap, 0.2), 2));
        } else acc = a * free;
        acc = clamp(acc, -9, a);
        if (gap < 0.5 && v > 0) acc = -9;
      }
      o.v = Math.max(0, v + acc * dt);
      // ---- lane changes (multi-lane) ----
      o.ovtCd -= dt; o.lcCd -= dt;
      const slowLead = !!lead && lead.dir === o.dir && gap < 45 && (lead.parked || lead.v < Math.min(v0, o.vmax) - 2.5);
      if (!o.bstop && road.lanes > 1) {
        if (slowLead && o.lcCd <= 0) {
          for (const nl of [o.lane - 1, o.lane + 1]) {
            if (nl < 0 || nl >= road.lanes) continue;
            const nlat = road.laneLat(o.dir, nl), fw = this.scan(o, nlat, o.s, o.dir, true), bw = this.scan(o, nlat, o.s, o.dir, false);
            const busIn = Math.abs(bus.lat - nlat) < 2.6 && Math.abs(bus.s - o.s) < 25 + Math.abs(bus.v) * 1.5;
            if (fw.d > gap + 15 && bw.d > 10 + (bw.q ? Math.max(0, bw.q.v - o.v) * 2.5 : 0) && !busIn) { o.lane = nl; o.tlat = nlat; o.blink = 2.6; o.blinkR = rightOf(nlat - o.lat, o.dir); o.lcCd = 5; break; }
          }
        } else if (o.lane !== o.home && o.lcCd <= 0 && !slowLead) {
          // back to the slow lane once it is free
          const nlat = road.laneLat(o.dir, o.home), fw = this.scan(o, nlat, o.s, o.dir, true), bw = this.scan(o, nlat, o.s, o.dir, false);
          if (fw.d > 50 && bw.d > 15 && !(Math.abs(bus.lat - nlat) < 2.6 && Math.abs(bus.s - o.s) < 30)) { o.lane = o.home; o.tlat = nlat; o.blink = 2.6; o.blinkR = rightOf(nlat - o.lat, o.dir); o.lcCd = 6; }
        }
      }
      // ---- overtaking through the oncoming lane (two-lane roads) ----
      if (this.twoLane && !o.bstop) {
        if (!o.ovt && slowLead && o.ovtCd <= 0 && o.type !== 'tractor' && (o.drv.bold > 0.25 || lead.parked)) {
          // gap acceptance: pass at ~15% over cruise; every oncoming vehicle must still be far enough away when we finish
          const vPass = Math.max(o.v, Math.min(o.vmax * 1.15, lead.v + 8)), rel = Math.max(1, vPass - lead.v);
          const need = gap + lead.L + o.L + 14, tp = need / rel;
          const olat = road.laneLat(-o.dir, 0), sight = clamp(vPass * tp + 60, 120, 320);
          let clear = tp < 11 && this.maxCurv(o.s, o.dir, sight) < 0.0075; // no long crawls, no blind bends
          const room = (d, vq) => d > (vPass + vq) * tp + 25;
          if (clear) for (const q of this.list) {
            if (q === o || q === lead || Math.abs(q.lat - olat) > 2.4) continue;
            const d = (q.s - o.s) * o.dir;
            if (d > -12 && (q.dir === o.dir ? d < need + 20 : !room(d, q.v))) { clear = false; break; }
          }
          const bd = (bus.s - o.s) * o.dir;
          if (clear && Math.abs(bus.lat - olat) < 3 && bd > -12 && !room(bd, Math.abs(bus.v))) clear = false;
          if (clear) {
            o.ovt = { lead, t: 0 }; o.tlat = olat; o.blink = 3; o.blinkR = rightOf(olat - o.lat, o.dir);
            if (this.ctx.country.autos && Math.abs(o.s - bus.s) < 140) o.honk = 6;
          } else o.ovtCd = 1.5 + R() * 2;
        }
        if (o.ovt) {
          const L0 = o.ovt.lead, alive = this.list.includes(L0); o.ovt.t += dt;
          const ahead = !alive || (o.s - L0.s) * o.dir > (L0.L + o.L) / 2 + 6;
          let danger = false;
          for (const q of this.list) if (q !== o && q.dir !== o.dir && Math.abs(q.lat - o.tlat) < 2.6) { const d = (q.s - o.s) * o.dir; if (d > 0 && d < 30 + (o.v + q.v) * 2.5) danger = true; }
          if (Math.abs(bus.lat - o.tlat) < 3 && bus.dirSign !== o.dir) { const d = (bus.s - o.s) * o.dir; if (d > 0 && d < 30 + (o.v + Math.abs(bus.v)) * 2.5) danger = true; }
          if (!ahead && (danger || o.ovt.t > 20)) o.ovt.abort = true;
          // merge back only into a free gap beside us; an aborted pass first drops back behind
          if ((ahead || o.ovt.abort) && this.laneFree(o, home, bus)) {
            o.ovt = null; o.tlat = home; o.blink = 2.4; o.blinkR = rightOf(home - o.lat, o.dir); o.ovtCd = 6 + R() * 8;
          }
        }
      }
      // ---- oncoming traffic squeezes toward its road edge for the bus or an overtaker in its lane ----
      if (!o.ovt && !o.bstop) {
        let squeeze = o.dir !== bus.dirSign && Math.abs((bus.s - o.s) * o.dir) < 45 && Math.abs(bus.lat - home) < (bus.W + o.W) / 2 + 0.6;
        if (!squeeze) for (const q of this.list) if (q.ovt && q.dir !== o.dir) { const d = (q.s - o.s) * o.dir; if (d > 0 && d < 90) { squeeze = true; break; } }
        o.tlat = squeeze ? home + Math.sign(home) * Math.min(1.3, road.H - Math.abs(home) - o.W / 2 + 0.3) : home;
      }
      if (this.ctx.country.autos && slowLead && o.honk <= 0 && R() < dt * 0.15) o.honk = 6;
      o.brk = acc < -1 || (o.v < 0.2 && gap < 20) ? 0.35 : o.brk - dt;
      o.pitch += ((acc < -1.5 ? 0.028 : acc > 0.8 ? -0.01 : 0) - o.pitch) * Math.min(1, dt * 4);
      o.lat += clamp((o.tlat - o.lat) * Math.min(1, dt * 1.1), -1.4 * dt, 1.4 * dt);
      o.s += o.v * o.dir * dt;
      if (o.honk > 0) {
        const dist = Math.abs(o.s - bus.s);
        if (o.honk > 5.9 && audio && dist < 160) audio.blip(HEAVY[o.type] ? 220 : o.type === 'bike' || o.type === 'auto' ? 620 : 460, 0.3, 'square', 0.07 * (1 - dist / 170));
        o.honk -= dt;
      }
      if (o.s < 2 || o.s > this.total - 2 || o.s < bus.s - 300 || o.s > bus.s + 650) { this.scene.remove(o.mesh); this.list.splice(i, 1); continue; }
      this.place(o, dt);
    }
    // animals wander, scared by horn
    for (const a of this.animals) {
      if (bus.s - a.s > 700 && bus.s + 1500 < this.total - 100) { a.s = bus.s + 700 + R() * 900; a.lat = a.tlat = (R() - 0.5) * road.H * 2.4; }
      a.timer -= dt;
      if (a.scared > 0) a.scared -= dt;
      if (a.timer <= 0) { a.timer = 4 + R() * 8; a.tlat = (R() - 0.5) * road.H * 2.4; }
      if (bus.horn && Math.abs(a.s - bus.s) < 45) { a.tlat = Math.sign(a.lat || 1) * (road.H + 5); a.scared = 3; a.timer = 12; }
      const dl = a.tlat - a.lat; const sp = a.scared > 0 ? 2.2 : 0.35;
      a.lat += clamp(dl, -sp * dt, sp * dt);
      road.pointAt(a.s, a.lat, P);
      a.mesh.position.set(P.x, P.y + 0.05, P.z);
      a.mesh.rotation.y = Math.abs(dl) > 0.05 ? P.h + (dl > 0 ? -Math.PI / 2 : Math.PI / 2) : P.h + a.heading;
    }
  }

  // put the mesh on the road (grade, braking dip, a little yaw while changing lane) and drive its lamps
  place(o, dt) {
    const road = this.road, P = this.pos;
    const wob = o.type === 'auto' || o.type === 'bike' ? Math.sin((o.wob += dt * 0.8)) * 0.12 : 0;
    road.pointAt(o.s, o.lat + wob, P);
    o.mesh.position.set(P.x, P.y + 0.04, P.z);
    const ya = road.pointAt(o.s + 2, o.lat, this.pos2).y, yb2 = road.pointAt(o.s - 2, o.lat, this.pos2).y;
    const slope = -o.dir * Math.atan2(ya - yb2, 4);
    const yawLc = o.v > 0.5 ? clamp((o.tlat - o.lat) * 0.06, -0.12, 0.12) * o.dir : 0;
    o.mesh.rotation.set(slope + o.pitch, P.h + (o.dir < 0 ? Math.PI : 0) + yawLc, o.type === 'bike' ? -Math.cos(o.wob) * 0.06 : 0);
    const ud = o.mesh.userData;
    if (ud.wheels && o.v > 0) for (const w of ud.wheels) w.children[0].rotation.x += (o.v * dt) / w.userData.r;
    if (ud.lamps) {
      ud.lamps.tail.color.setHex(o.brk > 0 ? 0xff2418 : this.ctx.night ? 0x8a0a0a : 0x4a0505);
      if (o.blink > 0) o.blink -= dt;
      const ph = (this.t % 0.8) < 0.4, on = o.blink > 0 && ph, hz = (o.hazard || (o.bstop && o.v < 0.2)) && ph;
      ud.lamps.indL.color.setHex((on && !o.blinkR) || hz ? 0xffa000 : 0x5a3600);
      ud.lamps.indR.color.setHex((on && o.blinkR) || hz ? 0xffa000 : 0x5a3600);
    }
  }

  collide(bus, onHit) {
    for (const o of this.list) {
      if (Math.abs(o.s - bus.s) < (bus.L + o.L) / 2 && Math.abs(o.lat - bus.lat) < (bus.W + o.W) / 2 - 0.15) {
        const rel = Math.abs(bus.v * bus.dirSign - o.v * o.dir);
        onHit(rel, o.type);
        if (o.parked) { bus.v *= -0.15; return true; }
        const side = Math.sign(o.s - bus.s || 1);
        o.s = bus.s + side * ((bus.L + o.L) / 2 + 1.5);
        if (side * bus.dirSign > 0 && o.dir === bus.dirSign) { o.v = Math.max(o.v, Math.abs(bus.v) + 3); o.stop = 0; }
        else { o.v = 0; o.stop = 2; }
        o.ovt = null; o.tlat = this.road.laneLat(o.dir, o.lane);
        return true;
      }
    }
    for (const p of this.peds) {
      if (!p.hit && Math.abs(p.s - bus.s) < bus.L / 2 + 0.3 && Math.abs(p.lat - bus.lat) < bus.W / 2 + 0.3 && Math.abs(bus.v) > 0.8) {
        p.hit = true; onHit(Math.abs(bus.v), 'person');
        p.lat += Math.sign(p.lat - bus.lat || 1) * 2; p.wait = 3;
        return true;
      }
    }
    for (const a of this.animals) {
      if (Math.abs(a.s - bus.s) < (bus.L + a.L) / 2 && Math.abs(a.lat - bus.lat) < (bus.W + a.W) / 2) {
        onHit(Math.abs(bus.v), 'animal');
        a.s += Math.sign(a.s - bus.s || 1) * 3; a.tlat = Math.sign(a.lat || 1) * (this.road.H + 6); a.scared = 4;
        return true;
      }
    }
    return false;
  }
}
