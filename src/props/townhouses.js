import * as THREE from 'three';
import { GB, rng } from './builder.js';

const PANE = 0xffc873, IRON = 0x24262a;
// every facade is drawn facing +z in its own frame; `side` turns it to the back of the house
const side = (g, s, d, f) => { g.push(0, 0, 0, s > 0 ? 0 : Math.PI); g.push(0, 0, d / 2); f(); g.pop(); g.pop(); };

/** Tall casement: recessed panes, mullion, transoms, moulded surround and sill. */
function casement(g, x, y, w, h, T, F, o = {}) {
  g.box(w + 0.34, h + 0.3, 0.1, x, y, 0.03, T).box(w + 0.08, h + 0.08, 0.1, x, y, 0.055, F).box(w - 0.06, h - 0.06, 0.1, x, y, 0.065, PANE, { glow: 1 });
  g.box(0.075, h, 0.05, x, y, 0.13, F); for (const t of o.tr || [0.17, -0.2]) g.box(w, 0.055, 0.05, x, y + h * t, 0.128, F);
  g.box(w + 0.52, 0.1, 0.26, x, y - h / 2 - 0.17, 0.1, T);
  if (o.cap) g.box(w + 0.5, 0.12, 0.24, x, y + h / 2 + 0.24, 0.1, T); if (o.ped) { const W = w / 2 + 0.3, Y = y + h / 2 + 0.3; g.tri([x - W, Y, 0.2], [x + W, Y, 0.2], [x, Y + 0.42, 0.2], T).quad([x - W, Y, 0.24], [x, Y + 0.42, 0.24], [x, Y + 0.42, 0], [x - W, Y, 0], T, 0, 0).quad([x, Y + 0.42, 0.24], [x + W, Y, 0.24], [x + W, Y, 0], [x, Y + 0.42, 0], T, 0, 0); }
  if (o.key) g.box(0.2, 0.34, 0.2, x, y + h / 2 + 0.12, 0.09, T);
}
/** round-headed opening with a stone surround */
function arch(g, x, w, h, T, inner, o = {}) {
  const r = w / 2, y = h - r; g.box(w + 0.44, y, 0.14, x, y / 2, 0.03, T).cyl(r + 0.22, r + 0.22, 0.14, 16, x, y, 0.03, T, { rx: Math.PI / 2 });
  g.box(w, y, 0.14, x, y / 2, 0.05, inner, { glow: o.glow || 0 }).cyl(r, r, 0.14, 16, x, y, 0.05, inner, { rx: Math.PI / 2, glow: o.glow || 0 }); g.box(0.26, 0.42, 0.24, x, h + 0.08, 0.08, T);
  if (o.glow) { g.box(0.07, h - 0.1, 0.05, x, (h - 0.1) / 2, 0.14, 0x4a3426).box(w, 0.07, 0.05, x, y, 0.14, 0x4a3426).box(w, 0.6, 0.06, x, 0.32, 0.13, 0x4a3426); }
  else if (o.door) { g.box(w * 0.94, y, 0.06, x, y / 2, 0.11, o.door).box(0.05, y, 0.03, x, y / 2, 0.15, 0x201812); for (const k of [-1, 1]) for (const t of [0.28, 0.7]) g.box(w * 0.3, y * 0.28, 0.03, x + k * w * 0.235, y * t, 0.15, o.door, {}); g.box(w * 0.8, 0.05, 0.05, x, y + 0.06, 0.14, T).cyl(r * 0.72, r * 0.72, 0.04, 12, x, y + 0.1, 0.12, PANE, { rx: Math.PI / 2, glow: 1 }); }
}
const cornice = (g, w, y, T, big = 1) => g.box(w + 0.06, 0.1, 0.16 * big, 0, y - 0.1, 0.05 * big, T).box(w + 0.14, 0.12, 0.34 * big, 0, y, 0.12 * big, T);
/** gable wall cut to a profile given as [halfWidth, height] from bottom to top, with a stone edge */
function gableWall(g, prof, y, col, T, surf, zf = 0) {
  const shape = (e) => { const s = new THREE.Shape(), P = prof.map(([a, b]) => [a + e, b + e]); s.moveTo(-P[0][0], -0.05); for (const [a, b] of P) s.lineTo(-a, b); for (const [a, b] of [...P].reverse()) s.lineTo(a, b); s.lineTo(P[0][0], -0.05); return s; };
  g.add(new THREE.ExtrudeGeometry(shape(0.13), { depth: 0.3, bevelEnabled: false }), 0, y, zf - 0.36, T); g.add(new THREE.ExtrudeGeometry(shape(-0.03), { depth: 0.38, bevelEnabled: false }), 0, y, zf - 0.34, col, { glow: surf });
}
const curve = (a, b, bow, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t - Math.sin(t * Math.PI) * bow, a[1] + (b[1] - a[1]) * t]; });
const G = {
  steps: (w) => { const P = [], n = 5; for (let i = 0; i < n; i++) { const a = (w / 2) * (1 - i / n) * 0.98 + 0.12; P.push([a, i * 1.12 + (i ? 0.25 : 0)], [a, (i + 1) * 1.12 + 0.25]); } return P; },
  scroll: (w) => [[w / 2, 0], [w / 2, 0.7], ...curve([w / 2 - 0.1, 0.75], [w * 0.31, 2.5], 0.55), [w * 0.34, 2.55], [w * 0.34, 2.8], ...curve([w * 0.3, 2.85], [w * 0.15, 4.3], 0.4), [w * 0.18, 4.35], [w * 0.18, 4.6], [w * 0.09, 5.2]],
  bell: (w) => [[w / 2, 0], [w / 2, 0.5], ...curve([w / 2, 0.55], [w * 0.2, 3.5], 0.75, 8), [w * 0.22, 3.6], [w * 0.22, 4.3], ...curve([w * 0.2, 4.3], [w * 0.03, 5.0], -0.25, 4)],
  spike: (w) => [[w / 2, 0], [w / 2, 0.4], [w * 0.42, 0.4], [w * 0.42, 1.5], [w * 0.36, 1.5], [w * 0.27, 3.0], [w * 0.31, 3.0], [w * 0.31, 3.2], [w * 0.22, 3.2], [w * 0.06, 5.5]],
};

