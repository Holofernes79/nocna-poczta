// PRL Rally engine synthesiser: the layers of prl-rally-engine-sim (exhaust pulses, muffler resonances, metal "rose", cooling fan,
// OHV valves, carburettor pops), computed sample by sample so that they can run in an AudioWorklet. The original planned every bang from a
// timer of the page and built five nodes for each one; on a grid of six cars one late frame would have left a hole in the sound.
// No imports: the text of this file is loaded as a worklet, and node runs it in the tests.

/** Values of the original module. A preset in vehicles.js only names what differs. */
const ENGINE_DEFAULTS = {
  cylinders: 4, strokes: 4, firesPerRev: 2, camDivider: 120, idle: 850, redline: 6000,
  bodyBase: 120, bodyRange: 60, // body of the pulse: base + range * revs (0..1), Hz
  pulse: 0.05, // length of one bang, s
  crack: 0.45, // dry crack at the front of the bang
  jitter: 0.18, // how far (times rough) a bang may miss its moment; with four even cylinders too little of it turns the overtones into a whistle
  resonances: [], metalFreqs: [], metalAmps: [], metalTaus: [],
  lowpass: [900, 1600, 500], // muffler: at rest, added by revs, added by the pedal, Hz
  drive: [0.15, 0.85], // soft clipping: at rest, added by load
  fan: false, valveFreq: [1800, 3800], alternate: null, amps: null, // amps: strength of every cylinder in firing order
  overrun: 0.62, // strength of the bangs with the throttle shut, above idle
  miss: 0, // a two-stroke skips bangs when it runs light
  pops: 1, // carburettor pops when the throttle is shut from high revs
  knockFreq: [1250, 2100, 3400], knockTime: 0.006, // compression-ignition clatter
  layers: { exhaust: 1, metal: 0.6, fan: 0.8, valves: 0.7, rough: 0.35, knock: 0 },
  gain: 1,
};

class Biquad {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = 0; this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  /** the formulas of BiquadFilterNode; note that the Q of a low-pass is in dB there */
  tune(type, f, q, db, sr) {
    const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, c = Math.cos(w), s = Math.sin(w); let a0;
    if (type === 'peaking') { const A = 10 ** (db / 40), a = s / (2 * q); a0 = 1 + a / A; this.b0 = (1 + a * A) / a0; this.b1 = (-2 * c) / a0; this.b2 = (1 - a * A) / a0; this.a1 = this.b1; this.a2 = (1 - a / A) / a0; }
    else if (type === 'bandpass') { const a = s / (2 * q); a0 = 1 + a; this.b0 = a / a0; this.b1 = 0; this.b2 = -a / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - a) / a0; }
    else { const a = s / (2 * 10 ** (q / 20)); a0 = 1 + a; this.b0 = this.b2 = (1 - c) / 2 / a0; this.b1 = (1 - c) / a0; this.a1 = (-2 * c) / a0; this.a2 = (1 - a) / a0; }
    return this;
  }
  clear() { this.x1 = this.x2 = this.y1 = this.y2 = 0; }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}

const FLOOR = 0.0001, ease = (from, to, n) => (to / from) ** (1 / Math.max(1, n)), lim = (v, a, b) => (v < a ? a : v > b ? b : v);

