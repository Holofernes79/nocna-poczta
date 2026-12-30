import { GB, rng } from './builder.js';

const WOOD = 0x6b4c33, WOOD2 = 0x7d5b3e, DARK = 0x2a2c30, SNOW = 0xe6eefa;

function fenceRails(L, snow) { // post-and-rail; length along z
  const g = new GB();
  for (const z of [-L / 2, 0]) { g.box(0.17, 1.25, 0.17, 0, 0.5, z, WOOD); if (snow) g.box(0.22, 0.09, 0.22, 0, 1.17, z, SNOW); }
  for (const y of [0.42, 0.86]) { g.box(0.09, 0.13, L, 0.1, y, 0, WOOD2); if (snow) g.box(0.11, 0.05, L, 0.1, y + 0.09, 0, SNOW); }
  return { near: g.build(), shadow: true, max: 330 };
}
function pickets(L, h, gap, col, snow) {
  const g = new GB(), n = Math.round(L / gap), r = rng(3);
  for (const y of [h * 0.25, h * 0.72]) g.box(0.05, 0.08, L, -0.05, y, 0, col[0]);
  for (let i = 0; i < n; i++) { const hh = h * (0.93 + r() * 0.12), z = -L / 2 + (i + 0.5) * (L / n), c = col[i % col.length]; g.box(0.035, hh, gap * 0.62, 0, hh / 2, z, c, { rx: (r() - 0.5) * 0.05 }); g.cone(gap * 0.42, gap * 0.5, 4, 0, hh + gap * 0.22, z, snow ? SNOW : c, { sx: 0.12, ry: Math.PI / 4 }); }
  return { near: g.build(), shadow: true, max: 260 };
}
function stoneWall(L) { const g = new GB(), r = rng(6); for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) { const w = L / 6; g.box(0.42 + r() * 0.08, 0.27, w * 0.94, (r() - 0.5) * 0.05, 0.14 + row * 0.28, -L / 2 + (i + 0.5) * w + (row % 2 ? 0.1 : -0.1), [0x9a958a, 0x87837a, 0xaaa598, 0x7c7a74][(r() * 4) | 0]); } g.box(0.56, 0.1, L, 0, 0.9, 0, 0xa8a397); return { near: g.build(), shadow: true, max: 300 }; }
function woodRail(L) { const g = new GB(); for (const z of [-L / 2, 0]) g.box(0.22, 0.95, 0.22, 0.12, 0.35, z, 0x6e5238); g.box(0.12, 0.3, L, -0.02, 0.62, 0, 0x9b7a55); return { near: g.build(), shadow: true, max: 340 }; }
function bridgeRail(L, city) {
  const g = new GB();
  if (city) { for (let i = 0; i < 5; i++) g.box(0.05, 1, 0.05, 0, 0.5, -L / 2 + (i * L) / 5, DARK); g.box(0.09, 0.07, L, 0, 1.02, 0, DARK).box(0.05, 0.05, L, 0, 0.5, 0, DARK); g.box(0.45, 0.3, L, 0, -0.1, 0, 0x8b8578); g.box(0.6, 1.3, L, 0.1, -0.85, 0, 0x7a7266); } else { for (const z of [-L / 2, 0]) g.box(0.16, 1.3, 0.16, 0, 0.45, z, WOOD); g.box(0.1, 0.16, L, 0, 1.02, 0, WOOD2).box(0.08, 0.12, L, 0, 0.55, 0, WOOD2); g.box(0.4, 0.34, L, 0, -0.18, 0, 0x5a4029); }
  return { near: g.build(), shadow: true, max: 420 };
}
function pier() { const g = new GB(); for (const s of [-1, 1]) g.box(0.5, 7, 0.6, s * 3, -3.4, 0, 0x5a4636); g.box(7.6, 0.5, 0.7, 0, -0.62, 0, 0x5a4636); return { near: g.build(), max: 420 }; }