/** Narrow gabled merchant house of the Main Town in Gdańsk: 6.4 m along the street, front +z. */
export function gdanska(v = 0) {
  const g = new GB(), r = rng(v * 7 + 3), w = 6.4, d = 11, floors = 4 + (v % 2), fh = 2.75, h = floors * fh, plaster = [1, 4, 7].includes(v % 8), C = [0x9c5340, 0xc9a878, 0x855a48, 0xb0744c, 0xd6c6a6, 0x7c4a3e, 0xa8764e, 0x8f9488][v % 8], T = [0xd9ceb6, 0xe9dfca, 0xcabfa8][v % 3], F = v % 3 === 1 ? 0x3d4a40 : v % 3 === 2 ? 0x5a4030 : 0xe6e0d2, S = plaster ? -3 : -2, B = 0x7b7468;
  g.box(w - 0.04, h, d, 0, h / 2, 0, C, { glow: S }).box(w, 0.9, d + 0.12, 0, 0.35, 0, B); g.push(0, 0, 0, Math.PI / 2); g.gable(d - 0.6, w - 0.1, 4.4, 0, h, 0, C, S); g.roof(d - 0.7, w - 0.1, 4.4, 0.04, 0, h, 0, 0x9a5a3c, { edge: 0x7a4330 }); g.pop();
  g.box(0.7, 2.6, 0.9, 1.6, h + 3.0, -1.4, 0x8f5440, { glow: -2 }).box(0.86, 0.14, 1.06, 1.6, h + 4.3, -1.4, 0x5c5450);
  const prof = G[['scroll', 'steps', 'bell', 'spike'][v % 4]](w);
  for (const s of [1, -1]) side(g, s, d, () => {
    gableWall(g, prof, h, C, T, S, 0.2); g.cyl(0.05, 0.05, 0.7, 5, 0, h + 5.6, 0, T).blob(0.17, 1, 0, h + 5.95, 0, 0xb8923f, { jitter: 0 }); for (const k of [-1, 1]) g.box(0.36, 0.5, 0.36, k * (w / 2 - 0.2), h + prof[1][1] + 0.35, 0.02, T).cone(0.2, 0.7, 6, k * (w / 2 - 0.2), h + prof[1][1] + 0.95, 0.02, T);
    g.push(0, h, 0.23); casement(g, 0, 1.55, 0.95, 1.45, T, F, { cap: 1 }); for (const k of [-1, 1]) if (v % 4 !== 2) casement(g, k * 1.65, 1.0, 0.6, 0.95, T, F, { tr: [0] }); g.cyl(0.42, 0.42, 0.1, 14, 0, 3.4, 0.0, T, { rx: Math.PI / 2 }).cyl(0.3, 0.3, 0.12, 14, 0, 3.4, 0.015, 0x20262c, { rx: Math.PI / 2 }); g.pop();
    if (v % 2) for (const x of [-2.95, -0.98, 0.98, 2.95]) { g.box(0.26, h - fh - 0.3, 0.13, x, fh + (h - fh) / 2, 0.05, plaster ? T : C, { glow: plaster ? 0 : -2 }); g.box(0.38, 0.2, 0.2, x, h - 0.35, 0.07, T); }
    for (let f = 1; f < floors; f++) { const hh = f === 1 ? 1.75 : f === floors - 1 ? 1.35 : 1.6; for (const x of [-1.95, 0, 1.95]) casement(g, x, f * fh + 1.42, 1.0, hh, T, F, { cap: f === 1 || v % 3 === 0, ped: f === 1 && v % 4 === 0, key: v % 3 === 1 }); if (f > 1) g.box(w, 0.09, 0.13, 0, f * fh + 0.02, 0.05, T); if (v % 5 === 2 && f < floors - 1) for (const x of [-1.95, 0, 1.95]) g.box(1.0, 0.32, 0.08, x, f * fh + 0.28, 0.03, T); }
    cornice(g, w, fh + 0.12, T, 1.1); cornice(g, w, h + 0.02, T, 1.4);
    for (let i = 0; i < 4; i++) g.box(w + 0.02, 0.035, 0.03, 0, 0.95 + i * 0.44, 0.005, B); // rusticated ground floor
    const dx = [0, -1.9, 1.9][(r() * 3) | 0], door = [0x36503f, 0x5c2f28, 0x2f3f55, 0x5a3f28][v % 4]; g.push(0, 0.42, 0); arch(g, dx, 1.15, 2.25, T, 0x2a2018, { door }); for (const x of dx ? [-dx, 0] : [-1.95, 1.95]) arch(g, x, 1.3, 2.05, T, PANE, { glow: 1 }); g.pop();
    // stone forestep with its iron rail and carved end posts
    g.box(2.5, 0.42, 1.35, dx * 0.95, 0.21, 0.72, 0x8d867a).box(1.3, 0.2, 0.4, dx * 0.95, 0.1, 1.55, 0x9a9386); for (const k of [-1, 1]) { const x = dx * 0.95 + k * 1.18; g.box(0.24, 0.95, 0.24, x, 0.88, 1.28, T).blob(0.17, 1, x, 1.48, 1.28, T, { jitter: 0 }); g.box(0.05, 0.05, 1.1, x, 1.2, 0.66, IRON).box(0.04, 0.04, 1.1, x, 0.62, 0.66, IRON); for (let i = 0; i < 6; i++) g.box(0.03, 0.6, 0.03, x, 0.9, 0.2 + i * 0.18, IRON); g.box(0.52, 0.05, 0.05, x - k * 0.3, 1.2, 1.28, IRON); for (let i = 0; i < 3; i++) g.box(0.03, 0.6, 0.03, x - k * (0.18 + i * 0.17), 0.9, 1.28, IRON); }
    if (v % 4 === 1) { const c = [0x7f2b24, 0x2f5a48, 0xb08a3c][v % 3]; for (const x of dx ? [-dx] : [1.95]) for (let i = 0; i < 6; i++) g.box(0.32, 0.05, 1.1, x - 0.8 + i * 0.32, 2.95, 0.55, i % 2 ? 0xe6dcc4 : c, { rx: 0.42 }); }
    if (v % 3 === 2) g.beam([-2.6, 3.35, 0.1], [-2.6, 3.35, 1.0], 0.05, IRON).box(0.05, 0.62, 0.62, -2.6, 2.95, 0.72, [0x2f5a48, 0x7f2b24][v % 2]).box(0.07, 0.4, 0.4, -2.6, 2.95, 0.72, 0xb8923f);
  });
  return { near: g.build(), box: [w, d], shadow: true, max: 1600, h: h + 6 };
}

