// The horn of every car and the siren of the militia and ambulance liveries. Both play on the effects bus of audio.js and are made here, without recordings.
const HORN = { fiat125p: [405, 500], kombi: [405, 500], maluch: [415], polonez: [420, 525], syrena: [370], bosto: [370], warszawa: [310, 392], nysa: [330, 415], zuk: [330, 415], tarpan: [330, 415], honker: [340, 428] }; // Hz; cars with two values have a pair of horns
const LOW = 290, HIGH = 610, WAIL = 4.4; // the siren: Hz at the bottom and at the top, seconds for one rise and fall

/** One period of a horn: a membrane is rich in overtones, and its disc rings loudest around `top` Hz. */
const voice = (ac, f, top, width, gain, fall = 0.9) => { const n = Math.min(48, Math.floor(9000 / f)), re = new Float32Array(n + 1), im = new Float32Array(n + 1); for (let k = 1; k <= n; k++) { const a = k ** -fall * (1 + gain * Math.exp(-(((k * f - top) / width) ** 2))), ph = k * k * 0.37; /* spread phases: no sharp peaks */ re[k] = a * Math.cos(ph); im[k] = a * Math.sin(ph); } return ac.createPeriodicWave(re, im); };

export class Signals {
  constructor(audio) { this.a = audio; this.h = this.s = null; this.waves = new Map(); }
  /** Everything goes through one filter: from the cabin the signals are heard through sheet metal. */
  _out() {
    const A = this.a, ac = A.ac; if (!ac || !A.sfxBus) return null; if (!this.out) { const l = (this.out = ac.createBiquadFilter()), p = ac.createDynamicsCompressor(); l.type = 'lowpass'; l.frequency.value = 7000; l.Q.value = 0.4; p.threshold.value = -16; p.ratio.value = 6; p.attack.value = 0.002; l.connect(p); p.connect(A.sfxBus); if (A.echo) p.connect(A.echo); } return this.out;
  }
  _wave(key, ...v) { let w = this.waves.get(key); if (!w) this.waves.set(key, (w = voice(this.a.ac, ...v))); return w; }
  /** Called every frame: horn while the button is down, siren while it is switched on. */
  frame(horn, siren, id, cabin) { if (horn !== !!this.h) horn ? this.press(id) : this.release(); if (siren !== !!this.s) this.siren(siren); if (this.out && cabin !== this.cab) { this.cab = cabin; this.out.frequency.setTargetAtTime(cabin ? 2100 : 7000, this.a.ac.currentTime, 0.05); } }
  press(id) {
    const out = this._out(); if (!out || this.h) return; const ac = this.a.ac, t = ac.currentTime, F = HORN[id] || HORN.fiat125p, g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(F.length > 1 ? 0.15 : 0.2, t + 0.018); g.connect(out);
    this.h = { g, O: F.map((f) => { const o = ac.createOscillator(); o.setPeriodicWave(this._wave(`h${f}`, f, 2300, 900, 3)); o.frequency.setValueAtTime(f * 0.95, t); o.frequency.setTargetAtTime(f, t, 0.018); /* the membrane needs a moment to settle */ o.connect(g); o.start(t); return o; }) };
  }
  release(at = this.a.ac.currentTime) { const h = this.h; if (!h) return; this.h = null; h.g.gain.setValueAtTime(h.O.length > 1 ? 0.15 : 0.2, at); h.g.gain.setTargetAtTime(0, at, 0.022); for (const o of h.O) { o.frequency.setTargetAtTime(o.frequency.value * 0.96, at, 0.04); o.stop(at + 0.25); } h.O[0].onended = () => h.g.disconnect(); }
  /** One short blast. */
  toot(id) { if (this.h) return; this.press(id); this.release(this.a.ac ? this.a.ac.currentTime + 0.45 : 0); }
  siren(on) {
    const ac = this.a.ac; if (!on) { const s = this.s; if (!s) return; this.s = null; const t = ac.currentTime; s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, 0.05); for (const o of [s.o, s.l]) o.stop(t + 0.5); s.o.onended = () => s.g.disconnect(); return; }
    const out = this._out(); if (!out || this.s) return; const t = ac.currentTime;
    if (!this.curve) { const R = 8000, n = Math.round(R * WAIL), b = (this.curve = ac.createBuffer(1, n, R)), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const p = i / n, k = p < 0.42 ? p / 0.42 : 1 - (p - 0.42) / 0.58; /* up faster than down */ d[i] = LOW * (HIGH / LOW) ** (k * k * (3 - 2 * k)) - LOW; } }
    const o = ac.createOscillator(), l = ac.createBufferSource(), g = ac.createGain(); o.setPeriodicWave(this._wave('siren', 450, 900, 450, 0.5, 1.7) /* few overtones: it should howl, not shriek */); o.frequency.value = LOW; l.buffer = this.curve; l.loop = true; l.connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.14, t, 0.06); o.connect(g); g.connect(out); o.start(t); l.start(t); this.s = { o, l, g };
  }
}
