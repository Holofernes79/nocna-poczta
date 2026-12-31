import { mulberry32, clamp, smoothstep, wrap } from '../util/math.js';
import { DS } from './track.js';

const CELL = 8; // metres of road per puddle slot

/** Decides, before houses and trees take their places, where the road gets puddles, a level crossing and stands for spectators. */
export function planEvents(world, { side, ok, take, rd, wd }) {
  const { map, track: t, terrain: T } = world, hw = map.width / 2, r = mulberry32(map.len * 13 + 5), E = (world.events = { puddles: null, crossing: null, zones: [] }), idx = (s) => wrap(Math.round(s / DS), t.n);

  // ---- puddles: one slot for every 8 m of road, so the shader can look its own up directly
  if (!map.winter) {
    const n = Math.ceil(t.length / CELL), P = new Float32Array(n * 4), gap = map.id === 'hel' ? 26 : 15; let k = 6 + ((r() * 6) | 0); E.count = 0;
    while (k < n - 3) { const i = idx(k * CELL + 4), two = r() < 0.35; for (let q = 0; q <= (two ? 1 : 0); q++) { const j = idx((k + q) * CELL + 4); if (t.bridge[i] || t.bridge[j]) break; const rl = 0.65 + r() * 0.75, l = (r() < 0.62 ? (r() < 0.5 ? 1 : -1) * hw * (0.36 + r() * 0.3) : (r() - 0.5) * hw * 1.2), lat = clamp(l, -(hw - rl - 0.25), hw - rl - 0.25); P.set([(r() - 0.5) * 1.2, lat, 1.7 + r() * 1.5, rl], (k + q) * 4); E.count++; } k += 3 + ((r() * gap * 1.5) | 0); }
    E.puddles = P;
    /** 0 outside, up to 1 in the middle */
    T.puddle = world.puddle = (s, lat) => { const c = Math.floor(wrap(s, t.length) / CELL), o = c * 4; if (o >= P.length || !P[o + 3]) return 0; const a = (s - c * CELL - 4 - P[o]) / P[o + 2], b = (lat - P[o + 1]) / P[o + 3], d = Math.hypot(a, b); return d < 1 ? 1 - d * d : 0; };
  }

  // ---- level crossing: a straight, level stretch with room for the line on both sides
  if (!map.city) {
    const run = (i, d) => { let m = 0; for (let q = hw + 4; q < 150; q += 4) { const x = t.x[i] + t.tz[i] * q * d, z = t.z[i] - t.tx[i] * q * d; if (!T.inside(x, z, 8) || wd(x, z) < 7 || !ok(x, z, 4.5) || (q > 34 && rd(x, z) < hw + 14) || Math.abs(T.terrainAt(x, z) - t.h[i]) > 3 + q * 0.075) break; m = q; } return m; };
    let best = null, bs = 52; for (let i = Math.round(t.n * 0.14); i < t.n * 0.95; i += 4) { let c = 0, g = 0, br = 0; for (let q = -14; q <= 14; q += 2) { const j = wrap(i + q, t.n); c = Math.max(c, Math.abs(t.curv[j])); g = Math.max(g, Math.abs(t.grade[j])); br |= t.bridge[j]; } if (br || c > 0.012 || g > 0.055) continue; const a = run(i, 1), b = run(i, -1), q = Math.min(a, b) - c * 900 - g * 300; if (q > bs) { bs = q; best = { i, a, b }; } }
    if (best) {
      const { i } = best, X = t.x[i], Z = t.z[i], nx = t.tz[i], nz = -t.tx[i], N = 80, st = 4, prof = new Float32Array(N * 2 + 1), h0 = t.h[i], A = best.a, B = best.b; // + side is left of travel
      prof[N] = h0; for (const d of [1, -1]) { let y = h0; for (let k = 1; k <= N; k++) { const q = Math.min(k * st, d > 0 ? A : B), want = T.terrainAt(X + nx * q * d, Z + nz * q * d) + 0.25; if (k * st > hw + 3) y += clamp(want - y, -0.17, 0.17); prof[N + k * d] = y; } } for (let k = 0; k < 6; k++) for (let j = 1; j < N * 2; j++) if (Math.abs(j - N) * st > hw + 3) prof[j] = (prof[j - 1] + prof[j] * 2 + prof[j + 1]) / 4;
      const yAt = (q) => { const f = clamp(q / st + N, 0, N * 2 - 1e-3), k = f | 0; return prof[k] + (prof[k + 1] - prof[k]) * (f - k); }, W = T.W, C = (T.x1 - T.x0) / (W - 1), R = 14; // the bed is dug into or raised over the ground
      for (let gz = 0; gz < T.H; gz++) { const wz = T.z0 + gz * C; for (let gx = 0; gx < W; gx++) { const wx = T.x0 + gx * C, q = (wx - X) * nx + (wz - Z) * nz; if (q > A + 6 || q < -B - 6) continue; const p = Math.abs((wx - X) * -nz + (wz - Z) * nx); if (p > R) continue; const o = gz * W + gx; if (T.roadDist[o] < hw + 2.5) continue; const e = Math.min(1, Math.max(0, Math.min(A - q, B + q) / 10)); T.h[o] += (yAt(q) - 0.42 - T.h[o]) * (1 - smoothstep(3, R, p)) * e; } }
      for (const d of [1, -1]) { const L = d > 0 ? A : B; for (let q = hw + 3; q < L; q += 4) take(X + nx * q * d, Z + nz * q * d, 4.6); T.tread(X + nx * (hw + 2) * d, Z + nz * (hw + 2) * d, X + nx * L * d, Z + nz * L * d, 2.6); }
      for (let q = -10; q <= 10; q += 2) for (const l of [2, 5]) for (const d of [1, -1]) { const [x, z] = side(wrap(i + Math.round(q / DS), t.n), d * (hw + l)); take(x, z, 2); }
      E.crossing = { i, s: i * DS, x: X, z: Z, tx: t.tx[i], tz: t.tz[i], nx, nz, A, B, yAt, h: h0 };
    }
  }

  // ---- spectators: outside of the sharpest bends, behind a tape
  const C = []; for (let i = 0; i < t.n; i++) { const c = Math.abs(t.curv[i]); if (c > 0.006) { let top = true; for (let k = -6; k <= 6; k++) if (Math.abs(t.curv[wrap(i + k, t.n)]) > c) top = false; if (top) C.push([c, i]); } } C.sort((a, b) => b[0] - a[0]);
  for (const [, i] of C) {
    if (E.zones.length >= 6) break; if (E.zones.some((z) => Math.abs(((z.i - i + t.n * 1.5) % t.n) - t.n / 2) * DS < 230) || (E.crossing && Math.abs(E.crossing.i - i) * DS < 60) || i * DS < 90 || i * DS > t.length - 60) continue;
    let done = false; for (const o of [t.curv[i] > 0 ? 1 : -1, t.curv[i] > 0 ? -1 : 1]) { for (const back of [4.2, 5.4, 7]) { const S = []; for (let k = -5; k <= 5; k++) { const j = wrap(i + k, t.n), [x, z] = side(j, o * (hw + back)), [x2, z2] = side(j, o * (hw + back + 2.4)); if (t.bridge[j] || !T.inside(x2, z2, 10) || wd(x2, z2) < 3 || !ok(x, z, 1.2) || !ok(x2, z2, 1.2) || rd(x, z) < hw + back - 1.2 || rd(x2, z2) < hw + back - 0.4 || Math.abs(T.terrainAt(x2, z2) - t.h[j]) > 3.2) continue; S.push(j); } if (S.length < 6) continue; for (const j of S) for (const q of [-1.6, 0.4, 2.4, 3.6]) { const [x, z] = side(j, o * (hw + back + q)); take(x, z, 1.4); T.tread(x, z, x, z, 1.2, 0.7); } E.zones.push({ i, s: i * DS, side: o, back, S }); done = true; break; } if (done) break; }
  }
}
