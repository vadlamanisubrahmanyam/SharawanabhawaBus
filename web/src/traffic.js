// AI traffic in road space (s, lateral) + roaming animals.
import { buildVehicle, buildAnimal } from './models.js';
import { rng, clamp } from './util.js';
import { DS } from './road.js';

export class Traffic {
  constructor(scene, road, ctx) {
    this.scene = scene; this.road = road; this.ctx = ctx;
    this.R = rng(ctx.seed * 13 + 5);
    this.list = []; this.animals = [];
    this.max = { off: 0, low: 8, med: 16, high: 26 }[ctx.density] ?? 16;
    this.total = (road.N - 1) * DS;
    this.limit = road.def.limit / 3.6;
    this.pos = {}; this.pos2 = {}; this.t = 0;
    this.spawnTimer = 0;
    const india = ctx.country.autos;
    const t = road.type;
    if (india) this.mix = t === 'expressway' ? [['car', 45], ['suv', 15], ['truck', 25], ['bus', 15]] : t === 'city' ? [['car', 30], ['auto', 30], ['bike', 25], ['bus', 10], ['truck', 5]] : [['car', 30], ['auto', 12], ['bike', 18], ['truck', 28], ['bus', 12]];
    else this.mix = t === 'city' ? [['car', 60], ['suv', 20], ['bus', 12], ['bike', 8]] : [['car', 50], ['suv', 22], ['truck', 22], ['bus', 6]];
    if (ctx.country.cattle && ['village', 'highway', 'desert', 'ghat'].includes(t)) {
      const n = t === 'village' ? 9 : 5;
      for (let i = 0; i < n; i++) this.addAnimal(t === 'desert' ? 'camel' : 'cow', 200 + this.R() * (this.total - 300));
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
  spawn(busS, prefill) {
    const R = this.R, road = this.road;
    const dir = R() < 0.5 ? 1 : -1;
    const lane = Math.floor(R() * road.lanes);
    let s;
    if (prefill) s = busS + (R() * 700 - 200);
    else s = dir > 0 ? (R() < 0.7 ? busS + 350 + R() * 120 : busS - 220 - R() * 40) : busS + 380 + R() * 120;
    if (s < 10 || s > this.total - 10) return;
    if (Math.abs(s - busS) < 40) return;
    const lat = road.laneLat(dir, lane);
    for (const o of this.list) if (o.dir === dir && Math.abs(o.lat - lat) < 1.5 && Math.abs(o.s - s) < 25) return;
    const type = this.pickType();
    const mesh = buildVehicle(type, R, this.ctx.country.truckArt, this.ctx.night); this.scene.add(mesh);
    const f = type === 'truck' ? 0.7 : type === 'auto' ? 0.55 : type === 'bus' ? 0.8 : type === 'bike' ? 0.85 : 0.88 + R() * 0.2;
    const vmax = type === 'auto' ? Math.min(this.limit * f, 13) : this.limit * f;
    this.list.push({ mesh, type, dir, lane, lat, tlat: lat, s, v: vmax * 0.8, vmax, L: mesh.userData.L, W: mesh.userData.W, stop: 0, honk: 0, pitch: 0, brk: 0, blink: 0, blinkR: false, wob: R() * 6.28 });
  }
  clear() { for (const o of this.list) this.scene.remove(o.mesh); this.list = []; }

  update(dt, bus, toll, audio) {
    const road = this.road, P = this.pos;
    this.t += dt;
    if (this.max > 0) {
      this.spawnTimer -= dt;
      if (this.list.length < this.max && this.spawnTimer <= 0) { this.spawn(bus.s, this.list.length < this.max * 0.5 && bus.v < 1); this.spawnTimer = 0.35; }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const o = this.list[i];
      // leader search
      let gap = 1e9, leadV = 0;
      for (const q of this.list) {
        if (q === o || q.dir !== o.dir || Math.abs(q.lat - o.lat) > 2.2) continue;
        const d = (q.s - o.s) * o.dir - (q.L + o.L) / 2;
        if (d > -0.5 && d < gap) { gap = d; leadV = q.v; }
      }
      // the player's bus is an obstacle too
      // same-direction traffic keeps a safety margin; oncoming traffic only stops if the bus is really in its lane
      const margin = o.dir === bus.dirSign ? 0.4 : -0.15;
      if (Math.abs(bus.lat - o.lat) < (bus.W + o.W) / 2 + margin) {
        const d = (bus.s - o.s) * o.dir - (bus.L + o.L) / 2;
        if (d > -1 && d < gap) { gap = d; leadV = Math.max(0, bus.v * o.dir * bus.dirSign); if (d < 25 && o.honk <= 0 && bus.v < 1) { o.honk = 6; } }
      }
      // oncoming traffic squeezes toward its own road edge to let the bus through bends
      const home = road.laneLat(o.dir, o.lane);
      if (o.dir !== bus.dirSign && Math.abs((bus.s - o.s) * o.dir) < 45 && Math.abs(bus.lat - home) < (bus.W + o.W) / 2 + 0.6) {
        o.tlat = home + Math.sign(home) * Math.min(1.3, road.H - Math.abs(home) - o.W / 2 + 0.3);
      } else if (o.tlat !== home && o.dir !== bus.dirSign) o.tlat = home;
      for (const a of this.animals) {
        if (Math.abs(a.lat - o.lat) > 1.8) continue;
        const d = (a.s - o.s) * o.dir - 2;
        if (d > 0 && d < gap) { gap = d; leadV = 0; }
      }
      const ki = clamp(Math.floor(o.s / DS), 0, road.N - 1);
      let k = 0; for (let j = -6; j <= 12; j++) { const q = clamp(ki + j * o.dir, 0, road.N - 1); k = Math.max(k, Math.abs(road.k[q])); }
      let target = Math.min(o.vmax, k > 1e-4 ? Math.sqrt(3.2 / k) : 99);
      if (toll && o.dir > 0) { const dd = toll.s - o.s; if (dd > -6 && dd < 60) target = Math.min(target, 4 + Math.max(0, dd - 10) * 0.2); }
      const safe = 6 + o.v * 1.4;
      if (gap < safe) {
        target = Math.min(target, leadV + (gap - 4) * 0.4);
        // overtake on multi-lane roads
        if (road.lanes > 1 && gap < safe * 0.8 && o.v < o.vmax * 0.8) {
          const nl = o.lane === 0 ? 1 : 0, nlat = road.laneLat(o.dir, nl);
          let clear = true; for (const q of this.list) if (q !== o && q.dir === o.dir && Math.abs(q.lat - nlat) < 1.8 && Math.abs(q.s - o.s) < 22) { clear = false; break; }
          if (Math.abs(bus.lat - nlat) < 2.5 && Math.abs(bus.s - o.s) < 22) clear = false;
          if (clear) { o.blink = 2.6; o.blinkR = (nlat - o.lat) * o.dir > 0; o.lane = nl; o.tlat = nlat; }
        }
      }
      if (o.stop > 0) { o.stop -= dt; target = 0; }
      target = Math.max(0, target);
      const acc = target > o.v ? 1.8 : -6.5, v0 = o.v;
      o.v = target > o.v ? Math.min(target, o.v + acc * dt) : Math.max(target, o.v + acc * dt);
      const a = (o.v - v0) / Math.max(dt, 1e-3);
      o.brk = a < -0.6 || (o.v < 0.2 && target < 0.1) ? 0.35 : o.brk - dt;
      o.pitch += ((a < -1 ? 0.028 : a > 0.6 ? -0.01 : 0) - o.pitch) * Math.min(1, dt * 4);
      o.lat += (o.tlat - o.lat) * Math.min(1, dt * 0.9);
      o.s += o.v * o.dir * dt;
      if (o.honk > 0) { if (o.honk > 5.9 && audio) audio.blip(o.type === 'truck' ? 220 : 460, 0.35, 'square', 0.06); o.honk -= dt; }
      if (o.s < 2 || o.s > this.total - 2 || o.s < bus.s - 300 || o.s > bus.s + 600) { this.scene.remove(o.mesh); this.list.splice(i, 1); continue; }
      const wob = o.type === 'auto' || o.type === 'bike' ? Math.sin((o.wob += dt * 0.8)) * 0.12 : 0;
      road.pointAt(o.s, o.lat + wob, P);
      o.mesh.position.set(P.x, P.y + 0.04, P.z);
      // follow the road grade, dip on braking, squat on acceleration
      const Pa = road.pointAt(o.s + 2, o.lat, this.pos2), ya = Pa.y, yb2 = road.pointAt(o.s - 2, o.lat, this.pos2).y;
      const slope = -o.dir * Math.atan2(ya - yb2, 4);
      o.mesh.rotation.set(slope + o.pitch, P.h + (o.dir < 0 ? Math.PI : 0) + (o.tlat - o.lat) * 0.05 * o.dir, o.type === 'bike' ? -Math.cos(o.wob) * 0.06 : 0);
      const ud = o.mesh.userData;
      if (ud.wheels) for (const w of ud.wheels) w.children[0].rotation.x += (o.v * dt) / w.userData.r;
      if (ud.lamps) {
        ud.lamps.tail.color.setHex(o.brk > 0 ? 0xff2418 : this.ctx.night ? 0x8a0a0a : 0x4a0505);
        if (o.blink > 0) o.blink -= dt;
        const on = o.blink > 0 && (this.t % 0.8) < 0.4;
        ud.lamps.indL.color.setHex(on && !o.blinkR ? 0xffa000 : 0x5a3600);
        ud.lamps.indR.color.setHex(on && o.blinkR ? 0xffa000 : 0x5a3600);
      }
    }
    // animals wander, scared by horn
    for (const a of this.animals) {
      a.timer -= dt;
      if (a.scared > 0) a.scared -= dt;
      if (a.timer <= 0) { a.timer = 4 + this.R() * 8; a.tlat = (this.R() - 0.5) * road.H * 2.4; }
      if (bus.horn && Math.abs(a.s - bus.s) < 45) { a.tlat = Math.sign(a.lat || 1) * (road.H + 5); a.scared = 3; a.timer = 12; }
      const dl = a.tlat - a.lat; const sp = a.scared > 0 ? 2.2 : 0.35;
      a.lat += clamp(dl, -sp * dt, sp * dt);
      road.pointAt(a.s, a.lat, P);
      a.mesh.position.set(P.x, P.y + 0.05, P.z);
      a.mesh.rotation.y = Math.abs(dl) > 0.05 ? P.h + (dl > 0 ? -Math.PI / 2 : Math.PI / 2) : P.h + a.heading;
    }
  }

  collide(bus, onHit) {
    for (const o of this.list) {
      if (Math.abs(o.s - bus.s) < (bus.L + o.L) / 2 && Math.abs(o.lat - bus.lat) < (bus.W + o.W) / 2 - 0.15) {
        const rel = Math.abs(bus.v * bus.dirSign - o.v * o.dir);
        onHit(rel, o.type);
        // move the vehicle clear of the bus so one bump doesn't turn into repeated crashes
        const side = Math.sign(o.s - bus.s || 1);
        o.s = bus.s + side * ((bus.L + o.L) / 2 + 1.5);
        if (side * bus.dirSign > 0 && o.dir === bus.dirSign) { o.v = Math.max(o.v, Math.abs(bus.v) + 3); o.stop = 0; }
        else { o.v = 0; o.stop = 2; }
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
