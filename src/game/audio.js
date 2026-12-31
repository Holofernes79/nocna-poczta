import { clamp } from '../util/math.js';
import { EngineCore } from './engineCore.js';
import coreText from './engineCore.js?raw';

// All sound is synthesised. The car itself (engine, exhaust, gearbox, tyres) is a physical model, engineCore.js,
// running in an AudioWorklet; where worklets are blocked the same code runs in a ScriptProcessor.
const NODE = `${coreText.replace(/export \{[^}]*\};/, "")}
registerProcessor('np-car', class extends AudioWorkletProcessor { constructor() { super(); this.c = new EngineCore(sampleRate); this.port.onmessage = (e) => { const m = e.data; if (m.voice) this.c.voice(m.voice); if (m.start) this.c.start(); if (m.p) Object.assign(this.c.p, m.p); }; } process(i, o) { const a = o[0]; if (a.length > 2) this.c.render(a[0], a[1], a[2], a[0].length); return true; } });`;
const RATTLE = { fiat125p: 0.3, kombi: 0.4, maluch: 0.5, polonez: 0.25, syrena: 0.45, bosto: 0.7, warszawa: 0.35, nysa: 0.8, zuk: 0.95, tarpan: 0.9, honker: 0.65 };
const noiseBuf = (ac, s, f) => { const b = ac.createBuffer(1, ac.sampleRate * s, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = f ? l * f + w * (1 - f) : w; d[i] = f ? l * 3 : w; } const n = 2000; for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n); return b; };

// storage is blocked in some embedded previews
const keep = { getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not saved */ } } };
export class Audio {
  constructor() { this.on = keep.getItem('np2:sound') !== '0'; this.music = keep.getItem('np2:music') !== '0'; this.ac = null; this.lv = [1, 1, 1]; }
  /** 0..1 each: everything, music, car and surroundings */
  volumes(a, m, s) { this.lv = [a, m, s]; if (!this.ac) return; const t = this.ac.currentTime; this.master.gain.setTargetAtTime(this.on ? 0.8 * a : 0, t, 0.05); this.mg.gain.setTargetAtTime(this.music ? 0.3 * m : 0, t, 0.05); if (!this.quiet) this.sfx.gain.setTargetAtTime(s, t, 0.05); }
  start(snd) {
    if (!this.ac) { try { this.ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } const ac = this.ac; this.master = ac.createGain(); this.master.gain.value = 0; const c = (this.comp = ac.createDynamicsCompressor()); c.threshold.value = -14; c.ratio.value = 5; c.attack.value = 0.008; c.release.value = 0.3; /* slow release: a fast one follows the bass wave and sounds like overdrive */ this.master.connect(c); c.connect(ac.destination); this.white = noiseBuf(ac, 2); this.brown = noiseBuf(ac, 3, 0.96); this._beds(); this._car(); this._music(); this.master.gain.setTargetAtTime(this.on ? 0.8 * this.lv[0] : 0, ac.currentTime, 0.3); }
    this.ac.resume?.(); if (snd) this.engine(snd);
  }
  toggle() { this.on = !this.on; keep.setItem('np2:sound', this.on ? '1' : '0'); if (this.ac) this.master.gain.setTargetAtTime(this.on ? 0.8 * this.lv[0] : 0, this.ac.currentTime, 0.05); return this.on; }
  toggleMusic() { this.music = !this.music; keep.setItem('np2:music', this.music ? '1' : '0'); if (this.ac) this.mg.gain.setTargetAtTime(this.music ? 0.3 * this.lv[1] : 0, this.ac.currentTime, 0.4); return this.music; }
  pause(p) { this.quiet = p; if (this.ac) this.sfx.gain.setTargetAtTime(p ? 0 : this.lv[2], this.ac.currentTime, 0.08); }

