// Realistic bus interior + driver cockpit. Built from the same body layout as the exterior (busLayout), so the
// windows, pillars and raked windscreen line up. Parts are merged per material (~20 draw calls for the whole cabin).
import * as THREE from 'three';
import { busLayout, shapeOf, extrudeSide, slab, Parts } from './vehicles.js';
import { canvasTex, shade, rng, MOBILE } from './util.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
const R90 = Math.PI / 2;

// ---------------------------------------------------------------- textures
function wallTex(bands, floorY, ceilY, upper, lower, dado) {
  // u = metres along the bus (repeat), v = height / 4 m
  return canvasTex(8, 512, (g, w, h) => {
    const Y = (y) => h - (y / 4) * h;
    const lo = bands[0][0] - 0.06;
    g.fillStyle = upper; g.fillRect(0, 0, w, h);
    g.fillStyle = lower; g.fillRect(0, Y(lo), w, h - Y(lo));
    g.fillStyle = dado; g.fillRect(0, Y(lo + 0.035), w, Y(lo - 0.02) - Y(lo + 0.035));
    for (let y = floorY + 0.12; y < lo - 0.05; y += 0.09) { g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, Y(y), w, 1); }
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, Y(floorY + 0.12), w, Y(floorY) - Y(floorY + 0.12)); // kick strip
    for (const [, y1] of bands) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, Y(y1 + 0.06), w, 2); }
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, Y(ceilY), w, 3);
  });
}
function floorTex(kind) {
  const t = canvasTex(256, 256, (g, w, h) => {
    const R = rng(7);
    if (kind === 'carpet') {
      g.fillStyle = '#3a3c48'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},${0.05 + R() * 0.06})`; g.fillRect(R() * w, R() * h, 2, 2); }
      g.strokeStyle = 'rgba(200,170,90,0.35)'; g.lineWidth = 3;
      for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(0, k * 64 + 32); for (let x = 0; x <= w; x += 16) g.lineTo(x, k * 64 + 32 + Math.sin(x / 20) * 8); g.stroke(); }
    } else {
      g.fillStyle = '#5b5850'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) { const c = R(); g.fillStyle = c < 0.33 ? 'rgba(255,255,255,0.12)' : c < 0.66 ? 'rgba(0,0,0,0.15)' : 'rgba(160,140,110,0.18)'; g.fillRect(R() * w, R() * h, 1.5, 1.5); }
      g.fillStyle = 'rgba(0,0,0,0.18)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 3, h); // anti-slip ribs
    }
  }, { repeat: true });
  return t;
}
function fabricTex(base, accent, pattern) {
  return canvasTex(128, 128, (g, w, h) => {
    const R = rng(3);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '255,255,255' : '0,0,0'},0.06)`; g.fillRect(R() * w, R() * h, 1, 1); }
    if (pattern) {
      g.strokeStyle = accent; g.lineWidth = 2; g.globalAlpha = 0.55;
      for (let y = 8; y < h; y += 32) for (let x = 8; x < w; x += 32) { g.beginPath(); g.moveTo(x, y + 8); g.lineTo(x + 8, y); g.lineTo(x + 16, y + 8); g.lineTo(x + 8, y + 16); g.closePath(); g.stroke(); }
      g.globalAlpha = 1;
    }
  }, { repeat: true });
}
function ceilTex(coach) {
  return canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = coach ? '#d9d3c7' : '#e4e4e0'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.13)';
    for (let y = 4; y < h; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < w; x += 8) g.fillRect(x, y, 1.6, 1.6); // perforation
    g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(0, 0, w, 2);
  }, { repeat: true });
}
function switchTex() {
  return canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#1b1c1f'; g.fillRect(0, 0, w, h);
    const cols = ['#e33', '#fb2', '#3c6', '#39f', '#eee'];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 7; c++) {
      const x = 10 + c * 35, y = 10 + r * 38;
      g.fillStyle = '#2c2e33'; g.fillRect(x, y, 28, 30);
      g.fillStyle = '#0d0e10'; g.fillRect(x + 4, y + 4, 20, 22);
      g.fillStyle = '#3a3d44'; g.fillRect(x + 5, y + (c + r) % 2 ? 5 : 15, 18, 10);
      g.fillStyle = cols[(c * 3 + r) % cols.length]; g.globalAlpha = 0.85; g.fillRect(x + 11, y + 2, 6, 2); g.globalAlpha = 1;
    }
  });
}
function textPanel(lines, bg, fg, w = 512, h = 128) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => { g.font = `bold ${l[1]}px sans-serif`; g.fillText(l[0], w / 2, h * ((i + 1) / (lines.length + 1))); });
  });
}
function screenTex() {
  return canvasTex(256, 144, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0b2a4a'); gr.addColorStop(1, '#1d5a7a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f3c14b'; g.beginPath(); g.arc(200, 40, 18, 0, 7); g.fill();
    g.fillStyle = '#163a24'; g.beginPath(); g.moveTo(0, h); g.lineTo(60, 80); g.lineTo(120, 120); g.lineTo(180, 70); g.lineTo(w, h); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 15px sans-serif'; g.fillText('WELCOME ABOARD', 14, 24);
  });
}