class EngineSynth {
  constructor(sr, seed = 12345) {
    this.sr = sr; this.seed = seed; this.rpm = 850; this.thr = 0; this.load = 0; this.phase = 0; this.valve = 0; this.next = 1; this.count = 0; this.wob = 0; this.fade = 1; this.skip = 0;
    this.pink = new Float64Array(7); this.lp = new Biquad(); this.fanB = new Biquad(); this.lev = null;
    // voices are kept and used again: nothing is allocated while the sound runs
    this.bangs = Array.from({ length: 24 }, () => ({ n: -1, ph: 0, f: 0, kf: 1, e: 0, up: 1, dn: 1, c: 0, kc: 1, m: 0, km: 1, rate: 1, bp: new Biquad() }));
    this.ticks = Array.from({ length: 12 }, () => ({ n: -1, ph: 0, f: 0, e: 0, up: 1, dn: 1 }));
    this.popv = Array.from({ length: 8 }, () => ({ n: 0, on: 0, ph: 0, f: 0, e: 0, up: 1, dn: 1, v: 0, len: 0, lp: new Biquad() }));
    this.kn = this.ks = 0; this.knB = [new Biquad(), new Biquad(), new Biquad()]; this.preset({});
  }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) | 0; return this.seed / 2147483648; }
  rand(a, b) { return a + (this.rnd() * 0.5 + 0.5) * (b - a); }

  /** A new car, or a slider moved in the tuning panel: filters keep their state, levels glide. */
  preset(v) {
    const sr = this.sr, V = (this.V = { ...ENGINE_DEFAULTS, ...v, layers: { ...ENGINE_DEFAULTS.layers, ...v.layers } });
    this.res = V.resonances.map(([f, q, g], i) => (this.res?.[i] || new Biquad()).tune('peaking', f, q, g, sr));
    V.knockFreq.forEach((f, i) => this.knB[i].tune('bandpass', f, 1.5, 0, sr));
    // The ring was a ConvolverNode over a sum of damped sines. A bank of two-pole resonators has exactly that response and costs far less.
    const N = Math.floor(sr * 0.12); let e = 0; for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < V.metalFreqs.length; k++) s += V.metalAmps[k] * Math.sin((2 * Math.PI * V.metalFreqs[k] * i) / sr) * Math.exp(-i / sr / V.metalTaus[k]); e += s * s; }
    const norm = (0.00125 * 44100) / sr / Math.max(Math.sqrt(e / N), 1e-6); // the loudness normalisation of ConvolverNode
    this.ring = V.metalFreqs.map((f, k) => { const r = Math.exp(-1 / (V.metalTaus[k] * sr)), w = (2 * Math.PI * f) / sr, o = this.ring?.[k]; return { a: 2 * r * Math.cos(w), b: -r * r, g: V.metalAmps[k] * r * Math.sin(w) * norm, y1: o?.y1 || 0, y2: o?.y2 || 0 }; });
    if (!this.lev) this.lev = { ...V.layers, gain: V.gain };
  }
  /** Catches and settles at idle; no starter motor. */
  start() { this.fade = 0.25; }
  /** The throttle was shut from high revs: k 0..1, how high. */
  pop(k) { if (!this.V.pops) return; for (let i = 0, n = 2 + Math.round(k * 5); i < n; i++) { const p = this.popv.find((q) => !q.on); if (!p) return; const sr = this.sr; p.on = 1; p.n = -Math.round(this.rand(0.03, 1.33) * sr); p.ph = 0; p.f = this.rand(120, 260) / sr; p.v = this.rand(0.08, 0.2) * (0.4 + 0.6 * k) * this.V.pops; p.e = FLOOR; p.up = ease(FLOOR, p.v, 0.002 * sr); p.len = Math.round(this.rand(0.03, 0.06) * sr); p.dn = ease(p.v, FLOOR, p.len); p.lp.clear(); p.lp.tune('lowpass', this.rand(300, 700), 1, 0, sr); } }

  bang(rn) {
    const V = this.V, sr = this.sr, i = this.count++, alt = V.alternate && i & 1, light = (1 - this.thr) * lim((this.rpm / V.idle - 1.25) * 1.5, 0, 1);
    let amp = alt ? V.alternate.ampB : V.amps ? V.amps[i % V.amps.length] : 1; if (V.miss) { this.skip = !this.skip && this.rand(0, 1) < V.miss * (1 - this.thr) ? 1 : 0; if (this.skip) amp *= 0.3; }
    const vel = (0.6 + 0.4 * rn) * amp * this.rand(0.9, 1.1) * (1 + this.lev.rough * 0.15) * (1 - (1 - V.overrun) * light) * this.fade, b = this.bangs.reduce((o, q) => (q.n < 0 ? q : o.n >= 0 && q.n > o.n ? q : o)), len = V.pulse * sr;
    b.n = 0; b.ph = 0; b.f = ((V.bodyBase + V.bodyRange * rn) * (alt ? V.alternate.freqB : 1) * this.rand(0.98, 1.02)) / sr; b.kf = ease(1, 0.72, len * 0.9); b.e = FLOOR; b.up = ease(FLOOR, vel, 0.0015 * sr); b.dn = ease(vel, FLOOR, len - 0.0015 * sr); b.len = Math.round(len);
    const side = alt ? 0.85 : 1; b.c = vel * V.crack * side; b.kc = ease(b.c || 1, FLOOR, 0.012 * sr); b.m = vel * 0.5 * side; b.km = ease(b.m, FLOOR, 0.018 * sr); b.rate = this.rand(0.85, 1.25) / (0.04 * sr); b.bp.clear(); b.bp.tune('bandpass', this.rand(600, 1400), 0.8, 0, sr);
    if (this.lev.knock > 0.001) this.kn += (0.62 + 0.38 * this.thr) * this.rand(0.75, 1.15) * this.fade;
  }
  tick() { const V = this.V, sr = this.sr, t = this.ticks.find((q) => q.n < 0); if (!t) return; const v = 0.05 * this.rand(0.6, 1.1); t.n = 0; t.ph = 0; t.f = this.rand(V.valveFreq[0], V.valveFreq[1]) / sr; t.e = FLOOR; t.up = ease(FLOOR, v, 0.0004 * sr); t.dn = ease(v, FLOOR, 0.0056 * sr); }

  /** exh: tailpipe, bay: engine bay (fan, valves, diesel clatter). rpm, thr and load are reached at the end of the block. */
  render(exh, bay, n, rpm, thr, load) {
    const V = this.V, sr = this.sr, L = this.lev, T = V.layers, twoPi = 2 * Math.PI, r0 = this.rpm, t0 = this.thr, rn = lim(rpm / V.redline, 0, 1), glide = 1 - Math.exp(-n / sr / 0.05), up = 0.0015 * sr, tu = 0.0004 * sr, pu = 0.002 * sr, soft = 0.0004 * sr; /* a crack that starts at full strength is a click */
    for (const k in T) L[k] += (T[k] - L[k]) * glide; L.gain += (V.gain - L.gain) * glide; this.load += (load - this.load) * glide; if (this.fade < 1) this.fade = Math.min(1, this.fade + (n / sr) * 2);
    this.lp.tune('lowpass', V.lowpass[0] + V.lowpass[1] * rn + V.lowpass[2] * thr, 0.5, 0, sr); this.fanB.tune('bandpass', 350 + 1800 * rn ** 1.3, 0.5, 0, sr);
    const k1 = (V.drive[0] + V.drive[1] * this.load) * 3 + 0.25, k0 = this.k ?? k1; this.k = k1; // the curve changes without a step
    const fan = V.fan ? L.fan * (0.03 + 0.16 * rn ** 1.6) : 0, fan0 = this.fanG ?? fan, P = this.pink, vg = L.valves * L.valves, out = 0.55 * L.gain, kd = Math.exp(-1 / (V.knockTime * sr)), ka = 1 - Math.exp(-1 / (0.00035 * sr)); this.fanG = fan;
    for (let i = 0; i < n; i++) {
      const u = (i + 1) / n, R = (this.rpm = r0 + (rpm - r0) * u) + this.wob; this.thr = t0 + (thr - t0) * u; this.wob += (this.rnd() * 900 * L.rough - this.wob) * 0.0005;
      this.phase += (R * V.firesPerRev) / 60 / sr; if (this.phase >= this.next) { this.phase -= this.next; this.next = 1 + this.rnd() * 0.5 * L.rough * V.jitter; this.bang(rn); }
      if (V.camDivider > 0) { this.valve += R / V.camDivider / sr; if (this.valve >= 1) { this.valve -= 1; this.tick(); } }
      let x = 0, m = 0;
      for (const b of this.bangs) {
        if (b.n < 0) continue; const nz = this.rnd() * Math.max(0, 1 - b.n * b.rate) * (b.n < soft ? b.n / soft : 1);
        x += Math.sin(twoPi * b.ph) * b.e; b.ph += b.f; if (b.ph > 1) b.ph -= 1; b.f *= b.kf; b.e *= b.n < up ? b.up : b.dn;
        if (b.n < 0.02 * sr) { x += b.bp.run(nz * b.c); m += nz * b.m; b.c *= b.kc; b.m *= b.km; } if (++b.n >= b.len) b.n = -1;
      }
      for (const p of this.popv) if (p.on) { if (p.n >= 0) { const s = p.ph < p.f ? 0 : 2 * p.ph - 1; x += p.lp.run(s) * p.e; p.ph += p.f; if (p.ph > 1) p.ph -= 1; p.e *= p.n < pu ? p.up : p.dn; } if (++p.n > p.len + pu) p.on = 0; }
      x *= L.exhaust; for (const f of this.res) x = f.run(x); x = this.lp.run(x); const k = k0 + (k1 - k0) * u; x = Math.tanh(k * x) / Math.tanh(k); // the original cut everything over 1 flat, here the curve simply goes on
      let ring = 0; for (const q of this.ring) { const y = q.a * q.y1 + q.b * q.y2 + m * q.g; q.y2 = q.y1; q.y1 = y; ring += y; }
      const w = this.rnd(); P[0] = 0.99886 * P[0] + w * 0.0555179; P[1] = 0.99332 * P[1] + w * 0.0750759; P[2] = 0.969 * P[2] + w * 0.153852; P[3] = 0.8665 * P[3] + w * 0.3104856; P[4] = 0.55 * P[4] + w * 0.5329522; P[5] = -0.7616 * P[5] - w * 0.016898; const pink = (P[0] + P[1] + P[2] + P[3] + P[4] + P[5] + P[6] + w * 0.5362) * 0.11; P[6] = w * 0.115926;
      let b = this.fanB.run(pink) * (fan0 + (fan - fan0) * u), v = 0; for (const t of this.ticks) if (t.n >= 0) { v += (t.ph < 0.5 ? t.e : -t.e); t.ph += t.f; if (t.ph > 1) t.ph -= 1; t.e *= t.n < tu ? t.up : t.dn; if (++t.n > 0.006 * sr) t.n = -1; } b += v * vg;
      if (this.kn > 1e-5) { this.kn *= kd; this.ks += (this.kn - this.ks) * ka; const e = this.ks * (w * 0.75 + 0.25); b += (this.knB[0].run(e) + this.knB[1].run(e) * 0.8 + this.knB[2].run(e) * 0.5) * L.knock; }
      exh[i] = (x + ring * L.metal) * out; bay[i] = b * out;
    }
  }
}
/* the comment keeps the single-file check calm: this text is also embedded as a string */ export { EngineSynth, ENGINE_DEFAULTS };