/** Renaissance townhouse of Kazimierz: arcaded ground floor, moulded windows, attic with blind arches and pinnacles. */
export function kamienica(v = 0) {
  const g = new GB(), w = 9, d = 10, h = 7, k4 = v % 4, W = [0xeee3cb, 0xdcb880, 0xe6c3a4, 0xc9b28c][k4], T = [0xd8c9a8, 0xf0e6d0, 0xf2e9d8, 0xe9dfc8][k4], F = [0x5a4632, 0xe9e2d2, 0x4d5a4a, 0xe9e2d2][k4];
  g.box(w, h, d, 0, h / 2, 0, W, { glow: -3 }).box(w + 0.14, 0.75, d + 0.14, 0, 0.2, 0, 0x978e7c); g.push(0, 0, 0, Math.PI / 2); g.roof(d - 0.8, w, 3.4, 0.25, 0, h, 0, 0xa56844, { edge: 0x834c30 }); g.gable(d - 0.6, w, 3.4, 0, h, 0, W, -3); g.pop();
  g.box(0.8, 3.2, 0.8, 2.5, h + 2.4, -2, 0xb98a68).box(0.98, 0.16, 0.98, 2.5, h + 4, -2, 0x7a6656);
  for (const s of [1, -1]) side(g, s, d, () => {
    for (const x of [-w / 2 + 0.28, w / 2 - 0.28]) for (let i = 0; i < 12; i++) g.box(i % 2 ? 0.62 : 0.42, 0.44, 0.1, x + (i % 2 ? Math.sign(-x) * 0.1 : 0), 0.85 + i * 0.52, 0.03, T); // quoins
    const xs = [-2.9, 0, 2.9]; g.push(0, 0.05, 0); xs.forEach((x, i) => { const dr = i === (v % 3); arch(g, x, 1.5, 2.45, T, dr ? 0x2a2018 : PANE, dr ? { door: [0x5a3f28, 0x3c5646, 0x6a3a2a, 0x40526a][k4] } : { glow: 1 }); if (dr) g.box(1.9, 0.18, 0.9, x, 0.05, 0.5, 0x978e7c); }); g.pop();
    cornice(g, w, 3.0, T, 1.1); cornice(g, w, h, T, 1.6); for (let i = 0; i < 22; i++) g.box(0.16, 0.14, 0.2, -w / 2 + 0.25 + i * 0.405, h - 0.24, 0.1, T); // dentils
    for (const x of xs) { casement(g, x, 5.0, 1.15, 1.9, T, F, { ped: k4 !== 1, cap: 1 }); if (k4 % 2) for (const q of [-1, 1]) g.box(0.52, 1.95, 0.07, x + q * 0.98, 5.0, 0.05, [0, 0x4f6b56, 0, 0x7a5238][k4]).box(0.4, 0.05, 0.03, x + q * 0.98, 5.0, 0.1, T); }
    if (k4 === 2) { g.box(2.5, 0.14, 0.95, 0, 3.75, 0.5, T); for (let i = 0; i < 13; i++) g.box(0.04, 0.85, 0.04, -1.2 + i * 0.2, 4.25, 0.94, IRON); g.box(2.5, 0.06, 0.06, 0, 4.7, 0.94, IRON); for (const q of [-1, 1]) g.box(0.06, 0.06, 0.9, q * 1.22, 4.7, 0.5, IRON).box(0.2, 0.5, 0.6, q * 0.9, 3.45, 0.3, T); }
    // attic
    g.push(0, h, 0); if (k4 < 2) { const hh = 1.9; g.box(w, hh, 0.42, 0, hh / 2, -0.16, W, { glow: -3 }); for (let i = 0; i < 7; i++) { const x = -w / 2 + 0.72 + i * 1.26; g.box(0.8, 0.85, 0.1, x, 0.72, 0.045, T).cyl(0.4, 0.4, 0.1, 12, x, 1.14, 0.045, T, { rx: Math.PI / 2 }).box(0.6, 0.8, 0.1, x, 0.74, 0.06, k4 ? 0xb8915c : 0xc9b894).cyl(0.3, 0.3, 0.1, 12, x, 1.14, 0.06, k4 ? 0xb8915c : 0xc9b894, { rx: Math.PI / 2 }); }
      cornice(g, w, hh, T, 1.2); for (let i = 0; i < 5; i++) { const x = -w / 2 + 0.5 + i * 2.0, b = i % 2; if (b) gableWall(g, [[0.75, 0], [0.75, 0.25], ...curve([0.7, 0.3], [0.2, 1.0], 0.15, 3), [0.2, 1.25]], hh + 0.05, W, T, -3, 0.12); else g.box(0.34, 0.6, 0.34, x, hh + 0.35, -0.1, T).cone(0.24, 0.95, 6, x, hh + 1.1, -0.1, T).blob(0.13, 1, x, hh + 1.65, -0.1, T, { jitter: 0 }); if (b) { /* scrolls sit between the pinnacles */ } }
    } else { const P = k4 === 2 ? [[w / 2, 0], [w / 2, 0.9], ...curve([w / 2 - 0.15, 1.0], [w * 0.3, 2.3], 0.6), [w * 0.32, 2.35], [w * 0.32, 2.6], ...curve([w * 0.28, 2.65], [w * 0.13, 3.9], 0.45), [w * 0.15, 4.0], [w * 0.02, 4.7]] : [[w / 2, 0], [w / 2, 1.0], [w * 0.36, 1.0], [w * 0.36, 2.1], [w * 0.22, 2.1], [w * 0.22, 3.2], [w * 0.1, 3.2], [w * 0.1, 4.1]]; gableWall(g, P, 0, W, T, -3, 0.12); g.push(0, 0, 0.16); casement(g, 0, 1.3, 1.0, 1.35, T, F, { cap: 1 }); for (const q of [-1, 1]) casement(g, q * 2.1, 1.0, 0.6, 0.9, T, F, { tr: [0] }); g.cyl(0.36, 0.36, 0.1, 14, 0, 2.9, 0, T, { rx: Math.PI / 2 }).cyl(0.25, 0.25, 0.12, 14, 0, 2.9, 0.015, 0x20262c, { rx: Math.PI / 2 }); g.pop(); for (const q of [-1, 1]) g.box(0.3, 0.5, 0.3, q * (w / 2 - 0.2), 1.3, -0.05, T).cone(0.2, 0.8, 6, q * (w / 2 - 0.2), 1.95, -0.05, T); }
    g.pop();
  });
  for (const s of [-1, 1]) { g.push(0, 0, 0, (s * Math.PI) / 2); g.push(0, 0, w / 2); for (const y of [1.9, 5.0]) for (const x of [-2.7, 1.8]) casement(g, x, y, 0.95, 1.35, T, F, {}); g.pop(); g.pop(); }
  return { smoke: [2.5, h + 4.3, -2], near: g.build(), box: [w, d], shadow: true, max: 1300, h: 12 };
}
