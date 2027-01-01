import { clamp } from '../util/math.js';
import { revRange } from '../vehicles/specs.js';
import { EngineVoice, loadEngines, engineOf, realRevs } from '../engine-sim/engine.js';
import { addWorklet } from '../engine-sim/worklet.js';
import { TyreCore } from './tyreCore.js';
import { Signals } from './signals.js';
import tyreText from './tyreCore.js?raw';

// All sound is synthesised, in one AudioContext and on three independent buses:
// Every layer has a switch of its own in front of its bus (LAYERS, this.gate), for the sound check in the developer's panel.
//   engineBus (src/engine-sim, nothing else) + sfxBus (tyres, surroundings, blows, signals, UI) + musicBus -> masterGain -> limiter -> speakers
const TYRES = `registerProcessor('np-tyre', class extends AudioWorkletProcessor { constructor(o) { super(); this.c = new TyreCore(sampleRate, o.processorOptions.seed); this.on = true; this.port.onmessage = (e) => { const m = e.data; if (m.on !== undefined) this.on = m.on; if (m.p) Object.assign(this.c.p, m.p); }; } process(i, o) { const a = o[0]; if (this.on && a.length) this.c.render(a[0], a[0].length); return true; } });`;
const MASTER = 0.579; // in front of the limiter, which lifts quiet sounds by 3.4 dB by itself: effects and music come out exactly as loud as in 3.5
const RATTLE = { fiat125p: 0.3, kombi: 0.4, maluch: 0.5, polonez: 0.25, syrena: 0.45, bosto: 0.7, warszawa: 0.35, nysa: 0.8, zuk: 0.95, tarpan: 0.9, honker: 0.65 };
/** layer -> does it belong to the engine bus */
export const LAYERS = { exhaust: 1, bay: 1, echoE: 1, rivalsE: 1, rivals: 0, tyres: 0, echo: 0, wind: 0, nature: 0, crowd: 0, events: 0 };
const FAR = 220, QUIET = { surf: 0, slip: 0, bite: 0, wet: false, air: false };
/** What the tyres are doing, in the words of engineCore.js */
const tyres = (w, rain) => { const sf = w[2].surf, surf = sf === 'snow' ? 2 : sf.startsWith('bruk') || sf === 'deski' ? 1 : sf === 'sand' || sf === 'grass' || sf === 'piasek' ? 3 : 0; let slip = 0, bite = 0, air = true; for (const q of w) if (q.ground) { air = false; slip = Math.max(slip, q.slip); bite = Math.max(bite, q.bite || 0); } return { surf, slip, bite, air, wet: sf === 'brukMokry' || (!!rain && surf !== 2) }; };
const noiseBuf = (ac, s, f) => { const b = ac.createBuffer(1, ac.sampleRate * s, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = f ? l * f + w * (1 - f) : w; d[i] = f ? l * 3 : w; } const n = 2000; for (let i = 0; i < n; i++) d[i] = d[i] * (i / n) + d[d.length - n + i] * (1 - i / n); return b; };