export const LAMP_H = 4.1;
function lampCity(snow) {
  const g = new GB(); g.cyl(0.16, 0.22, 0.5, 8, 0, 0.25, 0, DARK).cyl(0.055, 0.08, 3.3, 8, 0, 2, 0, DARK).cyl(0.1, 0.06, 0.16, 8, 0, 3.66, 0, DARK);
  g.cyl(0.24, 0.15, 0.46, 6, 0, 3.98, 0, 0xffd08a, { glow: 2.4 }); g.cone(0.32, 0.26, 6, 0, 4.34, 0, snow ? SNOW : DARK).cyl(0.03, 0.03, 0.14, 5, 0, 4.5, 0, DARK);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.28; g.beam([Math.cos(a) * 0.16, 3.75, Math.sin(a) * 0.16], [Math.cos(a) * 0.25, 4.22, Math.sin(a) * 0.25], 0.022, DARK); }
  return { near: g.build(), r: 0.2, solid: true, shadow: true, max: 460, lamp: [0, 3.98, 0] };
}
function lampWood(snow) { // carved wooden post with a hanging lantern, arm towards +x
  const g = new GB(); g.box(0.24, 4.6, 0.24, 0, 2.3, 0, 0x4a3323).box(0.32, 0.6, 0.32, 0, 0.3, 0, 0x3e2b1e).box(1.5, 0.15, 0.17, 0.55, 4.3, 0, 0x4a3323).beam([0, 3.5, 0], [0.75, 4.25, 0], 0.11, 0x4a3323);
  if (snow) g.box(1.55, 0.09, 0.22, 0.55, 4.42, 0, SNOW).box(0.3, 0.1, 0.3, 0, 4.65, 0, SNOW);
  g.cyl(0.02, 0.02, 0.2, 4, 1.05, 4.14, 0, DARK).cone(0.27, 0.2, 6, 1.05, 3.98, 0, DARK).cyl(0.2, 0.15, 0.4, 6, 1.05, 3.68, 0, 0xffc878, { glow: 2.4 }).cyl(0.17, 0.17, 0.05, 6, 1.05, 3.46, 0, DARK);
  return { near: g.build(), r: 0.25, solid: true, shadow: true, max: 460, lamp: [1.05, 3.7, 0] };
}
function pole() { const g = new GB(); g.cyl(0.11, 0.16, 8, 7, 0, 4, 0, 0x54402e).box(0.12, 0.14, 2.2, 0, 7.4, 0, 0x4a3828).beam([0, 6.7, 0], [0, 7.35, 0.8], 0.06, 0x4a3828).beam([0, 6.7, 0], [0, 7.35, -0.8], 0.06, 0x4a3828); for (const z of [-0.95, 0.95, 0.3]) g.cyl(0.05, 0.06, 0.18, 6, 0, 7.55, z, 0xdfe6e4); return { near: g.build(), r: 0.22, solid: true, shadow: true, max: 520 }; }
function postRoad() { const g = new GB(); g.box(0.12, 0.95, 0.09, 0, 0.45, 0, 0xf0efe8).box(0.125, 0.2, 0.095, 0, 0.72, 0, 0x202226).box(0.13, 0.12, 0.05, 0, 0.72, 0.03, 0xff5a3a, { glow: 0.5 }); return { near: g.build(), max: 170 }; }
function snowPole() { const g = new GB(); for (let i = 0; i < 6; i++) g.cyl(0.035, 0.035, 0.4, 6, 0, 0.2 + i * 0.4, 0, i % 2 ? 0xd8402c : 0xf4b53c); return { near: g.build(), max: 200 }; }
function bench(snow) { const g = new GB(); for (const z of [-0.7, 0.7]) g.box(0.5, 0.42, 0.09, 0, 0.21, z, DARK).box(0.07, 0.5, 0.09, -0.26, 0.66, z, DARK, { rz: 0.15 }); for (const x of [-0.16, 0, 0.16]) g.box(0.13, 0.05, 1.8, x, 0.45, 0, 0x8a6038); for (const y of [0.66, 0.84]) g.box(0.04, 0.13, 1.8, -0.27 - (y - 0.66) * 0.15, y, 0, 0x8a6038); if (snow) g.box(0.48, 0.08, 1.78, 0, 0.51, 0, SNOW); return { near: g.build(), r: 0.7, solid: true, shadow: true, max: 160 }; }
function mailbox(snow) { // the delivery target, opening faces +x
  const g = new GB(); g.box(0.12, 1.1, 0.12, 0, 0.55, 0, WOOD).box(0.5, 0.4, 0.34, 0.03, 1.25, 0, 0xc42a20).cyl(0.17, 0.17, 0.5, 10, 0.03, 1.45, 0, 0xc42a20, { rz: Math.PI / 2 }).box(0.02, 0.05, 0.22, 0.29, 1.4, 0, 0x1a1a1a).box(0.02, 0.13, 0.2, 0.29, 1.2, 0, 0xf2c14a).box(0.05, 0.3, 0.03, 0, 1.6, 0.2, 0xf2c14a); if (snow) g.box(0.54, 0.08, 0.38, 0.03, 1.65, 0, SNOW); return { near: g.build(), r: 0.3, shadow: true, max: 260 }; }
