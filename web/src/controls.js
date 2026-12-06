// Extra input devices: game controllers (standard mapping), steering wheels + pedals (learned axis mapping),
// mouse steering, on-screen joystick / slider, tilt calibration and cruise control.
import { clamp } from './util.js';

const DZ = 0.08;
const dead = (v, dz = DZ) => (Math.abs(v) < dz ? 0 : Math.sign(v) * (Math.abs(v) - dz) / (1 - dz));
// standard gamepad buttons
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class Controls {
  constructor(ui) {
    this.ui = ui;
    this.prev = {}; this.lastPad = -1e9; this.t = 0;
    this.state = { steer: 0, thr: 0, brk: 0, lookX: 0, lookY: 0, hb: false, horn: false, active: false, wheel: false };
    this.cruise = { on: false, set: 0, i: 0 };
    this.mouse = { x: 0.5, l: false, r: false };
    window.addEventListener('gamepadconnected', (e) => ui.toast(`🎮 ${shortName(e.gamepad.id)} connected`, 2.5, 'good'));
    window.addEventListener('gamepaddisconnected', (e) => ui.toast(`🎮 ${shortName(e.gamepad.id)} disconnected`, 2));
  }
  pads() { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean); } catch { return []; } }
  get settings() { return this.ui.store.d.settings; }

  // learned mapping for a wheel / pedal set (by device id)
  map(pad) { const m = this.settings.padMap; return m && m.id === pad.id ? m : null; }
  axis(pad, b) {
    if (!b || b.axis == null) return null;
    const raw = pad.axes[b.axis] ?? 0;
    return clamp((raw - b.rest) / ((b.full - b.rest) || 1), 0, 1);
  }

  poll(dt) {
    this.t += dt;
    const st = this.state, s = this.settings;
    st.steer = st.thr = st.brk = st.lookX = st.lookY = 0; st.hb = st.horn = false; st.wheel = false;
    for (const pad of this.pads()) {
      const m = this.map(pad);
      const std = pad.mapping === 'standard';
      let any = false;
      if (m) {
        // steering wheel: calibrated centre + range, sensitivity scaled to the chosen wheel rotation
        const raw = pad.axes[m.steer.axis] ?? 0, c = m.steer.centre, half = (m.steer.max - m.steer.min) / 2 || 1;
        st.steer = clamp(((raw - c) / half) * (m.steer.inv ? -1 : 1) * (900 / (m.rot || 900)) * 1.0, -1, 1); st.wheel = true;
        const t = this.axis(pad, m.thr), b = this.axis(pad, m.brk);
        if (t != null) st.thr = Math.max(st.thr, dead(t, 0.04));
        if (b != null) st.brk = Math.max(st.brk, dead(b, 0.04));
        any = Math.abs(raw - c) > 0.02 || st.thr > 0 || st.brk > 0;
      } else if (std) {
        const sx = dead(pad.axes[0] || 0);
        st.steer = Math.abs(sx) > Math.abs(st.steer) ? Math.sign(sx) * Math.pow(Math.abs(sx), 1.6) : st.steer; // finer control near centre
        st.thr = Math.max(st.thr, pad.buttons[PAD.RT]?.value || 0);
        st.brk = Math.max(st.brk, pad.buttons[PAD.LT]?.value || 0);
        st.lookX = dead(pad.axes[2] || 0, 0.15); st.lookY = dead(pad.axes[3] || 0, 0.15);
        any = sx !== 0 || st.thr > 0.02 || st.brk > 0.02 || st.lookX || st.lookY;
      }
      // buttons (standard layout; wheels usually expose them in the same order)
      const btn = (i) => !!pad.buttons[i]?.pressed;
      for (let i = 0; i < pad.buttons.length; i++) if (btn(i)) any = true;
      st.hb = st.hb || btn(PAD.B); st.horn = st.horn || btn(PAD.X);
      const key = pad.index + ':';
      const edge = (i) => { const now = btn(i), was = this.prev[key + i]; this.prev[key + i] = now; return now && !was; };
      if (edge(PAD.A)) this.act('doors');
      if (edge(PAD.Y)) this.act('camera');
      if (edge(PAD.LB)) this.act('indL');
      if (edge(PAD.RB)) this.act('indR');
      if (edge(PAD.UP)) this.act('lights');
      if (edge(PAD.DOWN)) this.act('wipers');
      if (edge(PAD.LEFT)) this.act('gearDown');
      if (edge(PAD.RIGHT)) this.act('gearUp');
      if (edge(PAD.START)) this.act('pause');
      if (edge(PAD.BACK)) this.act('map');
      if (edge(PAD.L3)) this.act('hazard');
      if (edge(PAD.R3)) this.act('cruise');
      if (any) this.lastPad = this.t;
    }
    st.active = this.t - this.lastPad < 12;
    // mouse steering: pointer x across the screen, left button = accelerate, right = brake
    if (s.steer === 'mouse' && this.ui.hudEl) {
      st.steer = st.steer || clamp((this.mouse.x - 0.5) / 0.36, -1, 1) * Math.min(1.5, s.sens);
      if (this.mouse.l) st.thr = Math.max(st.thr, 1);
      if (this.mouse.r) st.brk = Math.max(st.brk, 1);
    }
    return st;
  }

  act(a) {
    const ui = this.ui, g = ui.game; if (!g || !g.b || !ui.hudEl) { if (a === 'pause' && ui.hudEl) ui.togglePause(); return; }
    ui.audio.init();
    const b = g.b;
    switch (a) {
      case 'doors': ui.doors(); break;
      case 'camera': ui.showView(g.cycleView(1)); break;
      case 'indL': b.ind = b.ind === 1 ? 0 : 1; b.hazard = false; break;
      case 'indR': b.ind = b.ind === 2 ? 0 : 2; b.hazard = false; break;
      case 'hazard': b.hazard = !b.hazard; break;
      case 'lights': b.lights = !b.lights; break;
      case 'wipers': b.wipers = !b.wipers; break;
      case 'gearDown': ui.gear(b.gear === 'D' ? 'N' : 'R'); break;
      case 'gearUp': ui.gear(b.gear === 'R' ? 'N' : 'D'); break;
      case 'pause': if (ui.closeMap) ui.closeMap(); else ui.togglePause(); break;
      case 'map': if (ui.closeMap) ui.closeMap(); else ui.openMap(); break;
      case 'cruise': this.toggleCruise(); break;
    }
    ui.hudT = 0;
  }

  // ---- cruise control: holds the set speed; brake / handbrake / gear change cancels; accelerator overrides ----
  toggleCruise(on = !this.cruise.on) {
    const ui = this.ui, g = ui.game, b = g && g.b; if (!b) return;
    if (!this.settings.cruise) { ui.toast('Cruise control is off in Settings', 1.6, 'bad'); return; }
    const kmh = Math.abs(b.v) * 3.6;
    if (on && (b.gear !== 'D' || kmh < 15)) { ui.toast('Cruise control needs D and at least 15 km/h', 1.8, 'bad'); return; }
    this.cruise.on = on; this.cruise.i = 0;
    if (on) this.cruise.set = Math.round(kmh / 5) * 5 || 20;
    ui.toast(on ? `🅲 Cruise ${this.cruise.set} km/h` : '🅲 Cruise off', 1.4, on ? 'good' : '');
  }
  adjustCruise(d) { if (!this.cruise.on) return; this.cruise.set = clamp(this.cruise.set + d, 15, 140); this.ui.toast(`🅲 Cruise ${this.cruise.set} km/h`, 1); }
  cruiseStep(dt, inp, b, driverThr, driverBrk) {
    const c = this.cruise; if (!c.on) return;
    if (driverBrk > 0.05 || inp.handbrake || b.gear !== 'D' || b.doors || !b.engineOn) { c.on = false; this.ui.toast('🅲 Cruise off', 1.2); return; }
    const err = c.set / 3.6 - b.v;
    c.i = clamp(c.i + err * dt, -4, 4);
    inp.throttle = Math.max(driverThr, clamp(err * 0.35 + c.i * 0.08, 0, 1));
    if (err < -1.5 && driverThr < 0.05) inp.brake = Math.max(inp.brake, clamp(-err * 0.06, 0, 0.3)); // hold speed downhill
  }
}

export function shortName(id) { return String(id).replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Controller'; }