// ---------------------------------------------------------------- builder
export function buildBusInterior(def, liv, opts = {}) {
  const lht = opts.lht !== false, india = !!opts.india, night = !!opts.night;
  const Ly = busLayout(def);
  const { L, W, Hh, coach, dd, mini, zf, zr, yt, rake, wsB, frontTop, zAt, mid, wsT, bands, rear, pillarZ } = Ly;
  const sleeper = def.id === 'sleeper', lux = def.id === 'luxury';
  const city = !coach;
  const group = new THREE.Group();
  const P = new Parts(L, W);
  const floorY = dd ? 0.45 : 0.95; // double-deckers are low-floor (lower-deck headroom ~1.9 m)
  const hi = W / 2 - 0.13; // inner wall plane
  const ceilY = dd ? mid - 0.07 : yt - 0.07; // ceiling at the centre line
  const ceilE = dd ? mid - 0.07 : bands[bands.length - 1][1] + 0.14; // ceiling edge at the walls
  const doorSide = lht ? 1 : -1, drvSide = -doorSide;
  const drvX = drvSide * (W / 2 - 0.62);
  const doorZ0 = L / 2 - 1.85, doorZ1 = L / 2 - 0.75, doorTop = Hh - 0.36;
  const fy = (y) => zAt(y) - 0.08; // inner windscreen line

  // ---- materials
  const accent = coach ? liv.stripe : '#c8102e';
  const seatBase = lux ? '#23324d' : sleeper ? '#5d2f3a' : coach ? '#2b4a6b' : def.id === 'mini' ? '#2a5c8a' : '#a3262a';
  const mats = {
    wall: std({ map: wallTex(bands, floorY, ceilE, coach ? '#d8d0c0' : '#dedcd5', coach ? '#4a4a52' : '#9aa0a6', coach ? '#b08d4a' : '#6d7278'), roughness: 0.75, side: THREE.DoubleSide }),
    ceil: std({ map: ceilTex(coach), roughness: 0.85, side: THREE.DoubleSide }),
    floor: std({ map: floorTex(coach ? 'carpet' : 'vinyl'), roughness: 0.9 }),
    vinyl: std({ map: floorTex('vinyl'), roughness: 0.9 }),
    frame: std({ color: 0x24262a, roughness: 0.6, metalness: 0.2 }),
    rubber: std({ color: 0x121214, roughness: 0.9 }),
    dash: std({ color: coach ? 0x2b2c30 : 0x34363a, roughness: 0.78, metalness: 0.05 }),
    dashTop: std({ color: 0x1a1b1e, roughness: 0.95 }),
    chrome: std({ color: 0xdadde0, metalness: 1, roughness: 0.16 }),
    steel: std({ color: 0xb8bcc0, metalness: 0.85, roughness: 0.3 }),
    pole: std({ color: city && india ? 0xd9a400 : 0xc4c8cc, metalness: city && india ? 0.2 : 0.85, roughness: 0.3 }),
    seat: std({ map: fabricTex(seatBase, coach ? '#c9a24a' : shade(seatBase, 1.4), coach), roughness: 0.92 }),
    plastic: std({ color: def.id === 'mini' ? 0x2a6fb0 : india ? 0xb0282c : 0x2a5fa8, roughness: 0.45 }),
    cover: std({ color: 0xf2efe6, roughness: 0.9 }),
    curtain: std({ color: new THREE.Color(coach ? (lux ? 0x3b2b55 : 0x7a2430) : 0x355a7a), roughness: 0.95, side: THREE.DoubleSide }),
    wood: std({ color: 0x6b4a2e, roughness: 0.6 }),
    mattress: std({ color: 0xe9e2d0, roughness: 0.95 }),
    blanket: std({ map: fabricTex('#6a2034', '#e0b050', true), roughness: 0.95 }),
    lightStrip: new THREE.MeshBasicMaterial({ color: night ? 0xfff6e0 : 0xf4f0e4 }),
    blueLed: new THREE.MeshBasicMaterial({ color: 0x3f7bff }),
    red: std({ color: 0xc62828, roughness: 0.5 }),
    yellow: std({ color: 0xf2c200, roughness: 0.5 }),
    gold: std({ color: 0xd4a017, metalness: 0.8, roughness: 0.3 }),
    orange: std({ color: 0xff8a00, roughness: 0.7 }),
    green: std({ color: 0x2f8f2f, roughness: 0.6 }),
    lemon: std({ color: 0xe8e03a, roughness: 0.5 }),
    mirror: std({ color: 0xffffff, metalness: 1, roughness: 0.03, envMapIntensity: 1.4 }),
    visor: std({ color: 0x0c1218, roughness: 0.4, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }),
    glass: std({ color: coach ? 0x6f8a90 : 0xa9c1c8, metalness: 0.1, roughness: 0.04, transparent: true, opacity: coach ? 0.2 : 0.11, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }),
    wsGlass: std({ color: 0xc8dde2, metalness: 0.1, roughness: 0.02, transparent: true, opacity: 0.06, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.8 }),
    accent: std({ color: new THREE.Color(accent), roughness: 0.5 }),
    switches: new THREE.MeshBasicMaterial({ map: switchTex() }),
    screen: new THREE.MeshBasicMaterial({ map: screenTex() }),
    sign: new THREE.MeshBasicMaterial({ map: textPanel([[india ? 'यात्री सुरक्षित यात्रा करें' : 'PLEASE FASTEN SEAT BELT', 30], [india ? 'HAPPY JOURNEY • शुभ यात्रा' : 'NO SMOKING', 26]], '#14161a', '#f5c542') }),
    ladies: new THREE.MeshBasicMaterial({ map: textPanel([[india ? 'महिला / LADIES' : 'PRIORITY SEAT', 44]], '#7a1f3d', '#ffffff', 256, 64) }),
  };
  mats.seat.map.repeat.set(2, 2); mats.blanket.map.repeat.set(3, 3);
  mats.floor.map.repeat.set(1.5, 1.5); mats.vinyl.map.repeat.set(1.5, 1.5);
  mats.wall.map.repeat.set(1, 0.25); mats.wall.map.wrapS = mats.wall.map.wrapT = THREE.RepeatWrapping;
  mats.ceil.map.repeat.set(3, 3);

  // ---- side walls: flat panels with window holes (and the doorway on the door side)
  const winHole = (y0, y1, zBack, zFrontCap, inset = 0) => {
    const f0 = Math.min(zAt(y0) - 0.22, zFrontCap) - inset, f1 = Math.min(zAt(y1) - 0.22, zFrontCap) - inset, r = rear + inset;
    const a = y0 + inset, c = y1 - inset, q = 0.08;
    return [['M', r + q, a], ['L', f0 - q, a], ['Q', f0, a, f0, a + q], ['L', f1, c - q], ['Q', f1, c, f1 - q, c], ['L', r + q, c], ['Q', r, c, r, c - q], ['L', r, a + q], ['Q', r, a, r + q, a]];
  };
  const toSide = (geo, x) => geo.rotateY(-R90).translate(x, 0, 0); // shape (x=z, y=y) -> plane at x
  const myBands = bands.filter(([y0]) => y0 < ceilE);
  for (const s of [1, -1]) {
    const isDoor = s === doorSide;
    const zCap = isDoor ? doorZ0 - 0.12 : 99;
    const zFrontWall = isDoor ? doorZ0 : 99;
    const front = (y) => Math.min(fy(y), zFrontWall);
    const outline = [['M', zr + 0.08, floorY - 0.02], ['L', front(floorY), floorY - 0.02]];
    for (const y of [wsB, (wsB + ceilE) / 2, ceilE]) outline.push(['L', front(y), y]);
    outline.push(['L', zr + 0.08, ceilE]);
    const shp = shapeOf(outline);
    for (const [y0, y1] of myBands) shp.holes.push(shapeOf(winHole(y0, Math.min(y1, ceilE - 0.06), rear, zCap)));
    P.add('wall', toSide(new THREE.ShapeGeometry(shp, 8), s * hi));
    // glass + rubber frames
    for (const [y0, y1r] of myBands) {
      const y1 = Math.min(y1r, ceilE - 0.06);
      P.add('glass', toSide(new THREE.ShapeGeometry(shapeOf(winHole(y0, y1, rear, zCap)), 6), s * (W / 2 - 0.02)));
      const fr = shapeOf(winHole(y0, y1, rear, zCap)); fr.holes.push(shapeOf(winHole(y0, y1, rear, zCap, 0.035)));
      const fg = new THREE.ExtrudeGeometry(fr, { depth: 0.1, bevelEnabled: false, curveSegments: 6 });
      fg.translate(0, 0, -0.05); P.add('rubber', toSide(fg, s * (hi + 0.02)));
      // pillars (with curtains on coaches)
      for (const z of pillarZ[bands.indexOf(myBands.find((b) => b[0] === y0))] || []) {
        if (isDoor && z > zCap) continue;
        P.box('wall', 0.1, y1 - y0, coach ? 0.09 : 0.13, [s * (hi + 0.03), (y0 + y1) / 2, z]);
        if (coach) for (const dz of [-0.11, 0.11]) {
          for (let f = 0; f < 3; f++) P.box('curtain', 0.05, y1 - y0 + 0.05, 0.07, [s * (hi - 0.06 - f * 0.012), (y0 + y1) / 2 - 0.02, z + dz + Math.sign(dz) * f * 0.05], [0, 0, 0]);
        }
        if (coach && (Math.round(z * 3) % 3 === 0)) P.box('red', 0.04, 0.12, 0.05, [s * (hi - 0.03), y1 - 0.15, z]); // emergency hammer
      }
    }
    // driver-side window front piece / door-side area in front of the door
    if (isDoor) {
      const fr = shapeOf([['M', doorZ1, floorY - 0.02], ['L', fy(floorY), floorY - 0.02], ['L', fy(wsB), wsB], ['L', fy(ceilE), ceilE], ['L', doorZ1, ceilE]]);
      P.add('wall', toSide(new THREE.ShapeGeometry(fr, 4), s * hi));
      // header above the door, door frame posts, stairwell
      P.add('wall', toSide(new THREE.ShapeGeometry(shapeOf([['M', doorZ0, doorTop], ['L', doorZ1, doorTop], ['L', doorZ1, ceilE], ['L', doorZ0, ceilE]])), s * hi));
      for (const z of [doorZ0, doorZ1]) { P.box('frame', 0.12, doorTop - 0.45, 0.07, [s * (hi + 0.02), (doorTop + 0.45) / 2, z]); P.cyl('pole', 0.02, 0.02, doorTop - floorY - 0.1, [s * (hi - 0.12), (doorTop + floorY) / 2, z + (z === doorZ0 ? 0.1 : -0.1)]); }
      const stepTop = floorY - 0.02;
      for (let k = 0; k < 3; k++) {
        const y = 0.45 + (stepTop - 0.45) * (k / 3);
        P.box('vinyl', 0.32 + (2 - k) * 0.0, 0.04, doorZ1 - doorZ0 - 0.04, [s * (W / 2 - 0.2 - k * 0.27), y + 0.02, (doorZ0 + doorZ1) / 2]);
        P.box('yellow', 0.04, 0.042, doorZ1 - doorZ0 - 0.04, [s * (W / 2 - 0.05 - k * 0.27 - 0.17), y + 0.025, (doorZ0 + doorZ1) / 2]);
        P.box('frame', 0.27, stepTop - y, 0.04, [s * (W / 2 - 0.2 - k * 0.27), (stepTop + y) / 2, doorZ0 - 0.01]);
        P.box('frame', 0.27, stepTop - y, 0.04, [s * (W / 2 - 0.2 - k * 0.27), (stepTop + y) / 2, doorZ1 + 0.01]);
      }
    }
  }
  // ---- floor (stops short of the stairwell)
  const floorW = 2 * hi;
  P.box('floor', floorW, 0.04, (doorZ0 + 0.01) - (zr + 0.05), [0, floorY - 0.02, ((doorZ0 + 0.01) + (zr + 0.05)) / 2]);
  P.box('vinyl', hi + (W / 2 - 1.0) * 0 + 0.9, 0.04, fy(floorY) - doorZ0, [-doorSide * (hi - (hi + 0.9) / 2), floorY - 0.02, (doorZ0 + fy(floorY)) / 2]);
  // ---- ceiling: gently curved, with a lit centre strip
  {
    const len = fy(ceilE) - (zr + 0.08), cz = (fy(ceilE) + zr + 0.08) / 2;
    const g = new THREE.PlaneGeometry(floorW, len, 14, 1).rotateX(R90);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / hi; p.setY(i, ceilE + (ceilY - ceilE) * (1 - x * x)); }
    g.computeVertexNormals(); g.translate(0, 0, cz);
    P.add('ceil', g);
    if (!dd || true) {
      P.box('lightStrip', 0.16, 0.012, len - 1.2, [0, ceilY - 0.008, cz - 0.3]);
      P.box('frame', 0.22, 0.02, len - 1.15, [0, ceilY - 0.003, cz - 0.3]);
    }
    // rear wall + rear window
    const rw = shapeOf([['M', -hi, floorY - 0.02], ['L', hi, floorY - 0.02], ['L', hi, ceilE], ['L', 0, ceilY], ['L', -hi, ceilE]]);
    const rwy0 = coach && !dd ? yt - 0.75 : Hh * 0.55, rwy1 = Math.min(ceilE - 0.08, coach && !dd ? yt - 0.32 : yt - 0.4);
    if (rwy1 - rwy0 > 0.2) rw.holes.push(shapeOf([['M', -W / 2 + 0.35, rwy0], ['L', W / 2 - 0.35, rwy0], ['L', W / 2 - 0.35, rwy1], ['L', -W / 2 + 0.35, rwy1]]));
    P.add('wall', new THREE.ShapeGeometry(rw).translate(0, 0, zr + 0.08));
    if (rwy1 - rwy0 > 0.2) P.add('glass', new THREE.PlaneGeometry(W - 0.7, rwy1 - rwy0), [0, (rwy0 + rwy1) / 2, zr + 0.04]);
  }
  // ---- luggage racks / passenger service units (coach) or grab rails (city)
  const cabinZ0 = zr + 0.2, cabinZ1 = doorZ0 - 0.1;
  if (coach && !sleeper) {
    for (const s of [1, -1]) {
      const y = bands[0][1] + 0.04, len = cabinZ1 - cabinZ0 - 0.2, cz = (cabinZ0 + cabinZ1) / 2 - 0.1;
      P.box('frame', 0.42, 0.03, len, [s * (hi - 0.21), y, cz]); // shelf
      P.box('chrome', 0.03, 0.06, len, [s * (hi - 0.42), y + 0.04, cz]); // lip rail
      P.box('wall', 0.36, 0.09, len, [s * (hi - 0.2), y - 0.06, cz]); // PSU strip
      for (let z = cabinZ0 + 0.5; z < cabinZ1 - 0.3; z += lux ? 0.95 : 0.88) {
        P.cyl('lightStrip', 0.022, 0.022, 0.01, [s * (hi - 0.3), y - 0.106, z]);
        P.cyl('frame', 0.03, 0.03, 0.02, [s * (hi - 0.18), y - 0.11, z]); // AC eyeball
        P.box('blueLed', 0.01, 0.005, 0.05, [s * (hi - 0.38), y - 0.106, z + 0.12]);
      }
      // AC duct along the ceiling edge
      P.box('wall', 0.28, 0.1, len, [s * (hi - 0.55), ceilE + (ceilY - ceilE) * 0.28 - 0.06, cz]);
      for (let z = cabinZ0 + 0.4; z < cabinZ1 - 0.3; z += 0.6) P.box('frame', 0.2, 0.008, 0.12, [s * (hi - 0.55), ceilE + (ceilY - ceilE) * 0.28 - 0.112, z]);
    }
  } else if (!sleeper) {
    for (const s of [1, -1]) {
      const y = ceilE - 0.12;
      P.cyl('pole', 0.018, 0.018, cabinZ1 - cabinZ0, [s * 0.36, y, (cabinZ0 + cabinZ1) / 2], [R90, 0, 0], 8);
      for (let z = cabinZ0 + 0.5; z < cabinZ1 - 0.2; z += 0.55) {
        P.cyl('frame', 0.008, 0.008, 0.2, [s * 0.36, y - 0.1, z]); // strap
        P.add('frame', new THREE.TorusGeometry(0.06, 0.012, 6, 14), [s * 0.36, y - 0.26, z], [0, R90, 0]);
      }
      for (let z = cabinZ0 + 1.6; z < cabinZ1 - 0.5; z += 2.4) {
        P.cyl('pole', 0.019, 0.019, ceilE - floorY - 0.05, [s * 0.36, (ceilE + floorY) / 2, z], [0, 0, 0], 8);
        P.box('red', 0.05, 0.07, 0.04, [s * 0.36, 1.85, z + 0.03]); // stop button
      }
    }
  }
  // ---- passenger seats / berths
  const pitch = lux ? 0.96 : coach ? 0.88 : 0.78;
  const seatFrontDrv = zf - 2.65, seatFrontDoor = doorZ0 - 0.35;
  const seatGeoCache = {};
  const seatGeo = (kind) => (seatGeoCache[kind] ||= (() => {
    const tall = kind === 'coach' ? 1.25 : 1.02, recl = kind === 'coach' ? 0.15 : 0.1, th = kind === 'coach' ? 0.13 : 0.05;
    const cush = kind === 'coach' ? 0.13 : 0.05;
    const top = -0.16 - (tall - 0.52) * recl;
    const shp = shapeOf([['M', 0.23, 0.52 - cush], ['L', 0.24, 0.5], ['Q', 0.24, 0.53, 0.19, 0.535], ['L', -0.12, 0.52], ['L', top + 0.02, tall - 0.08],
      ['Q', top, tall, top - th / 2, tall], ['Q', top - th, tall, top - th, tall - 0.08], ['L', -0.16 - th, 0.42], ['L', -0.12, 0.52 - cush - 0.02]]);
    return extrudeSide(shp, kind === 'coach' ? 0.45 : 0.42, kind === 'coach' ? 0.035 : 0.015, 2);
  })());
  const seats = []; // passenger seat spots (for seated passenger figures)
  const addSeat = (x, z, kind, rot = 0) => {
    seats.push({ x, y: 0, z, rot });
    const m = kind === 'coach' ? 'seat' : 'plastic';
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const at = (lx, ly, lz) => [x + lx * cs + lz * sn, floorY + ly, z - lx * sn + lz * cs];
    P.add(m, seatGeo(kind).clone(), at(0, 0, 0), [0, rot, 0]);
    if (kind === 'coach') {
      P.box('cover', 0.36, 0.22, 0.17, at(0, 1.1, -0.32), [-0.15, rot, 0]);
      P.box('frame', 0.05, 0.05, 0.36, at(0.25, 0.68, -0.02), [0, rot, 0]);
      P.box('frame', 0.05, 0.05, 0.36, at(-0.25, 0.68, -0.02), [0, rot, 0]);
    } else {
      P.cyl('pole', 0.016, 0.016, 0.4, at(0, 1.03, -0.22), [0, rot, R90], 8); // grab rail on top of the back
    }
    P.box('frame', 0.36, 0.06, 0.06, at(0, 0.33, -0.02), [0, rot, 0]);
    P.box('frame', 0.05, 0.36, 0.05, at(0, 0.16, -0.02), [0, rot, 0]);
    P.box('frame', 0.36, 0.03, 0.05, at(0, 0.02, -0.02), [0, rot, 0]);
  };
  const kind = coach ? 'coach' : 'city';
  const xOuter = hi - 0.26, xInner = hi - 0.26 - 0.47;
  let ladiesDone = false;
  if (sleeper) {
    // 2+1 sleeper: singles on the driver side, doubles on the door side, two levels
    const bl = 1.88, yLow = floorY + 0.12, yUp = 2.02;
    for (const s of [drvSide, doorSide]) {
      const wid = s === doorSide ? 1.12 : 0.78, xc = s * (hi - wid / 2);
      const z1 = s === doorSide ? seatFrontDoor + 0.2 : seatFrontDrv + 0.2;
      for (let z = z1; z - bl > cabinZ0 - 0.05; z -= bl + 0.04) {
        const cz = z - bl / 2;
        for (const [y, lvl] of [[yLow, 0], [yUp, 1]]) {
          seats.push({ x: xc - (s === doorSide ? s * 0.22 : 0), y: y + 0.16 - floorY, z: cz, rot: 0, lie: true });
          if (s === doorSide) seats.push({ x: xc + s * 0.22, y: y + 0.16 - floorY, z: cz, rot: 0, lie: true });
          P.box('wood', wid, 0.06, bl, [xc, y, cz]);
          P.box('mattress', wid - 0.06, 0.1, bl - 0.06, [xc, y + 0.08, cz]);
          P.box('blanket', wid - 0.08, 0.025, bl * 0.45, [xc, y + 0.14, cz - bl * 0.18]);
          P.box('cover', wid * 0.7, 0.08, 0.22, [xc, y + 0.17, cz + bl / 2 - 0.2]);
          P.box('wood', wid, (lvl ? ceilE - 0.05 : yUp) - y, 0.04, [xc, ((lvl ? ceilE - 0.05 : yUp) + y) / 2, z]); // partition
          // aisle-side panel + curtain (half drawn)
          const ax = s * (hi - wid);
          P.box('wood', 0.04, 0.22, bl, [ax, y + 0.13, cz]);
          for (let f = 0; f < 5; f++) P.box('curtain', 0.03, (lvl ? ceilE - 0.1 : yUp - 0.04) - (y + 0.24), 0.16, [ax + s * 0.01 * (f % 2), ((lvl ? ceilE - 0.1 : yUp - 0.04) + y + 0.24) / 2, z - 0.12 - f * 0.13], [0, 0.35 * (f % 2 ? 1 : -1), 0]);
          P.box('blueLed', 0.01, 0.02, 0.18, [s * (hi - 0.01), y + 0.5, cz + 0.3]);
        }
        P.box('wood', 0.04, yUp - floorY, 0.04, [s * (hi - wid), (yUp + floorY) / 2, z - 0.02]);
      }
    }
  } else {
    const rowsFrom = (z1) => { const r = []; for (let z = z1; z > rear + 1.05; z -= pitch) r.push(z); return r; };
    const single = mini; // mini: 2+1
    for (const s of [drvSide, doorSide]) {
      const rows = rowsFrom(s === doorSide ? seatFrontDoor : seatFrontDrv);
      rows.forEach((z, ri) => {
        addSeat(s * xOuter, z, kind);
        if (!(single && s === doorSide)) addSeat(s * xInner, z, kind);
        if (!ladiesDone && india && city && s === doorSide && ri === 0) { ladiesDone = true; P.add('ladies', new THREE.PlaneGeometry(0.5, 0.12), [s * (hi - 0.005), bands[0][0] - 0.12, z - 0.1], [0, -s * R90, 0]); }
      });
    }
    // rear bench (5 across)
    const zb = rear + 0.62;
    for (let k = 0; k < 5; k++) addSeat(-hi + 0.26 + k * ((2 * hi - 0.52) / 4), zb, kind);
  }
  // ---- driver's cabin: partition behind the driver
  P.box('wall', 0.9, 1.05, 0.05, [drvSide * (hi - 0.45), floorY + 0.52, zf - 2.4]);
  P.box('glass', 0.9, 0.6, 0.02, [drvSide * (hi - 0.45), floorY + 1.35, zf - 2.4]);
  P.box('chrome', 0.04, 1.6, 0.04, [drvSide * (hi - 0.9), floorY + 0.8, zf - 2.4]);
  P.box('frame', 0.05, 0.05, 0.94, [drvSide * (hi - 0.45), floorY + 1.66, zf - 2.4], [0, R90, 0]);
  // fire extinguisher
  P.cyl('red', 0.06, 0.06, 0.38, [drvSide * (hi - 0.08), floorY + 0.35, zf - 2.3]);
  P.cyl('frame', 0.02, 0.025, 0.06, [drvSide * (hi - 0.08), floorY + 0.57, zf - 2.3]);

  // ---------------------------------------------------------------- cockpit
  // dashboard: one moulded profile across the width
  const dashTopY = wsB + 0.06;
  {
    const z0 = zf - 0.06;
    const shp = shapeOf([['M', z0, floorY], ['L', z0, wsB - 0.02], ['L', z0 - 0.08, dashTopY], ['Q', z0 - 0.45, dashTopY + 0.05, z0 - 0.7, dashTopY - 0.01],
      ['Q', z0 - 0.78, dashTopY - 0.03, z0 - 0.78, dashTopY - 0.1], ['L', z0 - 0.62, floorY + 0.32], ['Q', z0 - 0.58, floorY, z0 - 0.4, floorY]]);
    P.add('dash', extrudeSide(shp, 2 * hi, 0.03, 2));
    P.add('dashTop', slab(z0 - 0.08, dashTopY + 0.005, z0 - 0.62, dashTopY + 0.03, 2 * hi - 0.1, 0.004, 0));
  }
  // driver binnacle (hood over the instrument cluster)
  const clY = dd ? dashTopY + 0.06 : Math.max(dashTopY + 0.15, 1.5), clZ = zf - 0.82;
  {
    const shp = shapeOf([['M', zf - 0.45, dashTopY - 0.12], ['L', zf - 0.45, clY + 0.12], ['Q', zf - 0.55, clY + 0.17, clZ - 0.05, clY + 0.16], ['L', clZ - 0.09, clY + 0.12],
      ['L', clZ + 0.05, clY + 0.1], ['L', clZ - 0.02, clY - 0.11], ['L', zf - 0.95, dashTopY - 0.12]]);
    P.add('dash', extrudeSide(shp, 0.86, 0.03, 3), [drvX, 0, 0]);
  }
  const eye = new THREE.Vector3(drvX, dd ? 1.95 : 2.25, zf - 1.9);
  const dashTex = opts.dashTex;
  const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.22), new THREE.MeshBasicMaterial({ map: dashTex }));
  cluster.position.set(drvX, clY + 0.01, clZ - 0.03); cluster.lookAt(eye); group.add(cluster);
  // switch banks on either side of the binnacle
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), mats.switches);
    sw.position.set(drvX + s * 0.62, dashTopY + 0.07, zf - 0.72); sw.lookAt(eye); group.add(sw);
    P.box('dash', 0.38, 0.22, 0.12, [drvX + s * 0.62, dashTopY + 0.04, zf - 0.66], [-0.6, -s * 0.25, 0]);
  }
  // gear push-button pod (D N R) beside the driver, on the aisle side
  const gx = drvX - drvSide * 0.5;
  P.box('dash', 0.22, 0.5, 0.3, [gx, floorY + 0.28, zf - 1.05]);
  P.box('dash', 0.22, 0.06, 0.32, [gx, floorY + 0.56, zf - 1.07], [-0.35, 0, 0]);
  const gearLamps = {};
  ['D', 'N', 'R'].forEach((k, i) => {
    const m = new THREE.MeshBasicMaterial({ color: 0x2a2c30 });
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.05), m);
    btn.position.set(gx, floorY + 0.6 - i * 0.017, zf - 1.0 - i * 0.065); btn.rotation.x = -0.35; group.add(btn);
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.03), new THREE.MeshBasicMaterial({ map: textPanel([[k, 90]], '#111', '#fff', 128, 96), transparent: true }));
    lbl.position.set(0, 0.011, 0); lbl.rotation.x = -R90; btn.add(lbl);
    gearLamps[k] = m;
  });
  // handbrake lever + door switch
  P.box('frame', 0.05, 0.05, 0.2, [gx + drvSide * 0.0, floorY + 0.62, zf - 1.3], [-0.6, 0, 0]);
  P.box('red', 0.06, 0.06, 0.07, [gx, floorY + 0.68, zf - 1.38]);
  // steering wheel: column, shroud, stalks, 3-spoke bus wheel with thick rim
  const swTilt = new THREE.Group(), sw = new THREE.Group();
  swTilt.position.set(drvX, dd ? 1.42 : 1.62, zf - 1.15); swTilt.rotation.x = -0.92;
  const rimMat = std({ color: 0x151517, roughness: 0.55 });
  const rimTex = canvasTex(64, 8, (g, w, h) => { g.fillStyle = '#1b1b1d'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,0.05)'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h); }, { repeat: true });
  rimMat.map = rimTex; rimTex.repeat.set(24, 1);
  sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.024, 10, 48), rimMat));
  const spokeMat = mats.dash;
  for (const a of [-0.25, Math.PI + 0.25, -R90]) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.21, a === -R90 ? 0.06 : 0.07, 0.025), spokeMat);
    sp.rotation.z = a; sp.position.set(Math.cos(a) * 0.125, Math.sin(a) * 0.125, -0.012); sw.add(sp);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 20).rotateX(R90), mats.dash); hub.position.z = -0.02; sw.add(hub);
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), mats.chrome); badge.position.z = 0.012; sw.add(badge);
  swTilt.add(sw);
  const colm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.55, 12).rotateX(R90), mats.dash); colm.position.z = -0.3; swTilt.add(colm);
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.13, 0.22), mats.dash); shroud.position.set(0, 0, -0.16); swTilt.add(shroud);
  for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.018), mats.frame); st.position.set(s * 0.15, 0.02, -0.12); st.rotation.y = s * 0.15; swTilt.add(st); }
  group.add(swTilt);
  // driver seat (air-suspended, with headrest)
  {
    const sx = drvX, sz = zf - 2.1, sy = floorY;
    P.cyl('frame', 0.1, 0.13, 0.32, [sx, sy + 0.16, sz]);
    P.add('seat', extrudeSide(shapeOf([['M', 0.26, 0.38], ['L', 0.27, 0.48], ['Q', 0.27, 0.52, 0.2, 0.52], ['L', -0.16, 0.5], ['L', -0.3, 1.18], ['Q', -0.32, 1.24, -0.38, 1.22], ['L', -0.4, 1.18], ['L', -0.29, 0.4]]), 0.52, 0.05, 2), [sx, sy, sz]);
    P.box('seat', 0.3, 0.18, 0.1, [sx, sy + 1.34, sz - 0.36], [-0.18, 0, 0]);
    P.box('frame', 0.03, 0.12, 0.03, [sx, sy + 1.25, sz - 0.35]);
    for (const s of [-1, 1]) P.box('frame', 0.05, 0.05, 0.34, [sx + s * 0.29, sy + 0.72, sz - 0.02]);
  }
  // A-pillars following the rake, windscreen header, centre post (non-coach)
  for (const s of [1, -1]) {
    const a = new THREE.Vector3(s * (hi - 0.04), wsB, fy(wsB) + 0.02), c = new THREE.Vector3(s * (hi - 0.08), ceilE, fy(ceilE) + 0.02);
    const len = a.distanceTo(c), m = a.clone().add(c).multiplyScalar(0.5);
    P.box('frame', 0.16, len, 0.12, [m.x, m.y, m.z], [Math.atan2(c.z - a.z, c.y - a.y), 0, 0]);
  }
  const hdrY0 = Math.min(wsT, ceilE - 0.05);
  P.add('wall', slab(fy(hdrY0), hdrY0, fy(ceilE), ceilE + 0.02, 2 * hi, -0.02, 0));
  if (!coach) P.box('frame', 0.07, hdrY0 - wsB, 0.06, [0, (hdrY0 + wsB) / 2, (fy(wsB) + fy(hdrY0)) / 2 + 0.03], [Math.atan2(fy(hdrY0) - fy(wsB), hdrY0 - wsB), 0, 0]);
  // windscreen glass (faint reflections) on the inside
  P.add('wsGlass', slab(zAt(wsB + 0.05), wsB + 0.05, zAt(wsT), wsT, W - 0.22, 0.02, coach ? 0.1 : 0.03));
  // sun visors (tinted roller blinds) and the interior rear-view mirror
  {
    const vy0 = hdrY0 - 0.32, vy1 = hdrY0 - 0.02;
    P.add('visor', slab(fy(vy0) - 0.05, vy0, fy(vy1) - 0.05, vy1, 0.95, 0, 0), [drvX * 0.85, 0, 0]);
    P.box('frame', 1.0, 0.04, 0.04, [drvX * 0.85, vy1, fy(vy1) - 0.06]);
    const my = hdrY0 - 0.12, mz = fy(my) - 0.18;
    P.box('frame', 0.03, 0.12, 0.03, [0, my + 0.08, mz + 0.05]);
    P.box('frame', 0.62, 0.15, 0.04, [0, my, mz], [0.1, 0, 0]);
    P.add('mirror', new THREE.PlaneGeometry(0.58, 0.12).rotateY(Math.PI), [0, my, mz - 0.021], [0.1, 0, 0]);
    // destination LED box back + coach TV / info panel facing the saloon
    const bz = zf - 2.45;
    if (coach) {
      P.box('frame', 0.62, 0.38, 0.06, [0, ceilE - 0.3, bz + 0.03]);
      P.add('screen', new THREE.PlaneGeometry(0.56, 0.32).rotateY(Math.PI), [0, ceilE - 0.3, bz - 0.005]);
      P.box('frame', 0.04, 0.2, 0.04, [0, ceilE - 0.05, bz + 0.03]);
    } else {
      P.add('sign', new THREE.PlaneGeometry(1.0, 0.25).rotateY(Math.PI), [0, ceilE - 0.16, bz - 0.005]);
      P.box('frame', 1.04, 0.29, 0.03, [0, ceilE - 0.16, bz + 0.012]);
    }
  }
  // dash-top items: ticket machine, cabin fan, idol + nimbu-mirchi (India)
  if (city) { P.box('frame', 0.18, 0.08, 0.22, [drvX - drvSide * 0.72, dashTopY + 0.05, zf - 0.55], [0, 0.3, 0]); P.box('lightStrip', 0.1, 0.005, 0.06, [drvX - drvSide * 0.72, dashTopY + 0.092, zf - 0.58], [0, 0.3, 0]); }
  {
    const fx = drvX - drvSide * 1.05, fz = zf - 0.42;
    P.cyl('frame', 0.03, 0.05, 0.1, [fx, dashTopY + 0.05, fz]);
    P.add('frame', new THREE.TorusGeometry(0.1, 0.008, 6, 24), [fx, dashTopY + 0.2, fz], [0, 0.6 * drvSide, 0]);
    P.cyl('steel', 0.09, 0.09, 0.012, [fx, dashTopY + 0.2, fz], [R90, 0.6 * drvSide, 0], 16);
  }
  if (india) {
    const ix = 0, iz = zf - 0.3, iy = dashTopY + 0.03;
    P.cyl('accent', 0.06, 0.07, 0.03, [ix, iy, iz]);
    P.cyl('gold', 0.025, 0.045, 0.1, [ix, iy + 0.08, iz]);
    P.add('gold', new THREE.SphereGeometry(0.03, 10, 8), [ix, iy + 0.16, iz]);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; P.add(k % 2 ? 'orange' : 'yellow', new THREE.SphereGeometry(0.014, 6, 5), [ix + Math.cos(a) * 0.065, iy + 0.035, iz + Math.sin(a) * 0.065]); }
    // nimbu-mirchi hanging from the mirror
    const my = hdrY0 - 0.12, mz = fy(my) - 0.18, hx = 0.18;
    P.cyl('frame', 0.003, 0.003, 0.28, [hx, my - 0.2, mz]);
    P.add('lemon', new THREE.SphereGeometry(0.03, 10, 8), [hx, my - 0.1, mz], [0, 0, 0], [1, 1.25, 1]);
    for (let k = 0; k < 5; k++) P.add('green', new THREE.ConeGeometry(0.008, 0.07, 6), [hx + (k - 2) * 0.006, my - 0.2 - k * 0.035, mz], [Math.PI, 0, (k - 2) * 0.08]);
    P.add('lemon', new THREE.SphereGeometry(0.026, 10, 8), [hx, my - 0.38, mz], [0, 0, 0], [1, 1.2, 1]);
    // marigold garland across the windscreen header
    if (opts.garland) for (let k = 0; k <= 36; k++) {
      const t = k / 36, x = -hi + 0.15 + t * (2 * hi - 0.3), y = hdrY0 - 0.05 - Math.sin(t * Math.PI) * 0.16;
      P.add(k % 2 ? 'orange' : 'yellow', new THREE.SphereGeometry(0.017, 7, 6), [x, y, fy(y) - 0.05]);
    }
  }
  // outside mirror heads seen through the side windows
  if (opts.mirrorPos) for (const mp of opts.mirrorPos) {
    P.box('frame', 0.14, coach ? 0.54 : 0.5, coach ? 0.3 : 0.28, [mp.x, mp.y, mp.z]);
    P.add('mirror', new THREE.PlaneGeometry(0.11, coach ? 0.46 : 0.42).rotateY(Math.PI), [mp.x, mp.y, mp.z - (coach ? 0.152 : 0.142)]);
    if (!coach) P.box('frame', 0.5, 0.04, 0.04, [mp.x - Math.sign(mp.x) * 0.23, mp.y + 0.48, mp.z - 0.06]);
  }

  // ---- wipers: wrapper tilted with the windscreen, inner pivot swings about the glass normal
  const wipers = [];
  const wsTilt = Math.atan2(rake, frontTop - wsB);
  const armLen = Math.min(1.05, (wsT - wsB) * 0.8, W * 0.42);
  for (const px of [-W * 0.4, W * 0.03]) {
    const wrap = new THREE.Group(); wrap.position.set(px, wsB + 0.06, zf + 0.1); wrap.rotation.x = -wsTilt;
    const piv = new THREE.Group(); piv.rotation.z = -1.35;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.025, armLen, 0.02), mats.rubber); arm.position.set(0, armLen / 2, 0.02); piv.add(arm);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, armLen * 0.85, 0.025), mats.rubber); blade.position.set(0.03, armLen * 0.55, 0.005); piv.add(blade);
    wrap.add(piv); group.add(wrap); wipers.push(piv);
  }

  // ---- interior door leaf (glass panels in a frame), moved by the game together with the outside door
  const door = new THREE.Group();
  {
    const dh = doorTop - 0.5, dw = doorZ1 - doorZ0 - 0.04;
    const fm = new THREE.Mesh(new THREE.BoxGeometry(0.04, dh, dw), mats.frame); door.add(fm);
    fm.scale.set(1, 1, 1);
    for (const [y0, y1] of [[0.1, 0.45], [0.5, 0.97]]) {
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(dw - 0.12, dh * (y1 - y0)).rotateY(R90), mats.glass);
      gl.position.set(-doorSide * 0.025, -dh / 2 + dh * (y0 + y1) / 2, 0); door.add(gl);
    }
    fm.material = mats.frame;
    // frame drawn as a border: hollow it visually with an inner dark panel only at the bottom kick-plate
    fm.geometry = new THREE.BoxGeometry(0.035, dh, dw);
    fm.visible = false;
    for (const [y, h] of [[dh / 2 - 0.03, 0.06], [-dh / 2 + dh * 0.08, dh * 0.16], [-dh / 2 + dh * 0.475, 0.05]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, dw), mats.frame); b.position.y = y; door.add(b); }
    for (const z of [-dw / 2 + 0.03, dw / 2 - 0.03]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, dh, 0.06), mats.frame); b.position.z = z; door.add(b); }
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, dh * 0.5, 8), mats.pole); handle.position.set(-doorSide * 0.05, 0, -dw / 2 + 0.12); door.add(handle);
    door.position.set(doorSide * (W / 2 - 0.02), 0.5 + dh / 2, (doorZ0 + doorZ1) / 2);
  }
  group.add(door);

  // ---- assemble merged parts
  const pr = P.done();
  for (const k in pr.geo) {
    const m = new THREE.Mesh(pr.geo[k], mats[k] || mats.frame);
    if (['wall', 'ceil', 'dash', 'seat', 'plastic', 'wood', 'frame'].includes(k)) m.castShadow = true;
    if (!['glass', 'wsGlass', 'visor', 'lightStrip', 'blueLed', 'mirror', 'screen', 'sign', 'switches', 'ladies'].includes(k)) m.receiveShadow = true;
    if (k === 'glass' || k === 'wsGlass' || k === 'visor') m.renderOrder = 2;
    group.add(m);
  }
  // soft cabin light so the inside never goes pitch black (stronger at night)
  const lamp = new THREE.PointLight(0xfff2dc, night ? 9 : 2.2, L * 0.9, 1.6);
  lamp.position.set(0, ceilY - 0.3, 0); group.add(lamp);
  // every point light is evaluated for every lit pixel on screen: phones get one cabin lamp, not two
  if (!MOBILE) { const lamp2 = new THREE.PointLight(0xfff2dc, night ? 4 : 1.2, 4, 1.6);
    lamp2.position.set(drvX * 0.5, ceilE - 0.2, zf - 1.4); group.add(lamp2); } else lamp.intensity *= 1.4;

  return {
    seats, floorY,
    group, steer: sw, wipers, gearLamps, door, eye,
    paxEye: sleeper ? new THREE.Vector3(drvSide * 0.2, floorY + 1.6, -L * 0.32) : new THREE.Vector3(doorSide * -(hi - 0.26), floorY + 1.2, -L * 0.15), // sleeper: standing in the aisle
  };
}