function signChevron() { const g = new GB(); g.box(0.07, 1.6, 0.07, -0.04, 0.8, -0.8, 0x9aa0a4).box(0.07, 1.6, 0.07, -0.04, 0.8, 0.8, 0x9aa0a4).box(0.04, 0.55, 2.3, 0, 1.35, 0, 0xf4f2ea); for (let i = 0; i < 4; i++) { const z = -0.82 + i * 0.55; g.box(0.02, 0.3, 0.13, 0.03, 1.48, z, 0xd42a22, { rx: 0.7 }).box(0.02, 0.3, 0.13, 0.03, 1.24, z, 0xd42a22, { rx: -0.7 }); } return { near: g.build(), shadow: true, max: 260 }; }
function signTown() { const g = new GB(); g.box(0.06, 2.2, 0.06, -0.03, 1.1, -0.55, 0x9aa0a4).box(0.06, 2.2, 0.06, -0.03, 1.1, 0.55, 0x9aa0a4).box(0.03, 0.55, 1.6, 0, 1.9, 0, 0x1d7a3e).box(0.035, 0.47, 1.52, 0.002, 1.9, 0, 0x2a9650).box(0.04, 0.09, 1.0, 0.004, 1.93, 0, 0xf6f6f0); return { near: g.build(), shadow: true, max: 240 }; }
function signpost() { const g = new GB(); g.box(0.16, 2.5, 0.16, 0, 1.25, 0, WOOD).box(0.07, 0.28, 1.2, 0.08, 2.15, 0.35, WOOD2).box(0.07, 0.28, 1.1, 0.08, 1.75, -0.35, 0x8a6a48).cone(0.16, 0.2, 4, 0, 2.6, 0, WOOD, { ry: Math.PI / 4 }); return { near: g.build(), r: 0.2, solid: true, shadow: true, max: 200 }; }
function woodpile(snow) { const g = new GB(), r = rng(5); for (let row = 0; row < 5; row++) for (let i = 0; i < 9 - (row % 2); i++) g.cyl(0.13, 0.13, 0.9, 7, 0, 0.13 + row * 0.23, -1.05 + i * 0.26 + (row % 2) * 0.13, (x, y, z, ny) => (Math.abs(x) > 0.42 ? 0xc79a62 : 0x6a4a30), { rz: Math.PI / 2, ry: 0 }); if (snow) g.box(1.05, 0.12, 2.5, 0, 1.28, 0, SNOW); return { near: g.build(), r: 1.1, solid: true, shadow: true, max: 150 }; }
function bollard() { const g = new GB(); g.cyl(0.09, 0.13, 0.75, 8, 0, 0.37, 0, 0x23262a).cyl(0.12, 0.12, 0.08, 8, 0, 0.72, 0, 0x34383e); return { near: g.build(), r: 0.16, solid: true, max: 130 }; }
function barrel() { const g = new GB(); g.cyl(0.3, 0.26, 0.45, 10, 0, 0.7, 0, 0x7d5a38).cyl(0.26, 0.3, 0.45, 10, 0, 0.25, 0, 0x7d5a38).cyl(0.31, 0.31, 0.05, 10, 0, 0.48, 0, 0x3a3a3c); g.box(0.6, 0.5, 0.6, 0.75, 0.25, 0.1, 0xa37b4c).box(0.5, 0.4, 0.5, 0.7, 0.7, 0.05, 0xb58c5a, { ry: 0.3 }); return { near: g.build(), r: 0.6, solid: true, shadow: true, max: 130 }; }
function cafe() { const g = new GB(); g.cyl(0.03, 0.03, 2.3, 6, 0, 1.15, 0, 0xd8d2c0); g.cone(1.35, 0.55, 8, 0, 2.4, 0, (x, y, z) => ((Math.floor((Math.atan2(z, x) / Math.PI) * 4 + 8) % 2) ? 0xd8452e : 0xf4ead2)); g.cyl(0.45, 0.45, 0.05, 10, 0, 0.75, 0, 0x8a6038); for (let i = 0; i < 3; i++) { const a = i * 2.1; g.push(Math.cos(a) * 0.85, 0, Math.sin(a) * 0.85, -a); g.box(0.4, 0.05, 0.4, 0, 0.46, 0, 0x6a4a30).box(0.05, 0.9, 0.4, 0.19, 0.45, 0, 0x6a4a30).box(0.05, 0.45, 0.4, -0.19, 0.23, 0, 0x6a4a30); g.pop(); } return { near: g.build(), r: 0.9, solid: true, shadow: true, max: 170 }; }

