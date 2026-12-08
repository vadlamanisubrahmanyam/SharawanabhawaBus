// Core simulation: scene, bus physics, cameras, mirrors, weather, career gameplay.
import * as THREE from 'three';
import { Road, DS } from './road.js';
import { buildScenery } from './scenery.js';
import { buildBus, buildPerson, drawDash, axles } from './models.js';
import { walkPose, idlePose, bakeHuman, personSpec, setPeopleRegion, BAKED_MAT } from './people.js';
import { setVehicleQuality } from './vehicles.js';
import { terminusSpots, TERM, termHit, termWallCross } from './terminus.js';
import { PLZ } from './plaza.js';
import { buildBorder, borderLayout, borderTime } from './border.js';
import { FUEL } from './fuel.js';
import { Traffic } from './traffic.js';
import { ROAD_TYPES, BUSES, WEATHERS, TIMES, routeKm, DIESEL, RESERVE, CRITICAL } from './data.js';
import { Streamer, rebase } from './stream.js';
import { pace, haltCount } from './store.js';
import { rng, hashStr, clamp, lerp, MOBILE, canvasTex, setTexQuality, texScale } from './util.js';

const G = 9.81;
const tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

const FOG = { low: 450, med: 800, high: 1200, ultra: 1600 };
const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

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
    const set = this.store.d.settings, q = set.quality;
    if (this.renderer) { this.renderer.dispose(); }
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
    const gl = this.renderer.getContext(), caps = this.renderer.capabilities;
    this.maxRB = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096, (gl.getParameter(gl.MAX_VIEWPORT_DIMS) || [4096])[0]);
    setTexQuality(texScale(q), q === 'low' ? 2 : Math.min(16, caps.getMaxAnisotropy()));
    this.prScale = 1; this.ftAvg = 16;
    // shadows: ultra everywhere, high on desktops
    this.renderer.shadowMap.enabled = q === 'ultra' || (q === 'high' && !MOBILE);
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.25;
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 2400);
    // mirrors (left, right) + reversing camera; render targets are sized in resize()
    this.mirrorCam = [0, 1].map(() => new THREE.PerspectiveCamera(36, 1.6, 0.3, q === 'low' ? 300 : 700));
    this.mirrorCam.push(new THREE.PerspectiveCamera(105, 1.6, 0.1, 120));
    this.mirrorRT = [];
    this.overlay = new THREE.Scene();
    this.ortho = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
    const camLabel = canvasTex(256, 40, (g, w, h) => { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffeb3b'; g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('◉ REAR CAMERA', w / 2, h / 2); });
    this.mirrorQuads = [0, 1, 2].map((k) => {
      const g = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1.1), new THREE.MeshBasicMaterial({ color: 0x0c0c0c }));
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
      if (k < 2) m.scale.x = -1; // a mirror shows the scene flipped; the camera does not
      m.position.z = 0.01; g.add(frame, m); g.userData.screen = m;
      if (k === 2) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.1), new THREE.MeshBasicMaterial({ map: camLabel, transparent: true })); l.position.set(0, 0.42, 0.02); g.add(l); }
      this.overlay.add(g); return g;
    });
    this.resize();
  }

  // render resolution: Auto (quality-capped, adapts to frame time), Native (every device pixel), 4K / 8K (supersampled)
  targetPR() {
    const set = this.store.d.settings, q = set.quality, res = set.res || 'auto';
    const w = window.innerWidth, h = window.innerHeight, long = Math.max(w, h), dpr = window.devicePixelRatio || 1;
    let pr = res === '8k' ? 7680 / long : res === '4k' ? 3840 / long : res === 'native' ? dpr
      : Math.min(dpr, ({ low: 1, med: 1.5, high: 2, ultra: 3 })[q] || 1.5);
    pr = Math.min(pr, (this.maxRB || 4096) / long, Math.sqrt(33.2e6 / (w * h))); // GPU limit, at most 8K worth of pixels
    return Math.max(0.5, pr);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.prCap = this.targetPR();
    if ((this.store.d.settings.res || 'auto') !== 'auto') this.prScale = 1; // fixed tiers draw every pixel they promise
    this.renderer.setPixelRatio(this.prCap * this.prScale);
    this.renderer.setSize(w, h, false);
    const pr = this.renderer.getPixelRatio();
    this.renderInfo = `${Math.round(w * pr)} × ${Math.round(h * pr)}`;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.ortho.right = w; this.ortho.top = h; this.ortho.updateProjectionMatrix();
    // mirrors sit in a strip under the top HUD row, either side of the centre; the reversing camera between them
    const mw = Math.min(w * 0.2, 300), mh = mw * 0.6, y = h - 54 - mh / 2;
    this.mirrorQuads[0].position.set(w / 2 - mw / 2 - 8, y, 0); this.mirrorQuads[0].scale.set(mw, mh, 1);
    this.mirrorQuads[1].position.set(w / 2 + mw / 2 + 8, y, 0); this.mirrorQuads[1].scale.set(mw, mh, 1);
    const cw = Math.min(w * 0.26, 380), ch = cw * 0.56;
    this.mirrorQuads[2].position.set(w / 2, y - mh / 2 - ch / 2 - 8, 0); this.mirrorQuads[2].scale.set(cw, ch, 1);
    // sharp mirrors: render target = on-screen size x pixel ratio, MSAA + half-float (HDR highlights like the main view)
    const q = this.store.d.settings.quality, k = (q === 'low' ? 0.6 : q === 'med' ? 0.85 : 1) * (this.tune() >= 1 ? 0.65 : 1);
    const gl2 = this.renderer.capabilities.isWebGL2;
    for (const rt of this.mirrorRT) rt.dispose();
    this.mirrorRT = [[mw, mh], [mw, mh], [cw, ch]].map(([a, b2]) => {
      const rw = Math.round(Math.min(1280, Math.max(160, a * pr * k))), rh = Math.round(rw * b2 / a);
      return new THREE.WebGLRenderTarget(rw, rh, { samples: gl2 && q !== 'low' ? 4 : 0, type: gl2 ? THREE.HalfFloatType : THREE.UnsignedByteType });
    });
    this.mirrorQuads.forEach((g, i) => { g.userData.screen.material.map = this.mirrorRT[i].texture; g.userData.screen.material.needsUpdate = true; });
    this.mirrorCam.forEach((c, i) => { c.aspect = i < 2 ? mw / mh : cw / ch; c.updateProjectionMatrix(); });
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
    setVehicleQuality(set.quality); setTexQuality(texScale(set.quality));
    const route = cfg.route || { from: 'Depot', to: 'Terminus', stops: ['Depot', 'Market', 'Junction', 'Temple Road', 'Terminus'] };
    this.route = route;
    // real distances from the route's km table, compressed by the Journey pace "distance speed-up" (1 km driven = distX route km)
    const PACE = pace(set), scale = PACE.scale;
    this.distX = PACE.distX; this.timeX = PACE.timeX; this.breakS = clamp(+set.brk || 45, 10, 600);
    const kms = routeKm(route, cfg.roadType, seed);
    const span = kms[kms.length - 1];
    let stopS = kms.map((k) => 70 + k * 1000 * scale);
    for (let k = 1; k < stopS.length; k++) stopS[k] = Math.max(stopS[k], stopS[k - 1] + 450); // keep stops apart on Quick trips
    const length = stopS[stopS.length - 1] + 70;
    this.tripKm = span; this.tripScale = scale;
    const road = this.road = new Road(cfg.roadType, typeDef, seed, side, length);
    // international route: border post position (kept clear of stops)
    let borderS = null;
    if (route.border) {
      borderS = 70 + route.border.km * 1000 * scale;
      const k = stopS.findIndex((x) => x > borderS);
      if (k > 0) borderS = clamp(borderS, stopS[k - 1] + Math.min(900, (stopS[k] - stopS[k - 1]) * 0.35), stopS[k] - Math.min(900, (stopS[k] - stopS[k - 1]) * 0.35));
    }
    this.borderS = borderS;
    // food + fuel halts (highway plazas): by default one on every intercity route (+1 per 250 km), count set in Journey pace.
    // Each is placed near an even split of the route, nudged until it is clear of stops, termini, the border post and other halts.
    const first = stopS[0], last = stopS[stopS.length - 1];
    const spot = (target, ok, lo, hi) => { // nearest valid position to target, searching outwards
      for (let o = 0; o < length; o += 60) for (const x of o ? [target + o, target - o] : [target]) if (x >= lo && x <= hi && ok(x)) return x;
      return null;
    };
    const plazaS = [];
    const nH = haltCount(set, span, cfg.roadType), pClr = PLZ.half + 200;
    for (let k = 0; k < nH; k++) {
      const ps = spot(first + (last - first) * (k + 1) / (nH + 1), (x) => stopS.every((q) => Math.abs(q - x) > pClr + (q === first || q === last ? TERM.half : 0))
        && (!borderS || Math.abs(borderS - x) > PLZ.half + 1300) && plazaS.every((q) => Math.abs(q - x) > PLZ.half * 2 + 300), first + 400, last - 300);
      if (ps != null) plazaS.push(ps);
    }
    plazaS.sort((a, c) => a - c);
    this.plazaS = plazaS; this.haltsShort = nH - plazaS.length; // requested halts that did not fit between the stops

    // fuel stations: about every 90 route km (at least one), but never closer than ~1.6 km of driving apart
    const fuelS = [];
    const nf = Math.max(1, Math.min(Math.round(span / 90), Math.floor((last - first) / 1600)));
    for (let k = 0; k < nf; k++) {
      const fs = spot(first + (last - first) * (k + 0.5) / nf, (x) => stopS.every((q) => Math.abs(q - x) > FUEL.half + 200 + (q === first || q === last ? TERM.half : 0))
        && plazaS.every((q) => Math.abs(q - x) > PLZ.half + FUEL.half + 250) && (!borderS || Math.abs(borderS - x) > 1500) && fuelS.every((q) => Math.abs(q - x) > 600), first + 300, last - 300);
      if (fs != null) fuelS.push(fs);
    }
    road.flats = terminusSpots(road).map((s) => ({ s, half: TERM.half, depth: TERM.depth, side: road.fwdSign }))
      .concat(plazaS.map((s) => ({ s, half: PLZ.half, depth: PLZ.depth, side: road.fwdSign })))
      .concat(fuelS.map((s) => ({ s, half: FUEL.half, depth: FUEL.depth, side: road.fwdSign })))
      .concat(borderS ? borderLayout(route.border.kind, true, scale, route.border.from).map((L) => ({ s: borderS + L.ds, half: 14, depth: 18, side: road.fwdSign })) : []);
    road.buildStatic(this.scene);
    this.world = buildScenery(this.scene, road, { quality: set.quality, country, route, seed, india: country.autos, night: cfg.time !== 'day', stopS, fuelS, plazaS, plazaMandatory: plazaS.length > 0, borderS });
    this.border = borderS ? buildBorder(this.scene, road, borderS, route.border, { rnd: rng(seed + 7), scale }) : null;
    this.curCountry = country;
    this.zones = [...this.world.termini, ...this.world.plazas];
    rebase(this.scene);
    const fogFar = FOG[set.quality] * (MOBILE && set.quality !== 'ultra' ? 0.85 : 1) * WEATHERS[cfg.weather].fog;
    this.stream = new Streamer(this.scene, road, this.world.dress, set.quality, Math.max(380, Math.min(1500, fogFar + 120)));
    this.setupSky(cfg.weather, cfg.time, typeDef);
    // bus
    this.busDef = BUSES.find((b) => b.id === cfg.busId); this.axZ = null;
    const liv = this.store.livery(cfg.busId);
    this.bus = buildBus(this.busDef, liv, { lht: this.lht, dest: route.to, garland: country.autos, night: cfg.time !== 'day' });
    this.scene.add(this.bus);
    this.addDoor();
    setPeopleRegion(['🇮🇳', '🇱🇰', '🇳🇵', '🇧🇩'].includes(country.flag));
    this.setupSeated(seed);
    this.headlight = new THREE.SpotLight(0xfff1d0, 0, 140, 0.45, 0.6, 0.6);
    this.headlight.position.set(0, 1.2, this.busDef.len / 2 + 0.3);
    this.headTarget = new THREE.Object3D(); this.headTarget.position.set(0, 0, 40);
    this.bus.add(this.headlight, this.headTarget); this.headlight.target = this.headTarget;
    // initial state
    const s0 = this.world.stops[0].s - 4;
    const P = road.pointAt(s0, this.world.stops[0].bayLat + (this.world.stops[0].term ? -0.25 : 0.2) * road.fwdSign);
    const d = this.busDef;
    this.b = {
      x: P.x, z: P.z, y: P.y, yaw: P.h, v: 0, steer: 0, gear: 'D', rpm: 0, gearNo: 1,
      pitch: 0, roll: 0, bounce: 0, bounceV: 0, fuel: cfg.freeFuel ? 1 : 0.75,
      damage: st.damage || 0, s: s0, lat: 0, i: -1, dirSign: 1, L: d.len, W: d.wid, horn: false,
      doors: false, doorT: 0, lights: cfg.time !== 'day', ind: 0, hazard: false, wipers: cfg.weather === 'rain' || cfg.weather === 'snow', wiperT: 0,
      handbrake: false, accel: 0, latAcc: 0, offroad: false, engineOn: false, crank: 0, engT: 0,
    };
    this.stream.prime(this.b.x, this.b.z);
    road.follow(this.b.x, this.b.z, this.b.y);
    // gameplay
    const g = this.g = {
      t: 0, clockH: TIMES[cfg.time].hour, money0: st.money,
      fares: 0, fines: 0, tolls: 0, fuelCost: 0, bonus: 0, pax: [], boarded: 0, alighted: 0,
      comfort: 100, nextStop: 0, served: [], arrival: [], boarding: null, msgs: [],
      wrongT: 0, speedT: 0, finished: false, hits: 0, lightsWarned: false, cash: 0, ontime: 0, late: 0, missed: 0,
    };
    const avg = typeDef.limit / 3.6 * (['ghat', 'snow', 'village', 'city'].includes(cfg.roadType) ? 0.42 : 0.55);
    this.sched = this.world.stops.map((s, k) => 25 + (s.s - this.world.stops[0].s) / avg + k * 38 + (this.breakS + 55) * this.plazaS.filter((p) => p < s.s).length + (this.borderS && this.borderS < s.s ? borderTime(route.border.kind) : 0));
    // waiting passengers
    const R = rng(seed + 99);
    this.people = [];
    this.world.stops.forEach((stp, k) => {
      const n = k === this.world.stops.length - 1 ? 0 : Math.round(4 + R() * (k === 0 ? 14 : 9));
      stp.waiting = [];
      for (let q = 0; q < n; q++) {
        const p = buildPerson(R);
        const loc = new THREE.Vector3((R() - 0.5) * 5, 0.12, -0.4 + (R() - 0.5) * 1.8);
        p.position.copy(stp.group.localToWorld(loc)); p.rotation.y = stp.group.rotation.y + (R() - 0.5) * 0.9;
        p.userData.stopY = p.position.y;
        this.scene.add(p); stp.waiting.push(p);
      }
    });
    this.traffic = new Traffic(this.scene, road, { seed, density: cfg.density || set.density, country, night: this.dark, stops: this.world.stops });
    for (let k = 0; k < 40; k++) this.traffic.update(0.05, { s: this.b.s, lat: 999, v: 0, W: 0, L: 0, dirSign: 1, horn: false }, null, null);
    this.weather = cfg.weather; this.makeParticles(cfg.weather);
    this.view = set.camera || 'cockpit';
    this.camPos = null; this.cine = null;
    this.running = true; this.paused = false;
    this.clock.getDelta();
    this.toast(`${route.from} → ${route.to}`, 3);
    if (this.b.damage >= 70) this.toast('Your bus is badly damaged — repair it in the Garage', 4, 'bad');
    this.toast(this.cfg.mode === 'career' ? 'Press ⏻ ENGINE START (X), open the doors (O / 🚪) to board passengers, then leave by the EXIT gate' : 'Free drive — press ⏻ ENGINE START (X), then pull out of Platform 1 and leave by the EXIT gate', 6);
    if (this.haltsShort > 0) setTimeout(() => this.toast(`🍽⛽ Only ${this.plazaS.length} of ${this.plazaS.length + this.haltsShort} food/fuel halts fit between the stops at distance ×${this.distX} — lower the distance speed-up for more`, 5), 5500);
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
    const far = FOG[q] * (MOBILE && q !== 'ultra' ? 0.85 : 1) * W.fog;
    scn.fog = new THREE.Fog(fogC, Math.min(60, far * 0.2), far);
    this.camera.far = far * 1.3 + 100; this.camera.updateProjectionMatrix();
    this.fogFar0 = far; this.applyTune();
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
      this.sun.castShadow = true; const sm = this.store.d.settings.quality === 'ultra' && !MOBILE ? 4096 : 2048; this.sun.shadow.mapSize.set(sm, sm);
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
    const gate = this.world.tolls.find((t) => !t.passed) || (this.border && this.border.stations.find((x) => !x.passed)) || null;
    this.traffic.update(dt, this.b, gate, this.audio);
    this.traffic.collide(this.b, (rel, type) => this.crash(rel, type));
    this.stream.update(this.b.x, this.b.z, this.ui.loadBudget || (MOBILE ? 2.5 : 4));
    this.adaptRes(dt);
    this.road.follow(this.b.x, this.b.z, this.b.y);
    this.animate(dt);
    this.updateCamera(dt);
    this.render();
    this.ui.hud(this, dt);
  }

  // ---------------------------------------------------------------- physics
  physics(dt) {
    const b = this.b, d = this.busDef, road = this.road, inp = this.ui.input;
    const px = b.x, pz = b.z, pyaw = b.yaw;
    const W = WEATHERS[this.weather];
    // steering
    const maxSteer = 0.62;
    const steerIn = clamp(inp.steer, -1, 1);
    const target = steerIn * maxSteer * (1 / (1 + Math.abs(b.v) / 30));
    b.steer += clamp(target - b.steer, -1.6 * dt, 1.6 * dt);
    // longitudinal
    let thr = b.engineOn && b.fuel > 0 ? inp.throttle : 0;
    b.engT = Math.max(0, (b.engT || 0) - dt);
    if (!b.engineOn && !(b.crank > 0) && inp.throttle > 0.3 && b.engT <= 0 && this.g && !this.g.finished) { b.engT = 4; this.toast('⏻ Engine is off — press ENGINE START (X)', 2, 'bad'); }
    if (b.gear === 'N') thr = 0;
    const top = d.top / 3.6 * (b.gear === 'R' ? 0.18 : 1);
    const dir = b.gear === 'R' ? -1 : 1;
    const sp = Math.abs(b.v);
    let a = 0, aT = 0;
    if (thr > 0) {
      const same = Math.sign(b.v) === dir || sp < 0.3;
      if (same) { aT = thr * d.accel * 1.45 * Math.max(0, 1 - Math.pow(sp / top, 1.6)); a += dir * aT; }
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
    let pr = road.project(b.x, b.z, b.i);
    b.i = pr.i; b.s = pr.s; b.lat = pr.lat;
    // bus stands: walls, platform, building and parked buses are solid
    const T = this.zones.find((t) => b.s > t.S0 - 10 && b.s < t.S1 + 10);
    if (T && this.termCollide(T, b, d)) {
      const impact = Math.abs(b.v);
      b.x = px; b.z = pz; b.yaw = pyaw; b.v = -b.v * 0.12;
      if (impact > 2.2) this.crash(impact * 0.8, 'barrier'); else if (impact > 0.3) this.audio.bump(0.25);
      pr = road.project(b.x, b.z, b.i); b.i = pr.i; b.s = pr.s; b.lat = pr.lat;
    }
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
    for (const f of this.world.fuels) if (Math.abs(b.s - f.s) < FUEL.half - 1) { pad = true; if (road.fwdSign < 0) lo = Math.min(lo, -H - 17); else hi = Math.max(hi, H + 17); }
    if (T) { pad = true; const ext = H + T.depth - 0.5; if (road.fwdSign < 0) lo = Math.min(lo, -ext); else hi = Math.max(hi, ext); }
    for (const st of this.world.stops) if (!st.term && Math.abs(b.s - st.s) < 16) { pad = true; if (road.fwdSign < 0) lo = Math.min(lo, -H - 2.6); else hi = Math.max(hi, H + 2.6); }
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
      if (T && road.fwdSign * p.lat > H + 0.3 && p.s > T.S0 && p.s < T.S1) return p.y + 0.075;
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
    // engine: cranking (starter motor ~250 rpm with compression pulses) -> catch with a flare -> idle; off spins down
    if (b.crank > 0) {
      b.crank -= dt;
      b.rpm = 230 + Math.sin(b.crank * 52) * 70;
      if (b.crank <= 0) { b.crank = 0; b.engineOn = true; b.rpm = 1150; this.audio.catchEngine(); this.toast('✅ Engine running', 1.4, 'good'); }
    } else b.rpm = lerp(b.rpm, b.engineOn && b.fuel > 0 ? tr : 0, Math.min(1, dt * (b.engineOn ? 6 : 1.6)));
    if (b.engineOn && b.fuel <= 0) { b.engineOn = false; this.toast('⛽ Out of fuel — the engine has stalled', 3, 'bad'); }
    // fuel
    // diesel flow from engine power: traction power (mass x tractive accel x speed) at ~85 % driveline efficiency,
    // ~0.25 L per kWh (BSFC ~210 g/kWh) + idle/aircon. A 12.5 t coach at 80 km/h comes out near 30 L/100 km.
    const kW = (d.mass + (this.g ? this.g.pax.length * 70 : 0)) * aT * sp / 1000;
    const lps = b.engineOn ? 0.0007 + (kW / 0.85) * 0.25 / 3600 : 0;
    const sc = this.tripScaleFuel(), tank = d.tank || 250;
    b.lps = lps; // litres per second at the engine (real)
    if (this.g) {
      const fu = this.g.fuel || (this.g.fuel = { used: 0, km: 0, l100: d.tank > 300 ? 30 : d.tank < 150 ? 17 : 36 });
      const dkm = sp * dt / 1000 / sc, dl = lps * dt / sc; // route km / route litres (Quick trips scale distance)
      fu.used += dl; fu.km += dkm; fu.bl = (fu.bl || 0) + dl; fu.bk = (fu.bk || 0) + dkm;
      // running average over the last few km (buckets of 100 m; idling with no distance doesn't count)
      if (fu.bk > 0.1) { fu.l100 = lerp(fu.l100, clamp(fu.bl / fu.bk * 100, 3, 250), Math.min(1, fu.bk / 4)); fu.bl = fu.bk = 0; }
      if (sp < 0.5 && fu.bl > 0.5) fu.bl = 0.5; // long idle doesn't dump into the next bucket
    }
    if (!this.cfg.freeFuel) b.fuel = Math.max(0, b.fuel - lps * dt / sc / tank);
    if (b.fuel <= 0 && !this.g.outFuel) { this.g.outFuel = true; this.toast('Out of fuel! Call for help in the pause menu.', 4, 'bad'); }
  }

  // on shortened trips fuel burns faster so the tank still matters
  // push-button ENGINE START / STOP
  engineButton() {
    const b = this.b; if (!b || this.g.finished) return;
    if (b.engineOn || b.crank > 0) {
      b.engineOn = false; b.crank = 0; this.audio.stopEngine();
      this.toast(Math.abs(b.v) > 1.5 ? '⚠ Engine off while moving — no power, brakes on air reserve' : '⏻ Engine off', 2, Math.abs(b.v) > 1.5 ? 'bad' : '');
      if (this.ui.ctl && this.ui.ctl.cruise) this.ui.ctl.cruise.on = false;
      return;
    }
    if (b.fuel <= 0) { this.audio.starter(0.7); this.toast('⛽ Tank empty — the engine cranks but will not start', 2.5, 'bad'); return; }
    b.crank = 1.1 + Math.random() * 0.5; this.audio.starter(b.crank);
    this.toast('🔑 Starting…', 1);
  }
  // break length as the passengers experience it (clock time) and as you wait (real time)
  breakMsg() { const cm = Math.round(this.breakS * (this.timeX || 1) / 60); return (this.timeX || 1) > 1 && cm >= 1 ? `${cm}-min break (${this.breakS} s)` : `${this.breakS} s break`; }
  tripScaleFuel() { return Math.max(0.1, this.tripScale || 1); }

  // sample the bus outline in road space against the bus-stand obstacles
  termCollide(T, b, d) {
    const road = this.road, H = road.H, fs = road.fwdSign;
    const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw), sx = Math.cos(b.yaw), sz = -Math.sin(b.yaw);
    const hl = d.len / 2, hw = d.wid / 2, p = this._tp || (this._tp = {});
    // outline, walked around the perimeter: body points test the solid obstacles, edges test the front wall line
    const ps = this._tps || (this._tps = new Float64Array(20)), A = [-1, -0.5, 0, 0.5, 1];
    for (let k = 0; k < 10; k++) {
      const a = k < 5 ? A[k] : A[9 - k], c = k < 5 ? -1 : 1;
      road.project(b.x + fx * a * hl + sx * c * hw, b.z + fz * a * hl + sz * c * hw, b.i, p);
      ps[k * 2] = p.s; ps[k * 2 + 1] = fs * p.lat - H;
      if (termHit(T, p.s, ps[k * 2 + 1], false)) return true;
    }
    for (let k = 0; k < 10; k++) { const j = (k + 1) % 10; if (termWallCross(T, ps[k * 2], ps[k * 2 + 1], ps[j * 2], ps[j * 2 + 1])) return true; }
    for (const az of (this.axZ ||= axles(d))) for (const c of [-1, 1]) {
      const x = b.x + fx * az + sx * c * (hw - 0.21), z = b.z + fz * az + sz * c * (hw - 0.21);
      road.project(x, z, b.i, p);
      if (termHit(T, p.s, fs * p.lat - H, true)) return true;
    }
    return false;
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
      const fine = type === 'barrier' ? 0 : type === 'animal' ? 2000 : type === 'person' ? 5000 : 1000 + Math.round(rel * 80);
      if (fine) { g.fines += fine; this.money(-fine, type === 'animal' ? 'Hit an animal!' : type === 'person' ? 'Hit a pedestrian!' : 'Collision fine'); }
      else this.toast('Scraped the barrier!', 1.5, 'bad');
    }
    if (b.damage >= 100 && !g.finished) { this.toast('Bus broke down! Trip abandoned.', 4, 'bad'); this.finish(true); }
  }

  // ---------------------------------------------------------------- gameplay
  gameplay(dt) {
    const b = this.b, g = this.g, road = this.road, W = this.world, inp = this.ui.input;
    g.t += dt; g.clockH = (g.clockH + dt * (this.timeX || 1) / 3600) % 24;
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
      const dsf = f.s - b.s;
      if (!f.tip && dsf < 350 && dsf > 100) { f.tip = true; this.toast(`⛽ ${f.name || 'Fuel station'} in 300 m — pull onto the forecourt and stop beside a pump island`, 4); }
      const dd = road.fwdSign * b.lat - road.H; // distance out from the road edge
      const atPump = Math.abs(dsf) < 10 && dd > 0.8 && dd < FUEL.island[1] + 3.6 && Math.abs(b.v) < 0.3 && b.fuel < 0.999;
      if (atPump && (b.engineOn || b.crank > 0)) { if (!f.engTip) { f.engTip = true; this.toast('⛽ Switch the engine OFF to refuel (⏻ button / X) — station safety rule', 3.5); } }
      else if (atPump) {
        const add = Math.min(1 - b.fuel, dt * 6 / (this.busDef.tank || 250)); // ~6 L/s high-flow diesel nozzle (time-compressed)
        b.fuel += add; g.outFuel = false;
        const cost = add * (this.busDef.tank || 250) * DIESEL;
        if (career) { this.store.d.money -= cost; g.fuelCost += cost; }
        if (f.meter) f.meter.add(add * (this.busDef.tank || 250), cost * ((this.cfg.country && this.cfg.country.rate) || 1));
        g.refuel = 0.3;
      } else if (f.meter && Math.abs(dsf) > 40) f.meter.reset();
    }
    this.plazaStep(dt, career);
    if (this.border) this.borderStep(dt, career);
    this.fuelWatch(dt);
    if (g.refuel > 0) g.refuel -= dt;
    // ---- bus stops / passengers ----
    if (g.finished) return;
    const stops = W.stops;
    const st = stops[g.nextStop];
    if (!st) return;
    if (st.term && !st.term.origin && !g.termTip && st.s - b.s < 600) {
      g.termTip = true;
      this.toast(`${st.name} bus stand ahead — turn ${this.lht ? 'left' : 'right'} through the ENTRY gate and stop at Platform 1`, 5);
    }
    const atBay = Math.abs(b.s - st.s) < 11 && Math.abs(b.lat - st.bayLat) < 2.8 && Math.abs(b.v) < 0.4;
    // passengers at the next stop turn towards the arriving bus
    if (Math.abs(b.s - st.s) < 70) for (const p of st.waiting) { if (p.userData.actor) continue; const a = Math.atan2(b.x - p.position.x, b.z - p.position.z); p.rotation.y += angDiff(a, p.rotation.y) * Math.min(1, dt * 1.5); idlePose(p, dt); }
    if (atBay && b.doors && !g.boarding) {
      g.boarding = { alight: g.pax.filter((p) => p.dest === g.nextStop), t: 0.8, queue: null, stepping: null, busy: 0, done: false };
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
    if (g.boarding && atBay && this.boardingStep(dt, st, stops, career)) return;
    // departed after boarding?
    if (g.boarding && !b.doors && (b.s - st.s > 14 || (g.boarding.done && Math.abs(b.v) > 2))) {
      this.releaseQueue(st);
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
  // highway food plaza: stop anywhere inside with the doors open for the break; refuel at the pumps
  plazaStep(dt, career) {
    const g = this.g, b = this.b, road = this.road, fs = road.fwdSign;
    const d = fs * b.lat - road.H;
    for (const P of this.world.plazas) {
      const ds = b.s - P.s;
      if (P.passed) continue;
      if (P.tip === 0 && ds > -PLZ.half - 2200 && ds < -PLZ.half - 300) { P.tip = 1; this.toast(`🍽⛽ Mandatory halt in 2 km: ${P.name} — food break + refuel`, 5); }
      if (P.tip < 2 && ds > -PLZ.half - 300 && ds < -PLZ.gate1) { P.tip = 2; this.toast(`Turn ${this.lht ? 'left' : 'right'} into ${P.name}: refuel at the pumps, then park and open the doors for a ${this.breakMsg()}`, 5); }
      const inside = ds > -PLZ.half + 2 && ds < PLZ.half - 2 && d > P.front + 1.5;
      if (inside) {
        const still = Math.abs(b.v) < 0.3;
        // fuel
        const atPump = still && ds > P.pump.s0 - P.s && ds < P.pump.s1 - P.s && d > P.pump.d0 && d < P.pump.d1 && b.fuel < 0.999;
        if (atPump && (b.engineOn || b.crank > 0)) { if (!P.engTip) { P.engTip = true; this.toast('⛽ Switch the engine OFF to refuel (⏻ button / X)', 3.5); } }
        else if (atPump) {
          const add = Math.min(1 - b.fuel, dt * 0.12);
          b.fuel += add; g.outFuel = false;
          if (career) { const cost = add * (this.busDef.tank || 250) * DIESEL; this.store.d.money -= cost; g.fuelCost += cost; }
          g.refuel = 0.3;
        }
        if (b.fuel >= 0.9 && !P.fuelled) { P.fuelled = true; this.toast('⛽ Tank full', 1.5); }
        // break
        if (still && b.doors && !P.done) {
          if (P.brk === 0) {
            const n = Math.min(g.pax.length, 8);
            for (let k = 0; k < n; k++) setTimeout(() => this.walkTo(P.diner, false), k * 350);
            this.toast(`Passengers off for ${this.cfg.country.autos ? 'chai and snacks' : 'a meal'} — ${this.breakMsg()}`, 3);
            this.audio.air();
          }
          P.brk += dt;
          if (P.brk >= this.breakS) {
            P.done = true;
            const n = Math.min(g.pax.length, 8);
            for (let k = 0; k < n; k++) setTimeout(() => this.walkTo(P.diner, true), k * 350);
            g.comfort = Math.min(100, g.comfort + 8);
            this.toast('✅ Break over — everyone is back on board. Close the doors and drive on.', 3.5, 'good');
          }
        }
      }
      if (ds > PLZ.half + 30) {
        P.passed = true;
        if (P.mandatory && !P.done) {
          g.comfort = Math.max(0, g.comfort - 15);
          if (career) { g.fines += 1500; this.money(-1500, `Skipped the mandatory break at ${P.name}!`); } else this.toast(`Skipped the break at ${P.name} — passengers are unhappy`, 3, 'bad');
        } else if (P.mandatory && !P.fuelled && b.fuel < 0.6) this.toast('Fuel not topped up at the plaza — watch the gauge', 3, 'bad');
      }
    }
  }
  // next place to refuel ahead (fuel station or plaza), in route km; fuel range from the running consumption
  fuelAhead() {
    const b = this.b, W = this.world, sc = this.tripScaleFuel();
    let best = null;
    for (const f of W.fuels) if (f.s > b.s - 15 && (!best || f.s < best.s)) best = { s: f.s, name: f.name || 'Fuel station' };
    for (const P of W.plazas) if (!P.passed && P.s > b.s - 40 && (!best || P.s < best.s)) best = { s: P.s, name: P.name };
    if (best) best.km = Math.max(0, best.s - b.s) / 1000 / sc;
    return best;
  }
  fuelInfo() {
    const b = this.b, d = this.busDef, fu = this.g.fuel || { l100: 30, used: 0, km: 0 };
    const litres = b.fuel * (d.tank || 250), l100 = Math.max(5, fu.l100);
    return { litres, tank: d.tank || 250, l100, range: litres / l100 * 100, used: fu.used, km: fu.km, next: this.fuelAhead() };
  }
  fuelWatch(dt) {
    if (this.cfg.freeFuel) return;
    const g = this.g, b = this.b, F = this.fuelInfo(), w = g.fuelWarn || (g.fuelWarn = { reserve: false, crit: false, short: false, t: 0 });
    w.t -= dt;
    if (b.fuel > RESERVE + 0.05) { w.reserve = w.crit = false; }
    if (!w.reserve && b.fuel < RESERVE) {
      w.reserve = true; this.audio.warn && this.audio.warn();
      this.toast(`⛽ Fuel on reserve: ${Math.round(F.litres)} L ≈ ${Math.round(F.range)} km left${F.next ? ` · ${F.next.name} in ${F.next.km.toFixed(1)} km` : ''} — refuel`, 5, 'bad');
    }
    if (!w.crit && b.fuel < CRITICAL) { w.crit = true; this.audio.warn && this.audio.warn(); this.toast(`⛽ CRITICAL: ${Math.round(F.range)} km of fuel left — stop at the next pump`, 5, 'bad'); }
    // won't reach the next pump after this one?
    if (F.next && w.t <= 0) {
      const nextAfter = this.world.fuels.concat(this.world.plazas).map((x) => x.s).filter((s) => s > F.next.s + 50).sort((a, c) => a - c)[0];
      const gapKm = nextAfter ? (nextAfter - b.s) / 1000 / this.tripScaleFuel() : (this.world.stops[this.world.stops.length - 1].s - b.s) / 1000 / this.tripScaleFuel();
      const shortNow = F.range < gapKm * 1.1 && F.next.km < 3 && b.fuel < 0.9;
      if (shortNow && !w.short) { w.short = true; w.t = 30; this.toast(`⛽ Fill up at ${F.next.name}: range ${Math.round(F.range)} km, ${nextAfter ? 'next pump' : 'terminus'} is ${Math.round(gapKm)} km away`, 5); }
      if (!shortNow && F.next.km > 5) w.short = false;
    }
  }

  // international border: stop at each control, passengers through the hall when required, fees, barrier
  borderStep(dt, career) {
    const B = this.border, g = this.g, b = this.b, road = this.road, kmh = Math.abs(b.v) * 3.6;
    const ds0 = B.s0 - b.s;
    if (B.tip === 0 && ds0 < 3000 && ds0 > 1500) {
      B.tip = 1;
      const what = B.kind === 'full' ? 'exit immigration, entry immigration and customs — passengers need passports ready' : B.kind === 'open' ? 'ID check and vehicle customs permit (Bhansar)' : 'Schengen border — no passport control, slow to 30 km/h, police may stop you';
      this.toast(`${B.A.flag}→${B.B.flag} ${B.info.name} border in 3 km: ${what}`, 6);
    }
    if (B.kind === 'schengen' && !B.spot && Math.abs(b.s - B.s) < 160 && kmh > 50 && !B.slowWarned) { B.slowWarned = true; this.toast('🚓 Border zone: slow to 30 km/h', 2.5, 'bad'); }
    if (!B.crossed && b.s > B.s) {
      B.crossed = true; this.curCountry = B.B;
      if (B.kind === 'schengen' && B.fee) { g.tolls += B.fee; if (career) this.money(-B.fee, B.info.name + ' toll'); }
      this.toast(`${B.B.flag} Welcome to ${B.B.name}`, 3, 'good'); this.audio.blip(880, 0.15, 'sine', 0.1);
    }
    for (const st of B.stations) {
      if (st.passed) continue;
      const inBox = b.s > st.s0 && b.s < st.s1 + 0.3 && road.fwdSign * b.lat > -0.5, still = Math.abs(b.v) < 0.3;
      if (!st.tip && b.s > st.s0 - 250) { st.tip = true; this.toast(`${st.icon} ${st.country.name} ${st.label}: stop at the barrier${st.doors ? ' and open the doors' : ''}`, 4); }
      if (st.stage === 0 && inBox && still) {
        st.stage = 1;
        if (st.doors && !b.doors) this.toast(`${st.icon} Open the doors — passengers take their passports${st.type === 'customs' ? ' and luggage' : ''} into the hall`, 3.5);
      }
      if (st.stage === 1 || st.stage === 2) {
        if (!inBox || !still) { if (st.stage === 2) this.toast('Check interrupted — stop at the barrier again', 2.5, 'bad'); st.stage = 0; }
        else if (!st.doors || b.doors) {
          if (st.stage === 1) {
            st.stage = 2; this.audio.air && this.audio.air();
            if (st.doors) { const n = Math.min(g.pax.length || 3, 8); for (let k = 0; k < n; k++) setTimeout(() => this.walkTo(st.hall, false), k * 300); }
            this.toast(`${st.icon} ${st.label} in progress…`, 2.5);
          }
          const dur = st.dur + (st.type === 'customs' && B.secondary ? 18 : 0);
          st.t += dt;
          if (st.type === 'customs' || st.type === 'police') st.officer.position.z = 3 - 6 * (1 - Math.cos(st.t * 0.6));
          if (st.type === 'customs' && B.secondary && !st.secTold && st.t > st.dur * 0.5) { st.secTold = true; this.toast('🛃 Selected for secondary inspection — luggage hold opened and X-rayed', 3.5); }
          if (Math.floor(st.t / 5) !== Math.floor((st.t - dt) / 5) && st.t < dur - 1) this.toast(`${st.icon} ${st.label}… ${Math.ceil(dur - st.t)} s`, 1.6);
          if (st.t >= dur) {
            st.stage = 3; st.done = true;
            if (st.doors) { const n = Math.min(g.pax.length || 3, 8); for (let k = 0; k < n; k++) setTimeout(() => this.walkTo(st.hall, true), k * 300); }
            const fee = (st.type === 'entry' || st.type === 'bhansar') ? B.fee : 0;
            if (fee) { g.tolls += fee; if (career) this.money(-fee, st.type === 'bhansar' ? 'Bhansar vehicle permit + border charges' : 'Border entry charges'); }
            st.officer.position.z = 3;
            this.toast(`✅ ${st.label} cleared${st.doors ? ' — everyone is back on board, close the doors' : ''}`, 3, 'good');
          }
        }
      }
      const open = st.stage === 3 && (!st.doors || !b.doors);
      st.open = lerp(st.open, open ? 1 : 0, Math.min(1, dt * 2));
      for (const a of st.arms) a.piv.rotation.z = a.sgn * st.open * 1.35;
      if (b.s > st.s1 + 0.6 && !st.passed) {
        if (st.stage !== 3) {
          // ran the control
          st.passed = true; st.stage = 3; st.open = 1;
          this.crash(Math.abs(b.v), 'barrier');
          g.comfort = Math.max(0, g.comfort - 30);
          const fine = st.type === 'police' ? 8000 : 40000;
          if (career) { g.fines += fine; this.money(-fine, `Drove through ${st.country.name} ${st.label.toLowerCase()} without stopping!`); }
          else this.toast(`🚨 You ran the ${st.label.toLowerCase()}!`, 3, 'bad');
        } else if (b.s > st.s1 + 12) st.passed = true;
      }
    }
  }
  // ---- people moving around the bus: actors follow waypoints (walk cycle, steps up / down at the door) ----
  actor(m, wps, remove = true) {
    if (!m.parent) this.scene.add(m);
    const old = m.userData.actor;
    if (old && this.people.includes(old)) { old.wps = wps; old.remove = remove; old.w = -1; return old; }
    const a = { m, wps, remove, w: -1, keep: false };
    m.userData.actor = a; this.people.push(a);
    return a;
  }
  // points around the front door in world space (bus local: x across, y up from the road, z forward)
  doorPts(ground) {
    const d = this.busDef, ds = this.doorSide, fy = this.bus.userData.floorY || 0.9, z = d.len / 2 - 1.3, hw = d.wid / 2;
    const P = (x, y, zz) => { const v = this.bus.localToWorld(new THREE.Vector3(x, y, zz)); return v; };
    const out = P(ds * (hw + 0.55), 0, z); out.y = ground;
    const step = P(ds * (hw - 0.05), 0, z); step.y = ground + (this.bus.position.y + fy - ground) * 0.45;
    const inn = P(ds * (hw - 0.55), fy, z - 0.1);
    const aisle = P(ds * 0.1, fy, z - 0.9);
    const back = this.bus.localToWorld(new THREE.Vector3(0, 0, -1)).sub(this.bus.position).setY(0).normalize();
    const outward = this.bus.localToWorld(new THREE.Vector3(ds, 0, 0)).sub(this.bus.position).setY(0).normalize();
    return { out, step, inn, aisle, back, outward, fy };
  }
  wp(v, speed = 1.3, pause = 0, cb = null) { return { x: v.x, y: v.y, z: v.z, v: speed, pause, cb }; }
  // one stop's boarding: alight first (one every ~1.3 s, stepping down), then the queue boards one by one
  boardingStep(dt, st, stops, career) {
    const g = this.g, b = this.b, bd = g.boarding, R = Math.random;
    const ground = st.waiting[0] ? st.waiting[0].userData.stopY : (st.groundY ?? (st.groundY = st.group.position.y + 0.12));
    if (st.groundY == null) st.groundY = ground;
    const D = this.doorPts(st.groundY);
    if (!b.doors) return false; // doors shut: everyone holds position
    bd.t -= dt;
    // --- alighting ---
    if (bd.alight.length && bd.t <= 0) {
      const p = bd.alight.pop(); g.pax.splice(g.pax.indexOf(p), 1); g.alighted++;
      const m = buildPerson(R); m.position.copy(D.inn); m.rotation.y = Math.atan2(D.outward.x, D.outward.z);
      const away = st.group.localToWorld(new THREE.Vector3((R() - 0.5) * 7, 0.12, -3.5 - R() * 3));
      bd.busy++;
      this.actor(m, [this.wp(D.step, 0.9), this.wp(D.out, 0.9, 0, () => bd.busy--), this.wp(away, 1.25, 1.5 + R() * 3)]);
      bd.t = 1.2 + R() * 0.5;
      return false;
    }
    // --- form the queue (while the last ones are still getting off) ---
    if (!bd.queue) {
      const free = this.busDef.seats - g.pax.length, last = g.nextStop >= stops.length - 1;
      const cand = last ? [] : st.waiting.slice().sort((p, q) => p.position.distanceTo(D.out) - q.position.distanceTo(D.out)).slice(0, Math.max(0, free));
      bd.queue = cand.map((m) => { const a = this.actor(m, [], false); a.keep = true; return a; });
      bd.queue.forEach((a, i) => (a.wps = [this.wp(this.queueSpot(D, i), 1.35)]));
    }
    // --- boarding: the head of the queue steps up, pays, climbs in ---
    if (!bd.alight.length && bd.busy <= 0 && !bd.stepping && bd.queue.length) {
      const head = bd.queue[0];
      if (!head.wps.length) {
        bd.queue.shift(); bd.stepping = head; head.remove = true;
        st.waiting.splice(st.waiting.indexOf(head.m), 1);
        head.wps = [
          this.wp(D.out, 1.1, 0.7 + R() * 0.5, () => this.payFare(st, stops, career)),
          this.wp(D.step, 0.8), this.wp(D.inn, 0.8, 0, () => { bd.stepping = null; }),
          this.wp(D.aisle, 1.0),
        ];
        bd.queue.forEach((a, i) => { a.wps = [this.wp(this.queueSpot(D, i), 1.1)]; });
      }
    }
    if (!bd.done && !bd.alight.length && bd.busy <= 0 && !bd.stepping && bd.queue && !bd.queue.length) {
      bd.done = true;
      if (g.nextStop === stops.length - 1) { this.toast('Terminus reached — all passengers off!', 3, 'good'); this.finish(false); return true; }
      this.toast('Boarding complete — close doors & depart', 2.2, 'good');
    }
    return false;
  }
  // queue along the bus side, towards the rear; a second file after 8 people
  queueSpot(D, i) {
    const row = i % 8, file = Math.floor(i / 8);
    return D.out.clone().addScaledVector(D.back, 0.9 + row * 0.72).addScaledVector(D.outward, 0.25 + file * 0.7).setY(D.out.y);
  }
  payFare(st, stops, career) {
    const g = this.g, k = g.nextStop;
    const dest = k + 1 + Math.floor(Math.random() * (stops.length - 1 - k));
    const dist = stops[dest].s - st.s;
    const fare = Math.round((8 + (dist / 1000 / (this.tripScale || 1)) * 1.15) * this.busDef.fare * (this.road.def.limit >= 80 ? 1.15 : 1));
    g.pax.push({ dest, fare }); g.boarded++;
    if (career) { g.fares += fare; this.store.d.money += fare; this.audio.cash(); this.ui.ticket(fare, stops[dest].name); }
    else this.audio.blip(1400, 0.06, 'sine', 0.06);
  }
  // bus left with people still queuing: they stay at the stop
  releaseQueue(st) {
    const bd = this.g.boarding; if (!bd || !bd.queue) return;
    for (const a of bd.queue) { a.wps = []; a.remove = false; a.keep = false; }
  }
  // plaza / border: passengers walk between the door and a point (back: point -> door)
  walkTo(pt, back) {
    const R = Math.random, m = buildPerson(R), D = this.doorPts(pt.y);
    const to = pt.clone().add(new THREE.Vector3((R() - 0.5) * 6, 0, (R() - 0.5) * 2));
    if (back) { m.position.copy(to); this.actor(m, [this.wp(D.out, 1.3), this.wp(D.step, 0.8), this.wp(D.inn, 0.8), this.wp(D.aisle, 1)]); }
    else { m.position.copy(D.inn); this.actor(m, [this.wp(D.step, 0.8), this.wp(D.out, 0.9), this.wp(to, 1.3, 2)]); }
  }
  // seated passenger figures inside the bus: a few baked variants, instanced over the seats
  setupSeated(seed) {
    const ud = this.bus.userData, seats = ud.seats || [], R = rng(seed + 4242);
    this.seated = { n: -1, groups: [] };
    if (!seats.length) return;
    const order = seats.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const V = Math.min(this.store.d.settings.quality === 'low' ? 4 : 8, seats.length), fy = ud.floorY || 0.9;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    for (let v = 0; v < V; v++) {
      const lie = seats[order[v]].lie;
      const geo = bakeHuman(personSpec(R, { luggage: false, adult: true }), lie ? 'stand' : 'sit', R);
      if (lie) geo.rotateX(-Math.PI / 2).translate(0, 0, 0.82);
      const idx = order.filter((_, k) => k % V === v);
      const im = new THREE.InstancedMesh(geo, BAKED_MAT, idx.length);
      idx.forEach((si, j) => { const st = seats[si]; q.setFromAxisAngle(up, st.rot || 0); m4.compose(new THREE.Vector3(st.x, fy + (st.y || 0) + (lie ? 0.1 : 0), st.z), q, one); im.setMatrixAt(j, m4); });
      im.count = 0; im.frustumCulled = false; ud.int.add(im);
      this.seated.groups.push(im);
    }
    this.seated.V = V;
  }
  setSeated(n) {
    const S = this.seated; if (!S || !S.groups.length || S.n === n) return;
    S.n = n;
    S.groups.forEach((im, v) => { im.count = Math.min(im.instanceMatrix.count, Math.max(0, Math.ceil((n - v) / S.V))); });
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
    st.stats.km += Math.max(0, (this.b.s - this.world.stops[0].s) / 1000 / (this.tripScale || 1));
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
    if (ud.intDoor) { ud.intDoor.position.copy(ud.intDoorBase); ud.intDoor.position.x += this.doorSide * b.doorT * 0.12; ud.intDoor.position.z -= b.doorT * 0.95; }
    if (ud.gearLamps) for (const k in ud.gearLamps) ud.gearLamps[k].color.set(b.gear === k ? (k === 'R' ? 0xff3b30 : k === 'N' ? 0xffc400 : 0x30e060) : 0x2a2c30);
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
    // people: follow waypoints with a walk cycle; idle when waiting
    for (let i = this.people.length - 1; i >= 0; i--) {
      const a = this.people[i], m = a.m, wp = a.wps[0];
      if (!wp) {
        if (a.remove) { this.scene.remove(m); m.userData.actor = null; this.people.splice(i, 1); }
        else { idlePose(m, dt); if (!a.keep) { m.userData.actor = null; this.people.splice(i, 1); } }
        continue;
      }
      if (a.w >= 0) { // pausing at a waypoint
        a.w -= dt; idlePose(m, dt);
        if (a.w < 0) { a.wps.shift(); if (wp.cb) wp.cb(); }
        continue;
      }
      const dx = wp.x - m.position.x, dz = wp.z - m.position.z, d = Math.hypot(dx, dz);
      if (d < 0.04) { m.position.set(wp.x, wp.y, wp.z); if (wp.pause) a.w = wp.pause; else { a.wps.shift(); if (wp.cb) wp.cb(); } continue; }
      const step = Math.min(d, wp.v * dt);
      m.position.y += (wp.y - m.position.y) * Math.min(1, step / d);
      m.position.x += (dx / d) * step; m.position.z += (dz / d) * step;
      m.rotation.y += angDiff(Math.atan2(dx, dz), m.rotation.y) * Math.min(1, dt * 9);
      walkPose(m, step);
    }
    if (this.g) this.setSeated(this.g.pax.length);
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
    this.audio.update(b.rpm, b.engineOn ? inp.throttle : 0, Math.abs(b.v) * 3.6, this.weather === 'rain', b.offroad, false, b.engineOn ? 1 : Math.min(1, b.rpm / 700));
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
      const yawOff = ly + (this.view === 'passenger' && d.id !== 'sleeper' ? (this.lht ? 0.9 : -0.9) : 0);
      const dirL = tmpV.set(Math.sin(yawOff), (this.view === 'cockpit' ? -0.2 : -0.07) + lp, Math.cos(yawOff));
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

  // dynamic resolution: drop render scale when frames run long (thermal throttling, busy towns), recover slowly
  adaptRes(dt) {
    const ms = dt * 1000;
    this.ftAvg += (ms - this.ftAvg) * 0.05;
    // the display's own frame interval (60 / 90 / 120 Hz, or 30 Hz battery saver): only react to frames slower than it
    this.vsync = Math.min(ms > 4 ? ms : 99, (this.vsync || 16.7) + 0.02);
    this.resT = (this.resT || 0) + dt; if (this.resT < 1) return;
    this.resT = 0;
    if (document.hidden || (this.store.d.settings.res || 'auto') !== 'auto') return;
    // never below 1 render pixel per screen point (that blurs) — unless the device needed smooth-mode level 2+
    const tune = this.tune(), floorPx = tune >= 2 ? 0.8 : 1;
    const lo = Math.min(1, Math.max(0.6, floorPx / (this.prCap || 1))), base = Math.max(this.vsync, 8.3);
    let s = this.prScale;
    const slow = this.ftAvg > base * 1.45;
    if (slow) s = Math.max(lo, s - 0.1); else if (this.ftAvg < base * 1.1) s = Math.min(1, s + 0.05);
    if (s !== this.prScale) { this.prScale = s; this.resize(); }
    // smooth mode: still slow at the resolution floor for ~5 s of driving -> step down hidden costs (remembered per device)
    this.slowT = slow && s <= lo + 1e-6 && this.g && this.g.t > 8 ? (this.slowT || 0) + 1 : 0;
    if (this.slowT >= 5 && tune < 3) { this.slowT = 0; this.setTune(tune + 1, true); }
  }

  // smooth-mode level for this device (Auto resolution only): 1 lighter mirrors, 2 lower pixel floor, 3 shorter draw distance
  tune() { return (this.store.d.settings.res || 'auto') === 'auto' ? (this.store.d.perfTune || 0) : 0; }
  setTune(n, announce) {
    this.store.d.perfTune = n; this.store.save();
    this.applyTune(); this.resize();
    if (announce) this.toast(`⚡ Smooth mode ${n}/3 for this device: ${['', 'lighter mirrors', 'slightly lower resolution', 'shorter draw distance'][n]} (Settings → Graphics resets it)`, 4);
  }
  applyTune() {
    const t = this.tune(), q = this.store.d.settings.quality;
    this.mirrorCam[0].far = this.mirrorCam[1].far = t >= 1 ? 220 : q === 'low' ? 300 : 700;
    this.mirrorCam.forEach((c) => c.updateProjectionMatrix());
    if (this.scene && this.scene.fog && this.fogFar0) {
      const k = t >= 3 ? 0.68 : 1;
      this.scene.fog.far = this.fogFar0 * k; this.camera.far = this.fogFar0 * k * 1.3 + 100; this.camera.updateProjectionMatrix();
    }
  }

  render() {
    const r = this.renderer, set = this.store.d.settings;
    r.setRenderTarget(null); r.clear();
    r.render(this.scene, this.camera);
    if (!this.bus) return;
    // side mirrors in every driving view (not top-down / cinematic); reversing camera whenever in R
    const showM = set.mirrors && this.view !== 'top' && this.view !== 'cinematic';
    const showCam = !!this.b && this.b.gear === 'R' && this.view !== 'top';
    this.mirrorQuads[0].visible = this.mirrorQuads[1].visible = showM; this.mirrorQuads[2].visible = showCam;
    if (!showM && !showCam) return;
    const q = set.quality, ud = this.bus.userData;
    this.mirrorFrame = (this.mirrorFrame || 0) + 1;
    // update rate: both mirrors every frame on desktop high/ultra; otherwise one mirror per frame
    const both = !MOBILE && (q === 'high' || q === 'ultra');
    const extV = ud.ext.visible, intV = ud.int.visible;
    ud.ext.visible = true; ud.int.visible = false;
    const parts = this.particles, pv = parts && parts.visible; if (parts) parts.visible = false;
    if (showM && ((q !== 'low' && this.tune() < 1) || this.mirrorFrame % 2 === 0)) {
      const which = (this.mirrorFrame >> (q === 'low' || this.tune() >= 1 ? 1 : 0)) & 1;
      ud.mirrorPos.forEach((mp, k) => {
        if (!both && k !== which) return;
        const mc = this.mirrorCam[k];
        mc.position.copy(mp).applyMatrix4(this.bus.matrixWorld);
        const back = tmpV.set(k === 0 ? 0.12 : -0.12, -0.05, -1).applyQuaternion(this.bus.quaternion);
        mc.lookAt(tmpV2.copy(mc.position).add(back));
        mc.position.addScaledVector(tmpV.set(k === 0 ? 1 : -1, 0, 0).applyQuaternion(this.bus.quaternion), 0.15);
        r.setRenderTarget(this.mirrorRT[k]); r.clear(); r.render(this.scene, mc);
      });
    }
    if (showCam) {
      const d = this.busDef, mc = this.mirrorCam[2];
      mc.position.set(0, d.hei - 0.35, -d.len / 2 - 0.15).applyMatrix4(this.bus.matrixWorld);
      mc.lookAt(tmpV2.set(0, 0, -d.len / 2 - 7).applyMatrix4(this.bus.matrixWorld));
      r.setRenderTarget(this.mirrorRT[2]); r.clear(); r.render(this.scene, mc);
    }
    if (parts) parts.visible = pv;
    ud.ext.visible = extV; ud.int.visible = intV;
    r.setRenderTarget(null);
    r.clearDepth();
    r.render(this.overlay, this.ortho);
  }
}
