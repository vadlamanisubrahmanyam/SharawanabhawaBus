// DOM UI: menus, garage, company, settings, HUD, touch/keyboard/tilt controls, results.
import { COUNTRIES, ROAD_TYPES, BUSES, HORNS, WEATHERS, TIMES, VIEW_NAMES, DRIVER_COST, RESERVE, CRITICAL } from './data.js';
import { fmtMoney, clamp } from './util.js';
import { DS } from './road.js';
import { placePhoto, summary } from './photos.js';
import { CITIES, BORDERS, BORDER_KINDS, crossings, neighbours, buildRoute, ROAD_CHOICES } from './geo.js';
import { NavMap, MAP_STYLES, nextStyle, drawCompass, drawScale } from './map.js';
import { Controls, shortName } from './controls.js';
import { pace, haltCount } from './store.js';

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
      this.tiltRaw = v;
      this.tilt = clamp((v - (this.store.d.settings.tiltZero || 0)) / 28, -1, 1);
    });
    this.ctl = new Controls(this);
    this.joy = { x: 0, y: 0 };
    window.addEventListener('pointermove', (e) => { this.ctl.mouse.x = e.clientX / Math.max(1, window.innerWidth); });
    window.addEventListener('pointerup', (e) => { if (e.button === 0) this.ctl.mouse.l = false; if (e.button === 2) this.ctl.mouse.r = false; });
    window.addEventListener('contextmenu', (e) => { if (this.hudEl && this.store.d.settings.steer === 'mouse') e.preventDefault(); });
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
    if (this.closeMap) { this.closeMap(); return; }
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
        <div class="title"><span class="logo">🚌</span><div><h1>SHARAWANABHAWA</h1><h2>BUS SIMULATOR</h2></div></div>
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
        ${this.journeyHTML(false)}
        <div class="row"><button class="big primary" id="plan"><b>🧭 Plan a custom route</b><small>Any towns in ${c.name}${neighbours(this.store.d.country).length ? ' or across the border to ' + neighbours(this.store.d.country).map((k) => COUNTRIES[k].flag + ' ' + COUNTRIES[k].name).join(', ') : ''}</small></button></div>
        ${this.myRoutes().length ? `<h4 class="sub">My routes</h4><div class="cards routes">${this.myRoutes().map((r) => { const rt = ROAD_TYPES[r.road]; const best = d.best[r.id] || 0; const tot = r.km[r.km.length - 1]; return `
          <div class="card route custom" data-cid="${esc(r.id)}" role="button" tabindex="0">
            <div class="rt-ico">${r.border ? BORDER_KINDS[r.border.kind].icon : rt.icon}</div>
            <b>${COUNTRIES[r.fromCountry].flag} ${esc(r.from)} → ${COUNTRIES[r.toCountry].flag} ${esc(r.to)}</b>
            <small>${rt.name} · ${r.stops.length} stops · ${tot} km · ${this.paceTxt(tot, rt, r.road)}${r.border ? ' · border ' + esc(r.border.name) : ''}</small>
            <span class="stars">${stars(best)}</span><button class="del" data-del="${esc(r.id)}" title="Delete route">✕</button>
          </div>`; }).join('')}</div><h4 class="sub">Classic routes</h4>` : ''}
        <div class="cards routes">${c.routes.map((r) => { const rt = ROAD_TYPES[r.road]; const best = d.best[r.id] || 0; return `
          <button class="card route" data-id="${r.id}">
            <div class="rt-ico">${rt.icon}</div>
            <b>${r.from} → ${r.to}</b>
            <small>${rt.name} · ${r.stops.length} stops · ${r.km[r.km.length - 1]} km · ${this.paceTxt(r.km[r.km.length - 1], rt, r.road)} · limit ${rt.limit}</small>
            <small class="desc">${rt.desc}</small>
            <span class="stars">${stars(best)}</span>
          </button>`; }).join('')}</div></div>`);
    this.wireSeg(el, this.trip);
    this.wireJourney(el);
    $('#ctry', el).onclick = () => { this.click(); this.countryPick(() => this.career()); };
    $('#plan', el).onclick = () => { this.click(); this.planner(); };
    el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation(); this.click();
      d.customRoutes = (d.customRoutes || []).filter((r) => r.id !== b.dataset.del); this.store.save(); this.career();
    }));
    el.querySelectorAll('.route.custom').forEach((b) => b.addEventListener('click', () => {
      this.click();
      const r = (d.customRoutes || []).find((x) => x.id === b.dataset.cid); if (!r) return;
      this.launchCustom(r);
    }));
    el.querySelectorAll('.route:not(.custom)').forEach((b) => b.addEventListener('click', () => {
      this.click();
      const r = c.routes.find((x) => x.id === b.dataset.id);
      this.launch({ mode: 'career', country: c, route: r, roadType: r.road, weather: this.trip.weather, time: this.trip.time, busId: d.bus });
    }));
  }
  myRoutes() { const k = this.store.d.country; return (this.store.d.customRoutes || []).filter((r) => r.fromCountry === k || r.toCountry === k); }
  permitKey(a, b) { return [a, b].sort().join('-'); }
  launchCustom(r) {
    const d = this.store.d;
    if (r.border && r.border.permit && !(d.permits || []).includes(this.permitKey(r.fromCountry, r.toCountry))) { this.toast('This route needs a cross-border permit — open it in the planner', 3, 'bad'); this.planner(r.plan); return; }
    this.launch({ mode: 'career', country: COUNTRIES[r.fromCountry], route: r, roadType: r.road, weather: this.trip.weather, time: this.trip.time, busId: d.bus });
  }

  // ------------------------------------------------------------ custom route planner (product: pick real towns, optional vias, cross-border with the real procedure)
  planner(init) {
    this.current = 'planner';
    const d = this.store.d, home = d.country;
    const P = this.plan = init ? JSON.parse(JSON.stringify(init)) : (this.plan && this.plan.from.country === home ? this.plan : { from: { country: home, city: CITIES[home][0][0] }, to: { country: home, city: CITIES[home][1][0] }, via: [], road: 'highway', borderId: '' });
    const opt = (list, cur) => list.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(t)}</option>`).join('');
    const cityOpts = (k, cur) => opt(CITIES[k].map((c) => [c[0], c[0]]), cur);
    const destCountries = [home, ...neighbours(home)];
    if (!destCountries.includes(P.to.country)) P.to.country = home;
    const intl = P.to.country !== P.from.country;
    const xs = intl ? crossings(P.from.country, P.to.country) : [];
    const viaCountries = intl ? [P.from.country, P.to.country] : [P.from.country];
    const el = this.screen(`
      <div class="panel planner"><div class="hdr"><button class="back" id="bk">←</button><h3>🧭 Plan a custom route</h3><span class="chip">💰 ${this.fmt(d.money)}</span></div>
        <div class="opts">
          <div class="seg"><label>From</label><div><span class="chip">${COUNTRIES[home].flag} ${COUNTRIES[home].name}</span><select id="fromC">${cityOpts(P.from.country, P.from.city)}</select></div></div>
          ${P.via.map((v, i) => `<div class="seg"><label>Via ${i + 1}</label><div><select data-viac="${i}">${opt(viaCountries.map((k) => [k, COUNTRIES[k].flag + ' ' + COUNTRIES[k].name]), v.country)}</select><select data-via="${i}">${cityOpts(v.country, v.city)}</select><button data-rmvia="${i}">✕</button></div></div>`).join('')}
          ${P.via.length < 3 ? '<div class="seg"><label></label><div><button id="addVia">＋ Add a via town</button></div></div>' : ''}
          <div class="seg"><label>To</label><div><select id="toK">${opt(destCountries.map((k) => [k, COUNTRIES[k].flag + ' ' + COUNTRIES[k].name]), P.to.country)}</select><select id="toC">${cityOpts(P.to.country, P.to.city)}</select></div></div>
          ${intl ? `<div class="seg"><label>Border crossing</label><div><select id="bx"><option value="">Shortest (auto)</option>${opt(xs.map((x) => [x.id, BORDER_KINDS[x.kind].icon + ' ' + x.name]), P.borderId)}</select></div></div>` : ''}
          <div class="seg"><label>Road type</label><div>${ROAD_CHOICES.map((k) => `<button data-road="${k}" class="${k === P.road ? 'on' : ''}">${ROAD_TYPES[k].icon} ${ROAD_TYPES[k].name}</button>`).join('')}</div></div>
        </div>
        <div id="summary" class="summary"></div>
        <div class="photostrip" id="pstrip"></div>
        <div class="row"><button class="big" id="save"><b>💾 Save route</b></button><button class="big primary" id="go"><b>▶ Save &amp; drive</b></button></div>
      </div>`);
    const R = buildRoute(P);
    const sum = $('#summary', el);
    const pk = intl ? this.permitKey(P.from.country, P.to.country) : null;
    const needPermit = !!(R.border && R.border.permit && !(d.permits || []).includes(pk));
    if (R.error) sum.innerHTML = `<p class="bad">⚠ ${esc(R.error)}</p>`;
    else {
      const rt = ROAD_TYPES[R.road], tot = R.km[R.km.length - 1], B = R.border;
      const steps = !B ? '' : B.kind === 'full' ? `<ol class="steps">${['usa', 'canada', 'mexico'].includes(B.from) ? `<li>➡ No exit passport control leaving ${COUNTRIES[B.from].name} by road</li>` : `<li>🛂 <b>${COUNTRIES[B.from].name} exit immigration</b> — stop at the barrier, open the doors: passengers get their passports stamped out</li>`}<li>🏁 Cross the border line into ${COUNTRIES[B.into].flag} ${COUNTRIES[B.into].name}</li><li>🛂 <b>${COUNTRIES[B.into].name} entry immigration</b> — passports + visas checked in the hall</li><li>🛃 <b>Customs</b> — luggage X-ray and bus inspection (sometimes a secondary search) · border charges ${this.fmt(B.fee)}</li></ol>`
        : B.kind === 'open' ? `<ol class="steps"><li>🏁 Cross the border line — Indian and Nepali citizens need no visa</li><li>🛃 <b>ID check + ${B.into === 'nepal' ? 'Bhansar vehicle permit (Nepal customs)' : 'Indian customs vehicle entry'}</b> — stop at the barrier, papers checked, ${this.fmt(B.fee)} for the bus</li></ol>`
        : `<ol class="steps"><li>🇪🇺 Schengen internal border — no passport control, slow to 30 km/h through the old post</li><li>👮 Police may wave the coach in for a spot check of documents${B.fee ? ` · ${B.name.includes('Tunnel') ? 'tunnel' : 'transit'} toll ${this.fmt(B.fee)}` : ''}</li></ol>`;
      sum.innerHTML = `
        <p><b>${COUNTRIES[R.fromCountry].flag} ${esc(R.from)} → ${COUNTRIES[R.toCountry].flag} ${esc(R.to)}</b> · ${rt.icon} ${rt.name} · <b>${tot} km</b> · ${this.paceTxt(tot, rt, R.road)}${(() => { const n = haltCount(d.settings, tot, R.road); return n ? ` · 🍽⛽ ${n} food/fuel halt${n > 1 ? 's' : ''}` : ''; })()}</p>
        <p>⛽ ${BUSES.find((b) => b.id === d.bus).name}: ${BUSES.find((b) => b.id === d.bus).tank} L tank ≈ ${Math.round(BUSES.find((b) => b.id === d.bus).tank / (BUSES.find((b) => b.id === d.bus).tank > 300 ? 30 : BUSES.find((b) => b.id === d.bus).tank < 150 ? 17 : 36) * 100)} km range · ${Math.max(1, Math.round(tot / 90))} fuel depot${Math.round(tot / 90) > 1 ? 's' : ''} on the way · diesel ≈ ${this.fmt(Math.round(tot * (BUSES.find((b) => b.id === d.bus).tank > 300 ? 0.30 : 0.36) * 92))}</p>
        <p class="stops">${R.stops.map((n, i) => `<span>${esc(n)} <small>${R.km[i]} km</small></span>`).join(' → ')}</p>
        ${B ? `<div class="border-box"><p>${BORDER_KINDS[B.kind].icon} <b>${esc(B.name)}</b> at km ${B.km} — ${esc(B.note)}</p>${steps}
          <p>${B.permit ? (needPermit ? `📄 Cross-border route permit ${COUNTRIES[B.from].flag}⇄${COUNTRIES[B.into].flag} required: <button id="permit" ${d.money < B.permit ? 'disabled' : ''}>Buy permit ${this.fmt(B.permit)}</button>` : '📄 Cross-border permit: ✅ held') : '📄 No permit needed inside Schengen'}</p>
          <p class="hint">Skipping or running a control: heavy fine and angry passengers. Allow extra time — the timetable includes the border.</p></div>` : ''}`;
    }
    if (!R.error && d.settings.photos !== false) {
      const strip = $('#pstrip', el), names = [R.from, ...R.stops.slice(1, -1).filter((n, i) => R.ll && R.ll[i + 1] && !/Junction|Bypass|Midway|Market|Halt|Square|Hospital|College/.test(n)), R.to].slice(0, 4);
      Promise.all(names.map((n) => summary(n))).then((list) => {
        if (this.current !== 'planner') return;
        strip.innerHTML = list.map((ph, i) => ph ? `<div class="ph"><img src="${esc(ph.img)}" alt=""><b>${esc(names[i])}</b><small>${esc(ph.text || '')}</small></div>` : '').join('') + (list.some(Boolean) ? '<p class="hint">📷 Photos: Wikipedia / Wikimedia Commons</p>' : '');
      });
    }
    const rerender = () => this.planner(P);
    $('#bk', el).onclick = () => { this.click(); this.career(); };
    $('#fromC', el).onchange = (e) => { P.from.city = e.target.value; rerender(); };
    $('#toK', el).onchange = (e) => { P.to.country = e.target.value; P.to.city = CITIES[P.to.country].find((c) => c[0] !== P.from.city)[0]; P.borderId = ''; P.via = P.via.filter((v) => v.country === P.from.country || v.country === P.to.country); rerender(); };
    $('#toC', el).onchange = (e) => { P.to.city = e.target.value; rerender(); };
    const bx = $('#bx', el); if (bx) bx.onchange = (e) => { P.borderId = e.target.value; rerender(); };
    const av = $('#addVia', el); if (av) av.onclick = () => { this.click(); const k = P.from.country; P.via.push({ country: k, city: CITIES[k].find((c) => c[0] !== P.from.city && c[0] !== P.to.city)[0] }); rerender(); };
    el.querySelectorAll('[data-via]').forEach((s) => (s.onchange = (e) => { P.via[+s.dataset.via].city = e.target.value; rerender(); }));
    el.querySelectorAll('[data-viac]').forEach((s) => (s.onchange = (e) => { const v = P.via[+s.dataset.viac]; v.country = e.target.value; v.city = CITIES[v.country][0][0]; rerender(); }));
    el.querySelectorAll('[data-rmvia]').forEach((b) => (b.onclick = () => { this.click(); P.via.splice(+b.dataset.rmvia, 1); rerender(); }));
    el.querySelectorAll('[data-road]').forEach((b) => (b.onclick = () => { this.click(); P.road = b.dataset.road; rerender(); }));
    const pb = $('#permit', el);
    if (pb) pb.onclick = () => { this.click(); if (d.money < R.border.permit) return; d.money -= R.border.permit; d.permits = [...(d.permits || []), pk]; this.store.save(); this.toast('📄 Cross-border permit issued', 2, 'good'); rerender(); };
    const save = () => {
      if (R.error) { this.toast(R.error, 2.5, 'bad'); return null; }
      const list = (d.customRoutes || []).filter((r) => r.id !== R.id);
      list.unshift(R); d.customRoutes = list.slice(0, 16); this.store.save();
      return R;
    };
    $('#save', el).onclick = () => { this.click(); if (save()) { this.toast('Route saved to My routes', 1.8, 'good'); this.career(); } };
    $('#go', el).onclick = () => {
      this.click(); const r = save(); if (!r) return;
      if (needPermit) { this.toast('Buy the cross-border permit first', 2.5, 'bad'); return; }
      this.launchCustom(r);
    };
  }

  busSeg() {
    const d = this.store.d;
    return `<div class="seg"><label>Bus</label><div>${BUSES.filter((b) => d.owned.includes(b.id)).map((b) => `<button data-bus="${b.id}" class="${b.id === d.bus ? 'on' : ''}">${b.name}</button>`).join('')}</div></div>`;
  }
  // ------------------------------------------------------------ journey pace (distance + clock speed-up, food/fuel halts)
  paceTxt(km, rt, road) {
    const P = pace(this.store.d.settings), real = tripMin(km, rt), drive = real / P.distX, clock = drive * P.timeX;
    const txt = P.distX === 1 && P.timeX === 1 ? `~${fmtMin(real)}` : `🚌 drive ~${fmtMin(drive)} · 🕒 ${fmtMin(clock)} on the clock`;
    return `<span class="pt" data-km="${km}" data-road="${road || ''}">${txt}</span>`;
  }
  journeyHTML(inSettings) {
    const s = this.store.d.settings, P = pace(s), H = s.halts == null ? 'auto' : String(s.halts);
    const b = (k, v, n, on) => `<button data-jk="${k}" data-jv="${v}" class="${on ? 'on' : ''}">${n}</button>`;
    return `<details class="journey"${inSettings || this.jOpen ? ' open' : ''}><summary>⏱ <b>Journey pace &amp; halts</b> <span class="jsum" id="jsum">${this.jSummary()}</span></summary>
      <div class="opts">
        <div class="seg"><label>Distance speed-up</label><div>${[1, 5, 10, 20, 50].map((v) => b('distX', v, v === 1 ? '📏 Real' : '×' + v, P.distX === v)).join('')}
          <input type="range" min="1" max="50" step="1" value="${P.distX}" data-jr="distX"><b class="jval" id="jdx">×${P.distX}</b></div></div>
        <p class="hint" id="jdh"></p>
        <div class="seg"><label>Clock speed-up</label><div>${b('timeX', 'auto', '🔗 Auto (= distance)', P.auto)}${[1, 5, 10, 30, 60].map((v) => b('timeX', v, '×' + v, !P.auto && P.timeX === v)).join('')}
          <input type="range" min="1" max="60" step="1" value="${P.timeX}" data-jr="timeX"><b class="jval" id="jtx">×${P.timeX}</b></div></div>
        <p class="hint" id="jth"></p>
        <div class="seg"><label>Food &amp; fuel halts</label><div>${[['auto', '🔁 Auto'], ['off', 'Off'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['6', '6']].map(([v, n]) => b('halts', v, n, H === v)).join('')}</div></div>
        <div class="seg"><label>Halt break</label><div>${[[20, '20 s'], [45, '45 s'], [90, '90 s'], [180, '3 min']].map(([v, n]) => b('brk', v, n, +s.brk === v)).join('')}</div></div>
        <p class="hint" id="jhh"></p>
      </div></details>`;
  }
  jSummary() {
    const s = this.store.d.settings, P = pace(s), H = s.halts == null ? 'auto' : s.halts;
    return `${P.distX === 1 ? 'real km' : 'distance ×' + P.distX} · clock ×${P.timeX}${P.auto && P.distX > 1 ? ' (auto)' : ''} · halts ${H === 'auto' ? 'auto' : H}`;
  }
  wireJourney(el) {
    const s = this.store.d.settings;
    const det = el.querySelector('details.journey'); if (!det) return;
    det.addEventListener('toggle', () => { this.jOpen = det.open; });
    const refresh = () => {
      const P = pace(s), q = (id) => el.querySelector('#' + id);
      q('jdx').textContent = '×' + P.distX; q('jtx').textContent = '×' + P.timeX; q('jsum').textContent = this.jSummary();
      el.querySelector('[data-jr="distX"]').value = P.distX; el.querySelector('[data-jr="timeX"]').value = P.timeX;
      el.querySelectorAll('[data-jk]').forEach((x) => {
        const k = x.dataset.jk, v = x.dataset.jv;
        x.classList.toggle('on', k === 'timeX' ? (v === 'auto' ? P.auto : !P.auto && +v === P.timeX) : k === 'distX' ? +v === P.distX : k === 'halts' ? String(s.halts == null ? 'auto' : s.halts) === v : +s.brk === +v);
      });
      const rt = ROAD_TYPES.highway, km = 145, real = tripMin(km, rt), drive = real / P.distX;
      q('jdh').textContent = P.distX === 1 ? 'Every kilometre is real: a 145 km highway trip is ~145 km of driving.'
        : `1 km you drive = ${P.distX} km of the real route. A 145 km highway trip becomes ~${(km / P.distX).toFixed(km / P.distX < 10 ? 1 : 0)} km (~${fmtMin(drive)} at the wheel). Stops, fares, fuel use and HUD distances stay in real km.`;
      q('jth').textContent = P.timeX === 1 ? 'The clock runs in real time; timetable and breaks are what you actually wait.'
        : `The in-game clock and timetable run ${P.timeX}× faster than real time: that trip shows ~${fmtMin(drive * P.timeX)} on the clock.${P.timeX === P.distX ? ' Matches the distance speed-up, so arrival times look real.' : P.timeX > P.distX ? ' Faster than the distance speed-up: the clock shows a longer trip than in real life.' : ' Slower than the distance speed-up: the clock shows a shorter trip than in real life.'} Being on time is judged on your driving either way.`;
      const n = haltCount(s, km, 'highway'), cm = Math.round((+s.brk || 45) * P.timeX / 60);
      q('jhh').textContent = n === 0 ? 'No food or fuel halts (roadside fuel stations remain, about every 90 km).'
        : `Highway plaza with a food court and fuel pumps: ${s.halts === 'auto' || s.halts == null ? 'one on every intercity route, +1 per 250 km' : n + ' per route'}. Refuel, park and open the doors for a ${+s.brk || 45} s break${P.timeX > 1 && cm >= 1 ? ` (${cm} min on the clock)` : ''}. Halts are part of the timetable; skipping one costs a fine.`;
      el.querySelectorAll('.pt').forEach((x) => { const r = ROAD_TYPES[x.dataset.road]; if (r) x.outerHTML = this.paceTxt(+x.dataset.km, r, x.dataset.road); });
    };
    const set = (k, v) => {
      if (k === 'halts' || k === 'timeX') s[k] = v === 'auto' || v === 'off' ? v : +v; else s[k] = +v;
      this.store.save(); refresh();
    };
    el.querySelectorAll('[data-jk]').forEach((x) => x.addEventListener('click', (e) => { e.preventDefault(); this.click(); set(x.dataset.jk, x.dataset.jv); }));
    el.querySelectorAll('[data-jr]').forEach((x) => {
      x.addEventListener('input', () => { el.querySelector(x.dataset.jr === 'distX' ? '#jdx' : '#jtx').textContent = '×' + x.value; });
      x.addEventListener('change', () => set(x.dataset.jr, x.value));
    });
    refresh();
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
        ${this.journeyHTML(false)}
        <button class="big primary go" id="go"><b>▶ Drive</b></button></div>`);
    this.wireSeg(el, f);
    this.wireJourney(el);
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
        ${o('quality', { label: 'Graphics', v: [['low', 'Low'], ['med', 'Medium'], ['high', 'High'], ['ultra', '✨ Ultra + shadows']] })}
        ${o('res', { label: 'Resolution', v: [['auto', 'Auto'], ['native', 'Native screen'], ['4k', '4K'], ['8k', '8K']] })}
        <p class="hint" id="resinfo">${resHint(this.game)}</p>
        ${o('steer', { label: 'Steering', v: [['wheel', '🎡 Wheel'], ['buttons', '◀ ▶ Buttons'], ['tilt', '📱 Tilt'], ['joystick', '🕹️ Joystick'], ['slider', '↔ Slider'], ['mouse', '🖱️ Mouse']] })}
        <div class="seg"><label>Controllers</label><div><button id="padset">🎮 Gamepad &amp; steering wheel setup</button><button id="tiltcal">📱 Calibrate tilt (hold level)</button></div></div>
        ${o('cruise', { label: 'Cruise control', v: [['true', 'On (K)'], ['false', 'Off']] })}
        ${o('sens', { label: 'Steer sensitivity', v: [['0.6', 'Low'], ['1', 'Normal'], ['1.5', 'High']] })}
        ${o('units', { label: 'Units', v: [['kmh', 'km/h'], ['mph', 'mph']] })}
        ${o('mirrors', { label: 'Rear-view mirrors', v: [['true', 'On (all views)'], ['false', 'Off']] })}
        ${o('photos', { label: 'Real photos', v: [['true', '📷 On (online, Wikimedia)'], ['false', 'Off']] })}
        ${this.journeyHTML(true)}
        ${o('density', { label: 'Career traffic', v: [['low', 'Light'], ['med', 'Normal'], ['high', 'Heavy']] })}
        ${o('drive', { label: 'Driving side', v: [['auto', 'By country'], ['left', 'Keep left'], ['right', 'Keep right']] })}
        ${o('volume', { label: 'Volume', v: [['0', 'Mute'], ['0.4', 'Low'], ['0.8', 'Normal'], ['1.2', 'Loud']] })}
        ${o('hud', { label: 'HUD', v: [['true', 'Full'], ['false', 'Minimal']] })}
        ${o('mapMode', { label: 'Map orientation', v: [['north', 'North up'], ['heading', 'Heading up']] })}
        ${o('mapStyle', { label: 'Map style', v: Object.entries(MAP_STYLES).map(([k, v]) => [k, v.icon + ' ' + v.name]) })}
      </div>
      <button class="danger" id="reset">Reset all progress</button></div>`);
    el.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => {
      this.click();
      const k = b.dataset.s; let v = b.dataset.v;
      if (v === 'true') v = true; else if (v === 'false') v = false; else if (!isNaN(+v)) v = +v;
      const prevQ = s.quality; s[k] = v; this.store.save();
      if (k === 'volume') this.audio.setVolume(v);
      if (k === 'quality' && prevQ !== v && this.game) this.game.makeRenderer();
      if (k === 'res' || k === 'quality') this.store.d.perfTune = 0; // a manual graphics choice clears the automatic smooth mode
      if (k === 'res' && this.game) { this.game.prScale = 1; this.game.resize(); }
      if ((k === 'res' || k === 'quality') && this.game && this.game.mirrorCam) { this.game.applyTune(); this.game.resize(); }
      if ((k === 'res' || k === 'quality') && this.game) { const ri = document.getElementById('resinfo'); if (ri) ri.textContent = resHint(this.game); }
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    });
    this.wireJourney(el);
    $('#bk', el).onclick = () => { this.click(); if (fromPause) { this.hud0(); this.game.paused = true; this.togglePause(true); } else this.menu(); };
    $('#reset', el).onclick = () => { if (confirm('Reset all money, buses and progress?')) { this.store.reset(); this.menu(); } };
    $('#padset', el).onclick = () => { this.click(); this.padSetup(fromPause); };
    $('#tiltcal', el).onclick = () => { this.click(); if (this.tiltRaw == null) { this.toast('No tilt sensor on this device', 1.6, 'bad'); return; } s.tiltZero = this.tiltRaw; this.store.save(); this.toast('Tilt centred', 1.2, 'good'); };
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
        <p><b>Keyboard:</b> ↑/W accelerate · ↓/S brake · ←→/A D steer · Space handbrake · H horn · O doors · C / V camera · M map · Q / E indicators · Z hazard · L headlights · I wipers · R reverse · N neutral · K cruise control (+ / − to change the set speed) · P / Esc pause.</p>
        <p><b>Gamepad:</b> left stick steer · RT accelerate · LT brake · right stick look · A doors · B handbrake · X horn · Y camera · LB / RB indicators · D-pad ↑ lights, ↓ wipers, ← / → gear down / up · L3 hazard · R3 cruise · Start pause · Back map.</p>
        <p><b>Steering wheel &amp; pedals:</b> plug in, then Settings → 🎮 setup to learn the wheel, accelerator and brake (any USB / Bluetooth wheel the browser sees). <b>Mouse:</b> choose 🖱️ Mouse steering — move left / right to steer, hold the left button to accelerate, right button to brake. <b>Touch:</b> wheel, buttons, joystick (up = accelerate, down = brake), slider or tilt — pick in Settings.</p>
        <p><b>Custom routes:</b> Career → 🧭 Plan a custom route: pick real towns (plus up to 3 via towns) inside your country or across a land border. Distances come from real geography.</p>
        <p><b>Borders:</b> 🛂 full posts (India–Bangladesh, USA–Canada/Mexico): stop at each barrier, open the doors for immigration and customs, pay the border charges. 🛃 India–Nepal: ID check + vehicle customs permit. 🇪🇺 Schengen: no passport control, slow to 30 km/h, police may stop you. A one-off cross-border route permit is needed outside Schengen. Running a control means a heavy fine.</p>
        <p><b>Fuel:</b> the HUD shows litres left, consumption (L/100 km) and range to empty. Below the 15 % reserve you get an alert with the distance to the next pump; fuel stations are about every 90 km.</p>
        <p><b>Engine:</b> every trip starts with the engine off. Press the ⏻ <b>ENGINE START/STOP</b> button (or X) — the starter cranks for a second, then it idles. Switch it off at fuel pumps (refuelling needs the engine off) and at the end of the trip. Running dry stalls the engine.</p>
        <p><b>Food &amp; fuel halts:</b> every intercity route has a 🍽⛽ highway plaza halt by default (more on long routes; set the number and break length under <b>Journey pace &amp; halts</b>). Pull in, refuel at the pumps, park and open the doors for the break. Skipping it costs a fine and passenger comfort.</p>
        <p><b>Journey pace:</b> <b>Distance speed-up</b> ×1–×50 shrinks the drive (1 km driven = N km of route; HUD, fares and fuel stay in real km). <b>Clock speed-up</b> makes the in-game clock and timetable run faster; Auto matches the distance so arrival times look real.</p>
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
        <div class="postcard" id="postcard" style="display:none"></div>
        <div class="pill wide" id="brk" style="display:none"></div>
        <div class="limit" id="limit"></div>
      </div>
      <div id="mapbox"><canvas id="map" width="300" height="300"></canvas>
        <div class="mapbtns"><button id="mMode" title="North up / heading up">N</button><button id="mStyle" title="Map style">🗺️</button><button id="mZin">+</button><button id="mZout">−</button><button id="mFull" title="Full map">⛶</button></div></div>
      <div class="bars2"><div><span>⛽</span><i id="fuel"></i></div><div class="fuelinfo" id="fuelinfo"></div><div><span>🔧</span><i id="dmg"></i></div></div>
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
        <button class="ib cc" id="cc" title="Cruise control (K)">🅲</button>
        <button class="eng" id="eng" title="Engine start / stop (X)"><i>⏻</i><b>ENGINE</b><small>START<br>STOP</small></button>
        <div class="pedal brake" id="brake"><span>BRAKE</span></div>
        <div class="pedal gas" id="gas"><span>ACCEL</span></div>
      </div>
      <div class="ticket" id="ticket"></div>
      <div class="flash" id="flash"></div>
      <div class="rotate-hint" id="rothint">📱↻ Turn your phone sideways for the full driver's view and mirrors<small>tap to hide</small></div>
    </div>`);
    this.root.appendChild(el);
    this.hudEl = el;
    $('#rothint', el).onclick = (e) => { e.currentTarget.remove(); };
    const steerbox = $('#steerbox', el);
    if (s.steer === 'wheel') {
      steerbox.innerHTML = `<div class="wheel" id="wheel"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" fill="none" stroke="#222" stroke-width="10"/><circle cx="50" cy="50" r="44" fill="none" stroke="#555" stroke-width="2"/>
        <path d="M8 52 Q50 62 92 52" stroke="#2a2a2a" stroke-width="9" fill="none"/><path d="M50 58 L50 93" stroke="#2a2a2a" stroke-width="9"/><circle cx="50" cy="52" r="13" fill="#333" stroke="#666"/><text x="50" y="56" font-size="9" text-anchor="middle" fill="#ffb300">HORN</text>
        <rect x="47" y="3" width="6" height="9" fill="#ff9800"/></svg></div>`;
      this.wireWheel($('#wheel', el));
    } else if (s.steer === 'buttons') {
      steerbox.innerHTML = '<div class="sbtns"><div class="pedal sb" id="sl">◀</div><div class="pedal sb" id="sr">▶</div></div>';
      this.hold($('#sl', el), (v) => (this.btnL = v)); this.hold($('#sr', el), (v) => (this.btnR = v));
    } else if (s.steer === 'joystick') {
      steerbox.innerHTML = '<div class="joy" id="joy"><div class="knob"></div><small>⬆ accel · ⬇ brake</small></div>';
      this.wireStick($('#joy', el), true);
    } else if (s.steer === 'slider') {
      steerbox.innerHTML = '<div class="sld" id="sld"><div class="knob"></div><small>slide to steer</small></div>';
      this.wireStick($('#sld', el), false);
    } else if (s.steer === 'mouse') {
      steerbox.innerHTML = '<div class="mousehint">🖱️ move to steer · hold <b>left</b> = accelerate · <b>right</b> = brake</div>';
    } else {
      steerbox.innerHTML = '<div class="tiltind"><div id="tiltbar"></div><small>Tilt to steer</small><button id="tz" title="Centre tilt">⟲</button></div>';
      $('#tz', el).addEventListener('pointerdown', (e) => { e.preventDefault(); this.store.d.settings.tiltZero = this.tiltRaw || 0; this.store.save(); this.toast('Tilt centred', 1, 'good'); });
    }
    if (s.steer === 'mouse') {
      const cvm = document.getElementById('c');
      el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || (e.target !== cvm && e.target !== el)) return; if (e.button === 0) this.ctl.mouse.l = true; if (e.button === 2) this.ctl.mouse.r = true; });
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
    tap('#cc', () => this.ctl.toggleCruise());
    tap('#eng', () => { this.audio.init(); g.engineButton(); this.hudT = 0; });
    this.ctl.cruise.on = false;
    for (const gr of ['R', 'N', 'D']) tap('#g' + gr, () => this.gear(gr));
    // look-around drag on empty screen
    const cv = document.getElementById('c');
    let drag = null;
    this._down = (e) => { if (e.target !== cv && e.target !== el) return; if (s.steer === 'mouse' && e.pointerType === 'mouse') return; drag = { x: e.clientX, y: e.clientY, id: e.pointerId }; };
    this._move = (e) => { if (!drag || e.pointerId !== drag.id) return; this.look.yaw = clamp(this.look.yaw - (e.clientX - drag.x) * 0.006, -2.8, 2.8); this.look.pitch = clamp(this.look.pitch - (e.clientY - drag.y) * 0.003, -0.5, 0.4); drag.x = e.clientX; drag.y = e.clientY; };
    this._up = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    el.addEventListener('pointerdown', this._down); window.addEventListener('pointermove', this._move); window.addEventListener('pointerup', this._up);
    this.dragging = () => !!drag;
    this.mapCtx = $('#map', el).getContext('2d');
    this.nav = new NavMap(g);
    const ms = this.store.d.settings;
    const mapTap = (id, fn) => $(id, el).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.click(); fn(); this.hudT = 0; this.store.save(); });
    mapTap('#mMode', () => { ms.mapMode = ms.mapMode === 'north' ? 'heading' : 'north'; this.toast(ms.mapMode === 'north' ? 'Map: north up' : 'Map: heading up', 1.2); });
    mapTap('#mStyle', () => { ms.mapStyle = nextStyle(ms.mapStyle); this.toast('Map: ' + MAP_STYLES[ms.mapStyle].name, 1.2); });
    mapTap('#mZin', () => { ms.mapZoom = Math.min(4, ms.mapZoom + 1); });
    mapTap('#mZout', () => { ms.mapZoom = Math.max(0, ms.mapZoom - 1); });
    mapTap('#mFull', () => this.openMap());
    $('#map', el).addEventListener('pointerdown', (e) => { e.preventDefault(); this.click(); this.openMap(); });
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
  // on-screen joystick (2-axis) or slider (horizontal only); both spring back to centre when released
  wireStick(box, twoAxis) {
    const knob = box.querySelector('.knob'); let id = null;
    const set = (e) => {
      const r = box.getBoundingClientRect();
      const x = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2 - 20), -1, 1);
      const y = twoAxis ? clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2 - 20), -1, 1) : 0;
      this.joy.x = x; this.joy.y = y;
      knob.style.transform = `translate(calc(-50% + ${x * (r.width / 2 - 20)}px), calc(-50% + ${y * (r.height / 2 - 20)}px))`;
    };
    box.addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.init(); id = e.pointerId; box.setPointerCapture(id); set(e); });
    box.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    const up = () => { id = null; this.joy.x = 0; this.joy.y = 0; knob.style.transform = 'translate(-50%,-50%)'; };
    box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up); box.addEventListener('lostpointercapture', up);
  }

  // ------------------------------------------------------------ controller / wheel setup
  padSetup(fromPause) {
    const s = this.store.d.settings;
    const el = this.screen(`
      <div class="panel"><div class="hdr"><button class="back" id="bk">←</button><h3>🎮 Controllers &amp; steering wheel</h3></div>
      <p class="hint">Connect a gamepad or a USB / Bluetooth steering wheel and press any button on it so the browser can see it.</p>
      <div id="pads" class="pads"></div>
      <div class="padlearn">
        <h4>Steering wheel &amp; pedals</h4>
        <p class="hint">Gamepads work without setup. For a wheel, teach the game which axis is which:</p>
        <div class="seg"><div>
          <button data-learn="steer">🎡 Learn steering (turn fully left &amp; right)</button>
          <button data-learn="thr">🦶 Learn accelerator (press fully)</button>
          <button data-learn="brk">🦶 Learn brake (press fully)</button>
        </div></div>
        <div class="seg"><label>Wheel rotation</label><div>${[270, 540, 900].map((r) => `<button data-rot="${r}" class="${(s.padMap?.rot || 900) === r ? 'on' : ''}">${r}°</button>`).join('')}</div></div>
        <div class="seg"><div><button id="inv">⇄ Invert steering</button><button id="clr" class="danger">Clear wheel mapping</button></div></div>
        <div id="learnmsg" class="hint"></div><div id="mapinfo" class="hint"></div>
      </div></div>`);
    let learning = null, raf = 0;
    const pads = () => this.ctl.pads();
    const info = () => { const m = s.padMap; $('#mapinfo', el).textContent = m ? `Wheel mapping for “${shortName(m.id)}”: steering axis ${m.steer?.axis ?? '–'}${m.steer?.inv ? ' (inverted)' : ''}, accelerator axis ${m.thr?.axis ?? '–'}, brake axis ${m.brk?.axis ?? '–'}, ${m.rot || 900}°` : 'No wheel mapping yet.'; };
    info();
    const draw = () => {
      if (!el.isConnected) return;
      const list = pads();
      $('#pads', el).innerHTML = list.length ? list.map((p) => `<div class="pad"><b>${esc(shortName(p.id))}</b> <small>${p.mapping === 'standard' ? 'standard layout ✓' : 'custom layout'}</small>
        <div class="axes">${p.axes.map((a, i) => `<span title="axis ${i}">${i}<i style="--v:${(a + 1) * 50}%"></i></span>`).join('')}</div>
        <div class="btns">${p.buttons.map((b, i) => `<em class="${b.pressed ? 'on' : ''}">${i}</em>`).join('')}</div></div>`).join('') : '<p class="hint">No controller detected yet — press a button on it.</p>';
      if (learning) {
        const p = list.find((q) => q.id === learning.id);
        if (p) p.axes.forEach((a, i) => { const r = learning.rng[i] ||= { min: a, max: a }; r.min = Math.min(r.min, a); r.max = Math.max(r.max, a); });
        const left = Math.max(0, learning.until - performance.now());
        $('#learnmsg', el).textContent = `${learning.what === 'steer' ? 'Turn the wheel fully left and right' : 'Press the pedal all the way down and release'}… ${Math.ceil(left / 1000)} s`;
        if (!left) finish();
      }
      raf = requestAnimationFrame(draw);
    };
    const finish = () => {
      const L = learning; learning = null;
      const used = new Set([s.padMap?.steer?.axis, s.padMap?.thr?.axis, s.padMap?.brk?.axis].filter((v) => v != null));
      let best = -1, span = 0;
      L.rng.forEach((r, i) => { if (!r || (used.has(i) && !(s.padMap && s.padMap[L.what]?.axis === i))) return; const d = r.max - r.min; if (d > span) { span = d; best = i; } });
      if (best < 0 || span < 0.3) { $('#learnmsg', el).textContent = 'No movement detected — try again.'; return; }
      const m = s.padMap && s.padMap.id === L.id ? s.padMap : { id: L.id, rot: 900 };
      const r = L.rng[best], base = L.base[best];
      if (L.what === 'steer') m.steer = { axis: best, min: r.min, max: r.max, centre: base, inv: m.steer?.inv || false };
      else m[L.what] = { axis: best, rest: base, full: Math.abs(r.max - base) > Math.abs(r.min - base) ? r.max : r.min };
      s.padMap = m; this.store.save(); info();
      $('#learnmsg', el).textContent = `✓ ${L.what === 'steer' ? 'Steering' : L.what === 'thr' ? 'Accelerator' : 'Brake'} set to axis ${best}.`;
    };
    el.querySelectorAll('[data-learn]').forEach((b) => b.onclick = () => {
      this.click(); const p = pads()[0];
      if (!p) { this.toast('Connect the wheel and press a button on it first', 2, 'bad'); return; }
      learning = { what: b.dataset.learn, id: p.id, base: [...p.axes], rng: [], until: performance.now() + 4000 };
    });
    el.querySelectorAll('[data-rot]').forEach((b) => b.onclick = () => { this.click(); if (!s.padMap) { this.toast('Learn the steering first', 1.5, 'bad'); return; } s.padMap.rot = +b.dataset.rot; this.store.save(); info(); b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); });
    $('#inv', el).onclick = () => { this.click(); if (s.padMap?.steer) { s.padMap.steer.inv = !s.padMap.steer.inv; this.store.save(); info(); } };
    $('#clr', el).onclick = () => { this.click(); s.padMap = null; this.store.save(); info(); };
    $('#bk', el).onclick = () => { cancelAnimationFrame(raf); this.click(); this.settings(fromPause); };
    draw();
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
  // a real photo of the place the bus has just pulled into (Wikimedia, needs internet)
  postcard(game, k) {
    const st = game.world.stops[k], el = this.hudEl && $('#postcard', this.hudEl); if (!st || !el) return;
    const ll = game.route.ll ? game.route.ll[k] : null, route = game.route;
    placePhoto(st.name, ll).then((ph) => {
      if (!ph || this.game.route !== route || !this.hudEl) return;
      el.innerHTML = `<img src="${esc(ph.img)}" alt=""><b>📍 ${esc(st.name)}</b>${ph.text ? `<small>${esc(ph.text)}</small>` : ''}<i>${esc(ph.credit)}</i>`;
      el.style.display = '';
      const img = el.querySelector('img'); img.onerror = () => (el.style.display = 'none');
      clearTimeout(this.pcT); this.pcT = setTimeout(() => (el.style.display = 'none'), 11000);
      el.onclick = () => (el.style.display = 'none');
    });
  }

  hud(game, dt) {
    if (!this.hudEl) return;
    const s = this.store.d.settings, b = game.b, g = game.g;
    if (s.photos !== false && g.boarding && this.pcFor !== g.nextStop + '|' + game.route.id) { this.pcFor = g.nextStop + '|' + game.route.id; this.postcard(game, g.nextStop); }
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
    if (s.steer === 'joystick' || s.steer === 'slider') steer += this.joy.x * s.sens;
    // game controller / steering wheel / mouse
    const pad = this.ctl.poll(dt);
    if (pad.wheel || Math.abs(pad.steer) > 0.001) steer = pad.wheel ? pad.steer : steer + pad.steer * s.sens;
    if (pad.lookX || pad.lookY) { this.look.yaw = clamp(this.look.yaw - pad.lookX * dt * 2.2, -2.8, 2.8); this.look.pitch = clamp(this.look.pitch - pad.lookY * dt * 1.2, -0.5, 0.4); }
    this.hudEl.classList.toggle('padmode', pad.active && s.steer !== 'mouse');
    const inp = this.input;
    inp.steer = clamp(steer, -1, 1);
    const joyT = s.steer === 'joystick' ? Math.max(0, -this.joy.y) : 0, joyB = s.steer === 'joystick' ? Math.max(0, this.joy.y) : 0;
    const wantT = this.gas || k.ArrowUp || k.KeyW ? 1 : 0, wantB = this.brk || k.ArrowDown || k.KeyS ? 1 : 0;
    this.thrRamp = wantT ? Math.min(1, (this.thrRamp || 0) + dt * 1.8) : Math.max(0, (this.thrRamp || 0) - dt * 4);
    const driverThr = Math.max(this.thrRamp, pad.thr, joyT > 0.15 ? joyT : 0);
    inp.throttle = driverThr;
    inp.brake = Math.max(wantB ? Math.min(1, inp.brake + dt * 3) : 0, pad.brk, joyB > 0.15 ? joyB : 0);
    inp.handbrake = !!(this.hbBtn || k.Space || pad.hb);
    inp.horn = !!(this.hornBtn || k.KeyH || this.wheelHorn || pad.horn);
    this.ctl.cruiseStep(dt, inp, b, driverThr, inp.brake);
    const ccb = $('#cc', this.hudEl); if (ccb) ccb.classList.toggle('on', this.ctl.cruise.on);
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
      const tx = game.timeX || 1, dueAt = g.clockH + (game.sched[g.nextStop] - g.t) * tx / 3600;
      const due = game.cfg.mode === 'career' && g.nextStop > 0 ? (late > 0 ? ` <em class="bad">late ${fmtT(late * tx)}</em>` : ` <em class="ok">due ${fmtClock(dueAt)}</em>`) : '';
      const done = g.boarding && g.boarding.done;
      const action = Math.abs(stp.s - b.s) < 11 ? (done ? (b.doors ? ' · 🚪 tap to close doors' : ' · ✅ doors closed — drive on') : b.doors ? ' · boarding…' : ' · 🚪 tap to open doors') : '';
      $('#next', E).innerHTML = `🚏 ${esc(stp.name)} · ${routeDist(dist, game)}${due}${action}`;
    } else $('#next', E).textContent = '🏁 Route complete';
    // mandatory food + fuel halt
    const P = game.world.plazas.find((q) => !q.passed && q.mandatory), bk = $('#brk', E);
    if (P && P.s - b.s < 10000) {
      const ds = P.s - b.s, near = Math.abs(ds) < 70;
      const fuelTxt = P.fuelled ? '⛽ ✔' : `⛽ ${Math.round(b.fuel * 100)}%`;
      const brkTxt = P.done ? '🍽 ✔' : near && P.brk > 0 ? `🍽 ${Math.ceil(game.breakS - P.brk)} s` : '🍽 break';
      bk.innerHTML = near ? `${esc(P.name)} · ${brkTxt} · ${fuelTxt}${!P.done && !b.doors && Math.abs(b.v) < 0.3 ? ' · 🚪 open doors' : ''}` : `🍽⛽ Halt: ${esc(P.name)} · ${routeDist(ds, game)}`;
      bk.style.display = '';
    } else bk.style.display = 'none';
    const lim = game.road.def.limit;
    $('#limit', E).textContent = s.units === 'mph' ? Math.round(lim * 0.621) : lim;
    $('#limit', E).classList.toggle('over', Math.abs(b.v) * 3.6 > lim * 1.05);
    $('#fuel', E).style.setProperty('--w', (b.fuel * 100) + '%'); $('#fuel', E).classList.toggle('low', b.fuel < RESERVE);
    $('#fuel', E).classList.toggle('crit', b.fuel < CRITICAL);
    if (!game.cfg.freeFuel && (this.fuelT = (this.fuelT || 0) - dt) <= 0) {
      this.fuelT = 0.5;
      const F = game.fuelInfo(), u = s.units === 'mph';
      const dist = (km) => (u ? (km * 0.621).toFixed(km < 10 ? 1 : 0) + ' mi' : km.toFixed(km < 10 ? 1 : 0) + ' km');
      const refuel = g.refuel > 0;
      $('#fuelinfo', E).innerHTML = refuel ? `<b>⛽ Filling ${Math.round(F.litres)}/${F.tank} L</b> · ${this.fmt(g.fuelCost)}`
        : `<b>${Math.round(F.litres)} L</b> · ${u ? (235.2 / F.l100).toFixed(1) + ' mpg' : F.l100.toFixed(1) + ' L/100'} · <span class="${b.fuel < RESERVE ? 'bad' : ''}">⟶ ${dist(F.range)}</span>${F.next ? `<br>⛽ next ${dist(F.next.km)}` : ''}`;
      $('#fuelinfo', E).classList.toggle('reserve', b.fuel < RESERVE);
    } else if (game.cfg.freeFuel) $('#fuelinfo', E).textContent = '⛽ unlimited';
    $('#dmg', E).style.setProperty('--w', b.damage + '%');
    $('#lights', E).classList.toggle('on', b.lights); $('#indL', E).classList.toggle('on', b.ind === 1); $('#indR', E).classList.toggle('on', b.ind === 2);
    $('#haz', E).classList.toggle('on', b.hazard); $('#wip', E).classList.toggle('on', b.wipers); $('#door', E).classList.toggle('on', b.doors);
    const needOpen = !b.doors && !g.boarding, needClose = b.doors && !!(g.boarding && g.boarding.done);
    $('#door', E).classList.toggle('pulse', !!stp && Math.abs(stp.s - b.s) < 11 && Math.abs(b.v) < 0.4 && (needOpen || needClose));
    $('#door', E).dataset.state = b.doors ? 'OPEN' : 'SHUT';
    const eng = $('#eng', E); eng.classList.toggle('on', !!b.engineOn); eng.classList.toggle('crank', b.crank > 0); eng.classList.toggle('pulse', !b.engineOn && !(b.crank > 0) && !g.finished);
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
    if (this.ctl.cruise.on) { g.fillStyle = '#69f0ae'; g.font = 'bold 15px sans-serif'; g.fillText('CC ' + Math.round(this.ctl.cruise.set * (mph ? 0.621 : 1)), cx, cy - 24); }
  }

  drawMap(game) {
    const st = this.store.d.settings, ctx = this.mapCtx, S = 300;
    const ZOOMS = [0.18, 0.3, 0.5, 0.85, 1.4];
    const sc = ZOOMS[clamp(st.mapZoom, 0, 4)] * 2; // canvas is drawn at 2x
    const heading = st.mapMode === 'heading';
    const rot = heading ? game.b.yaw : 0;
    this.nav.draw(ctx, S, S, game.b.x, game.b.z, { sc, rot, style: st.mapStyle, circle: true, traffic: true, small: true, offY: heading ? S * 0.18 : 0 });
    const dark = st.mapStyle === 'night' || st.mapStyle === 'satellite';
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 2, 0, 7); ctx.stroke();
    ctx.save(); ctx.scale(2, 2); drawCompass(ctx, 128, 22, rot, dark); drawScale(ctx, 40, 132, sc / 2, dark); ctx.restore();
    const mm = $('#mMode', this.hudEl); if (mm) mm.textContent = heading ? '⬆' : 'N';
  }

  // ------------------------------------------------------------ full-screen route map
  openMap() {
    const game = this.game; if (!game || !this.hudEl || $('#fullmap', this.hudEl)) return;
    const wasPaused = game.paused; game.paused = true;
    const st = this.store.d.settings, r = game.road, b = game.b;
    const stops = game.world.stops;
    const el = h(`<div id="fullmap" class="fullmap">
      <canvas id="fmc"></canvas>
      <div class="fm-top">
        <button id="fmClose" class="fm-x">✕</button>
        <div class="fm-title"><b>${esc(game.route.from)} → ${esc(game.route.to)}</b><small>${ROAD_TYPES[r.type].name} · ${(stops[stops.length - 1].s / 1000 - stops[0].s / 1000).toFixed(1)} km · ${stops.length} stops</small></div>
        <div class="fm-styles">${Object.entries(MAP_STYLES).map(([k, v]) => `<button data-st="${k}" class="${k === st.mapStyle ? 'on' : ''}">${v.icon} ${v.name}</button>`).join('')}</div>
      </div>
      <div class="fm-side"><h4>Stops</h4><ol id="fmStops"></ol>
        <label class="fm-chk"><input type="checkbox" id="fmTraffic" checked> Show traffic</label>
        <label class="fm-chk"><input type="checkbox" id="fmLabels" checked> Show labels</label></div>
      <div class="fm-zoom"><button id="fmIn">+</button><button id="fmOut">−</button><button id="fmMe" title="Centre on bus">◎</button><button id="fmFit" title="Whole route">⤢</button></div>
    </div>`);
    this.hudEl.appendChild(el);
    const cv = $('#fmc', el), ctx = cv.getContext('2d');
    const view = { cx: 0, cz: 0, sc: 1 };
    const fit = () => {
      const w = cv.clientWidth, hh = cv.clientHeight, bb = r.bounds;
      view.cx = (bb.minX + bb.maxX) / 2; view.cz = (bb.minZ + bb.maxZ) / 2;
      view.sc = Math.min(w / (bb.maxX - bb.minX + 200), hh / (bb.maxZ - bb.minZ + 200));
    };
    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, hh = cv.clientHeight;
      if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr); }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.save(); ctx.scale(dpr, dpr);
      this.nav.draw(ctx, w, hh, view.cx, view.cz, { sc: view.sc, rot: 0, style: st.mapStyle, traffic: $('#fmTraffic', el).checked, labels: $('#fmLabels', el).checked });
      const dark = st.mapStyle === 'night' || st.mapStyle === 'satellite';
      drawCompass(ctx, w - 30, hh - 120, 0, dark); drawScale(ctx, 16, hh - 16, view.sc, dark);
      ctx.restore();
    };
    // stop list
    $('#fmStops', el).innerHTML = stops.map((sp, i) => {
      const d = sp.s - b.s, done = i < game.g.nextStop, next = i === game.g.nextStop;
      return `<li class="${done ? 'done' : ''} ${next ? 'next' : ''}" data-i="${i}"><b>${esc(sp.name)}</b><small>${done ? 'served' : d > 0 ? (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km') + ' ahead' : 'here'}</small></li>`;
    }).join('');
    el.querySelectorAll('#fmStops li').forEach((li) => li.onclick = () => { const sp = stops[+li.dataset.i]; view.cx = sp.pos.x; view.cz = sp.pos.z; view.sc = Math.max(view.sc, 1.2); draw(); });
    fit(); draw();
    // gestures: drag to pan, wheel / pinch to zoom
    const pts = new Map(); let pinch = 0;
    const zoomAt = (f, sx, sy) => {
      const w = cv.clientWidth, hh = cv.clientHeight;
      const ns = clamp(view.sc * f, 0.0012, 6);
      // keep the point under the cursor fixed (screen x grows to the east = -x, y to the south = -z)
      const wx = view.cx - (sx - w / 2) / view.sc, wz = view.cz - (sy - hh / 2) / view.sc;
      view.sc = ns; view.cx = wx + (sx - w / 2) / ns; view.cz = wz + (sy - hh / 2) / ns; draw();
    };
    cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, c] = [...pts.values()]; pinch = Math.hypot(a[0] - c[0], a[1] - c[1]); } });
    cv.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { view.cx += (e.clientX - prev[0]) / view.sc; view.cz += (e.clientY - prev[1]) / view.sc; draw(); }
      else if (pts.size === 2) {
        const [a, c] = [...pts.values()]; const dd = Math.hypot(a[0] - c[0], a[1] - c[1]);
        if (pinch > 0) { const rc = cv.getBoundingClientRect(); zoomAt(dd / pinch, (a[0] + c[0]) / 2 - rc.left, (a[1] + c[1]) / 2 - rc.top); }
        pinch = dd;
      }
    });
    const up = (e) => { pts.delete(e.pointerId); pinch = 0; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', (e) => { e.preventDefault(); const rc = cv.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - rc.left, e.clientY - rc.top); }, { passive: false });
    const W2 = () => [cv.clientWidth / 2, cv.clientHeight / 2];
    $('#fmIn', el).onclick = () => zoomAt(1.4, ...W2());
    $('#fmOut', el).onclick = () => zoomAt(1 / 1.4, ...W2());
    $('#fmMe', el).onclick = () => { view.cx = b.x; view.cz = b.z; view.sc = Math.max(view.sc, 1); draw(); };
    $('#fmFit', el).onclick = () => { fit(); draw(); };
    $('#fmTraffic', el).onchange = draw; $('#fmLabels', el).onchange = draw;
    el.querySelectorAll('[data-st]').forEach((bt) => bt.onclick = () => {
      this.click(); st.mapStyle = bt.dataset.st; this.store.save();
      el.querySelectorAll('[data-st]').forEach((x) => x.classList.toggle('on', x === bt)); draw();
    });
    const ro = new ResizeObserver(() => draw()); ro.observe(cv);
    this.closeMap = () => { ro.disconnect(); el.remove(); this.closeMap = null; game.paused = wasPaused; this.hudT = 0; };
    $('#fmClose', el).onclick = () => { this.click(); this.closeMap(); };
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
        case 'KeyM': if (this.closeMap) this.closeMap(); else this.openMap(); break;
        case 'KeyK': this.ctl.toggleCruise(); break;
        case 'KeyX': g.engineButton(); this.hudT = 0; break;
        case 'Equal': case 'NumpadAdd': this.ctl.adjustCruise(5); break;
        case 'Minus': case 'NumpadSubtract': this.ctl.adjustCruise(-5); break;
        case 'KeyP': case 'Escape': if (this.closeMap) this.closeMap(); else this.togglePause(); break;
      }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; });
  }
}