function boatRow() { const g = new GB(); hull(g, 3.6, 0.65, 0.45, 0x8a5a34, 0xb98a58); g.box(0.3, 0.05, 1.1, -0.6, 0.34, 0, 0xb98a58).box(0.3, 0.05, 1.1, 0.6, 0.34, 0, 0xb98a58); return { near: g.build(), shadow: false, max: 420 }; }
export function hull(g, L, w, h, col, rim) { const n = 8, st = (i) => { const t = i / n, x = (t - 0.5) * L, k = Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)), 0.65); return [x, k * w, h * (1 + 0.45 * Math.abs(t - 0.45) ** 2 * 4)]; }; for (let i = 0; i < n; i++) { const [x0, w0, h0] = st(i), [x1, w1, h1] = st(i + 1); for (const s of [-1, 1]) { const a = [x0, h0, s * w0], b = [x1, h1, s * w1], c = [x1, -h * 0.4, s * w1 * 0.45], d = [x0, -h * 0.4, s * w0 * 0.45]; g.quad(a, b, c, d, col); g.quad([x0, h0 + 0.05, s * w0], [x1, h1 + 0.05, s * w1], b, a, rim); } g.quad([x0, h * 0.35, -w0 * 0.9], [x1, h * 0.35, -w1 * 0.9], [x1, h * 0.35, w1 * 0.9], [x0, h * 0.35, w0 * 0.9], rim); } const [x, W, H] = st(0); g.quad([x, H, -W], [x, H, W], [x, -h * 0.4, W * 0.45], [x, -h * 0.4, -W * 0.45], col); }
function sail() { const g = new GB(); hull(g, 6.5, 1.05, 0.7, 0xf2f2ee, 0xa8743e); g.cyl(0.05, 0.06, 8, 6, 0.3, 4.4, 0, 0xc9a26a); const c = 0xfaf8f0; g.tri([0.2, 8, 0], [0.2, 1.4, 0], [-3, 1.5, 0.5], c, 0, 0.01).tri([0.45, 7.4, 0], [3.1, 1, 0], [0.45, 1.4, 0.35], c, 0, 0.01); return { near: g.build(), max: 1600 }; }
function cutter() { const g = new GB(); hull(g, 9, 1.6, 1.2, 0xb03a2a, 0xf0ead8); g.box(2.2, 1.9, 1.9, -1.8, 1.9, 0, 0xf2efe4).box(2.4, 0.14, 2.1, -1.8, 2.9, 0, 0x2f5f86).box(0.05, 0.6, 1.5, -0.68, 2.2, 0, 0xffd898, { glow: 1 }); g.cyl(0.07, 0.09, 5.5, 6, 0.6, 3.6, 0, 0x7a5a3a).beam([0.6, 5.8, 0], [-3.8, 2.6, 0], 0.03, DARK).beam([0.6, 5.8, 0], [4, 1.8, 0], 0.03, DARK).beam([0.6, 2.2, 0], [3.2, 4.4, 0], 0.09, 0x7a5a3a); return { near: g.build(), max: 1800 }; }
function barge() { const g = new GB(); hull(g, 14, 2.1, 1.3, 0x4a3526, 0x8a6844); g.box(3, 1.7, 2.6, -4, 1.7, 0, 0x7a5a3c).box(3.3, 0.16, 2.9, -4, 2.6, 0, 0x3a2c22); for (const z of [-0.8, 0.8]) g.box(0.6, 0.45, 0.05, -4, 1.9, z > 0 ? 1.32 : -1.32, 0xffd08a, { glow: 1.2 }); g.cyl(0.1, 0.13, 9, 7, 1.5, 5.4, 0, 0x6a4c32).beam([1.5, 9, 0], [6.4, 2, 0], 0.03, DARK).beam([1.5, 9, 0], [-5, 2.6, 0], 0.03, DARK).box(0.12, 0.12, 5, 1.5, 7.4, 0, 0x6a4c32).cyl(0.22, 0.22, 4.6, 7, 1.5, 7.2, 0, 0xcfc4a8, { rx: Math.PI / 2 }); return { near: g.build(), max: 1600 }; }
function jetty() { const g = new GB(), r = rng(2); for (let i = 0; i < 26; i++) g.box(0.44, 0.07, 2, 0.25 + i * 0.48, 0.75, 0, [0x8a6a48, 0x7a5c3e, 0x977650][(r() * 3) | 0]); for (let i = 0; i < 6; i++) for (const z of [-0.95, 0.95]) g.cyl(0.1, 0.11, 3.4, 6, 0.4 + i * 2.4, -0.55, z, 0x5a4430); return { near: g.build(), shadow: true, max: 700 }; }
function groyne() { const g = new GB(), r = rng(9); for (let i = 0; i < 40; i++) { const h = 2 + r() * 0.5 - i * 0.02; g.cyl(0.16, 0.18, h, 6, i * 0.42, h / 2 - 1.5, (r() - 0.5) * 0.08, r() < 0.5 ? 0x4c3a2c : 0x5e4a38); } return { near: g.build(), max: 800 }; }

