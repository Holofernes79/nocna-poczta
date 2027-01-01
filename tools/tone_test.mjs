// Looks for whistles in the engine sound: node tools/tone_test.mjs [path to another engineCore.js]
// Revs climb for 8 s. Above 900 Hz it asks which part of the (A-weighted) sound sits in thin lines: a real engine hisses and rattles there
// (4 % in the recording of a Fiat 126p), a model with perfectly even firing sings (50-95 % in 3.1). Exit code 1 when a voice is over its limit.
import path from 'node:path'; import { pathToFileURL } from 'node:url';
const { EngineCore, VOICES } = await import(process.argv[2] ? pathToFileURL(path.resolve(process.argv[2])).href : '../src/game/engineCore.js');
const SR = 48000, N = 8192, T = 8, TOP = { r4: 5600, r2: 4900, dwusuw: 5000, dolny: 4300, diesel: 4200 }, LIMIT = { dwusuw: 0.25 }, LINE = -12;
const fft = (re, im) => { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } } for (let l = 2; l <= n; l <<= 1) { const a = (-2 * Math.PI) / l; for (let k = 0; k < l / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += l) { const q = i + l / 2, u = re[q] * c - im[q] * s, v = re[q] * s + im[q] * c; re[q] = re[i] - u; im[q] = im[i] - v; re[i] += u; im[i] += v; } } } };
const A = Float64Array.from({ length: N / 2 }, (_, i) => { const f = (i * SR) / N, q = f * f; return ((1.2589 * 12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2))) ** 2; }), low = (fc) => A.map((_, i) => 1 / (1 + ((i * SR) / N / fc) ** 4));
// the mix of audio.js: gains and low-pass filters of the tailpipe and the engine bay
const CAMS = { zewnątrz: [0.92, 0.36, low(9000), low(4200)], kabina: [0.4, 0.62, low(420), low(1500)] }, a0 = Math.ceil((900 * N) / SR), a1 = Math.floor((7000 * N) / SR);
let bad = 0;
for (const id of Object.keys(VOICES)) for (const thr of [1, 0.15]) {
  const c = new EngineCore(SR), n = SR * T, o = [0, 1, 2].map(() => new Float32Array(n)), top = TOP[id] || 5000; c.voice(id); c.rpm = 1600; Object.assign(c.p, { thr, v: 20, gear: 3 }); for (let i = 0; i < n; i += 128) { c.p.rpm = 1600 + ((top - 1600) * i) / n; c.render(...o.map((a) => a.subarray(i, i + 128)), 128); }
  const sum = {}; for (const k in CAMS) sum[k] = { part: 0, line: 0, max: 0, m: 0 };
  for (let s = 0; s + N <= n; s += N / 2) { const P = [0, 1].map((ch) => { const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < N; i++) re[i] = o[ch][s + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); fft(re, im); return re.map((v, i) => v * v + im[i] * im[i]); });
    for (const k in CAMS) { const [g0, g1, l0, l1] = CAMS[k], S = A.map((_, i) => P[0][i] * g0 * g0 * l0[i] + P[1][i] * g1 * g1 * l1[i] + 1e-12); let all = 0, hi = 0, tone = 0, line = 0; for (let i = 0; i < N / 2; i++) all += S[i] * A[i]; for (let i = a0; i < a1; i++) { const e = S[i] * A[i]; hi += e; if (S[i] > 10 * S.slice(i - 20, i + 21).sort()[20]) { tone += e; line = Math.max(line, S[i - 1] * A[i - 1] + e + S[i + 1] * A[i + 1]); } } const q = sum[k]; q.part += tone / hi; q.line += line / all; q.max = Math.max(q.max, line / all); q.m++; } }
  for (const k in CAMS) { const q = sum[k], part = q.part / q.m, line = 10 * Math.log10(q.line / q.m + 1e-9), fail = part > (LIMIT[id] || 0.12) || line > LINE; if (fail) bad++; console.log(fail ? 'ŹLE ' : 'ok  ', id.padEnd(7), thr === 1 ? 'gaz   ' : 'luzem ', k.padEnd(9), `tony ${(part * 100).toFixed(0).padStart(3)} %`, `najsilniejszy ton ${line.toFixed(1)} dB względem całości (szczyt ${(10 * Math.log10(q.max + 1e-9)).toFixed(1)})`); }
}
console.log(bad ? `${bad} ŚWISTÓW` : 'bez świstu'); process.exit(bad ? 1 : 0);
