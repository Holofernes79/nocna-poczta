// Looks for crackles in every engine: node tools/crackle_test.mjs [path to another engineCore.js]
// A click is a jump of the wave: it fills the top of the spectrum for an instant. Kurtosis of what is left above 6 kHz tells clicks from an even
// rustle (4 in the recording of a Fiat 126p, 50-330 in the tailpipe of 3.2-3.4, where the first cylinder could start in the middle of its bang).
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const { EngineCore, VOICES } = await import(process.argv[2] ? pathToFileURL(path.resolve(process.argv[2])).href : '../src/game/engineCore.js');
const SR = 48000, T = 5; let bad = 0;
const high = (x) => { const w = (2 * Math.PI * 6000) / SR, c = Math.cos(w); let y = Float64Array.from(x); for (const q of [0.5412, 1.3066]) { const a = Math.sin(w) / (2 * q), n = 1 + a, b = (1 + c) / 2 / n, a1 = (-2 * c) / n, a2 = (1 - a) / n; let p = 0, r = 0, s = 0, t = 0; y = y.map((v) => { const o = b * (v - 2 * p + r) - a1 * s - a2 * t; r = p; p = v; t = s; s = o; return o; }); } return y.slice(4800); };
for (const id of Object.keys(VOICES)) for (const [k, thr, rpm] of [['gaz', 1, 3600], ['luzem', 0.15, 2400], ['jałowy', 0, 850]]) {
  const c = new EngineCore(SR), n = SR * T, o = [0, 1, 2].map(() => new Float32Array(n)); c.voice(id); c.rpm = rpm; Object.assign(c.p, { thr, rpm, v: 0, gear: 3 }); for (let i = 0; i < n; i += 128) c.render(...o.map((a) => a.subarray(i, i + 128)), Math.min(128, n - i));
  const K = [0, 1].map((ch) => { const y = high(o[ch]); let a = 0, b = 0; for (const v of y) { a += v * v; b += v ** 4; } return (b / y.length) / (a / y.length) ** 2; }), pk = Math.max(...o.map((a) => a.reduce((m, v) => Math.max(m, Math.abs(v)), 0))), fail = K[0] > 20 || K[1] > (rpm < 1000 ? 60 : 20) || pk > 0.98; if (fail) bad++; /* at idle the valves are heard one by one */ console.log(fail ? 'ŹLE ' : 'ok  ', id.padEnd(7), k.padEnd(7), `wydech ${K[0].toFixed(1).padStart(6)}   komora ${K[1].toFixed(1).padStart(6)}   szczyt ${pk.toFixed(2)}`);
}
console.log(bad ? `${bad} Z TRZASKAMI` : 'bez trzasków'); process.exit(bad ? 1 : 0);
