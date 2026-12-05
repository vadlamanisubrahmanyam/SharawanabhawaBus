// DOM UI: menus, garage, company, settings, HUD, touch/keyboard/tilt controls, results.
import { COUNTRIES, ROAD_TYPES, BUSES, HORNS, WEATHERS, TIMES, VIEW_NAMES, DRIVER_COST } from './data.js';
import { fmtMoney, clamp } from './util.js';
import { DS } from './road.js';

const $ = (sel, el = document) => el.querySelector(sel);
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export class UI {
  constructor(store, audio) {
    this.store = store; this.audio = audio;
    this.input = { steer: 0, throttle: 0, brake: 0, handbrake: false, horn: false };
    this.look = { yaw: 0, pitch: 0 };
    this.keys = {};
    this.root = $('#ui');
    this.hudEl = null;
    this.wheelAngle = 0; this.wheelHeld = false;
    this.tilt = 0;
    this.trip = { weather: 'clear', time: 'day' };
    this.free = { country: store.d.country, road: 'ghat', weather: 'clear', time: 'day', density: 'med', fuel: true };
    this.bindKeys();
    window.addEventListener('deviceorientation', (e) => {
      if (e.beta == null) return;
      const ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
      const v = ang === 90 ? e.beta : ang === -90 || ang === 270 ? -e.beta : e.gamma;
      this.tilt = clamp(v / 28, -1, 1);
    });
    window.__back = () => this.back();
  }
  get country() { return COUNTRIES[this.store.d.country] || COUNTRIES.india; }
  fmt(v) { return fmtMoney(v, this.country); }
  click() { this.audio.init(); this.audio.click(); }
  setGame(g) { this.game = g; }

  screen(html, cls = '') {
    this.root.innerHTML = '';
    const el = h(`<div class="screen ${cls}">${html}</div>`);
    this.root.appendChild(el);
    el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { this.click(); this[b.dataset.go](); }));
    this.hudEl = null;
    return el;
  }
  back() {
    if (this.hudEl) { this.togglePause(); return; }
    if (this.current === 'menu') { try { window.ReactNativeWebView && window.ReactNativeWebView.postMessage('exit'); } catch (e) {} return; }
    this.menu();
  }

  // ------------------------------------------------------------ main menu
  menu() {
    this.current = 'menu';
    if (this.game) { this.game.running = false; this.audio.update(0, 0, 0, false, false, true); }
    const d = this.store.d, c = this.country;
    const el = this.screen(`
      <div class="menu-bg"></div>
      <div class="menu">
        <div class="title"><span class="logo">🚌</span><div><h1>SAFAR</h1><h2>BUS SIMULATOR</h2></div></div>
        <div class="row money-row"><span class="chip">💰 ${this.fmt(d.money)}</span><button class="chip" id="ctry">${c.flag} ${c.name} ▾</button><span class="chip">🏢 ${esc(d.company)}</span></div>
        <div class="menu-grid">
          <button class="big primary" data-go="career"><b>▶ Career</b><small>Routes, passengers, timetable</small></button>
          <button class="big" data-go="freeDrive"><b>🛣️ Free Drive</b><small>Any country · any road · any weather</small></button>
          <button class="big" data-go="garage"><b>🔧 Garage</b><small>Buses, livery, horns, repair</small></button>
          <button class="big" data-go="companyScreen"><b>🏢 Company</b><small>Hire drivers, stats</small></button>
          <button class="big" data-go="settings"><b>⚙️ Settings</b><small>Graphics, controls, sound</small></button>
          <button class="big" data-go="help"><b>❓ How to play</b><small>Controls & rules</small></button>
        </div>
        ${window.ReactNativeWebView ? '' : '<button class="chip" id="fs">⛶ Full screen</button>'}
        <p class="foot">Trips: ${d.stats.trips} · ${d.stats.km.toFixed(1)} km driven · ${d.stats.pax} passengers</p>
      </div>`, 'menu-screen');
    $('#ctry', el).addEventListener('click', () => { this.click(); this.countryPick(() => this.menu()); });
    const fs = $('#fs', el);
    if (fs) fs.onclick = async () => {
      this.click();
      try { await document.documentElement.requestFullscreen(); if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape'); } catch (e) {}
    };
  }

  countryPick(done) {
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" id="bk">←</button><h3>Choose country</h3></div>
      <div class="cards">${Object.entries(COUNTRIES).map(([k, c]) => `
        <button class="card ${k === this.store.d.country ? 'sel' : ''}" data-k="${k}"><div class="flag">${c.flag}</div><b>${c.name}</b>
        <small>Drives on the ${c.side} · ${c.routes.length} routes · ${c.cur}</small></button>`).join('')}</div></div>`);
    $('#bk', el).onclick = () => { this.click(); done(); };
    el.querySelectorAll('.card').forEach((b) => b.addEventListener('click', () => { this.click(); this.store.d.country = b.dataset.k; this.store.save(); done(); }));
  }

  // ------------------------------------------------------------ career
  career() {
    this.current = 'career';
    const d = this.store.d, c = this.country;
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" data-go="menu">←</button><h3>${c.flag} Career — ${c.name}</h3>
        <button class="chip" id="ctry">Change country</button></div>
        <div class="opts">
          ${this.seg('Weather', 'weather', WEATHERS, this.trip.weather)}
          ${this.seg('Time', 'time', TIMES, this.trip.time)}
          ${this.busSeg()}
        </div>
        <div class="cards routes">${c.routes.map((r) => { const rt = ROAD_TYPES[r.road]; const best = d.best[r.id] || 0; return `
          <button class="card route" data-id="${r.id}">
            <div class="rt-ico">${rt.icon}</div>
            <b>${r.from} → ${r.to}</b>
            <small>${rt.name} · ${r.stops.length} stops · ${(rt.len / 1000).toFixed(1)} km · limit ${rt.limit}</small>
            <small class="desc">${rt.desc}</small>
            <span class="stars">${stars(best)}</span>
          </button>`; }).join('')}</div></div>`);
    this.wireSeg(el, this.trip);
    $('#ctry', el).onclick = () => { this.click(); this.countryPick(() => this.career()); };
    el.querySelectorAll('.route').forEach((b) => b.addEventListener('click', () => {
      this.click();
      const r = c.routes.find((x) => x.id === b.dataset.id);
      this.launch({ mode: 'career', country: c, route: r, roadType: r.road, weather: this.trip.weather, time: this.trip.time, busId: d.bus });
    }));
  }
  busSeg() {
    const d = this.store.d;
    return `<div class="seg"><label>Bus</label><div>${BUSES.filter((b) => d.owned.includes(b.id)).map((b) => `<button data-bus="${b.id}" class="${b.id === d.bus ? 'on' : ''}">${b.name}</button>`).join('')}</div></div>`;
  }
  seg(label, key, obj, cur) {
    return `<div class="seg"><label>${label}</label><div>${Object.entries(obj).map(([k, v]) => `<button data-k="${key}" data-v="${k}" class="${k === cur ? 'on' : ''}">${v.icon || ''} ${v.name}</button>`).join('')}</div></div>`;
  }
  wireSeg(el, target) {
    el.querySelectorAll('.seg button[data-k]').forEach((b) => b.addEventListener('click', () => {
      this.click(); target[b.dataset.k] = b.dataset.v;
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    }));
    el.querySelectorAll('.seg button[data-bus]').forEach((b) => b.addEventListener('click', () => {
      this.click(); this.store.d.bus = b.dataset.bus; this.store.save();
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    }));
  }

  // ------------------------------------------------------------ free drive
  freeDrive() {
    this.current = 'free';
    const f = this.free;
    const cs = Object.fromEntries(Object.entries(COUNTRIES).map(([k, c]) => [k, { name: c.name, icon: c.flag }]));
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" data-go="menu">←</button><h3>🛣️ Free Drive</h3></div>
        <div class="opts">
          ${this.seg('Country', 'country', cs, f.country)}
          ${this.seg('Road type', 'road', ROAD_TYPES, f.road)}
          ${this.seg('Weather', 'weather', WEATHERS, f.weather)}
          ${this.seg('Time', 'time', TIMES, f.time)}
          ${this.seg('Traffic', 'density', { off: { name: 'None' }, low: { name: 'Light' }, med: { name: 'Normal' }, high: { name: 'Heavy' } }, f.density)}
          ${this.seg('Fuel', 'fuel', { true: { name: 'Unlimited' }, false: { name: 'Realistic' } }, String(f.fuel))}
          ${this.busSeg()}
        </div>
        <p class="hint" id="rdesc"></p>
        <button class="big primary go" id="go"><b>▶ Drive</b></button></div>`);
    this.wireSeg(el, f);
    const upd = () => { const r = ROAD_TYPES[f.road]; $('#rdesc', el).textContent = `${r.icon} ${r.name}: ${r.desc} · speed limit ${r.limit} km/h · ${COUNTRIES[f.country].name} drives on the ${COUNTRIES[f.country].side}`; };
    el.addEventListener('click', upd); upd();
    $('#go', el).onclick = () => {
      this.click();
      const c = COUNTRIES[f.country];
      const towns = c.routes.flatMap((r) => r.stops);
      const pick = (n) => { const out = []; let k = Math.floor(Math.random() * towns.length); for (let i = 0; i < n; i++) out.push(towns[(k + i * 3) % towns.length]); return out; };
      const stops = pick(5);
      const route = { id: 'free-' + f.country + '-' + f.road, from: stops[0], to: stops[4], road: f.road, stops };
      this.launch({ mode: 'free', country: c, route, roadType: f.road, weather: f.weather, time: f.time, busId: this.store.d.bus, density: f.density, freeFuel: String(f.fuel) === 'true', seedSalt: String(Math.random()) });
    };
  }

  launch(cfg) {
    this.audio.init();
    this.loading(true);
    setTimeout(() => {
      try { this.game.start(cfg); } catch (e) { console.error(e); this.loading(false); this.toast('Failed to build route: ' + e.message, 5, 'bad'); return; }
      this.loading(false);
      this.hud0();
    }, 60);
  }
  loading(on) {
    let el = $('#loading');
    if (on && !el) { el = h('<div id="loading"><div class="spin">🚌</div><p>Building the road…</p></div>'); document.body.appendChild(el); }
    if (!on && el) el.remove();
  }

  // ------------------------------------------------------------ garage
  garage() {
    this.current = 'garage';
    const d = this.store.d;
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" data-go="menu">←</button><h3>🔧 Garage</h3><span class="chip">💰 ${this.fmt(d.money)}</span></div>
      <div class="cards">${BUSES.map((b) => { const own = d.owned.includes(b.id); const liv = this.store.livery(b.id); return `
        <div class="card bus ${b.id === d.bus ? 'sel' : ''}">
          <div class="bus-pic" style="--b:${liv.body};--s:${liv.stripe};--r:${liv.roof}"><i></i><span>${b.decks === 2 ? '<em></em>' : ''}</span></div>
          <b>${b.name}</b>
          <small>${b.seats} seats · ${b.top} km/h · fare ×${b.fare}</small>
          <div class="bars"><span>Accel</span><i style="--w:${b.accel / 1.5 * 100}%"></i><span>Comfort</span><i style="--w:${b.comfort / 1.3 * 100}%"></i><span>Grip</span><i style="--w:${b.grip / 1.08 * 100}%"></i></div>
          ${own ? `<div class="row"><button data-sel="${b.id}">${b.id === d.bus ? '✓ Selected' : 'Select'}</button><button data-liv="${b.id}">🎨 Livery</button></div>`
            : `<button class="buy" data-buy="${b.id}" ${d.money < b.price ? 'disabled' : ''}>Buy ${this.fmt(b.price)}</button>`}
        </div>`; }).join('')}</div>
      <div class="opts">
        <div class="seg"><label>Horn</label><div>${HORNS.map((x) => `<button data-horn="${x.id}" class="${x.id === d.horn ? 'on' : ''}">${x.name}</button>`).join('')}<button id="test">🔊 Test</button></div></div>
        <div class="seg"><label>Damage ${d.damage}%</label><div><button id="repair" ${d.damage === 0 ? 'disabled' : ''}>Repair ${this.fmt(d.damage * 120)}</button></div></div>
      </div></div>`);
    el.querySelectorAll('[data-sel]').forEach((b) => b.onclick = () => { this.click(); d.bus = b.dataset.sel; this.store.save(); this.garage(); });
    el.querySelectorAll('[data-buy]').forEach((b) => b.onclick = () => {
      const bus = BUSES.find((x) => x.id === b.dataset.buy);
      if (d.money < bus.price) return;
      this.audio.init(); this.audio.cash(); d.money -= bus.price; d.owned.push(bus.id); d.bus = bus.id; this.store.save(); this.garage();
    });
    el.querySelectorAll('[data-liv]').forEach((b) => b.onclick = () => { this.click(); this.livery(b.dataset.liv); });
    el.querySelectorAll('[data-horn]').forEach((b) => b.onclick = () => { this.click(); d.horn = b.dataset.horn; this.store.save(); el.querySelectorAll('[data-horn]').forEach((x) => x.classList.toggle('on', x === b)); });
    $('#test', el).onclick = () => { this.audio.init(); this.audio.horn(true, d.horn); setTimeout(() => this.audio.horn(false), 1300); };
    $('#repair', el).onclick = () => { const cost = d.damage * 120; if (d.money < cost) { this.toast('Not enough money', 2, 'bad'); return; } d.money -= cost; d.damage = 0; this.store.save(); this.audio.cash(); this.garage(); };
  }

  livery(id) {
    const d = this.store.d, liv = this.store.livery(id), bus = BUSES.find((b) => b.id === id);
    const presets = [
      ['State Red', '#c0392b', '#f1c40f', '#ecf0f1'], ['Royal Blue', '#1f4e8c', '#e0e0e0', '#ffffff'], ['Ghat Green', '#1e8449', '#f4d03f', '#ecf0f1'],
      ['Night Rider', '#1c2833', '#d35400', '#2c3e50'], ['Saffron', '#e67e22', '#ffffff', '#27ae60'], ['Pink City', '#e91e63', '#fce4ec', '#ffffff'],
      ['Desert Gold', '#d4ac0d', '#6e2c00', '#f9e79f'], ['Silver Line', '#bdc3c7', '#2e86c1', '#ecf0f1'],
    ];
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" data-go="garage">←</button><h3>🎨 Livery — ${bus.name}</h3></div>
      <div class="liv">
        <div class="bus-pic big" id="pv"><i></i><span>${bus.decks === 2 ? '<em></em>' : ''}</span><b id="pvname"></b></div>
        <div class="opts">
          <div class="seg"><label>Body</label><div><input type="color" id="cb" value="${liv.body}"></div></div>
          <div class="seg"><label>Stripe</label><div><input type="color" id="cs" value="${liv.stripe}"></div></div>
          <div class="seg"><label>Roof</label><div><input type="color" id="cr" value="${liv.roof}"></div></div>
          <div class="seg"><label>Name on bus</label><div><input type="text" id="cn" maxlength="20" value="${esc(liv.company)}"></div></div>
          <div class="seg"><label>Presets</label><div>${presets.map((p, i) => `<button data-p="${i}" style="background:${p[1]};color:${p[2]}">${p[0]}</button>`).join('')}</div></div>
        </div>
        <button class="big primary" id="save"><b>Save livery</b></button>
      </div></div>`);
    const upd = () => {
      const pv = $('#pv', el); pv.style.setProperty('--b', $('#cb', el).value); pv.style.setProperty('--s', $('#cs', el).value); pv.style.setProperty('--r', $('#cr', el).value);
      $('#pvname', el).textContent = $('#cn', el).value.toUpperCase(); $('#pvname', el).style.color = $('#cs', el).value;
    };
    el.addEventListener('input', upd); upd();
    el.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => { const p = presets[+b.dataset.p]; $('#cb', el).value = p[1]; $('#cs', el).value = p[2]; $('#cr', el).value = p[3]; upd(); });
    $('#save', el).onclick = () => { this.click(); d.liveries[id] = { body: $('#cb', el).value, stripe: $('#cs', el).value, roof: $('#cr', el).value, company: $('#cn', el).value || d.company }; this.store.save(); this.toast('Livery saved', 1.5, 'good'); this.garage(); };
  }

  // ------------------------------------------------------------ company
  companyScreen() {
    this.current = 'company';
    const d = this.store.d;
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" data-go="menu">←</button><h3>🏢 Company</h3><span class="chip">💰 ${this.fmt(d.money)}</span></div>
      <div class="opts">
        <div class="seg"><label>Company name</label><div><input type="text" id="cn" maxlength="22" value="${esc(d.company)}"><button id="sv">Save</button></div></div>
        <div class="seg"><label>Drivers</label><div><span class="chip">👨‍✈️ ${d.drivers} hired</span><button id="hire" ${d.money < DRIVER_COST ? 'disabled' : ''}>Hire driver ${this.fmt(DRIVER_COST)}</button></div></div>
      </div>
      <div class="stats">
        <div><b>${d.owned.length}</b><small>Buses owned</small></div>
        <div><b>${d.driverRoutes.length}</b><small>Routes unlocked for drivers</small></div>
        <div><b>${d.stats.trips}</b><small>Trips completed</small></div>
        <div><b>${d.stats.km.toFixed(1)}</b><small>km driven</small></div>
        <div><b>${d.stats.pax}</b><small>Passengers carried</small></div>
        <div><b>${this.fmt(d.stats.fines)}</b><small>Fines paid</small></div>
      </div>
      <p class="hint">Hired drivers run your completed routes. They earn a share after each trip you finish and up to 8 hours of income while you're away (≈ ${this.fmt(1500)} per driver per hour, needs at least one completed route).</p>
      </div>`);
    $('#sv', el).onclick = () => { this.click(); d.company = $('#cn', el).value || d.company; this.store.save(); this.toast('Saved', 1.2, 'good'); };
    $('#hire', el).onclick = () => { if (d.money < DRIVER_COST) return; d.money -= DRIVER_COST; d.drivers++; this.store.save(); this.audio.init(); this.audio.cash(); this.companyScreen(); };
  }

  // ------------------------------------------------------------ settings
  settings(fromPause) {
    const s = this.store.d.settings;
    const o = (k, opts) => `<div class="seg"><label>${opts.label}</label><div>${opts.v.map(([v, n]) => `<button data-s="${k}" data-v="${v}" class="${String(s[k]) === String(v) ? 'on' : ''}">${n}</button>`).join('')}</div></div>`;
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" id="bk">←</button><h3>⚙️ Settings</h3></div>
      <div class="opts">
        ${o('quality', { label: 'Graphics', v: [['low', 'Low'], ['med', 'Medium'], ['high', 'High + shadows']] })}
        ${o('steer', { label: 'Steering', v: [['wheel', '🎡 Wheel'], ['buttons', '◀ ▶ Buttons'], ['tilt', '📱 Tilt']] })}
        ${o('sens', { label: 'Steer sensitivity', v: [['0.6', 'Low'], ['1', 'Normal'], ['1.5', 'High']] })}
        ${o('units', { label: 'Units', v: [['kmh', 'km/h'], ['mph', 'mph']] })}
        ${o('mirrors', { label: 'Live mirrors', v: [['true', 'On'], ['false', 'Off']] })}
        ${o('density', { label: 'Career traffic', v: [['low', 'Light'], ['med', 'Normal'], ['high', 'Heavy']] })}
        ${o('drive', { label: 'Driving side', v: [['auto', 'By country'], ['left', 'Keep left'], ['right', 'Keep right']] })}
        ${o('volume', { label: 'Volume', v: [['0', 'Mute'], ['0.4', 'Low'], ['0.8', 'Normal'], ['1.2', 'Loud']] })}
        ${o('hud', { label: 'HUD', v: [['true', 'Full'], ['false', 'Minimal']] })}
      </div>
      <button class="danger" id="reset">Reset all progress</button></div>`);
    el.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => {
      this.click();
      const k = b.dataset.s; let v = b.dataset.v;
      if (v === 'true') v = true; else if (v === 'false') v = false; else if (!isNaN(+v)) v = +v;
      const prevQ = s.quality; s[k] = v; this.store.save();
      if (k === 'volume') this.audio.setVolume(v);
      if (k === 'quality' && prevQ !== v && this.game) this.game.makeRenderer();
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    });
    $('#bk', el).onclick = () => { this.click(); if (fromPause) { this.hud0(); this.game.paused = true; this.togglePause(true); } else this.menu(); };
    $('#reset', el).onclick = () => { if (confirm('Reset all money, buses and progress?')) { this.store.reset(); this.menu(); } };
    if (fromPause) $('#reset', el).remove();
  }

  help() {
    this.screen(`
      <div class="panel"><div class="hdr"><button class="back" data-go="menu">←</button><h3>❓ How to play</h3></div>
      <div class="help">
        <p><b>Goal:</b> drive the route, stop in the yellow bay at every bus stop, open the doors 🚪, let passengers get off and on, close the doors and continue. Reach the terminus to finish the trip.</p>
        <p><b>Earn:</b> each ticket pays a fare. Arriving on time at a stop pays a bonus. A smooth ride (no harsh braking, no fast cornering, no crashes) gives more ★ and a bigger trip bonus.</p>
        <p><b>Lose:</b> speed-camera fines, collision fines, breaking toll barriers, wrong-side driving, missing stops, hitting animals. Refuel ⛽ by stopping at the fuel station forecourt.</p>
        <p><b>Touch:</b> turn the steering wheel (tap its centre to sound the horn) · right pedal = accelerate · left pedal = brake · D/N/R gear · drag the screen to look around · 🎥 to change view.</p>
        <p><b>Keyboard:</b> ↑/W accelerate · ↓/S brake · ←→/A D steer · Space handbrake · H horn · O doors · C / V camera · Q / E indicators · Z hazard · L headlights · I wipers · R reverse · N neutral · P / Esc pause.</p>
        <p><b>India tips:</b> honk at cows and they move · slow down for speed breakers · toll plazas open when you roll in below 20 km/h · drive on the LEFT.</p>
      </div></div>`);
  }

  // ------------------------------------------------------------ HUD
  hud0() {
    this.current = 'hud';
    const s = this.store.d.settings;
    this.root.innerHTML = '';
    const el = h(`<div class="hud ${s.hud ? '' : 'minimal'}">
      <div class="top">
        <button class="ib" id="pause">⏸</button>
        <div class="pill" id="money"></div>
        <div class="pill" id="clock"></div>
        <div class="pill" id="pax"></div>
        <div class="pill" id="comfort"></div>
        <div class="pill wide" id="next"></div>
        <div class="limit" id="limit"></div>
      </div>
      <canvas id="map" width="300" height="300"></canvas>
      <div class="bars2"><div><span>⛽</span><i id="fuel"></i></div><div><span>🔧</span><i id="dmg"></i></div></div>
      <div class="side">
        <button class="ib" id="cam" title="Camera">🎥</button>
        <button class="ib" id="lights" title="Lights">💡</button>
        <button class="ib" id="indL">◀</button>
        <button class="ib" id="haz">⚠️</button>
        <button class="ib" id="indR">▶</button>
        <button class="ib" id="wip" title="Wipers">🌧️</button>
      </div>
      <div class="viewname" id="viewname"></div>
      <div class="left-ctl" id="steerbox"></div>
      <canvas id="speedo" width="260" height="260"></canvas>
      <div class="right-ctl">
        <div class="gears"><button id="gR">R</button><button id="gN">N</button><button id="gD" class="on">D</button></div>
        <button class="ib door" id="door">🚪</button>
        <button class="ib" id="hb">Ⓟ</button>
        <button class="ib horn" id="horn">📯</button>
        <div class="pedal brake" id="brake"><span>BRAKE</span></div>
        <div class="pedal gas" id="gas"><span>ACCEL</span></div>
      </div>
      <div class="ticket" id="ticket"></div>
      <div class="flash" id="flash"></div>
    </div>`);
    this.root.appendChild(el);
    this.hudEl = el;
    const steerbox = $('#steerbox', el);
    if (s.steer === 'wheel') {
      steerbox.innerHTML = `<div class="wheel" id="wheel"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="#222" stroke-width="10"/><circle cx="50" cy="50" r="44" fill="none" stroke="#555" stroke-width="2"/>
        <path d="M8 52 Q50 62 92 52" stroke="#2a2a2a" stroke-width="9" fill="none"/><path d="M50 58 L50 93" stroke="#2a2a2a" stroke-width="9"/><circle cx="50" cy="52" r="13" fill="#333" stroke="#666"/><text x="50" y="56" font-size="9" text-anchor="middle" fill="#ffb300">HORN</text>
        <rect x="47" y="3" width="6" height="9" fill="#ff9800"/></svg></div>`;
      this.wireWheel($('#wheel', el));
    } else if (s.steer === 'buttons') {
      steerbox.innerHTML = '<div class="sbtns"><div class="pedal sb" id="sl">◀</div><div class="pedal sb" id="sr">▶</div></div>';
      this.hold($('#sl', el), (v) => (this.btnL = v)); this.hold($('#sr', el), (v) => (this.btnR = v));
    } else {
      steerbox.innerHTML = '<div class="tiltind"><div id="tiltbar"></div><small>Tilt to steer</small></div>';
    }
    this.hold($('#gas', el), (v) => (this.gas = v));
    this.hold($('#brake', el), (v) => (this.brk = v));
    this.hold($('#horn', el), (v) => (this.hornBtn = v));
    this.hold($('#hb', el), (v) => (this.hbBtn = v));
    const g = this.game;
    const tap = (id, fn) => $(id, el).addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.init(); this.audio.click(); fn(); });
    tap('#pause', () => this.togglePause());
    tap('#cam', () => this.showView(g.cycleView(1)));
    tap('#lights', () => (g.b.lights = !g.b.lights));
    tap('#indL', () => { g.b.ind = g.b.ind === 1 ? 0 : 1; g.b.hazard = false; });
    tap('#indR', () => { g.b.ind = g.b.ind === 2 ? 0 : 2; g.b.hazard = false; });
    tap('#haz', () => { g.b.hazard = !g.b.hazard; });
    tap('#wip', () => (g.b.wipers = !g.b.wipers));
    tap('#door', () => this.doors());
    for (const gr of ['R', 'N', 'D']) tap('#g' + gr, () => this.gear(gr));
    // look-around drag on empty screen
    const cv = document.getElementById('c');
    let drag = null;
    this._down = (e) => { if (e.target !== cv && e.target !== el) return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; };
    this._move = (e) => { if (!drag || e.pointerId !== drag.id) return; this.look.yaw = clamp(this.look.yaw - (e.clientX - drag.x) * 0.006, -2.8, 2.8); this.look.pitch = clamp(this.look.pitch - (e.clientY - drag.y) * 0.003, -0.5, 0.4); drag.x = e.clientX; drag.y = e.clientY; };
    this._up = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    el.addEventListener('pointerdown', this._down); window.addEventListener('pointermove', this._move); window.addEventListener('pointerup', this._up);
    this.dragging = () => !!drag;
    this.mapCtx = $('#map', el).getContext('2d');
    this.spdCtx = $('#speedo', el).getContext('2d');
    this.hudT = 0;
    this.showView(g.view);
  }
  showView(v) {
    const vn = $('#viewname', this.hudEl); if (!vn) return;
    vn.textContent = '🎥 ' + VIEW_NAMES[v]; vn.classList.remove('fade'); void vn.offsetWidth; vn.classList.add('fade');
    this.look.yaw = 0; this.look.pitch = 0;
  }
  doors() {
    const b = this.game.b;
    if (!b.doors && Math.abs(b.v) > 1.5) { this.toast('Stop the bus before opening doors', 1.5, 'bad'); return; }
    b.doors = !b.doors; this.audio.door();
    this.toast(b.doors ? '🚪 Doors open' : '🚪 Doors closed', 1.2, b.doors ? '' : 'good');
    this.hudT = 0;
  }
  gear(gr) {
    const b = this.game.b;
    if (gr !== 'N' && gr !== b.gear && Math.abs(b.v) > 1.5) { this.toast('Stop before changing direction', 1.5, 'bad'); return; }
    b.gear = gr;
    if (this.hudEl) for (const x of ['R', 'N', 'D']) $('#g' + x, this.hudEl).classList.toggle('on', x === gr);
  }
  hold(el, set) {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); this.audio.init(); set(true); el.classList.add('down'); });
    const up = () => { set(false); el.classList.remove('down'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }
  wireWheel(w) {
    let last = null, moved = 0;
    const ang = (e) => { const r = w.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI; };
    w.addEventListener('pointerdown', (e) => {
      e.preventDefault(); w.setPointerCapture(e.pointerId); this.audio.init(); last = ang(e); moved = 0; this.wheelHeld = true;
      const r = w.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(dx, dy) < r.width * 0.16) { this.wheelHorn = true; }
    });
    w.addEventListener('pointermove', (e) => {
      if (last === null) return;
      const a = ang(e); let d = a - last; if (d > 180) d -= 360; if (d < -180) d += 360;
      last = a; moved += Math.abs(d);
      if (moved > 6) this.wheelHorn = false;
      this.wheelAngle = clamp(this.wheelAngle + d, -450, 450);
    });
    const up = () => { last = null; this.wheelHeld = false; this.wheelHorn = false; };
    w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up); w.addEventListener('lostpointercapture', up);
    this.wheelEl = w;
  }

  togglePause(forceShow) {
    const g = this.game; if (!g || !this.hudEl) return;
    const existing = $('#pausebox', this.hudEl);
    if (existing && !forceShow) { existing.remove(); g.paused = false; return; }
    g.paused = true;
    const box = h(`<div id="pausebox" class="modal"><div class="mbox"><h3>Paused</h3>
      <p class="hint">${g.route.from} → ${g.route.to} · ${ROAD_TYPES[g.road.type].name}</p>
      <button class="big primary" id="res"><b>▶ Resume</b></button>
      <div class="row"><button id="cam">🎥 Next camera</button><button id="set">⚙️ Settings</button></div>
      <div class="row"><button id="tow">🚚 Tow to next stop (${this.fmt(2500)})</button><button id="rst">↺ Restart</button></div>
      <button class="danger" id="quit">Quit to menu</button></div></div>`);
    this.hudEl.appendChild(box);
    $('#res', box).onclick = () => { this.click(); this.togglePause(); };
    $('#cam', box).onclick = () => { this.click(); this.showView(g.cycleView(1)); };
    $('#set', box).onclick = () => { this.click(); this.settings(true); };
    $('#rst', box).onclick = () => { this.click(); this.launch(g.cfg); };
    $('#quit', box).onclick = () => { this.click(); g.running = false; this.store.d.damage = Math.round(g.b.damage); this.store.save(); this.menu(); };
    $('#tow', box).onclick = () => {
      this.click();
      const st = g.world.stops[g.g.nextStop]; if (!st) return;
      if (g.cfg.mode === 'career') g.money(-2500, 'Tow service');
      const P = g.road.pointAt(st.s - 25, g.road.laneLat(1, g.road.lanes - 1));
      Object.assign(g.b, { x: P.x, z: P.z, yaw: P.h, v: 0, i: -1, fuel: Math.max(g.b.fuel, 0.35), gear: 'D' });
      g.g.outFuel = false; g.camPos = null; this.togglePause();
    };
  }

  // ------------------------------------------------------------ per-frame
  hud(game, dt) {
    if (!this.hudEl) return;
    const s = this.store.d.settings, b = game.b, g = game.g;
    // ---- input ----
    const k = this.keys;
    const kSteer = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
    if (kSteer) this.kbSteer = clamp((this.kbSteer || 0) + kSteer * dt * 1.6, -1, 1);
    else this.kbSteer = (this.kbSteer || 0) * Math.max(0, 1 - dt * 4);
    let steer = this.kbSteer;
    if (s.steer === 'wheel') {
      if (!this.wheelHeld) this.wheelAngle -= Math.sign(this.wheelAngle) * Math.min(Math.abs(this.wheelAngle), 400 * dt);
      if (this.wheelEl) this.wheelEl.style.transform = `rotate(${this.wheelAngle}deg)`;
      if (!kSteer) steer += (this.wheelAngle / 450) * s.sens;
    } else if (s.steer === 'buttons') {
      const t = (this.btnR ? 1 : 0) - (this.btnL ? 1 : 0);
      this.btnSteer = t ? clamp((this.btnSteer || 0) + t * dt * 1.4 * s.sens, -1, 1) : (this.btnSteer || 0) * Math.max(0, 1 - dt * 3.5);
      steer += this.btnSteer;
    } else {
      steer += this.tilt * s.sens;
      const tb = $('#tiltbar', this.hudEl); if (tb) tb.style.left = (50 + this.tilt * 45) + '%';
    }
    const inp = this.input;
    inp.steer = clamp(steer, -1, 1);
    const wantT = this.gas || k.ArrowUp || k.KeyW ? 1 : 0, wantB = this.brk || k.ArrowDown || k.KeyS ? 1 : 0;
    inp.throttle = wantT ? Math.min(1, inp.throttle + dt * 1.8) : Math.max(0, inp.throttle - dt * 4);
    inp.brake = wantB ? Math.min(1, inp.brake + dt * 3) : 0;
    inp.handbrake = !!(this.hbBtn || k.Space);
    inp.horn = !!(this.hornBtn || k.KeyH || this.wheelHorn);
    if (!this.dragging() && (game.view === 'cockpit' || game.view === 'passenger') && Math.abs(b.v) > 3) { this.look.yaw *= Math.max(0, 1 - dt * 1.2); this.look.pitch *= Math.max(0, 1 - dt * 1.2); }
    // ---- speedometer every frame ----
    this.drawSpeedo(b, game);
    this.hudT -= dt; if (this.hudT > 0) return; this.hudT = 0.12;
    const E = this.hudEl;
    const c = game.cfg.country;
    $('#money', E).textContent = '💰 ' + fmtMoney(this.store.d.money, c);
    const hh = Math.floor(g.clockH), mm = Math.floor((g.clockH % 1) * 60);
    $('#clock', E).textContent = '🕒 ' + String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
    $('#pax', E).textContent = `🧍 ${g.pax.length}/${game.busDef.seats}`;
    $('#comfort', E).innerHTML = stars(g.comfort / 20);
    const stp = game.world.stops[g.nextStop];
    if (stp) {
      const dist = Math.max(0, stp.s - b.s);
      const late = g.t - game.sched[g.nextStop];
      const due = game.cfg.mode === 'career' && g.nextStop > 0 ? (late > 0 ? ` <em class="bad">late ${fmtT(late)}</em>` : ` <em class="ok">due ${fmtT(-late)}</em>`) : '';
      const done = g.boarding && g.boarding.done;
      const action = Math.abs(stp.s - b.s) < 11 ? (done ? (b.doors ? ' · 🚪 tap to close doors' : ' · ✅ doors closed — drive on') : b.doors ? ' · boarding…' : ' · 🚪 tap to open doors') : '';
      $('#next', E).innerHTML = `🚏 ${esc(stp.name)} · ${dist < 1000 ? Math.round(dist) + ' m' : (dist / 1000).toFixed(1) + ' km'}${due}${action}`;
    } else $('#next', E).textContent = '🏁 Route complete';
    const lim = game.road.def.limit;
    $('#limit', E).textContent = s.units === 'mph' ? Math.round(lim * 0.621) : lim;
    $('#limit', E).classList.toggle('over', Math.abs(b.v) * 3.6 > lim * 1.05);
    $('#fuel', E).style.setProperty('--w', (b.fuel * 100) + '%'); $('#fuel', E).classList.toggle('low', b.fuel < 0.15);
    $('#dmg', E).style.setProperty('--w', b.damage + '%');
    $('#lights', E).classList.toggle('on', b.lights); $('#indL', E).classList.toggle('on', b.ind === 1); $('#indR', E).classList.toggle('on', b.ind === 2);
    $('#haz', E).classList.toggle('on', b.hazard); $('#wip', E).classList.toggle('on', b.wipers); $('#door', E).classList.toggle('on', b.doors);
    const needOpen = !b.doors && !g.boarding, needClose = b.doors && !!(g.boarding && g.boarding.done);
    $('#door', E).classList.toggle('pulse', !!stp && Math.abs(stp.s - b.s) < 11 && Math.abs(b.v) < 0.4 && (needOpen || needClose));
    $('#door', E).dataset.state = b.doors ? 'OPEN' : 'SHUT';
    this.drawMap(game);
  }

  drawSpeedo(b, game) {
    const g = this.spdCtx, W = 260, cx = 130, cy = 135, mph = this.store.d.settings.units === 'mph';
    const v = Math.abs(b.v) * 3.6 * (mph ? 0.621 : 1), max = mph ? 90 : 140;
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(10,12,16,0.72)'; g.beginPath(); g.arc(cx, cy, 118, 0, 7); g.fill();
    const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
    g.lineWidth = 3; g.strokeStyle = '#888';
    for (let i = 0; i <= max; i += 10) {
      const a = a0 + span * i / max, r1 = i % 20 === 0 ? 92 : 100;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.lineTo(cx + Math.cos(a) * 108, cy + Math.sin(a) * 108); g.stroke();
      if (i % 20 === 0) { g.fillStyle = '#bbb'; g.font = '15px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i, cx + Math.cos(a) * 76, cy + Math.sin(a) * 76); }
    }
    const lim = game.road.def.limit * (mph ? 0.621 : 1), al = a0 + span * Math.min(1, lim / max);
    g.strokeStyle = '#e53935'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 112, al, a0 + span); g.stroke();
    // rpm arc
    g.strokeStyle = '#ffb300'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, 52, a0, a0 + span * Math.min(1, b.rpm / 3000)); g.stroke();
    const a = a0 + span * Math.min(1, v / max);
    g.strokeStyle = '#ff5722'; g.lineWidth = 5; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 100, cy + Math.sin(a) * 100); g.stroke();
    g.fillStyle = '#222'; g.beginPath(); g.arc(cx, cy, 30, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(Math.round(v), cx, cy);
    g.font = '13px sans-serif'; g.fillStyle = '#aaa'; g.fillText(mph ? 'mph' : 'km/h', cx, cy + 52);
    g.font = 'bold 22px monospace'; g.fillStyle = b.gear === 'R' ? '#ff5252' : '#69f0ae';
    g.fillText(b.gear === 'D' ? 'D' + b.gearNo : b.gear, cx, cy + 82);
    if (b.handbrake || this.input.handbrake) { g.fillStyle = '#ff5252'; g.font = 'bold 16px sans-serif'; g.fillText('(P)', cx + 60, cy + 70); }
    if (b.doors) { g.fillStyle = '#ffd740'; g.font = '16px sans-serif'; g.fillText('🚪', cx - 60, cy + 70); }
    const blink = (game.g.t % 0.8) < 0.4;
    if (blink && (b.ind === 1 || b.hazard)) { g.fillStyle = '#76ff03'; g.font = 'bold 22px sans-serif'; g.fillText('◀', cx - 44, cy - 40); }
    if (blink && (b.ind === 2 || b.hazard)) { g.fillStyle = '#76ff03'; g.font = 'bold 22px sans-serif'; g.fillText('▶', cx + 44, cy - 40); }
    if (b.lights) { g.fillStyle = '#40c4ff'; g.font = '16px sans-serif'; g.fillText('◉', cx, cy - 46); }
  }

  drawMap(game) {
    const g = this.mapCtx, S = 300, c = S / 2, road = game.road, b = game.b, sc = 0.45;
    g.clearRect(0, 0, S, S);
    g.save(); g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.fillStyle = 'rgba(20,28,24,0.75)'; g.fill(); g.clip();
    g.translate(c, c); g.rotate(b.yaw + Math.PI); g.scale(-1, 1);
    const tx = (i) => (road.x[i] - b.x) * sc, tz = (i) => (road.z[i] - b.z) * sc;
    const i0 = Math.max(0, b.i - 180), i1 = Math.min(road.N - 1, b.i + 260);
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#9e9e9e'; g.lineWidth = road.H * 2 * sc + 3; g.beginPath();
    for (let i = i0; i <= i1; i += 2) { if (i === i0) g.moveTo(tx(i), tz(i)); else g.lineTo(tx(i), tz(i)); } g.stroke();
    g.strokeStyle = '#ffb300'; g.lineWidth = 3; g.beginPath();
    for (let i = Math.max(i0, b.i); i <= i1; i += 2) { if (i === Math.max(i0, b.i)) g.moveTo(tx(i), tz(i)); else g.lineTo(tx(i), tz(i)); } g.stroke();
    game.world.stops.forEach((st, k) => {
      const i = Math.round(st.s / DS); if (i < i0 || i > i1) return;
      g.fillStyle = k === game.g.nextStop ? '#40c4ff' : k < game.g.nextStop ? '#666' : '#fff';
      g.beginPath(); g.arc(tx(i), tz(i), 7, 0, 7); g.fill();
    });
    for (const f of game.world.fuels) { const i = Math.round(f.s / DS); if (i >= i0 && i <= i1) { g.fillStyle = '#ff5252'; g.fillRect(tx(i) - 5, tz(i) - 5, 10, 10); } }
    g.fillStyle = '#ffeb3b';
    for (const o of game.traffic.list) { const p = {}; road.pointAt(o.s, o.lat, p); g.fillRect((p.x - b.x) * sc - 2.5, (p.z - b.z) * sc - 2.5, 5, 5); }
    g.restore();
    g.fillStyle = '#00e676'; g.beginPath(); g.moveTo(c, c - 12); g.lineTo(c - 8, c + 9); g.lineTo(c + 8, c + 9); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3; g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.stroke();
  }

  toast(text, dur = 2.5, kind = '') {
    let box = $('#toasts'); if (!box) { box = h('<div id="toasts"></div>'); document.body.appendChild(box); }
    const t = h(`<div class="toast ${kind}">${esc(text)}</div>`);
    box.appendChild(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, dur * 1000);
  }
  ticket(fare, dest) {
    const t = this.hudEl && $('#ticket', this.hudEl); if (!t) return;
    t.innerHTML = `🎫 ${fmtMoney(fare, this.game.cfg.country)} <small>→ ${esc(dest)}</small>`;
    t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
  }
  flash(color) {
    const f = this.hudEl && $('#flash', this.hudEl); if (!f) return;
    f.style.background = color; f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }

  results(game, r) {
    const g = game.g, c = game.cfg.country, career = game.cfg.mode === 'career';
    const m = (v) => fmtMoney(v, c);
    const box = h(`<div class="modal"><div class="mbox results">
      <h3>${r.broken ? '💥 Breakdown' : '🏁 Trip complete'}</h3>
      <p class="hint">${esc(game.route.from)} → ${esc(game.route.to)}</p>
      <div class="bigstars">${stars(r.stars)}</div>
      <table>
        <tr><td>Passengers carried</td><td>${g.boarded}</td></tr>
        ${career ? `<tr><td>Ticket fares</td><td class="ok">+${m(g.fares)}</td></tr>
        <tr><td>On-time bonus (${g.ontime} stops)</td><td class="ok">+${m(g.bonus)}</td></tr>
        <tr><td>Comfort bonus</td><td class="ok">+${m(r.tripBonus)}</td></tr>
        ${r.company ? `<tr><td>Company drivers' earnings</td><td class="ok">+${m(r.company)}</td></tr>` : ''}
        <tr><td>Fines</td><td class="bad">−${m(g.fines)}</td></tr>
        <tr><td>Tolls</td><td class="bad">−${m(g.tolls)}</td></tr>
        <tr><td>Fuel</td><td class="bad">−${m(g.fuelCost)}</td></tr>
        <tr class="tot"><td>Net</td><td>${m(g.fares + g.bonus + r.tripBonus + r.company - g.fines - g.tolls - g.fuelCost)}</td></tr>` : ''}
        <tr><td>Late arrivals / missed stops</td><td>${g.late} / ${g.missed}</td></tr>
        <tr><td>Collisions</td><td>${g.hits}</td></tr>
        <tr><td>Bus damage</td><td>${Math.round(game.b.damage)}%</td></tr>
      </table>
      <div class="row"><button id="again">↺ Drive again</button><button class="primary" id="menu">Main menu</button></div>
    </div></div>`);
    (this.hudEl || this.root).appendChild(box);
    this.audio.update(0, 0, 0, false, false, true);
    game.paused = true;
    $('#again', box).onclick = () => { this.click(); this.launch(game.cfg); };
    $('#menu', box).onclick = () => { this.click(); game.running = false; this.menu(); };
  }

  // ------------------------------------------------------------ keyboard
  bindKeys() {
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT')) return;
      this.keys[e.code] = true;
      const g = this.game; if (!g || !this.hudEl || e.repeat) return;
      this.audio.init();
      switch (e.code) {
        case 'KeyC': this.showView(g.cycleView(1)); break;
        case 'KeyV': this.showView(g.cycleView(-1)); break;
        case 'KeyO': this.doors(); break;
        case 'KeyL': g.b.lights = !g.b.lights; break;
        case 'KeyQ': g.b.ind = g.b.ind === 1 ? 0 : 1; break;
        case 'KeyE': g.b.ind = g.b.ind === 2 ? 0 : 2; break;
        case 'KeyZ': g.b.hazard = !g.b.hazard; break;
        case 'KeyI': g.b.wipers = !g.b.wipers; break;
        case 'KeyR': this.gear(g.b.gear === 'R' ? 'D' : 'R'); break;
        case 'KeyN': this.gear(g.b.gear === 'N' ? 'D' : 'N'); break;
        case 'KeyP': case 'Escape': this.togglePause(); break;
      }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
  }
}

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function stars(v) { v = Math.max(0, Math.min(5, v)); let s = ''; for (let i = 1; i <= 5; i++) s += v >= i ? '★' : v >= i - 0.5 ? '⯪' : '☆'; return `<span class="st">${s}</span>`; }
function fmtT(t) { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }
