// Core simulation: scene, bus physics, cameras, mirrors, weather, career gameplay.
import * as THREE from 'three';
import { Road, DS } from './road.js';
import { buildScenery } from './scenery.js';
import { buildBus, buildPerson, drawDash } from './models.js';
import { setVehicleQuality } from './vehicles.js';
import { terminusSpots, TERM } from './terminus.js';
import { Traffic } from './traffic.js';
import { ROAD_TYPES, BUSES, WEATHERS, TIMES } from './data.js';
import { rng, hashStr, clamp, lerp } from './util.js';

const G = 9.81;
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

export class Game {
  constructor(canvas, ui, audio, store) {
    this.canvas = canvas; this.ui = ui; this.audio = audio; this.store = store;
    this.running = false; this.paused = false;
    this.clock = new THREE.Clock();
    this.view = store.d.settings.camera || 'cockpit';
    this.lookYaw = 0; this.lookPitch = 0;
    this.makeRenderer();
    window.addEventListener('resize', () => this.resize());
    const loop = () => { requestAnimationFrame(loop); this.frame(); };
    requestAnimationFrame(loop);
  }

  makeRenderer() {
    const q = this.store.d.settings.quality;
    if (this.renderer) { this.renderer.dispose(); }
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'low' ? 0.75 : q === 'high' ? 1.75 : 1.15));
    this.renderer.shadowMap.enabled = q === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2400);
    // mirrors
    const mw = q === 'low' ? 192 : 320;
    this.mirrorRT = [0, 1].map(() => new THREE.WebGLRenderTarget(mw, Math.round(mw * 0.62)));
    this.mirrorCam = [0, 1].map(() => new THREE.PerspectiveCamera(38, 1.6, 0.5, 600));
    this.overlay = new THREE.Scene();
    this.ortho = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    this.mirrorQuads = this.mirrorRT.map((rt) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 1.12), new THREE.MeshBasicMaterial({ color: 0x111111 }));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: rt.texture, side: THREE.DoubleSide }));
      m.scale.x = -1; m.position.z = 0.01; g.add(frame, m); this.overlay.add(g); return g;
    });
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.ortho.right = w; this.ortho.top = h; this.ortho.updateProjectionMatrix();
    // mirrors sit in a strip under the top HUD row, either side of the centre
    const mw = Math.min(w * 0.17, 230), mh = mw * 0.62, y = h - 52 - mh / 2;
    this.mirrorQuads[0].position.set(w / 2 - mw / 2 - 8, y, 0); this.mirrorQuads[0].scale.set(mw, mh, 1);
    this.mirrorQuads[1].position.set(w / 2 + mw / 2 + 8, y, 0); this.mirrorQuads[1].scale.set(mw, mh, 1);
  }

  dispose() {
    if (!this.scene) return;
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    });
    if (this.envRT) { this.envRT.dispose(); this.envRT = null; }
    this.scene = null;
  }

  // ---------------------------------------------------------------- start
  start(cfg) {
    this.dispose();
    const st = this.store.d, set = st.settings;
    this.cfg = cfg;
    const country = cfg.country, typeDef = ROAD_TYPES[cfg.roadType];
    const seed = hashStr((cfg.route ? cfg.route.id : 'free') + cfg.roadType + (cfg.seedSalt || ''));
    const side = set.drive === 'auto' ? country.side : set.drive; // auto | left | right
    this.lht = side === 'left';
    this.scene = new THREE.Scene();
    setVehicleQuality(set.quality);
    const road = this.road = new Road(cfg.roadType, typeDef, seed, side);
    road.flats = terminusSpots(road).map((s) => ({ s, half: TERM.half, depth: TERM.depth, side: road.fwdSign }));
    road.buildMeshes(this.scene, set.quality);
    const route = cfg.route || { from: 'Depot', to: 'Terminus', stops: ['Depot', 'Market', 'Junction', 'Temple Road', 'Terminus'] };
    this.route = route;
    this.world = buildScenery(this.scene, road, { quality: set.quality, country, route, seed, india: country.autos, night: cfg.time !== 'day' });
    this.setupSky(cfg.weather, cfg.time, typeDef);
    // bus
    this.busDef = BUSES.find((b) => b.id === cfg.busId);
    const liv = this.store.livery(cfg.busId);
    this.bus = buildBus(this.busDef, liv, { lht: this.lht, dest: route.to, garland: country.autos });
    this.scene.add(this.bus);
    this.addDoor();
    this.headlight = new THREE.SpotLight(0xfff1d0, 0, 140, 0.45, 0.6, 0.6);
    this.headlight.position.set(0, 1.2, this.busDef.len / 2 + 0.3);
    this.headTarget = new THREE.Object3D(); this.headTarget.position.set(0, 0, 40);
    this.bus.add(this.headlight, this.headTarget); this.headlight.target = this.headTarget;
    // initial state
    const s0 = this.world.stops[0].s - 4;
    const P = road.pointAt(s0, this.world.stops[0].bayLat + 0.2 * road.fwdSign);
    const d = this.busDef;
    this.b = {
      x: P.x, z: P.z, y: P.y, yaw: P.h, v: 0, steer: 0, gear: 'D', rpm: 700, gearNo: 1,
      pitch: 0, roll: 0, bounce: 0, bounceV: 0, fuel: cfg.freeFuel ? 1 : 0.75,
      damage: st.damage || 0, s: s0, lat: 0, i: -1, dirSign: 1, L: d.len, W: d.wid, horn: false,
      doors: false, doorT: 0, lights: cfg.time !== 'day', ind: 0, hazard: false, wipers: cfg.weather === 'rain' || cfg.weather === 'snow', wiperT: 0,
      handbrake: false, accel: 0, latAcc: 0, offroad: false, engineOn: true,
    };
    // gameplay
    const g = this.g = {
      t: 0, clockH: TIMES[cfg.time].hour, money0: st.money,
      fares: 0, fines: 0, tolls: 0, fuelCost: 0, bonus: 0, pax: [], boarded: 0, alighted: 0,
      comfort: 100, nextStop: 0, served: [], arrival: [], boarding: null, msgs: [],
      wrongT: 0, speedT: 0, finished: false, hits: 0, lightsWarned: false, cash: 0, ontime: 0, late: 0, missed: 0,
    };
    const avg = typeDef.limit / 3.6 * (['ghat', 'snow', 'village', 'city'].includes(cfg.roadType) ? 0.42 : 0.55);
    this.sched = this.world.stops.map((s, k) => 25 + (s.s - this.world.stops[0].s) / avg + k * 25);
    // waiting passengers
    const R = rng(seed + 99);
    this.people = [];
    this.world.stops.forEach((stp, k) => {
      const n = k === this.world.stops.length - 1 ? 0 : Math.round(4 + R() * (k === 0 ? 14 : 9));
      stp.waiting = [];
      for (let q = 0; q < n; q++) {
        const p = buildPerson(R);
        const loc = new THREE.Vector3((R() - 0.5) * 4.5, 0.12, -0.2 + (R() - 0.5) * 1.6);
        p.position.copy(stp.group.localToWorld(loc)); p.rotation.y = stp.group.rotation.y + (R() - 0.5);
        this.scene.add(p); stp.waiting.push(p);
      }
    });
    this.traffic = new Traffic(this.scene, road, { seed, density: cfg.density || set.density, country, night: this.dark });
    for (let k = 0; k < 40; k++) this.traffic.update(0.05, { s: this.b.s, lat: 999, v: 0, W: 0, L: 0, dirSign: 1, horn: false }, null, null);
    this.weather = cfg.weather; this.makeParticles(cfg.weather);
    this.view = set.camera || 'cockpit';
    this.camPos = null; this.cine = null;
    this.running = true; this.paused = false;
    this.clock.getDelta();
    this.toast(`${route.from} → ${route.to}`, 3);
    if (this.b.damage >= 70) this.toast('Your bus is badly damaged — repair it in the Garage', 4, 'bad');
    this.toast(this.cfg.mode === 'career' ? 'Open the doors (O / 🚪) to board passengers' : 'Free drive — enjoy the road!', 4);
  }

  addDoor() {
    const d = this.busDef, side = this.lht ? 1 : -1;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.05, d.hei - 0.75, 1.0), new THREE.MeshStandardMaterial({ color: 0x0d141b, metalness: 0.85, roughness: 0.08 }));
    door.position.set(side * (d.wid / 2 + 0.02), (d.hei - 0.75) / 2 + 0.45, d.len / 2 - 1.3);
    this.bus.userData.ext.add(door);
    this.door = door; this.doorBase = door.position.clone(); this.doorSide = side;
  }

  setupSky(weather, time, typeDef) {
    const scn = this.scene, W = WEATHERS[weather];
    const night = time === 'night', dusk = time === 'dusk';
    let sky = new THREE.Color(night ? 0x0a1022 : dusk ? 0xf0a070 : 0x8ec5ee);
    let fogC = new THREE.Color(night ? 0x0b0f1a : dusk ? 0xd89a78 : 0xc8dceb);
    if (weather === 'rain') { sky.lerp(new THREE.Color(0x6a7178), 0.7); fogC.lerp(new THREE.Color(0x7a8188), 0.7); }
    if (weather === 'fog' || weather === 'snow') { sky.lerp(new THREE.Color(0xc0c4c8), 0.8); fogC.lerp(new THREE.Color(0xc4c8cc), 0.85); }
    if (night) { sky.multiplyScalar(weather === 'clear' ? 1 : 0.5); fogC.copy(sky); }
    if (typeDef.biome === 'desert' && !night) fogC.lerp(new THREE.Color(0xe8d5b0), 0.4);
    const q = this.store.d.settings.quality;
    const far = (q === 'low' ? 450 : q === 'high' ? 1300 : 800) * W.fog;
    scn.fog = new THREE.Fog(fogC, Math.min(60, far * 0.2), far);
    this.camera.far = far * 1.3 + 100; this.camera.updateProjectionMatrix();
    // sky dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: sky.clone().multiplyScalar(night ? 0.6 : 0.85) }, bot: { value: fogC } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bot; varying vec3 vP; void main(){ float t = clamp(vP.y*1.6+0.05,0.0,1.0); gl_FragColor = vec4(mix(bot, top, t),1.0); }',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 12), skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false;
    scn.add(this.sky);
    scn.background = fogC;
    if (night && weather === 'clear') {
      const n = 600, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, b = Math.random() * 1.3 + 0.08; pos.set([Math.cos(a) * Math.cos(b) * 950, Math.sin(b) * 950, Math.sin(a) * Math.cos(b) * 950], i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }));
      this.sky.add(this.stars);
    }
    const hemiI = night ? 0.35 : dusk ? 1.3 : weather === 'clear' ? 1.9 : 1.6;
    this.hemi = new THREE.HemisphereLight(night ? 0x4060a0 : 0xdde8ff, night ? 0x101010 : 0x6b5a40, hemiI);
    scn.add(this.hemi);
    const sunI = night ? 0.25 : dusk ? 1.4 : weather === 'clear' ? 2.6 : 0.9;
    this.sun = new THREE.DirectionalLight(night ? 0x8090c0 : dusk ? 0xffb070 : 0xfff4e0, sunI);
    this.sunOff = dusk ? new THREE.Vector3(-120, 40, 60) : new THREE.Vector3(60, 110, 40);
    if (this.renderer.shadowMap.enabled) {
      this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
      const c = this.sun.shadow.camera; c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 10; c.far = 300;
      this.sun.shadow.bias = -0.0008;
    }
    scn.add(this.sun, this.sun.target);
    this.night = night; this.dark = night || dusk;
    this.makeEnv(sky, fogC, night, dusk, weather);
    if (this.world.lampsMat) this.world.lampsMat.color.set(night || dusk ? 0xfff0b0 : 0x999988);
  }

  // sky environment for reflections on paint, glass and chrome
  makeEnv(sky, fogC, night, dusk, weather) {
    const es = new THREE.Scene();
    const sunDir = (dusk ? new THREE.Vector3(-120, 40, 60) : new THREE.Vector3(60, 110, 40)).normalize();
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: sky.clone().multiplyScalar(night ? 0.5 : 1.1) }, hor: { value: fogC.clone().multiplyScalar(night ? 0.6 : 1.25) }, gnd: { value: new THREE.Color(night ? 0x050505 : 0x6b665e) }, sd: { value: sunDir }, sc: { value: new THREE.Color(dusk ? 0xffa060 : 0xfff2dd).multiplyScalar(night ? 0 : weather === 'clear' ? 30 : 4) } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top, hor, gnd, sd, sc; varying vec3 vD; void main(){ vec3 d = normalize(vD); float y = d.y; vec3 c = y > 0.0 ? mix(hor, top, pow(clamp(y*1.4,0.0,1.0),0.6)) : mix(hor*0.7, gnd, clamp(-y*6.0,0.0,1.0)); c += sc * pow(max(dot(d, sd), 0.0), 900.0) + sc * 0.02 * pow(max(dot(d, sd), 0.0), 8.0); gl_FragColor = vec4(c, 1.0); }',
    });
    es.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), mat));
    const pm = new THREE.PMREMGenerator(this.renderer);
    if (this.envRT) this.envRT.dispose();
    this.envRT = pm.fromScene(es, 0.02);
    pm.dispose(); mat.dispose();
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = night ? 0.35 : dusk ? 0.8 : 1;
  }

  makeParticles(weather) {
    this.particles = null;
    if (weather !== 'rain' && weather !== 'snow') return;
    const n = weather === 'rain' ? 1800 : 1400;
    const rain = weather === 'rain';
    const pos = new Float32Array(n * (rain ? 6 : 3));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.pData = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.pData[i * 3] = (Math.random() - 0.5) * 70; this.pData[i * 3 + 1] = Math.random() * 30; this.pData[i * 3 + 2] = (Math.random() - 0.5) * 70; }
    const m = rain ? new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xaab4c0, transparent: true, opacity: 0.55 }))
      : new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.18, transparent: true, opacity: 0.9 }));
    m.frustumCulled = false;
    this.scene.add(m); this.particles = m; this.pN = n; this.pRain = rain;
  }

  toast(text, dur = 2.5, kind = '') { this.ui.toast(text, dur, kind); }

  money(delta, reason) {
    this.store.d.money += delta;
    if (delta > 0) this.g.cash += delta;
    if (reason) this.toast((delta >= 0 ? '+' : '−') + this.ui.fmt(Math.abs(delta)) + '  ' + reason, 2.2, delta >= 0 ? 'good' : 'bad');
  }

  // ---------------------------------------------------------------- frame
  frame() {
    let dt = Math.min(0.05, this.clock.getDelta());
    if (!this.running || !this.scene) return;
    if (this.paused) { this.audio.update(0, 0, 0, false, false, true); this.render(); return; }
    const sub = 2; for (let k = 0; k < sub; k++) this.physics(dt / sub);
    this.gameplay(dt);
    this.traffic.update(dt, this.b, this.world.tolls[0] && !this.world.tolls[0].passed ? this.world.tolls[0] : null, this.audio);
    this.traffic.collide(this.b, (rel, type) => this.crash(rel, type));
    this.animate(dt);
    this.updateCamera(dt);
    this.render();
    this.ui.hud(this, dt);
  }

  // ---------------------------------------------------------------- physics
  physics(dt) {
    const b = this.b, d = this.busDef, road = this.road, inp = this.ui.input;
    const W = WEATHERS[this.weather];
    // steering
    const maxSteer = 0.62;
    const steerIn = clamp(inp.steer, -1, 1);
    const target = steerIn * maxSteer * (1 / (1 + Math.abs(b.v) / 30));
    b.steer += clamp(target - b.steer, -1.6 * dt, 1.6 * dt);
    // longitudinal
    let thr = b.engineOn && b.fuel > 0 ? inp.throttle : 0;
    if (b.gear === 'N') thr = 0;
    const top = d.top / 3.6 * (b.gear === 'R' ? 0.18 : 1);
    const dir = b.gear === 'R' ? -1 : 1;
    const sp = Math.abs(b.v);
    let a = 0;
    if (thr > 0) {
      const same = Math.sign(b.v) === dir || sp < 0.3;
      if (same) a += dir * thr * d.accel * 1.45 * Math.max(0, 1 - Math.pow(sp / top, 1.6));
      else a += -Math.sign(b.v) * thr * 3.5;
    }
    const grip = this.road.def.grip * W.grip * d.grip * (b.offroad ? 0.75 : 1);
    const brakeA = inp.brake * 7.0 * Math.min(1, grip + 0.15) + (inp.handbrake || b.handbrake ? 4 : 0);
    // slope
    const slope = Math.sin(b.pitch);
    a -= G * slope * 0.95;
    a -= Math.sign(b.v) * (0.12 + 0.00035 * b.v * b.v + (b.offroad ? 1.4 : 0));
    if (b.doors) a = Math.min(a, 0) * (sp > 0.2 ? 1 : 0) - Math.sign(b.v) * 2;
    let nv = b.v + a * dt;
    if (brakeA > 0) { const dv = brakeA * dt; nv = Math.abs(nv) <= dv ? 0 : nv - Math.sign(nv) * dv; }
    if (Math.sign(nv) !== Math.sign(b.v) && b.v !== 0 && thr === 0) nv = 0;
    if (thr === 0 && Math.abs(nv) < 0.05 && Math.abs(slope) < 0.03) nv = 0;
    b.accel = (nv - b.v) / dt; b.v = nv;
    // yaw (bicycle model, understeer at the grip limit)
    const wb = d.len * 0.55;
    let yawRate = -(b.v * Math.tan(b.steer)) / wb;
    const latA = b.v * yawRate;
    const maxLat = G * 0.62 * grip;
    if (Math.abs(latA) > maxLat) { yawRate *= maxLat / Math.abs(latA); b.skid = true; } else b.skid = false;
    b.latAcc = latA;
    b.yaw += yawRate * dt;
    b.x += Math.sin(b.yaw) * b.v * dt; b.z += Math.cos(b.yaw) * b.v * dt;
    // road space
    const pr = road.project(b.x, b.z, b.i);
    b.i = pr.i; b.s = pr.s; b.lat = pr.lat;
    b.dirSign = Math.cos(b.yaw - pr.h) >= 0 ? 1 : -1;
    // limits / barriers
    const H = road.H, hw = d.wid / 2, rails = road.def.rails;
    let lo = -H - 35, hi = H + 35;
    if (rails === 'both') { lo = -H - 0.2 + hw; hi = H + 0.2 - hw; }
    else if (rails === 'drop' || rails === 'sea') { lo = -H - 0.3 + hw; hi = rails === 'sea' ? H + 30 : H + 2.5; }
    else if (rails === 'kerb') { lo = -H - 0.6 + hw; hi = H + 0.6 - hw; }
    // fuel station forecourt / bus-stop pad is drivable on the curb side
    if (road.median > 1) { if (road.fwdSign < 0) hi = Math.min(hi, -road.median / 2 + 0.4 - hw); else lo = Math.max(lo, road.median / 2 - 0.4 + hw); }
    let pad = false;
    for (const f of this.world.fuels) if (Math.abs(b.s - f.s) < 16) { pad = true; if (road.fwdSign < 0) lo = Math.min(lo, -H - 16); else hi = Math.max(hi, H + 16); }
    for (const st of this.world.stops) if (Math.abs(b.s - st.s) < 16) { pad = true; if (road.fwdSign < 0) lo = Math.min(lo, -H - 2.6); else hi = Math.max(hi, H + 2.6); }
    let push = 0;
    if (b.lat < lo) push = lo - b.lat; else if (b.lat > hi) push = hi - b.lat;
    if (push !== 0) {
      const rx = -Math.cos(pr.h), rz = Math.sin(pr.h);
      b.x += rx * push; b.z += rz * push; b.lat += push;
      const angle = Math.sin(b.yaw - pr.h) * b.dirSign;
      const impact = Math.abs(b.v * Math.sin(b.yaw - pr.h));
      b.yaw = lerp(b.yaw, pr.h + (b.dirSign < 0 ? Math.PI : 0) + (b.dirSign < 0 ? 0 : 0), 0.15);
      b.v *= 1 - Math.min(0.7, impact * 0.08 + 0.01);
      if (impact > 2.5) this.crash(impact, 'barrier'); else if (impact > 0.4 && Math.random() < 0.2) this.audio.bump(0.3);
      void angle;
    }
    // road ends
    const total = (road.N - 1) * DS;
    if (b.s > total - 6 && b.dirSign > 0 && b.v > 0) { b.v = 0; this.toast('End of road', 1.5); }
    if (b.s < 2 && b.dirSign < 0 && b.v > 0) b.v = 0;
    // height & pitch
    const ground = (x, z) => {
      const p = road.project(x, z, b.i);
      const al = Math.abs(p.lat);
      if (al <= H + 0.2 || (pad && al < H + 16 && road.fwdSign * p.lat > 0)) return p.y + 0.06;
      const th = road.terrainH(x, z);
      if (al < H + 5) return lerp(p.y + 0.06, Math.max(th, p.y - 0.9), (al - H) / 5);
      return th;
    };
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), hl = d.len * 0.4;
    const yf = ground(b.x + fx * hl, b.z + fz * hl), yr = ground(b.x - fx * hl, b.z - fz * hl);
    b.y = (yf + yr) / 2;
    b.pitch = Math.atan2(yf - yr, hl * 2);
    // the bus-stop bay and fuel forecourt are paved, so they don't count as off-road
    b.offroad = Math.abs(b.lat) > H + 0.5 && !(pad && road.fwdSign * b.lat > 0);
    // suspension & bumps
    const bumpy = (this.road.def.bump + (b.offroad ? 0.5 : 0)) * Math.min(1, sp / 15);
    if (Math.random() < bumpy * dt * 8) b.bounceV += (Math.random() - 0.5) * bumpy * 2;
    b.bounceV += (-90 * b.bounce - 9 * b.bounceV) * dt; b.bounce += b.bounceV * dt;
    b.roll = lerp(b.roll, clamp(b.latAcc * 0.012 * (d.decks === 2 ? 1.5 : 1), -0.07, 0.07), Math.min(1, dt * 4));
    b.pitchDyn = lerp(b.pitchDyn || 0, clamp(-b.accel * 0.006, -0.03, 0.03), Math.min(1, dt * 4));
    // gearbox & rpm (automatic)
    const kmh = sp * 3.6, step = d.top / 5.2;
    b.gearNo = b.gear === 'R' ? 1 : clamp(Math.floor(kmh / step) + 1, 1, 6);
    const frac = b.gear === 'R' ? kmh / 18 : (kmh - (b.gearNo - 1) * step) / step;
    const tr = b.gear === 'N' ? 700 + inp.throttle * 1800 : 750 + frac * 1500 + thr * 250;
    b.rpm = lerp(b.rpm, b.engineOn && b.fuel > 0 ? tr : 0, Math.min(1, dt * 6));
    // fuel
    if (!this.cfg.freeFuel) b.fuel = Math.max(0, b.fuel - dt * (0.00002 + thr * Math.max(2, sp) * 0.000105));
    if (b.fuel <= 0 && !this.g.outFuel) { this.g.outFuel = true; this.toast('Out of fuel! Call for help in the pause menu.', 4, 'bad'); }
  }

  crash(rel, type) {
    const g = this.g, b = this.b;
    if (g.crashCd > 0) return;
    g.crashCd = 1.2;
    const k = clamp(rel / 8, 0.1, 2.5);
    b.v *= type === 'barrier' ? 0.5 : 0.3;
    b.bounceV += 1.5 * k;
    const dmg = Math.round(2 + rel * (type === 'barrier' ? 0.5 : 0.9));
    b.damage = Math.min(100, b.damage + dmg);
    g.comfort = Math.max(0, g.comfort - 6 - rel * 1.5);
    g.hits++;
    this.audio.crash();
    this.ui.flash('rgba(255,40,40,0.35)');
    if (this.cfg.mode === 'career') {
      const fine = type === 'barrier' ? 0 : type === 'animal' ? 2000 : 1000 + Math.round(rel * 80);
      if (fine) { g.fines += fine; this.money(-fine, type === 'animal' ? 'Hit an animal!' : 'Collision fine'); }
      else this.toast('Scraped the barrier!', 1.5, 'bad');
    }
    if (b.damage >= 100 && !g.finished) { this.toast('Bus broke down! Trip abandoned.', 4, 'bad'); this.finish(true); }
  }

  // ---------------------------------------------------------------- gameplay
  gameplay(dt) {
    const b = this.b, g = this.g, road = this.road, W = this.world, inp = this.ui.input;
    g.t += dt; g.clockH = (g.clockH + dt / 3600) % 24;
    if (g.crashCd > 0) g.crashCd -= dt;
    const kmh = Math.abs(b.v) * 3.6, limit = road.def.limit;
    const career = this.cfg.mode === 'career';
    // comfort
    let dc = 0;
    if (b.accel < -3.2 && Math.abs(b.v) > 1) dc -= (Math.abs(b.accel) - 3.2) * 2.2 * dt;
    if (Math.abs(b.latAcc) > 2.6) dc -= (Math.abs(b.latAcc) - 2.6) * 2.4 * dt;
    if (b.skid) dc -= 3 * dt;
    if (b.doors && kmh > 4) { dc -= 6 * dt; if (!g.doorWarn) { g.doorWarn = true; this.toast('Close the doors while driving!', 2, 'bad'); this.audio.warn(); } } else g.doorWarn = false;
    if (kmh > limit * 1.12) { dc -= 0.8 * dt; g.speedT += dt; } else g.speedT = 0;
    if (b.offroad && kmh > 10) dc -= 1.5 * dt;
    g.comfort = clamp(g.comfort + dc + (dc === 0 ? 0.25 * dt : 0), 0, 100);
    // bumps: breakers & potholes
    for (const br of W.breakers) {
      const prev = br.prevSide ?? Math.sign(b.s - br.s);
      const now = Math.sign(b.s - br.s);
      if (now !== prev && Math.abs(b.lat) < road.H) {
        const k = clamp(kmh / 25, 0.2, 2.5); b.bounceV += 1.8 * k; this.audio.bump(k);
        if (kmh > 22) { g.comfort -= (kmh - 22) * 0.9; b.damage = Math.min(100, b.damage + (kmh - 22) * 0.08); this.toast('Speed breaker! Slow down', 1.5, 'bad'); }
      }
      br.prevSide = now;
    }
    for (const ph of W.potholes) {
      const near = Math.abs(b.s - ph.s) < 1.2 && Math.abs(Math.abs(b.lat - ph.lat) - b.W / 2 + 0.25) < ph.r + 0.3;
      if (near && !ph.hit) { ph.hit = true; const k = clamp(kmh / 30, 0.15, 2); b.bounceV += 1.1 * k; this.audio.bump(k * 0.8); g.comfort -= kmh > 25 ? 2 : 0.3; }
      if (!near) ph.hit = false;
    }
    // wrong side
    const wrong = road.fwdSign * b.lat < -1.0 && b.dirSign > 0 && kmh > 8;
    if (wrong) { g.wrongT += dt; if (g.wrongT > 4 && !g.wrongWarn) { g.wrongWarn = true; this.toast(this.lht ? 'Keep LEFT! You are on the wrong side' : 'Keep RIGHT! You are on the wrong side', 2.5, 'bad'); this.audio.warn(); } if (career && g.wrongT > 14) { g.wrongT = 4; g.fines += 500; this.money(-500, 'Wrong-side driving'); } }
    else { g.wrongT = 0; g.wrongWarn = false; }
    if (this.night && !b.lights && kmh > 10 && !g.lightsWarned) { g.lightsWarned = true; this.toast('It is dark — switch on headlights (L / 💡)', 3); }
    // speed cameras
    for (const c of W.cameras) {
      if (!c.fined && Math.abs(b.s - c.s) < 3) {
        c.fined = true;
        if (kmh > limit * 1.08) {
          this.ui.flash('rgba(255,255,255,0.8)');
          const fine = Math.round(500 + (kmh - limit) * 40);
          if (career) { g.fines += fine; this.money(-fine, `Speed camera: ${Math.round(kmh)} in ${limit} zone`); }
          else this.toast(`📸 Speed camera: ${Math.round(kmh)} km/h`, 2);
        }
      }
    }
    // toll plaza
    for (const t of W.tolls) {
      const ds = t.s - b.s;
      const inFwd = road.fwdSign * b.lat > 0;
      if (!t.paid && ds < 30 && ds > 0 && inFwd && kmh < 22) {
        t.paid = true;
        const fee = road.type === 'expressway' ? 320 : 155;
        if (career) { g.tolls += fee; this.money(-fee, 'Toll paid (FASTag)'); } else this.toast('Toll gate open', 1.5);
        this.audio.blip(1200, 0.12, 'sine', 0.1);
      }
      t.open = lerp(t.open, t.paid && ds > -25 ? 1 : t.paid ? 0 : 0, Math.min(1, dt * 2));
      if (t.paid && ds < -30) t.passed = true;
      for (const a of t.arms) a.piv.rotation.z = a.sgn * t.open * 1.35;
      if (!t.paid && !t.broken && ds < 1 && ds > -2 && inFwd) {
        t.broken = true; t.paid = true; this.crash(Math.abs(b.v), 'barrier');
        if (career) { g.fines += 1500; this.money(-1500, 'Broke the toll barrier!'); }
      }
    }
    // fuel station
    for (const f of W.fuels) {
      if (Math.abs(b.s - f.s) < 18 && road.fwdSign * b.lat > road.H - 3.5 && Math.abs(b.v) < 0.3 && b.fuel < 0.999) {
        const add = Math.min(1 - b.fuel, dt * 0.12);
        b.fuel += add; g.outFuel = false;
        const cost = add * 9000;
        if (career) { this.store.d.money -= cost; g.fuelCost += cost; }
        g.refuel = 0.3;
      }
    }
    if (g.refuel > 0) g.refuel -= dt;
    // ---- bus stops / passengers ----
    if (g.finished) return;
    const stops = W.stops;
    const st = stops[g.nextStop];
    if (!st) return;
    const atBay = Math.abs(b.s - st.s) < 11 && Math.abs(b.lat - st.bayLat) < 2.8 && Math.abs(b.v) < 0.4;
    if (atBay && b.doors) {
      if (!g.boarding) {
        g.boarding = { t: 0, alight: g.pax.filter((p) => p.dest === g.nextStop), stage: 0 };
        if (g.arrival[g.nextStop] === undefined) {
          g.arrival[g.nextStop] = g.t;
          if (career && g.nextStop > 0) {
            const late = g.t - this.sched[g.nextStop];
            if (late < 90) { const bonus = Math.round(150 * this.busDef.fare); g.bonus += bonus; g.ontime++; this.money(bonus, 'On time at ' + st.name); }
            else { g.late++; this.toast(`Late by ${Math.round(late / 60)}m ${Math.round(late % 60)}s at ${st.name}`, 2.5, 'bad'); }
          }
          this.audio.air();
        }
      }
      const bd = g.boarding;
      bd.t -= dt;
      if (bd.t <= 0) {
        if (bd.alight.length) {
          const p = bd.alight.pop(); g.pax.splice(g.pax.indexOf(p), 1); g.alighted++;
          this.walkOut(st); bd.t = 0.35;
        } else if (st.waiting.length && g.pax.length < this.busDef.seats && g.nextStop < stops.length - 1) {
          const person = st.waiting.pop();
          const dest = g.nextStop + 1 + Math.floor(Math.random() * (stops.length - 1 - g.nextStop));
          const dist = stops[dest].s - st.s;
          const fare = Math.round((10 + dist * 0.012) * this.busDef.fare * (this.road.def.limit >= 80 ? 1.4 : 1));
          g.pax.push({ dest, fare }); g.boarded++;
          if (career) { g.fares += fare; this.store.d.money += fare; this.audio.cash(); this.ui.ticket(fare, stops[dest].name); }
          this.walkIn(person); bd.t = 0.45;
        } else if (!bd.done) {
          bd.done = true;
          if (g.nextStop === stops.length - 1) { this.toast('Terminus reached — all passengers off!', 3, 'good'); this.finish(false); return; }
          this.toast('Boarding complete — close doors & depart', 2.2, 'good');
        }
      }
    }
    // departed after boarding?
    if (g.boarding && !b.doors && (b.s - st.s > 14 || (g.boarding.done && Math.abs(b.v) > 2))) {
      g.served[g.nextStop] = true; g.nextStop++; g.boarding = null;
      if (stops[g.nextStop]) this.toast('Next stop: ' + stops[g.nextStop].name, 2.5);
    }
    // missed stop
    if (b.s - st.s > 30 && !g.boarding && b.dirSign > 0) {
      if (g.nextStop === stops.length - 1) return; // can reverse back to terminus
      g.missed++;
      if (career) { g.comfort -= 8; this.toast('Missed stop: ' + st.name + ' (passengers unhappy)', 3, 'bad'); }
      // waiting passengers left behind; riders for that stop alight late (no refund)
      g.pax = g.pax.filter((p) => p.dest !== g.nextStop);
      g.nextStop++;
      if (stops[g.nextStop]) this.toast('Next stop: ' + stops[g.nextStop].name, 2.5);
    }
  }

  doorWorld(out) {
    const d = this.busDef;
    out.set(this.doorSide * (d.wid / 2 + 0.5), 0.15, d.len / 2 - 1.3);
    return this.bus.localToWorld(out);
  }
  walkIn(person) { this.people.push({ m: person, to: this.doorWorld(new THREE.Vector3()), t: 0, mode: 'in' }); }
  walkOut(st) {
    const R = Math.random;
    const p = buildPerson(R); p.position.copy(this.doorWorld(new THREE.Vector3())); this.scene.add(p);
    const to = st.group.localToWorld(new THREE.Vector3((R() - 0.5) * 6, 0.1, -3 - R() * 3));
    this.people.push({ m: p, to, t: 0, mode: 'out' });
  }

  finish(broken) {
    const g = this.g; if (g.finished) return;
    g.finished = true;
    const st = this.store.d;
    const stars = clamp(Math.round(g.comfort / 20 * 2) / 2 - g.missed * 0.5, 0.5, 5);
    let tripBonus = 0, company = 0;
    if (this.cfg.mode === 'career' && !broken) {
      tripBonus = Math.round(stars * 300 * this.busDef.fare);
      company = Math.round(st.drivers * (g.fares * 0.35 + 400));
      st.money += tripBonus + company;
      st.stats.trips++;
      const prev = st.best[this.route.id] || 0; if (stars > prev) st.best[this.route.id] = stars;
      if (!st.driverRoutes.includes(this.route.id)) st.driverRoutes.push(this.route.id);
    }
    st.stats.km += Math.max(0, (this.b.s - this.world.stops[0].s) / 1000);
    st.stats.pax += g.boarded; st.stats.fines += g.fines;
    st.damage = Math.round(this.b.damage);
    this.store.save();
    setTimeout(() => this.ui.results(this, { stars, tripBonus, company, broken }), broken ? 1200 : 900);
  }

  // ---------------------------------------------------------------- animation
  animate(dt) {
    const b = this.b, bus = this.bus, ud = bus.userData, inp = this.ui.input;
    bus.position.set(b.x, b.y + b.bounce * 0.12, b.z);
    bus.rotation.set(0, 0, 0);
    tmpQ.setFromAxisAngle(tmpV.set(0, 1, 0), b.yaw); bus.quaternion.copy(tmpQ);
    bus.rotateX(-b.pitch - (b.pitchDyn || 0)); bus.rotateZ(b.roll);
    // wheels
    for (const w of ud.wheels) w.children.forEach((c) => (c.rotation.x += (b.v * dt) / 0.52));
    for (const w of ud.frontWheels) w.rotation.y = -b.steer;
    ud.steer.rotation.z = (b.steer / 0.62) * 7.0;
    // lights
    const blink = (this.g.t % 0.8) < 0.4;
    if (this.lastBlink !== blink && (b.ind || b.hazard)) { this.lastBlink = blink; this.audio.tick(); }
    const L = (b.hazard || b.ind === 1) && blink, Rr = (b.hazard || b.ind === 2) && blink;
    ud.indMat[0].color.set(L ? 0xffa000 : 0x553300); ud.indMat[1].color.set(Rr ? 0xffa000 : 0x553300);
    ud.tailMat.color.set(inp.brake > 0.05 ? 0xff2020 : b.lights ? 0x991010 : 0x550000);
    ud.headMat.color.set(b.lights ? 0xffffff : 0xb8b8a8);
    this.headlight.intensity = b.lights ? (this.night ? 60 : 15) : 0;
    if (ud.glows) { const on = b.lights && this.dark; ud.glows.forEach((s) => (s.visible = on)); }
    // doors
    b.doorT = clamp(b.doorT + (b.doors ? dt : -dt) * 2.5, 0, 1);
    this.door.position.copy(this.doorBase); this.door.position.x += this.doorSide * b.doorT * 0.12; this.door.position.z -= b.doorT * 0.95;
    // wipers
    if (b.wipers || b.wiperT % 1 > 0.02) b.wiperT += dt * 1.2;
    const wa = Math.abs(Math.sin(b.wiperT * Math.PI));
    ud.wipers.forEach((w) => (w.rotation.z = -1.35 + wa * 1.55));
    // dash
    this.dashT = (this.dashT || 0) - dt;
    if (this.dashT <= 0 && this.view === 'cockpit') {
      this.dashT = 0.1;
      drawDash(ud.dashTex, Math.abs(b.v) * 3.6, b.rpm, b.fuel, b.gear === 'D' ? String(b.gearNo) : b.gear, (b.ind === 1 || b.hazard ? 1 : 0) | (b.ind === 2 || b.hazard ? 2 : 0), b.lights);
    }
    // walking people
    for (let i = this.people.length - 1; i >= 0; i--) {
      const p = this.people[i];
      if (p.mode === 'in') this.doorWorld(p.to);
      tmpV.subVectors(p.to, p.m.position); tmpV.y = 0;
      const d = tmpV.length(); p.t += dt;
      if (d > 0.3) { tmpV.normalize(); p.m.position.addScaledVector(tmpV, Math.min(d, dt * 2.6)); p.m.rotation.y = Math.atan2(tmpV.x, tmpV.z); p.m.position.y = this.road.terrainH(p.m.position.x, p.m.position.z) * 0 + p.to.y + Math.abs(Math.sin(p.t * 9)) * 0.05; }
      if ((p.mode === 'in' && (d < 0.6 || p.t > 6)) || (p.mode === 'out' && (d < 0.4 || p.t > 7))) { this.scene.remove(p.m); this.people.splice(i, 1); }
    }
    // weather particles follow camera
    if (this.particles) {
      const pos = this.particles.geometry.attributes.position.array, c = this.camera.position, n = this.pN, pd = this.pData;
      const fall = this.pRain ? 22 : 2.2;
      for (let i = 0; i < n; i++) {
        let y = pd[i * 3 + 1] - fall * dt; if (y < -4) y += 30; pd[i * 3 + 1] = y;
        let x = pd[i * 3] + (this.pRain ? 0 : Math.sin(this.g.t + i) * dt * 0.6), z = pd[i * 3 + 2];
        pd[i * 3] = x;
        const wx = c.x + ((x - c.x % 70 + 105) % 70) - 35, wz = c.z + ((z - c.z % 70 + 105) % 70) - 35, wy = c.y + y - 8;
        if (this.pRain) { pos.set([wx, wy, wz, wx + b.v * 0.01, wy + 0.6, wz], i * 6); }
        else pos.set([wx, wy, wz], i * 3);
      }
      this.particles.geometry.attributes.position.needsUpdate = true;
    }
    if (this.sky) this.sky.position.copy(this.camera.position);
    this.sun.position.copy(bus.position).add(this.sunOff); this.sun.target.position.copy(bus.position);
    if (this.road.sea) this.road.sea.position.y = 0.5 + Math.sin(this.g.t * 0.6) * 0.08;
    // audio
    this.audio.update(b.rpm, inp.throttle, Math.abs(b.v) * 3.6, this.weather === 'rain', b.offroad, false);
    this.audio.horn(inp.horn, this.store.d.horn);
    b.horn = inp.horn;
  }

  // ---------------------------------------------------------------- camera
  cycleView(dir = 1) {
    const views = ['cockpit', 'chase', 'far', 'top', 'cinematic', 'passenger', 'bumper'];
    this.view = views[(views.indexOf(this.view) + dir + views.length) % views.length];
    this.lookYaw = 0; this.lookPitch = 0; this.camPos = null; this.cine = null;
    this.store.d.settings.camera = this.view;
    return this.view;
  }

  updateCamera(dt) {
    const cam = this.camera, bus = this.bus, b = this.b, d = this.busDef, ud = bus.userData;
    const inside = this.view === 'cockpit' || this.view === 'passenger';
    ud.ext.visible = !inside; ud.int.visible = inside;
    const ly = this.ui.look.yaw, lp = this.ui.look.pitch;
    bus.updateMatrixWorld(true);
    if (this.view === 'cockpit' || this.view === 'passenger' || this.view === 'bumper') {
      const eye = this.view === 'cockpit' ? ud.eye : this.view === 'passenger' ? ud.paxEye : tmpV2.set(0, 1.5, d.len / 2 + 0.4);
      cam.position.copy(eye).applyMatrix4(bus.matrixWorld);
      const yawOff = ly + (this.view === 'passenger' ? (this.lht ? 0.9 : -0.9) : 0);
      const dirL = tmpV.set(Math.sin(yawOff), (this.view === 'cockpit' ? -0.14 : -0.07) + lp, Math.cos(yawOff));
      dirL.applyQuaternion(bus.quaternion);
      cam.up.set(0, 1, 0).applyQuaternion(bus.quaternion);
      cam.lookAt(tmpV2.copy(cam.position).add(dirL));
      cam.fov = this.view === 'cockpit' ? 66 : 70;
    } else {
      cam.up.set(0, 1, 0);
      let off;
      if (this.view === 'chase') off = tmpV.set(0, 4.4 + lp * 8, -d.len / 2 - 10);
      else if (this.view === 'far') off = tmpV.set(0, 9 + lp * 12, -d.len - 22);
      else if (this.view === 'top') off = tmpV.set(0, 48, -8);
      if (this.view === 'cinematic') {
        const road = this.road;
        if (!this.cine || this.cine.distanceTo(bus.position) > 110) {
          const P = road.pointAt(b.s + 60 * b.dirSign, (Math.random() < 0.5 ? 1 : -1) * (road.H + 7));
          this.cine = new THREE.Vector3(P.x, Math.max(P.y, road.terrainH(P.x, P.z)) + 2.5 + Math.random() * 4, P.z);
        }
        cam.position.copy(this.cine);
      } else {
        off.applyAxisAngle(tmpV2.set(0, 1, 0), b.yaw + ly);
        const want = tmpV2.copy(bus.position).add(off);
        if (!this.camPos) this.camPos = want.clone();
        this.camPos.lerp(want, Math.min(1, dt * (this.view === 'top' ? 6 : 4)));
        // keep above terrain
        const th = this.road.terrainH(this.camPos.x, this.camPos.z) + 1.5;
        if (this.camPos.y < th) this.camPos.y = th;
        cam.position.copy(this.camPos);
      }
      cam.lookAt(tmpV.copy(bus.position).add(tmpV2.set(Math.sin(b.yaw) * 4, 2.2, Math.cos(b.yaw) * 4)));
      cam.fov = 60;
    }
    cam.updateProjectionMatrix();
  }

  render() {
    const r = this.renderer;
    r.setRenderTarget(null); r.clear();
    r.render(this.scene, this.camera);
    const mirrors = this.view === 'cockpit' && this.store.d.settings.mirrors;
    this.mirrorQuads.forEach((q) => (q.visible = mirrors));
    if (mirrors) {
      this.mirrorFrame = (this.mirrorFrame || 0) + 1;
      const ud = this.bus.userData;
      if (this.mirrorFrame % 2 === 0) {
        ud.ext.visible = true; ud.int.visible = false;
        const parts = this.particles; if (parts) parts.visible = false;
        ud.mirrorPos.forEach((mp, k) => {
          const mc = this.mirrorCam[k];
          mc.position.copy(mp).applyMatrix4(this.bus.matrixWorld);
          const back = tmpV.set(k === 0 ? 0.13 : -0.13, -0.06, -1).applyQuaternion(this.bus.quaternion);
          mc.lookAt(tmpV2.copy(mc.position).add(back));
          mc.position.addScaledVector(tmpV.set(k === 0 ? 1 : -1, 0, 0).applyQuaternion(this.bus.quaternion), 0.15);
          r.setRenderTarget(this.mirrorRT[k]); r.clear(); r.render(this.scene, mc);
        });
        if (parts) parts.visible = true;
        ud.ext.visible = false; ud.int.visible = true;
        r.setRenderTarget(null);
      }
      r.clearDepth();
      r.render(this.overlay, this.ortho);
    }
  }
}
