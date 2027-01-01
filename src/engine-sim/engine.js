// The engine sound of the game: everything that is heard of an engine comes from here and goes to the engine bus.
// It uses the AudioContext it is given and never opens its own.
import { EngineSynth, ENGINE_DEFAULTS } from './engineSynth.js';
import coreText from './engineSynth.js?raw';
import { VEHICLES, ENGINE_OF } from './vehicles.js';
import { addWorklet } from './worklet.js';

const GLUE = `registerProcessor('prl-engine', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm', 'throttle', 'load'].map((name) => ({ name, defaultValue: name === 'rpm' ? 850 : 0, minValue: 0, maxValue: name === 'rpm' ? 12000 : 1, automationRate: 'k-rate' })); }
  constructor(o) { super(); this.s = new EngineSynth(sampleRate, o.processorOptions.seed); this.on = true; this.port.onmessage = (e) => { const m = e.data; if (m.preset) { this.s.preset(m.preset); } if (m.start) this.s.start(); if (m.pop) this.s.pop(m.pop); if (m.on !== undefined) this.on = m.on; }; }
  process(i, o, p) { const a = o[0]; if (this.on && a.length > 1) this.s.render(a[0], a[1], a[0].length, p.rpm[0], p.throttle[0], p.load[0]); return true; }
});`;

// ---------- presets: vehicles.js, with what the tuning panel has changed on this computer laid over it ----------
const KEY = 'np2:engines'; let own = {}; try { own = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* storage blocked */ }
const merge = (a, b) => ({ ...a, ...b, layers: { ...a.layers, ...b?.layers } });
export const engineOf = (car) => ENGINE_OF[car] || 'fiat125p';
export const stock = (id) => merge(ENGINE_DEFAULTS, VEHICLES[id]);
export const preset = (id) => merge(stock(id), own[id]);
export const changed = (id) => own[id] || null;
export function change(id, v) { if (v) own[id] = v; else delete own[id]; try { localStorage.setItem(KEY, JSON.stringify(own)); } catch { /* not saved */ } }

/** Revs of the game (each class of car has its own range there, see specs.js) turned into revs of the real engine: idle on idle, red line on red line. */
export const realRevs = (V, rpm, idle, redline) => V.idle + Math.max(0, (rpm - idle) / (redline - idle)) * (V.redline - V.idle);

const mode = new WeakMap();
/** Once per AudioContext. */
export async function loadEngines(ac) { const ok = await addWorklet(ac, coreText, GLUE); mode.set(ac, ok ? 'worklet' : 'script'); return mode.get(ac); }

/** One running engine. Channel 0 of `out`: tailpipe, channel 1: engine bay. */
export class EngineVoice {
  constructor(ac, seed = 12345) {
    this.ac = ac; this.out = ac.createChannelSplitter(2); this.live = true;
    if (mode.get(ac) === 'worklet') { const n = (this.node = new AudioWorkletNode(ac, 'prl-engine', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { seed } })); this.p = n.parameters; this.send = (m) => n.port.postMessage(m); }
    else { // no AudioParams here: the synthesiser glides to the new values over each block by itself
      const s = new EngineSynth(ac.sampleRate, seed), v = { rpm: 850, throttle: 0, load: 0 }, n = (this.node = ac.createScriptProcessor(4096, 0, 2) /* the page draws the game on the same thread: a short buffer runs dry */); let on = true; this.v = v;
      n.onaudioprocess = (e) => { const b = e.outputBuffer; if (on) s.render(b.getChannelData(0), b.getChannelData(1), b.length, v.rpm, v.throttle, v.load); }; this.send = (m) => { if (m.preset) s.preset(m.preset); if (m.start) s.start(); if (m.pop) s.pop(m.pop); if (m.on !== undefined) on = m.on; };
    }
    this.node.connect(this.out);
  }
  /** Which engine this is; `fresh`: it is started anew. */
  set(id, fresh) { this.id = id; this.V = preset(id); this.last = 0; this.send({ preset: this.V, ...(fresh ? { start: 1 } : {}) }); return this; }
  sleep(off) { this.send({ on: !off }); }
  /** rpm of the real engine, throttle 0..1, pull 0..1: how much of the throttle really loads the engine (gears engaged, wheels on the ground) */
  drive(rpm, throttle, pull = 1, pitch = 1) {
    const load = throttle * pull * Math.min(1, rpm / this.V.redline), t = this.ac.currentTime;
    if (this.p) { this.p.get('rpm').setTargetAtTime(rpm * pitch, t, 0.02); this.p.get('throttle').setTargetAtTime(throttle, t, throttle > this.p.get('throttle').value ? 0.03 : 0.05); this.p.get('load').setTargetAtTime(load, t, 0.06); } else Object.assign(this.v, { rpm: rpm * pitch, throttle, load });
  }
  /** The foot comes off the pedal at high revs: a carburettor engine pops in the exhaust. Call with the pedal itself, not with the throttle cut of a gear change. */
  pedal(x, rpm) { const t = this.ac.currentTime, V = this.V; if (x > 0.55) this.hot = t; else if (x < 0.1 && this.hot && t - this.hot < 0.3 && t - (this.last || 0) > 1.4) { const k = (rpm / V.redline - 0.45) / 0.55; this.hot = 0; if (k > 0) { this.last = t; this.send({ pop: Math.min(1, k) }); } } }
}
