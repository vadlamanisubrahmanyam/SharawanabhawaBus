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
  settings: { quality: MOBILE ? 'low' : 'med', steer: 'wheel', sens: 1, units: 'kmh', mirrors: !MOBILE, volume: 0.8, density: MOBILE ? 'low' : 'med', camera: 'cockpit', drive: 'auto', hud: true, mapMode: 'north', mapStyle: 'road', mapZoom: 2, trip: 1, cruise: true, photos: true },
});

export const store = {
  d: null,
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    const def = DEFAULT();
    this.d = d ? { ...def, ...d, settings: { ...def.settings, ...(d.settings || {}) }, stats: { ...def.stats, ...(d.stats || {}) } } : def;
    // one-time: phones that saved desktop-grade graphics before v1.1.1 get the mobile defaults (can be raised in Settings)
    if (MOBILE && !this.d.perfV) { Object.assign(this.d.settings, { quality: 'low', mirrors: false, density: this.d.settings.density === 'high' ? 'med' : this.d.settings.density }); }
    this.d.perfV = 1;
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