  engine(id) {
    this.eid = id; this.arpm = 850; this._send({ voice: id, start: 1 }); this.last = { voice: id, start: 1 };
  }
  _send(m) { if (this.port) this.port.postMessage(m); else if (this.core) { if (m.voice) this.core.voice(m.voice); if (m.start) this.core.start(); if (m.p) Object.assign(this.core.p, m.p); } }
  /** Three voices of the car (tailpipe, engine bay, tyres), each with its own filter, plus the echo of the surroundings. */
  async _car() {
    const ac = this.ac, chan = (type, f, q) => { const g = ac.createGain(), l = ac.createBiquadFilter(); g.gain.value = 0; l.type = type; l.frequency.value = f; l.Q.value = q; g.connect(l); l.connect(this.sfx); return { g, l }; }; this.vx = chan('lowpass', 9000, 0.5); this.vb = chan('lowpass', 7000, 0.5); this.vr = chan('lowpass', 9000, 0.5);
    const boom = (this.boom = ac.createBiquadFilter()); boom.type = 'peaking'; boom.frequency.value = 105; boom.Q.value = 1.1; boom.gain.value = 0; this.vx.l.disconnect(); this.vx.l.connect(boom); boom.connect(this.sfx);
    const ir = ac.createBuffer(2, ac.sampleRate * 0.9, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; l += ((Math.random() * 2 - 1) - l) * (0.55 - t * 0.4); d[i] = t < 0.012 ? 0 : l * Math.exp(-t * 7) * 0.5; } for (const [t, a] of [[0.021, 0.7], [0.034, 0.55], [0.057, 0.4], [0.088, 0.28]]) d[((t + c * 0.004) * ac.sampleRate) | 0] += a; } const cv = ac.createConvolver(); cv.buffer = ir; const eg = (this.echo = ac.createGain()); eg.gain.value = 0.05; this.vx.g.connect(eg); this.vb.g.connect(eg); this.vr.g.connect(eg); eg.connect(cv); cv.connect(this.sfx);
    const split = ac.createChannelSplitter(3); [this.vx, this.vb, this.vr].forEach((v, i) => split.connect(v.g, i));
    try { let ok = 0; for (const mk of [() => URL.createObjectURL(new Blob([NODE], { type: 'text/javascript' })), () => `data:text/javascript;charset=utf-8,${encodeURIComponent(NODE)}`]) { try { await ac.audioWorklet.addModule(mk()); ok = 1; break; } catch { /* blocked here, try the next way */ } } if (!ok) throw 0; const n = (this.node = new AudioWorkletNode(ac, 'np-car', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [3] })); n.connect(split); this.port = n.port; this.how = 'worklet'; this.mk = () => new AudioWorkletNode(ac, 'np-car', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [3] }); } catch { const n = (this.node = ac.createScriptProcessor(1024, 0, 3)); this.core = new EngineCore(ac.sampleRate); n.onaudioprocess = (e) => { const b = e.outputBuffer; this.core.render(b.getChannelData(0), b.getChannelData(1), b.getChannelData(2), b.length); }; n.connect(split); this.how = 'script'; }
    if (this.last) this._send(this.last);
  }
  _beds() {
    const ac = this.ac; this.sfx = ac.createGain(); this.sfx.connect(this.master); const bed = (buf, type, fr, q) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = fr; f.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.sfx); s.start(0, Math.random()); return { s, f, g }; };
    this.wind = bed(this.white, 'bandpass', 500, 0.5); this.rain = bed(this.white, 'highpass', 1800, 0.3); this.amb = bed(this.brown, 'bandpass', 260, 0.4);
  }
  _music() { this.mg = this.ac.createGain(); this.mg.gain.value = this.music ? 0.3 * this.lv[1] : 0; const d = this.ac.createDelay(1), fb = this.ac.createGain(), lp = this.ac.createBiquadFilter(); d.delayTime.value = 0.42; fb.gain.value = 0.36; lp.frequency.value = 1700; this.mb = this.ac.createGain(); this.mb.connect(this.mg); this.mb.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.mg); this.mg.connect(this.master); this.mt = 0; this.step = 0; }
  tickMusic() { // slow felt-piano waltz over soft pads, generated bar by bar
    if (!this.ac || !this.music) return; const ac = this.ac, now = ac.currentTime; if (this.mt < now) this.mt = now + 0.1; while (this.mt < now + 0.5) { const beat = 0.62, bar = Math.floor(this.step / 3), CH = [[50, 57, 62, 65], [46, 53, 58, 62], [53, 57, 60, 65], [48, 55, 60, 64], [55, 58, 62, 67], [50, 57, 62, 65], [45, 52, 57, 61], [50, 57, 62, 69]][bar % 8], b = this.step % 3, sc = [74, 77, 76, 72, 69, 81, 79, 77, 74, 70]; if (b === 0) { this._n(CH[0], this.mt, 2.6, 0.16); for (const m of CH.slice(1)) this._pad(m, this.mt, beat * 3.2); } else this._n(CH[b], this.mt, 1.6, 0.07); const h = (bar * 7 + b * 5 + ((bar / 8) | 0) * 3) % 10; if ((bar + b) % 3 !== 1) this._n(sc[h], this.mt + (h % 2 ? 0 : beat / 2) * (b === 2), 1.9, 0.085); this.step++; this.mt += beat; } }
  _n(m, t, l, v) { const ac = this.ac, f = 440 * 2 ** ((m - 69) / 12), g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + l); g.connect(this.mb); for (const [k, a] of [[1, 1], [2, 0.28], [3.01, 0.09]]) { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.value = f * k; q.gain.value = a; o.connect(q); q.connect(g); o.start(t); o.stop(t + l + 0.05); } }
  _pad(m, t, l) { const ac = this.ac, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((m - 69) / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022, t + 0.8); g.gain.linearRampToValueAtTime(0, t + l); o.connect(g); g.connect(this.mb); o.start(t); o.stop(t + l + 0.1); }

  frame(ph, dt, st) {
    if (!this.ac || !this.eid) return; this.tickMusic(); const t = this.ac.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k), v = Math.abs(ph.speed), in1 = st.cabin ? 0.6 : 1, two = this.eid === 'dwusuw';
    const w = ph.wheels, sf = w[2].surf, surf = sf === 'snow' ? 2 : sf.startsWith('bruk') || sf === 'deski' ? 1 : sf === 'sand' || sf === 'grass' || sf === 'piasek' ? 3 : 0, wet = sf === 'brukMokry' || (st.wet && surf !== 2), slip = Math.max(...w.map((q) => (q.ground ? q.slip : 0))), thr = ph.shift > 0 ? 0 : ph.thr;
    // the two-stroke has a free wheel: off the pedal the engine drops to idle while the car rolls on
    const free = two && thr < 0.05 && ph.gear > 0, to = free ? ph.idle : ph.rpm; this.arpm += (to - this.arpm) * Math.min(1, dt * (free ? 3.2 : 14)); const imp = ph.impact > 1.2 ? clamp(ph.impact / 8, 0.1, 1) : 0;
    this._send({ p: { rpm: this.arpm, thr, v, gear: free ? 4 : ph.gear, surf, slip, wet, air: !ph.grounded, rattle: RATTLE[st.car] ?? 0.4, ...(imp ? { imp } : {}) } }); if (this.pg !== undefined && this.pg !== ph.gear && v > 0.5) this._blip(150, 0, 0.07, st.cabin ? 0.12 : 0.05, 'triangle', 70); this.pg = ph.gear;
    const f = clamp(st.front || 0, 0, 1), cab = st.cabin, hood = st.bonnet; set(this.vx.g.gain, cab ? 0.4 : hood ? 0.42 : 0.92 - f * 0.45); set(this.vx.l.frequency, cab ? 420 : hood ? 1400 : 9000 - f * 6500); set(this.boom.gain, cab ? 5 : 0); set(this.vb.g.gain, cab ? 0.62 : hood ? 0.75 : 0.36 + f * 0.5); set(this.vb.l.frequency, cab ? 1500 : hood ? 9000 : 4200 + f * 4000); set(this.vr.g.gain, cab ? 0.3 : 0.34); set(this.vr.l.frequency, cab ? 900 : 9000); set(this.echo.gain, cab ? 0.02 : st.echo ?? 0.07, 0.3);
    set(this.wind.g.gain, clamp((v - 9) / 40, 0, 1) ** 1.5 * 0.17 * in1 + (st.storm ? 0.03 : 0.008)); set(this.wind.f.frequency, 340 + v * 22); set(this.rain.g.gain, st.rain ? 0.045 * (cab ? 1.6 : 1) : 0); set(this.amb.g.gain, st.water ? 0.12 : 0.03, 0.8);
    if (imp) this.thud(clamp(ph.impact / 9, 0.1, 1)); if (st.birds && Math.random() < dt * 0.12) this.gull();
  }
  _blip(f, t, l, v, type = 'sine', f2) { if (!this.ac) return; const ac = this.ac, o = ac.createOscillator(), g = ac.createGain(), T = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, T); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + l); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v, T + 0.008); g.gain.exponentialRampToValueAtTime(0.001, T + l); o.connect(g); g.connect(this.sfx); o.start(T); o.stop(T + l + 0.02); }
  deliver() { [659, 784, 988, 1319].forEach((f, i) => { this._blip(f, i * 0.09, 0.7, 0.13); this._blip(f * 2, i * 0.09, 0.35, 0.04); }); this._blip(180, 0, 0.12, 0.3, 'triangle', 90); }
  lost() { this._blip(300, 0, 0.35, 0.2, 'triangle', 140); this._blip(220, 0.18, 0.45, 0.2, 'triangle', 90); } check() { this._blip(880, 0, 0.16, 0.14); this._blip(1318, 0.09, 0.3, 0.12); } count(l) { this._blip(l ? 1046 : 523, 0, l ? 0.6 : 0.2, 0.16); } win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this._blip(f, i * 0.12, 1.1, 0.13)); } ui() { this._blip(620, 0, 0.06, 0.05); }
  horn() { const f = { r2: [430, 0], dwusuw: [392, 0], dolny: [311, 392], diesel: [277, 349], r4: [370, 466] }[this.eid] || [370, 466]; for (const q of f) if (q) { this._blip(q, 0, 0.5, 0.07, 'sawtooth'); this._blip(q * 1.01, 0, 0.5, 0.05, 'square'); } }
  /** The nearest other car: its own engine, fainter with distance and on its own side. */
  other(ph, dist, side, cab) {
    if (!this.ac || !this.mk) return; const ac = this.ac, t = ac.currentTime; if (!this.on2) { if (!ph) return; const n = this.mk(), s = ac.createChannelSplitter(3), g = (this.g2 = ac.createGain()), l = (this.l2 = ac.createBiquadFilter()), p = (this.p2 = ac.createStereoPanner()); g.gain.value = 0; n.connect(s); for (const i of [0, 1, 2]) s.connect(g, i); g.connect(l); l.connect(p); p.connect(this.sfx); this.on2 = n; }
    if (!ph) { this.g2.gain.setTargetAtTime(0, t, 0.15); return; } if (this.snd2 !== ph.spec.snd) { this.snd2 = ph.spec.snd; this.on2.port.postMessage({ voice: ph.spec.snd, start: 1 }); }
    this.on2.port.postMessage({ p: { rpm: ph.rpm, thr: ph.shift > 0 ? 0 : ph.thr || 0, v: Math.abs(ph.speed), gear: ph.gear, surf: 0, slip: 0, wet: false, air: false, rattle: 0.3 } }); this.g2.gain.setTargetAtTime((0.42 * (cab ? 0.45 : 1)) / (1 + (dist / 9) ** 2), t, 0.1); this.l2.frequency.setTargetAtTime(Math.max(700, 6500 - dist * 90) * (cab ? 0.4 : 1), t, 0.1); this.p2.pan.setTargetAtTime(clamp(side, -0.8, 0.8), t, 0.1);
  }
  thud(v) { if (!this.ac || this.ac.currentTime - (this.tt || 0) < 0.15) return; this.tt = this.ac.currentTime; this._blip(110, 0, 0.25, 0.5 * v, 'sine', 42); const s = this.ac.createBufferSource(), g = this.ac.createGain(), f = this.ac.createBiquadFilter(); s.buffer = this.white; f.frequency.value = 900 + v * 2400; g.gain.setValueAtTime(0.35 * v, this.tt); g.gain.exponentialRampToValueAtTime(0.001, this.tt + 0.22); s.connect(f); f.connect(g); g.connect(this.sfx); s.start(0, Math.random()); s.stop(this.tt + 0.25); }
  gull() { const f = 1500 + Math.random() * 500; for (let i = 0; i < 3; i++) this._blip(f, i * 0.24, 0.2, 0.02, 'triangle', f * 0.68); }
}