function resHint(g) { return `Rendering at ${g && g.renderInfo ? g.renderInfo : '—'} px (max your GPU allows). Native uses every pixel of your screen; 4K / 8K render above it and scale down (supersampling) for the sharpest image, but are heavy on phones. Auto keeps it smooth. Ultra adds shadows and denser scenery.`; }
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function stars(v) { v = Math.max(0, Math.min(5, v)); let s = ''; for (let i = 1; i <= 5; i++) s += v >= i ? '★' : v >= i - 0.5 ? '⯪' : '☆'; return `<span class="st">${s}</span>`; }
// distance along the road as the passengers' route sees it: real km (driven metres x distance speed-up); close by, driven metres
function routeDist(m, game) {
  if (m < 400) return Math.round(m) + ' m';
  const km = m * (game.distX || 1) / 1000;
  return (km < 10 ? km.toFixed(1) : Math.round(km)) + ' km';
}
function fmtClock(h) { h = ((h % 24) + 24) % 24; return String(Math.floor(h)).padStart(2, '0') + ':' + String(Math.floor((h % 1) * 60)).padStart(2, '0'); }
function fmtT(t) { t = Math.max(0, Math.round(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }

function tripMin(km, rt) {
  const avg = rt.limit * (['ghat', 'snow', 'village', 'city'].some((k) => rt.name.toLowerCase().includes(k === 'ghat' ? 'mountain' : k === 'snow' ? 'snow' : k)) ? 0.5 : 0.72);
  return (km / avg) * 60 + 2;
}
function fmtMin(m) { m = Math.max(1, Math.round(m)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
function tripTime(km, rt) {
  const avg = rt.limit * (['ghat', 'snow', 'village', 'city'].some((k) => rt.name.toLowerCase().includes(k === 'ghat' ? 'mountain' : k === 'snow' ? 'snow' : k)) ? 0.5 : 0.72);
  const m = Math.round((km / avg) * 60 + 2);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
}
