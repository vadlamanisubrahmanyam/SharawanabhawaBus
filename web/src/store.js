import { BUSES, START_MONEY } from './data.js';
import { MOBILE } from './util.js';

const KEY = 'safarbus_save_v1';
const DEFAULT = () => ({
  money: START_MONEY,
  company: 'Sharawanabhawa Travels',
  owned: ['city'],
  bus: 'city',
  liveries: {},
  horn: 'musical',
  drivers: 0,
  driverRoutes: [],
  lastSeen: Date.now(),
  stats: { km: 0, trips: 0, pax: 0, fines: 0 },
  best: {},
  country: 'india',
  damage: 0,
  settings: { quality: 'high', res: 'auto', steer: 'wheel', sens: 1, units: 'kmh', mirrors: true, volume: 0.8, density: 'med', camera: 'cockpit', drive: 'auto', hud: true, mapMode: 'north', mapStyle: 'road', mapZoom: 2, distX: 10, timeX: 'auto', halts: 'auto', brk: 45, cruise: true, photos: true },
});

export const store = {
  d: null,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    const def = DEFAULT();
    this.d = d ? { ...def, ...d, settings: { ...def.settings, ...(d.settings || {}) }, stats: { ...def.stats, ...(d.stats || {}) } } : def;
    // one-time: phones that saved desktop-grade graphics before v1.1.1 get the mobile defaults (can be raised in Settings)
    // v1.3: picture quality first (v1.2 dropped phones to Low, which looked poor); Auto resolution still adapts to the frame rate
    if ((this.d.perfV || 0) < 2) { Object.assign(this.d.settings, { quality: 'high', res: 'auto', mirrors: true }); }
    // v1.4: journey pace replaces "Trip length" (1, ½, ¼, 0.1) with a distance speed-up ×1..×50 (default ×10) and a clock speed-up
    if ((this.d.perfV || 0) < 3) { const t = +this.d.settings.trip; this.d.settings.distX = t > 0 && t < 1 ? Math.round(1 / t) : 10; delete this.d.settings.trip; }
    this.d.perfV = 3;
    if (this.d.company === 'Safar Travels') this.d.company = def.company; // app was renamed
    return this.d;
  },
  save() { try { this.d.lastSeen = Date.now(); localStorage.setItem(KEY, JSON.stringify(this.d)); } catch (e) {} },
  reset() { this.d = DEFAULT(); this.save(); },
  livery(id) {
    const b = BUSES.find((x) => x.id === id);
    return { body: b.body, stripe: b.stripe, roof: b.roof, company: this.d.company, ...(this.d.liveries[id] || {}) };
  },
};

// Journey pace. distX: 1 km driven covers distX km of the real route (the world is built 1/distX as long; HUD shows real km).
// timeX: the in-game clock runs timeX times faster than real time; 'auto' = distX, so the clock and timetable show the real
// journey time while you only drive a fraction of it.
const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
export function pace(s) {
  const distX = clampN(Math.round(+s.distX || 1), 1, 50);
  const timeX = s.timeX === 'auto' || s.timeX == null ? distX : clampN(+s.timeX || 1, 1, 60);
  return { distX, timeX, scale: 1 / distX, auto: s.timeX === 'auto' || s.timeX == null };
}
// how many food + fuel halts a route gets: 'auto' = one on every intercity route, +1 per 250 km; 'off'; or an explicit count
export function haltCount(s, spanKm, roadType) {
  const h = s.halts == null ? 'auto' : s.halts;
  if (h === 'off' || h === 0 || h === '0') return 0;
  if (h !== 'auto') return clampN(+h || 0, 0, 6);
  return roadType === 'city' ? 0 : Math.max(1, Math.round(spanKm / 250));
}