export const STREET = {
  zerdzie: () => fenceRails(4), zerdzieSnow: () => fenceRails(4, true), sztachety: () => pickets(4, 1.15, 0.2, [0x7a5a3c, 0x6e5036, 0x86664a]), sztachetySnow: () => pickets(4, 1.15, 0.2, [0x5a4230, 0x4e392a, 0x664c38], true), plotek: () => pickets(4, 0.95, 0.17, [0x8a6e50, 0x7a6046, 0x9a7e5e]),
  mur: () => stoneWall(4), balustrada: () => woodRail(4), porecz: () => bridgeRail(4), poreczMiasto: () => bridgeRail(4, true), filar: pier,
  lampaMiejska: () => lampCity(false), lampaMiejskaSnow: () => lampCity(true), lampaDrewniana: () => lampWood(false), lampaDrewnianaSnow: () => lampWood(true),
  slup: pole, pachołek: postRoad, tyczka: snowPole, lawka: () => bench(false), lawkaSnow: () => bench(true), skrzynka: () => mailbox(false), skrzynkaSnow: () => mailbox(true),
  szewron: signChevron, tablica: signTown, drogowskaz: signpost, drewno: () => woodpile(false), drewnoSnow: () => woodpile(true), polerek: bollard, beczki: barrel, parasol: cafe,
  lodka: boatRow, zaglowka: sail, kuter: cutter, barka: barge, pomost: jetty, ostroga: groyne,
};
