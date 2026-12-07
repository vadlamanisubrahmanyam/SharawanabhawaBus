// Synthesised audio: engine, horns, indicator, doors, rain, crash, cash, bumps. No asset files.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    // noise buffer
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = nb;
    // engine: two detuned saws + sub sine through lowpass
    this.eng = c.createGain(); this.eng.gain.value = 0;
    this.engF = c.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 400; this.engF.Q.value = 2;
    this.o1 = c.createOscillator(); this.o1.type = 'sawtooth';
    this.o2 = c.createOscillator(); this.o2.type = 'sawtooth';
    this.o3 = c.createOscillator(); this.o3.type = 'sine';
    const g3 = c.createGain(); g3.gain.value = 0.8;
    this.o1.connect(this.engF); this.o2.connect(this.engF); this.o3.connect(g3); g3.connect(this.eng);
    this.engF.connect(this.eng); this.eng.connect(this.master);
    [this.o1, this.o2, this.o3].forEach((o) => o.start());
    // road / wind noise
    this.road = this.loopNoise(300, 'lowpass'); this.wind = this.loopNoise(1200, 'bandpass');
    this.rainN = this.loopNoise(3000, 'highpass');
    this.hornNodes = null;
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  loopNoise(freq, type) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = c.createGain(); g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(this.master); src.start();
    return g;
  }
  update(rpm, throttle, speed, rain, offroad, paused, run = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 22 + rpm / 32;
    this.o1.frequency.setTargetAtTime(base, t, 0.05);
    this.o2.frequency.setTargetAtTime(base * 1.01 + 1.5, t, 0.05);
    this.o3.frequency.setTargetAtTime(base / 2, t, 0.05);
    this.engF.frequency.setTargetAtTime(220 + rpm * 0.35 + throttle * 600, t, 0.08);
    const k = paused ? 0 : 1;
    this.eng.gain.setTargetAtTime(k * run * (0.07 + throttle * 0.11 + rpm / 40000), t, 0.08);
    this.road.gain.setTargetAtTime(k * Math.min(0.25, speed / 120) * (offroad ? 2.2 : 1), t, 0.1);
    this.wind.gain.setTargetAtTime(k * Math.min(0.12, (speed / 300) ** 2 * 1.5), t, 0.2);
    this.rainN.gain.setTargetAtTime(k * (rain ? 0.08 : 0), t, 0.5);
  }
  horn(on, type) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (on) {
      if (this.hornNodes) return;
      const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.22, t, 0.01); g.connect(this.master);
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; f.connect(g);
      const oscs = [];
      const mk = (freq, wave = 'square') => { const o = c.createOscillator(); o.type = wave; o.frequency.value = freq; o.connect(f); o.start(); oscs.push(o); return o; };
      if (type === 'air') { mk(185, 'sawtooth'); mk(233, 'sawtooth'); mk(277, 'sawtooth'); }
      else if (type === 'musical' || type === 'melody') {
        const notes = type === 'musical' ? [523, 587, 659, 587, 523, 659, 784, 659] : [392, 494, 587, 494];
        const o = mk(notes[0]); const o2 = mk(notes[0] * 1.5, 'triangle');
        const step = type === 'musical' ? 0.16 : 0.2;
        for (let i = 0; i < 64; i++) { const n = notes[i % notes.length]; o.frequency.setValueAtTime(n, t + i * step); o2.frequency.setValueAtTime(n * 1.5, t + i * step); }
      } else { mk(415); mk(494); }
      this.hornNodes = { g, oscs };
    } else if (this.hornNodes) {
      const { g, oscs } = this.hornNodes; this.hornNodes = null;
      g.gain.setTargetAtTime(0, t, 0.03); oscs.forEach((o) => o.stop(t + 0.2));
    }
  }
  blip(freq, dur, type = 'square', vol = 0.1, slide = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq; if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, freq, vol, type = 'bandpass', sweep = 0) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(50, freq + sweep), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
  }
  // starter motor: geared whine + compression pulses for dur seconds
  starter(dur) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.value = 0; g.connect(this.master);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.2; f.connect(g);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(150, t + dur); o.connect(f);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 7.5; lg.gain.value = 0.09; lfo.connect(lg); lg.connect(g.gain);
    g.gain.setTargetAtTime(0.14, t, 0.03); g.gain.setTargetAtTime(0, t + dur, 0.05);
    o.start(t); lfo.start(t); o.stop(t + dur + 0.4); lfo.stop(t + dur + 0.4);
    this.starterStop = () => { try { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.03); } catch (e) {} };
  }
  // the engine catches: a low thump and a rev flare (the main engine sound follows the rpm)
  catchEngine() { this.noise(0.35, 140, 0.45, 'lowpass'); this.blip(55, 0.5, 'sawtooth', 0.12, 30); }
  stopEngine() { if (this.starterStop) this.starterStop(); this.noise(0.5, 120, 0.25, 'lowpass'); this.air(); }
  tick() { this.blip(1800, 0.03, 'square', 0.05); }
  door() { this.noise(0.7, 2500, 0.25, 'bandpass', -1800); }
  crash() { this.noise(0.6, 600, 0.6, 'lowpass'); this.blip(90, 0.4, 'sawtooth', 0.3, -40); }
  cash() { this.blip(1318, 0.08, 'triangle', 0.15); setTimeout(() => this.blip(1760, 0.18, 'triangle', 0.15), 80); }
  bump(k = 1) { this.noise(0.18, 150, 0.35 * k, 'lowpass'); }
  click() { this.blip(900, 0.04, 'square', 0.05); }
  air() { this.noise(0.35, 4000, 0.15, 'highpass'); }
  warn() { this.blip(880, 0.12, 'square', 0.08); setTimeout(() => this.blip(660, 0.12, 'square', 0.08), 140); }
}