// storage is blocked in some embedded previews
const keep = { getItem: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, setItem: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not saved */ } } };
export class Audio {
  constructor() { this.on = keep.getItem('np2:sound') !== '0'; this.music = keep.getItem('np2:music') !== '0'; this.ac = null; this.lv = [1, 1, 1, 1]; this.roll = 1; this.sig = new Signals(this); this.off = new Set(); /* layers switched off */ this.bench = false; /* the filters of the tuning panel, whatever the camera */ }
  /** One layer on or off; 'music' and 'rumble' (motors of the pad) count as layers too. */
  layer(k, on) { this.off[on ? 'delete' : 'add'](k); if (!this.ac) return; const t = this.ac.currentTime; this.gate[k]?.gain.setTargetAtTime(on ? 1 : 0, t, 0.02); if (k === 'music') this.musicBus.gain.setTargetAtTime(this._mus(), t, 0.05); }
  _mus() { return this.music && !this.off.has('music') ? 0.3 * this.lv[1] : 0; }
  /** 0..1 each: everything, music, surroundings and effects, engines, rolling and wind */
  volumes(a, m, s, e = s, roll = 1) { this.lv = [a, m, s, e]; this.roll = roll; if (!this.ac) return; const t = this.ac.currentTime; this.masterGain.gain.setTargetAtTime(this.on ? MASTER * a : 0, t, 0.05); this.musicBus.gain.setTargetAtTime(this._mus(), t, 0.05); this._buses(0.05); }
  /** Effects fall silent in the pause; the engine too, unless the tuning panel is trying it out. */
  _buses(k) { const t = this.ac.currentTime; this.sfxBus.gain.setTargetAtTime(this.quiet ? 0 : this.lv[2], t, k); this.engineBus.gain.setTargetAtTime(this.quiet && !this.probe ? 0 : this.lv[3], t, k); }
  start(spec) {
    if (!this.ac) {
      try { this.ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 0.04 }) /* the default is a few ms: with the picture using the whole machine that runs dry and crackles */; } catch { return; } const ac = this.ac, bus = (v) => { const g = ac.createGain(); g.gain.value = v; return g; };
      this.masterGain = bus(0); const l = (this.limiter = ac.createDynamicsCompressor()); l.threshold.value = -6; l.knee.value = 0; l.ratio.value = 20; l.attack.value = 0.001; l.release.value = 0.16; this.masterGain.connect(l); l.connect(ac.destination);
      this.engineBus = bus(1); this.sfxBus = bus(1); for (const b of [this.engineBus, this.sfxBus]) b.connect(this.masterGain); this.gate = {}; for (const k in LAYERS) { const g = (this.gate[k] = bus(this.off.has(k) ? 0 : 1)); if (!/^(exhaust|bay|tyres)$/.test(k)) g.connect(LAYERS[k] ? this.engineBus : this.sfxBus); } this.fx = this.gate.events; this.white = noiseBuf(ac, 2); this.brown = noiseBuf(ac, 3, 0.96); this._beds(); this._car(); this._music(); this._buses(0.01); this.masterGain.gain.setTargetAtTime(this.on ? MASTER * this.lv[0] : 0, ac.currentTime, 0.3);
    }
    this.ac.resume?.(); if (spec) this.engine(spec);
  }
  toggle() { this.on = !this.on; keep.setItem('np2:sound', this.on ? '1' : '0'); if (this.ac) this.masterGain.gain.setTargetAtTime(this.on ? MASTER * this.lv[0] : 0, this.ac.currentTime, 0.05); return this.on; }
  toggleMusic() { this.music = !this.music; keep.setItem('np2:music', this.music ? '1' : '0'); if (this.ac) this.musicBus.gain.setTargetAtTime(this._mus(), this.ac.currentTime, 0.4); return this.music; }
  pause(p) { this.quiet = p; if (this.ac) this._buses(0.08); }

  /** spec: the car, see specs.js */
  engine(spec) { this.spec = spec; this.eid = spec.snd; this.arpm = revRange(spec.snd).idle; this.own?.set(engineOf(spec.id), true); }
  /** The same preset after a change in the tuning panel, for every car that has it. */
  retune(id) { for (const v of [this.own, ...(this.slots || []).map((o) => o.eng)]) if (v?.id === id) v.set(id); }
  /** A tyre voice; channel 0 only. */
  _tyre(seed = 12345) {
    const ac = this.ac; if (this.tyreHow === 'worklet') { const n = new AudioWorkletNode(ac, 'np-tyre', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { seed } }); return { node: n, send: (m) => n.port.postMessage(m) }; }
    const n = ac.createScriptProcessor(4096, 0, 1), c = new TyreCore(ac.sampleRate, seed); let on = true; n.onaudioprocess = (e) => { const b = e.outputBuffer; if (on) c.render(b.getChannelData(0), b.length); }; return { node: n, send: (m) => { if (m.on !== undefined) on = m.on; if (m.p) Object.assign(c.p, m.p); } };
  }
  /** The player's car: tailpipe and engine bay on the engine bus, tyres on the effects bus, each with its own filter, plus the echo of the surroundings on either bus. */
  async _car() {
    const ac = this.ac, chan = (bus, f) => { const g = ac.createGain(), l = ac.createBiquadFilter(); g.gain.value = 0; l.type = 'lowpass'; l.frequency.value = f; l.Q.value = 0.5; g.connect(l); if (bus) l.connect(bus); return { g, l }; }; this.vx = chan(null, 9000); this.vb = chan(this.engineBus, 9000); this.vr = chan(this.sfxBus, 9000);
    const boom = (this.boom = ac.createBiquadFilter()); boom.type = 'peaking'; boom.frequency.value = 105; boom.Q.value = 1.1; boom.gain.value = 0; this.vx.l.connect(boom); boom.connect(this.engineBus);
    const ir = ac.createBuffer(2, ac.sampleRate * 0.9, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / ac.sampleRate; l += ((Math.random() * 2 - 1) - l) * (0.55 - t * 0.4); d[i] = t < 0.012 ? 0 : l * Math.exp(-t * 7) * 0.5; } for (const [t, a] of [[0.021, 0.7], [0.034, 0.55], [0.057, 0.4], [0.088, 0.28]]) d[((t + c * 0.004) * ac.sampleRate) | 0] += a; }
    const echo = (bus) => { const g = ac.createGain(), cv = ac.createConvolver(); g.gain.value = 0.05; cv.buffer = ir; g.connect(cv); cv.connect(bus); return g; }; this.echo = echo(this.gate.echo); this.echoE = echo(this.gate.echoE); this.vx.g.connect(this.echoE); this.vb.g.connect(this.echoE); this.vr.g.connect(this.echo);
    const [how, ok] = await Promise.all([loadEngines(ac), addWorklet(ac, tyreText, TYRES)]); this.how = how; this.tyreHow = ok ? 'worklet' : 'script';
    const e = new EngineVoice(ac), y = (this.tyre = this._tyre()); const G = this.gate; e.out.connect(G.exhaust, 0); e.out.connect(G.bay, 1); y.node.connect(G.tyres); G.exhaust.connect(this.vx.g); G.bay.connect(this.vb.g); G.tyres.connect(this.vr.g); this.own = e; if (this.probe) e.set(this.probe.id, true); else if (this.spec) this.engine(this.spec);
  }
  /** The tuning panel takes the engine over: { id, rpm, thr }, or null to give it back. Works in the menu and in the pause as well. */
  setProbe(p) { const was = this.probe; this.probe = p; if (!this.ac) { if (p) this.start(); return; } this.ac.resume?.(); if (p && p.id !== was?.id) this.own?.set(p.id, true); if (!p && was && this.spec) this.engine(this.spec); this._buses(0.05); }
  /** Called every frame while the panel plays; `alone`: nobody else is driving the mixer. */
  probeFrame(alone) { const p = this.probe; if (!p || !this.own) return; this.own.drive(p.rpm, p.thr); this.own.pedal(p.thr, p.rpm); if (alone) this._place(0, false, false); }
  /** where the engine is heard from; f: 0 from behind, 1 from the front */
  _place(f, cab, hood) { const t = this.ac.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.06); set(this.vx.g.gain, cab ? 0.4 : hood ? 0.42 : 0.92 - f * 0.45); set(this.vx.l.frequency, cab ? 420 : hood ? 1400 : 9000 - f * 6500); set(this.boom.gain, cab ? 5 : 0); set(this.vb.g.gain, cab ? 0.62 : hood ? 0.75 : 0.92); set(this.vb.l.frequency, cab ? 1500 : 9000); }
  _beds() {
    const ac = this.ac, bed = (buf, type, fr, q, to) => { const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = fr; f.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(to); s.start(0, Math.random()); return { s, f, g }; };
    this.wind = bed(this.white, 'bandpass', 500, 0.5, this.gate.wind); this.rain = bed(this.white, 'highpass', 1800, 0.3, this.gate.nature); this.amb = bed(this.brown, 'bandpass', 260, 0.4, this.gate.nature);
  }
  _music() { this.musicBus = this.ac.createGain(); this.musicBus.gain.value = this._mus(); const d = this.ac.createDelay(1), fb = this.ac.createGain(), lp = this.ac.createBiquadFilter(); d.delayTime.value = 0.42; fb.gain.value = 0.36; lp.frequency.value = 1700; this.mb = this.ac.createGain(); this.mb.connect(this.musicBus); this.mb.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.musicBus); this.musicBus.connect(this.masterGain); this.mt = 0; this.step = 0; }
  tickMusic() { // slow felt-piano waltz over soft pads, generated bar by bar
    if (!this.ac || !this.music) return; const ac = this.ac, now = ac.currentTime; if (this.mt < now) this.mt = now + 0.1; while (this.mt < now + 0.5) { const beat = 0.62, bar = Math.floor(this.step / 3), CH = [[50, 57, 62, 65], [46, 53, 58, 62], [53, 57, 60, 65], [48, 55, 60, 64], [55, 58, 62, 67], [50, 57, 62, 65], [45, 52, 57, 61], [50, 57, 62, 69]][bar % 8], b = this.step % 3, sc = [74, 77, 76, 72, 69, 81, 79, 77, 74, 70]; if (b === 0) { this._n(CH[0], this.mt, 2.6, 0.16); for (const m of CH.slice(1)) this._pad(m, this.mt, beat * 3.2); } else this._n(CH[b], this.mt, 1.6, 0.07); const h = (bar * 7 + b * 5 + ((bar / 8) | 0) * 3) % 10; if ((bar + b) % 3 !== 1) this._n(sc[h], this.mt + (h % 2 ? 0 : beat / 2) * (b === 2), 1.9, 0.085); this.step++; this.mt += beat; } }
  _n(m, t, l, v) { const ac = this.ac, f = 440 * 2 ** ((m - 69) / 12), g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + l); g.connect(this.mb); for (const [k, a] of [[1, 1], [2, 0.28], [3.01, 0.09]]) { const o = ac.createOscillator(), q = ac.createGain(); o.frequency.value = f * k; q.gain.value = a; o.connect(q); q.connect(g); o.start(t); o.stop(t + l + 0.05); } }
  _pad(m, t, l) { const ac = this.ac, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = 440 * 2 ** ((m - 69) / 12); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.022, t + 0.8); g.gain.linearRampToValueAtTime(0, t + l); o.connect(g); g.connect(this.mb); o.start(t); o.stop(t + l + 0.1); }

  frame(ph, dt, st) {
    if (!this.ac || !this.eid) return; this.tickMusic(); const t = this.ac.currentTime, set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k), v = Math.abs(ph.speed), in1 = st.cabin ? 0.6 : 1, two = this.eid === 'dwusuw';
    const W = tyres(ph.wheels, st.wet), thr = ph.shift > 0 ? 0 : ph.thr, cry = W.surf < 2 ? Math.max(W.bite, clamp((W.slip - 0.32) * 1.5, 0, 1)) : W.bite * 0.5;
    // the two-stroke has a free wheel: off the pedal the engine drops to idle while the car rolls on
    const free = two && thr < 0.05 && ph.gear > 0, to = free ? ph.idle : ph.rpm; this.arpm += (to - this.arpm) * Math.min(1, dt * (free ? 3.2 : 14)); const imp = ph.impact > 1.2 ? clamp(ph.impact / 8, 0.1, 1) : 0;
    if (this.probe) this.probeFrame(false); else if (this.own?.V) { const V = this.own.V, rpm = realRevs(V, this.arpm, ph.idle, ph.redline); this.own.drive(rpm, thr, W.air || ph.clutch ? 0.35 : 1); this.own.pedal(ph.thr, rpm); }
    this.tyre?.send({ p: { v, roll: this.roll, ...W, rattle: RATTLE[st.car] ?? 0.4, ...(imp ? { imp } : {}) } }); if (this.pg !== undefined && this.pg !== ph.gear && v > 0.5) this._blip(150, 0, 0.07, st.cabin ? 0.12 : 0.05, 'triangle', 70); this.pg = ph.gear;
    const f = clamp(st.front || 0, 0, 1), cab = st.cabin, hood = st.bonnet, B = this.bench; if (B) this._place(0, false, false); else this._place(f, cab, hood); set(this.vr.g.gain, (cab ? 0.3 : 0.34) + 0.14 * W.bite); set(this.vr.l.frequency, cab ? 900 + 1900 * cry : 9000); /* a howl gets through the glass */ for (const q of [this.echo, this.echoE]) set(q.gain, B ? 0.05 : cab ? 0.02 : st.echo ?? 0.07, 0.3);
    set(this.wind.g.gain, clamp((v - 9) / 40, 0, 1) ** 1.5 * 0.05 * in1 * this.roll + (st.storm ? 0.03 : 0.008)); set(this.wind.f.frequency, 300 + v * 8) /* a low rush: higher up it whistles */; set(this.rain.g.gain, st.rain ? 0.045 * (cab ? 1.6 : 1) : 0); set(this.amb.g.gain, st.water ? 0.12 : 0.03, 0.8);
    if (imp) this.thud(clamp(ph.impact / 9, 0.1, 1)); if (st.birds && Math.random() < dt * 0.12) this.gull();
  }
  _blip(f, t, l, v, type = 'sine', f2) { if (!this.ac) return; const ac = this.ac, o = ac.createOscillator(), g = ac.createGain(), T = ac.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, T); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + l); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v, T + 0.008); g.gain.exponentialRampToValueAtTime(0.001, T + l); o.connect(g); g.connect(this.fx); o.start(T); o.stop(T + l + 0.02); }
  deliver() { [659, 784, 988, 1319].forEach((f, i) => { this._blip(f, i * 0.09, 0.7, 0.13); this._blip(f * 2, i * 0.09, 0.35, 0.04); }); this._blip(180, 0, 0.12, 0.3, 'triangle', 90); }
  style(k) { this._blip(740 * 1.122 ** (k - 1), 0, 0.13, 0.1, 'triangle'); this._blip(1108 * 1.122 ** (k - 1), 0.07, 0.24, 0.1, 'triangle'); }
  lost() { this._blip(300, 0, 0.35, 0.2, 'triangle', 140); this._blip(220, 0.18, 0.45, 0.2, 'triangle', 90); } check() { this._blip(880, 0, 0.16, 0.14); this._blip(1318, 0.09, 0.3, 0.12); } count(l) { this._blip(l ? 1046 : 523, 0, l ? 0.6 : 0.2, 0.16); } win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this._blip(f, i * 0.12, 1.1, 0.13)); } ui() { this._blip(620, 0, 0.06, 0.05); }
  horn() { this.sig.toot(this.spec?.id); }
  /** One more engine for another car. Every one gets its own core, so six cars on the grid are six engines. */
  _slot(i) {
    const ac = this.ac, G = () => { const g = ac.createGain(); g.gain.value = 0; return g; }, way = (bus) => { const l = ac.createBiquadFilter(), g = G(), p = ac.createStereoPanner(); l.type = 'lowpass'; l.Q.value = 0.4; l.connect(g); g.connect(p); p.connect(bus); return { l, g, p }; };
    const o = { eng: new EngineVoice(ac, 7919 * (i + 3)), tyre: this._tyre(7919 * (i + 3) + 1), in: [G(), G(), G()], ways: [way(this.gate.rivalsE), way(this.gate.rivals)], on: false, off: 0, id: null }; o.g = o.ways[0].g; o.wake = (on) => { o.eng.sleep(!on); o.tyre.send({ on }); };
    o.eng.out.connect(o.in[0], 0); o.eng.out.connect(o.in[1], 1); o.tyre.node.connect(o.in[2]); o.in[0].connect(o.ways[0].l); o.in[1].connect(o.ways[0].l); o.in[2].connect(o.ways[1].l); return o;
  }
  /**
   * All the other cars, each from its own place: fainter and duller with distance, left or right, tailpipe or bonnet first, and higher in pitch while it comes closer.
   * list: [{ key, spec, pos, vel, fw, rpm, thr, speed, gear, wheels, wet }], cam: the camera, me: velocity of the listener
   */
  others(list, cam, me, cab) {
    if (!this.ac || !this.own) return; const t = this.ac.currentTime, S = (this.slots ||= []), max = this.how === 'script' ? 2 : 5, e = cam?.matrixWorld.elements, L = [];
    for (const c of list || []) { const x = c.pos.x - e[12], y = c.pos.y - e[13], z = c.pos.z - e[14], d = Math.hypot(x, y, z); if (d < FAR) L.push({ c, x, y, z, d }); } if (L.length > max) { L.sort((a, b) => a.d - b.d); L.length = max; }
    const keep = new Set(L.map((q) => q.c.key)); for (const o of S) if (o.on && !keep.has(o.id)) { for (const w of o.ways) w.g.gain.setTargetAtTime(0, t, 0.12); o.on = false; o.off = t + 0.8; } else if (!o.on && o.off && t > o.off) { o.off = 0; o.id = null; o.wake(false); }
    for (const { c, x, y, z, d } of L) {
      let o = S.find((q) => q.id === c.key) || S.find((q) => q.id === null); if (!o) { if (S.length >= max) continue; S.push((o = this._slot(S.length))); } const id = engineOf(c.spec.id); if (o.id !== c.key || o.eng.id !== id) { o.id = c.key; o.eng.set(id, true); } if (!o.on) { o.on = true; o.off = 0; o.wake(true); }
      const k = 1 / Math.max(d, 0.5), vr = clamp(((c.vel.x - me.x) * x + (c.vel.y - me.y) * y + (c.vel.z - me.z) * z) * k, -50, 50), f = clamp(0.5 - (c.fw.x * x + c.fw.z * z) * k * 0.5, 0, 1), side = (x * e[0] + y * e[1] + z * e[2]) / Math.max(d, 4), W = c.wheels ? tyres(c.wheels, c.wet) : QUIET, set = (p, v, q = 0.08) => p.setTargetAtTime(v, t, q);
      const R = revRange(c.spec.snd); o.eng.drive(realRevs(o.eng.V, c.rpm, R.idle, R.redline), c.thr, W.air ? 0.35 : 1, 343 / (343 + vr)); o.tyre.send({ p: { v: Math.abs(c.speed), roll: this.roll, ...W, rattle: RATTLE[c.spec.id] ?? 0.4 } });
      set(o.in[0].gain, 0.92 - f * 0.45); set(o.in[1].gain, 0.92); set(o.in[2].gain, 0.34 + 0.14 * W.bite); for (const w of o.ways) { set(w.l.frequency, Math.max(600, 11000 * Math.exp(-d / 55)) * (cab ? 0.35 : 1)); set(w.g.gain, (cab ? 0.6 : 1) * clamp((FAR - d) / 60, 0, 1) * 0.5 / (1 + Math.max(0, d - 5) / 9)); set(w.p.pan, clamp(side, -0.85, 0.85)); }
    }
  }
  thud(v) { if (!this.ac || this.ac.currentTime - (this.tt || 0) < 0.15) return; this.tt = this.ac.currentTime; this._blip(110, 0, 0.25, 0.5 * v, 'sine', 42); const s = this.ac.createBufferSource(), g = this.ac.createGain(), f = this.ac.createBiquadFilter(); s.buffer = this.white; f.frequency.value = 900 + v * 2400; g.gain.setValueAtTime(0.35 * v, this.tt); g.gain.exponentialRampToValueAtTime(0.001, this.tt + 0.22); s.connect(f); f.connect(g); g.connect(this.fx); s.start(0, Math.random()); s.stop(this.tt + 0.25); }
  /** a heavy soft body against sheet metal: a deep blow, no ring */
  hit(v) { if (!this.ac || this.ac.currentTime - (this.ht || 0) < 0.12) return; this.ht = this.ac.currentTime; this._blip(88, 0, 0.3, 0.6 * v, 'sine', 36); this._hiss(420, 0.6, 0.16, 0.75 * v, 'lowpass', 140); this._hiss(1400, 0.5, 0.07, 0.16 * v, 'bandpass', 600); }
  _hiss(f, q, l, v, type = 'bandpass', f2) { if (!this.ac || !this.sfxBus) return; const ac = this.ac, T = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), F = ac.createBiquadFilter(); s.buffer = this.white; F.type = type; F.Q.value = q; F.frequency.setValueAtTime(f, T); if (f2) F.frequency.exponentialRampToValueAtTime(f2, T + l); g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v, T + Math.min(0.03, l * 0.3)); g.gain.exponentialRampToValueAtTime(0.0008, T + l); s.connect(F); F.connect(g); g.connect(this.fx); s.start(0, Math.random()); s.stop(T + l + 0.05); }
  /** wood that splits: a dull knock and a handful of dry cracks; or, when light, only a snap */
  snap(v) { if (!this.ac || this.ac.currentTime - (this.sn0 || 0) < 0.07) return; const A = this.ac, t = (this.sn0 = A.currentTime), n = 1 + Math.round(v * 5); for (let i = 0; i < n; i++) { const s = A.createBufferSource(), g = A.createGain(), f = A.createBiquadFilter(), at = t + i * (0.012 + Math.random() * 0.035); s.buffer = this.white; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 2400; f.Q.value = 1.6; g.gain.setValueAtTime(0.5 * v * (0.5 + Math.random() * 0.5), at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.03 + Math.random() * 0.06); s.connect(f); f.connect(g); g.connect(this.fx); s.start(at, Math.random()); s.stop(at + 0.12); } }
  splash(f, cab) { if (!this.ac || this.ac.currentTime - (this.sp0 || 0) < 0.09) return; this.sp0 = this.ac.currentTime; this._hiss(cab ? 700 : 1500, 0.5, 0.35 + f * 0.35, 0.34 * f + 0.05, 'bandpass', cab ? 300 : 500); if (cab) this._hiss(240, 0.7, 0.2, 0.4 * f, 'lowpass'); }
  wiper(cab) { this._hiss(cab ? 520 : 900, 1.4, 0.26, cab ? 0.05 : 0.012); if (cab) this._blip(95, 0, 0.06, 0.05, 'triangle', 60); }
  bell(f, d) { const v = 0.16 / (1 + (d / 26) ** 2); for (const [k, a] of [[1, 1], [2.76, 0.4], [5.4, 0.16]]) this._blip((f ? 1180 : 1050) * k, 0, 0.45 / k + 0.12, v * a); }
  trainHorn(d) { if (!this.ac) return; const v = 0.13 / (1 + (d / 90) ** 2); for (const [t, l] of [[0, 1.1], [1.35, 0.6]]) for (const f of [370, 466, 554]) this._blip(f, t, l, v, 'sawtooth', f * 0.985); }
  /** The goods train: a deep roll that grows as it passes, and wheels over the rail joints. */
  rumble(on, d, near, dt) { if (!this.ac || !this.sfxBus) return; const t = this.ac.currentTime; if (!this.tb) { if (!on) return; const s = this.ac.createBufferSource(), f = this.ac.createBiquadFilter(), g = this.ac.createGain(); s.buffer = this.brown; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(this.fx); s.start(); this.tb = g; } this.tb.gain.setTargetAtTime(on ? (near ? 1.1 : 0.4) / (1 + (d / 32) ** 2) : 0, t, 0.35); if (on && near && d < 90 && (this.jt = (this.jt || 0) - dt) < 0) { this.jt = this.jt2 ? 0.44 : 0.13; this.jt2 = !this.jt2; const v = 0.3 / (1 + (d / 25) ** 2); this._blip(140, 0, 0.09, v, 'triangle', 70); this._hiss(2300, 2, 0.05, v * 0.4); } }
  moo(d) { if (!this.ac || !this.sfxBus) return; const ac = this.ac, T = ac.currentTime, v = 0.3 / (1 + (Math.abs(d) / 30) ** 2), o = ac.createOscillator(), g = ac.createGain(), a = ac.createBiquadFilter(), b = ac.createBiquadFilter(), l = 1.3; o.type = 'sawtooth'; o.frequency.setValueAtTime(105, T); o.frequency.linearRampToValueAtTime(152, T + 0.45); o.frequency.linearRampToValueAtTime(118, T + l); a.type = 'bandpass'; a.Q.value = 2.2; a.frequency.setValueAtTime(260, T); a.frequency.linearRampToValueAtTime(560, T + 0.5); a.frequency.linearRampToValueAtTime(380, T + l); b.type = 'lowpass'; b.frequency.value = 1500; g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v, T + 0.2); g.gain.setValueAtTime(v, T + 0.9); g.gain.linearRampToValueAtTime(0, T + l); o.connect(a); a.connect(b); b.connect(g); g.connect(this.fx); o.start(T); o.stop(T + l + 0.05); }
  /** Spectators: a murmur that swells into shouting, claps and the odd whistle. k: 0..1 */
  crowd(k, dt) { if (!this.ac || !this.sfxBus) return; const t = this.ac.currentTime; if (!this.cb) { if (k <= 0) return; const mk = (f, q) => { const s = this.ac.createBufferSource(), F = this.ac.createBiquadFilter(), g = this.ac.createGain(); s.buffer = this.white; s.loop = true; F.type = 'bandpass'; F.frequency.value = f; F.Q.value = q; g.gain.value = 0; s.connect(F); F.connect(g); g.connect(this.gate.crowd); s.start(0, Math.random()); return g; }; this.cb = [mk(560, 1.6), mk(1150, 2)]; } this.cw = (this.cw || 0) + dt; this.cb[0].gain.setTargetAtTime(k * k * 0.16 * (0.75 + 0.25 * Math.sin(this.cw * 5.3)), t, 0.1); this.cb[1].gain.setTargetAtTime(k * k * 0.1 * (0.65 + 0.35 * Math.sin(this.cw * 7.9 + 1)), t, 0.1); this.fx = this.gate.crowd; if (Math.random() < k * dt * 16) this._hiss(1300 + Math.random() * 900, 1.2, 0.035, 0.07 * k); if (Math.random() < k * dt * 0.7) { const f = 1900 + Math.random() * 500; this._blip(f, 0, 0.35, 0.025 * k, 'sine', f * 1.35); } this.fx = this.gate.events; }
  gull() { this.fx = this.gate.nature; const f = 1500 + Math.random() * 500; for (let i = 0; i < 3; i++) this._blip(f, i * 0.24, 0.2, 0.02, 'triangle', f * 0.68); this.fx = this.gate.events; }
}
