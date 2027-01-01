// Looks for crackles in every engine: node tools/crackle_test.mjs [engine, engine...]
// A click is a jump of the wave: it fills the top of the spectrum for an instant. Kurtosis of what is left above 6 kHz tells clicks from an even
// rustle; it only matters when it is loud enough: the crackles of 3.2-3.4 had 37-83 at -6 to -10 dB, a clean engine stays under -18 dB.
import { EngineSynth } from '../src/engine-sim/engineSynth.js'; import { VEHICLES } from '../src/engine-sim/vehicles.js';
const IDS = process.argv[2]?.split(',') || Object.keys(VEHICLES);
const SR = 48000, T = 5; let bad = 0;
const high = (x) => { const w = (2 * Math.PI * 6000) / SR, c = Math.cos(w); let y = Float64Array.from(x); for (const q of [0.5412, 1.3066]) { const a = Math.sin(w) / (2 * q), n = 1 + a, b = (1 + c) / 2 / n, a1 = (-2 * c) / n, a2 = (1 - a) / n; let p = 0, r = 0, s = 0, t = 0; y = y.map((v) => { const o = b * (v - 2 * p + r) - a1 * s - a2 * t; r = p; p = v; t = s; s = o; return o; }); } return y.slice(4800); };
for (const id of IDS) for (const [k, thr, at] of [['gaz', 1, 0.7], ['luzem', 0.15, 0.4], ['jałowy', 0, 0]]) {
  const V = VEHICLES[id], rpm = V.idle + (V.redline - V.idle) * at, c = new EngineSynth(SR), n = SR * T, o = [0, 1].map(() => new Float32Array(n)); c.preset(V); c.rpm = rpm; for (let i = 0; i < n; i += 128) c.render(...o.map((a) => a.subarray(i, i + 128)), Math.min(128, n - i), rpm, thr, (thr * rpm) / V.redline);
  const x = o[0].map((v, i) => v + o[1][i]), y = high(x); let a = 0, b = 0, h = 0, e = 0, pk = 0; for (const v of y) { a += v * v; b += v ** 4; h = Math.max(h, Math.abs(v)); } for (const v of x) { e += v * v; pk = Math.max(pk, Math.abs(v)); } const K = b / y.length / (a / y.length) ** 2, D = 20 * Math.log10(h / Math.sqrt(e / x.length)), fail = (K > 20 && D > (V.layers.knock ? -8 : -16)) || !(pk < 0.98);
  if (at === 0 && !(pk < 0.98)) bad++; else if (at && fail) bad++; console.log(fail && at ? 'ŹLE ' : 'ok  ', id.padEnd(9), k.padEnd(7), `ostrość ${K.toFixed(1).padStart(6)}   najgłośniejszy trzask ${D.toFixed(0).padStart(4)} dB względem silnika   szczyt ${pk.toFixed(2)}`); /* at idle the bangs and the valves are heard one by one, so the sharpness is only printed */
}
console.log(bad ? `${bad} Z TRZASKAMI` : 'bez trzasków'); process.exit(bad ? 1 : 0);
