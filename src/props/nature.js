import * as THREE from 'three';
import { GB, rng } from './builder.js';

const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

function starCone(r, h, seg, jag, seed) { // conifer layer with ragged skirt
  const g = [], rn = rng(seed), rim = [];
  for (let i = 0; i < seg * 2; i++) { const a = (i / (seg * 2)) * Math.PI * 2, k = i % 2 ? 1 - jag : 1 + rn() * 0.08; rim.push([Math.cos(a) * r * k, i % 2 ? h * 0.1 : -rn() * h * 0.08, Math.sin(a) * r * k]); }
  for (let i = 0; i < rim.length; i++) { const a = rim[i], b = rim[(i + 1) % rim.length]; g.push(0, h, 0, ...b, ...a, ...a, ...b, 0, h * 0.22, 0); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); return geo;
}

function spruce(snow, gold) { // whorls of drooping branch cards around a dark core
  const near = new GB(), far = new GB(), H = 9.8, r = rng(gold ? 5 : 11), dark = gold ? 0x9a6420 : snow ? 0x1c322f : 0x22402a, lite = gold ? 0xe6a840 : snow ? 0x456358 : 0x6f8f4a, tile = snow ? 'spruceSnow' : 'spruce', sway = (yy) => Math.max(0.002, yy - 1) * 0.011;
  near.cyl(0.05, 0.2, H * 0.92, 6, 0, H * 0.46, 0, 0x4a3626);
  const whorls = (g, L, n, wide, seg) => { for (let i = 0; i < L; i++) { const t = i / (L - 1), y = 1.15 + t * (H - 2.0), R = 2.25 * (1 - t) ** 0.85 + 0.42; for (let k = 0; k < n; k++) { const a = i * 2.4 + (k / n) * 6.283 + (r() - 0.5) * 0.35, l = R * (0.84 + r() * 0.3), c = Math.cos(a), s = Math.sin(a), up = 0.12 + t * 0.55, roll = (k % 2 ? 1 : -1) * (0.35 + r() * 0.4), w = l * wide * 0.5 + 0.1, cr = Math.cos(roll), sr = Math.sin(roll), nl = Math.hypot(1, 0.75);
    const b = 0.55 + r() * 0.45; g.card(tile, [c * 0.05, y + (r() - 0.5) * 0.25, s * 0.05], [c * l, up * l, s * l], [-s * w * cr, w * sr, c * w * cr], l * (0.62 - t * 0.15), snow ? 0x8fa0ae : mix(dark, 0x0a120c, 0.45), snow ? 0xffffff : mix(dark, lite, b), [(c * 0.8) / nl, 0.75 / nl, (s * 0.8) / nl], sway(y), seg); } } };
  for (let i = 0; i < 4; i++) near.cone(1.15 * (1 - i * 0.23), 2.9, 6, 0, 2.5 + i * 1.95, 0, snow ? 0x1a2b2c : mix(dark, 0x0a120c, 0.35), { sway: 0.001 });
  whorls(near, 14, 7, 0.95, 2); near.card(tile, [0, H - 1.3, 0], [0, 1.6, 0], [0.32, 0, 0], 0, snow ? 0xc8d4e0 : dark, snow ? 0xffffff : lite, [0, 1, 0], 0.09).card(tile, [0, H - 1.3, 0], [0, 1.6, 0], [0, 0, 0.32], 0, snow ? 0xc8d4e0 : dark, snow ? 0xffffff : lite, [0, 1, 0], 0.09);
  for (let i = 0; i < 3; i++) far.cone(1.5 * (1 - i * 0.28), 3.6, 5, 0, 2.7 + i * 2.5, 0, snow ? 0x4c6066 : mix(dark, lite, 0.12), { sway: 0.001 });
  whorls(far, 7, 5, 1.35, 1);
  const tiny = new GB(); for (let i = 0; i < 3; i++) tiny.add(new THREE.ConeGeometry(1.75 * (1 - i * 0.27), 3.9 - i * 0.3, 5, 1, true), 0, 2.7 + i * 2.35, 0, snow ? mix(0x2c4a4a, 0xe4edf9, 0.36 + i * 0.12) : mix(dark, lite, 0.28 + i * 0.13), { ry: i, sway: 0.001 });
  const cast = new GB(); cast.cyl(0.1, 0.2, 1.7, 5, 0, 0.85, 0, 0); for (let i = 0; i < 5; i++) { const t = i / 4; cast.add(starCone(1.8 * (1 - t * 0.8), 2.4 - t * 0.6, 6, 0.32, i + 3), 0, 0.85 + t * 6.2, 0, 0, { ry: i * 0.83, sway: (y) => Math.max(0, y - 1) * 0.012 }); }
  return { near: near.build(), far: far.build(), tiny: tiny.build(), cast: cast.build(), r: 0.45, shadow: true, tint: snow ? 0.06 : 0.16 };
}

// leafy crown: blobs + many small leaf cards oriented outwards
function leafy({ trunk = 0x5a4130, cols, H = 7, R = 2.6, blobs = 9, cards = 900, birch = false, card = 0.25, branchy = true, seed = 1 }) {
  const near = new GB(), far = new GB(), r = rng(seed * 31 + 7), th = H * (birch ? 0.5 : 0.42);
  const seg = 5; let px = 0, pz = 0;
  for (let i = 0; i < seg; i++) { // slightly bent trunk
    const y0 = (i / seg) * th * 1.35, y1 = ((i + 1) / seg) * th * 1.35, nx = px + (r() - 0.5) * 0.16, nz = pz + (r() - 0.5) * 0.16;
    near.beam([px, y0, pz], [nx, y1 + 0.05, nz], (birch ? 0.2 : 0.36) * (1 - i / seg * 0.55), birch ? (i % 2 ? 0xe9e6dc : 0xd8d4c8) : trunk, {});
    if (birch) near.box(0.13, 0.05, 0.23, px, y0 + 0.25, pz, 0x2b2622);
    px = nx; pz = nz;
  }
  const cs = [];
  for (let i = 0; i < blobs; i++) {
    const a = (i / blobs) * 6.28 * 1.6 + r(), rad = i === 0 ? 0 : R * (0.4 + r() * 0.34), y = birch ? th * 0.9 + (i / blobs) * (H - th) : th + R * 0.3 + (i === 0 ? R * 1.25 : ((i * 5) % blobs) / blobs * R * 1.15), b = (birch ? 0.42 : 0.52) * R * (0.8 + r() * 0.35);
    cs.push([Math.cos(a) * rad * (birch ? 0.6 : 1), y, Math.sin(a) * rad * (birch ? 0.6 : 1), b]);
    if (branchy && i) near.beam([px * 0.6, th * 0.85, pz * 0.6], [cs[i][0] * 0.8, y - 0.2, cs[i][2] * 0.8], birch ? 0.06 : 0.12, birch ? 0xcfcabc : trunk);
  }
  const ymin = Math.min(...cs.map((c) => c[1] - c[3])), ymax = Math.max(...cs.map((c) => c[1] + c[3])), sw = (y) => Math.max(0, y - 1.5) * 0.017;
  const shade = (y, k) => mix(mix(cols[0], cols[1], Math.min(1, Math.max(0, (y - ymin) / (ymax - ymin)))), cols[2], k);
  const cy = cs.reduce((a, c) => a + c[1], 0) / cs.length;
  // sprays of leaves around a dark core; each cluster is lit as one soft ball
  const crown = (g, list, per, size, core) => { for (const [x, y, z, b] of list) { g.blob(b * core, 0, x, y - b * 0.08, z, (a, yy, zz, ny) => mix(cols[0], cols[1], ny > 0 ? 0.25 : 0), { jitter: 0.12, seed: x * 9, sway: sw });
    for (let i = 0; i < per; i++) { const u = 1 - (2 * (i + 0.5)) / per, a = i * 2.4 + x * 3, q = Math.sqrt(1 - u * u), n = [q * Math.cos(a), u, q * Math.sin(a)], R2 = b * (0.74 + r() * 0.3), c = [x + n[0] * R2, y + n[1] * R2 * 0.92, z + n[2] * R2], d = [n[0] + (r() - 0.5) * 1.1, n[1] + (r() - 0.5) * 1.1, n[2] + (r() - 0.5) * 1.1];
      const o = [n[0] * 0.65 + (c[0] / R) * 0.5, n[1] * 0.6 + (c[1] - cy) / R * 0.5 + 0.22, n[2] * 0.65 + (c[2] / R) * 0.5], l = Math.hypot(...o); g.leaves(c, d, b * size * (0.85 + r() * 0.35), r() * 6.28, shade(c[1] + u * b * 0.35, Math.max(0, u) * 0.35 + r() * 0.35), o.map((v) => v / l), sw(c[1]) + 0.012); } } };
  crown(near, cs, birch ? 20 : 26, birch ? 1.05 : 0.98, 0.66);
  far.cyl(0.1, 0.16, th * 1.2, 4, 0, th * 0.6, 0, birch ? 0xd8d4c8 : trunk);
  crown(far, cs.filter((_, i) => i % 2 === 0 || i === 1).map(([x, y, z, b]) => [x * 0.92, y, z * 0.92, b * 1.14]), 9, 1.5, 0.74);
  const tiny = new GB(); tiny.cyl(0.12, 0.17, th * 1.2, 3, 0, th * 0.6, 0, birch ? 0xd8d4c8 : trunk); // distant woods
  for (const i of birch ? [1, 4, 7] : [0, 2, 5, 8]) { const [x, y, z, b] = cs[i % cs.length]; tiny.blob(b * 1.2, 0, x * 0.85, y, z * 0.85, (a, yy, zz, ny) => shade(yy - 0.3 + ny * 0.5, 0.1), { jitter: 0.16, seed: i + 1, sway: 0.001 }); }
  const cast = new GB(); cast.cyl(0.12, 0.2, th * 1.3, 5, 0, th * 0.65, 0, 0); crown(cast, cs.map(([x, y, z, b]) => [x, y, z, b * 0.94]), 8, 1.35, 0.6);
  return { lod: 58, near: near.build(), far: far.build(), tiny: tiny.build(), cast: cast.build(), r: birch ? 0.3 : 0.45, shadow: true, tint: 0.2 };
}

function pine() { // wind-bent Baltic pine: flat crowns built from tufts of needles
  const near = new GB(), far = new GB(), cast = new GB(), tiny = new GB(), r = rng(77); let p = [0, 0, 0]; const N = [];
  for (let i = 0; i < 6; i++) { const q = [p[0] + 0.16 + r() * 0.12, p[1] + 1.0, p[2] + (r() - 0.5) * 0.24]; near.beam(p, [q[0], q[1] + 0.08, q[2]], 0.34 - i * 0.035, i > 2 ? 0xa5613a : 0x6f4a34); p = q; N.push(p); }
  const cr = [[p[0], p[1] + 0.5, p[2], 1.95], [p[0] + 1.9, p[1] - 0.5, 0.7, 1.45], [p[0] - 1.9, p[1] - 0.8, -0.5, 1.5], [p[0] + 0.3, p[1] - 0.1, -1.9, 1.35], [p[0] - 0.4, p[1] - 1.4, 1.8, 1.25], [p[0] + 1.3, p[1] + 0.8, -0.9, 1.1]], tuft = (g, [x, y, z, b], n, k) => { for (let i = 0; i < n; i++) { const u = 0.95 - (1.35 * (i + 0.5)) / n, a = i * 2.4 + x, q = Math.sqrt(Math.max(0, 1 - u * u)), c = Math.cos(a), s = Math.sin(a), l = b * k * (0.8 + r() * 0.35), o = [c * q * l, (u * 0.55 + 0.12) * l, s * q * l], ro = r() * 3.1, w = l * 0.42, sd = [-s * Math.cos(ro) * w, Math.sin(ro) * w, c * Math.cos(ro) * w], h = Math.hypot(c * q * 0.7, 0.8 + u * 0.5, s * q * 0.7); g.card('spruce', [x + c * q * b * 0.25, y + u * b * 0.12, z + s * q * b * 0.25], o, sd, 0.05, 0x2c3a22, mix(0x66803e, 0xa3b162, Math.max(0, u) * 0.7 + r() * 0.3), [(c * q * 0.7) / h, (0.8 + u * 0.5) / h, (s * q * 0.7) / h], 0.04, 1); } };
  cr.forEach((c, i) => {
    const [x, y, z, b] = c; if (i) near.beam(N[3], [x, y - 0.15, z], 0.1, 0x8a5536);
    near.blob(b * 0.62, 0, x, y, z, 0x33452a, { sy: 0.42, jitter: 0.1, seed: i + 2, sway: 0.03 }); tuft(near, c, 34, 1.12); far.blob(b * 0.7, 0, x, y, z, (a, yy, q, ny) => (ny > 0 ? 0x5c7440 : 0x34472a), { sy: 0.45, jitter: 0.1, seed: i, sway: 0.03 }); tuft(far, c, 10, 1.3);
    cast.blob(b * 0.8, 0, x, y, z, 0, { sy: 0.42, sway: 0.03 }); tuft(cast, c, 9, 1.08); tiny.blob(b * 1.02, 0, x, y, z, (a, yy, q, ny) => (ny > 0 ? 0x6f8746 : 0x3f552c), { sy: 0.5, jitter: 0.12, seed: i, sway: 0.001 });
  });
  for (const g of [far, cast, tiny]) g.beam([0, 0, 0], [p[0], p[1], p[2]], 0.26, 0x84533a);
  return { lod: 60, near: near.build(), far: far.build(), cast: cast.build(), tiny: tiny.build(), r: 0.4, shadow: true, tint: 0.14 };
}

function rock(cols, sy, seed, snow) {
  const g = new GB(); g.blob(1, 1, 0, 0.35, 0, (x, y, z, ny) => (snow && ny > 0.55 ? 0xe6eefa : ny > 0.4 ? cols[1] : cols[0]), { sy, jitter: 0.26, seed, glow: -4 });
  if (seed % 2) g.blob(0.5, 1, 0.9, 0.1, 0.3, cols[0], { sy, jitter: 0.25, seed: seed + 5, glow: -4 });
  return { near: g.build(), r: 0.9, blobs: g.blobs, solid: true, shadow: true, tint: 0.1, max: 260 };
}

function crag(seed) { // Jurassic limestone outcrop
  const g = new GB(), r = rng(seed), f = (x, y, z, ny) => (ny > 0.62 ? (Math.sin(x * 3 + z * 5) > 0.3 ? 0xa9b77a : 0xe6e2d4) : ny > 0.1 ? 0xdedacc : 0xb8b4a6);
  for (let i = 0; i < 9; i++) { const h = 2 + r() * 4.6, x = (i - 4) * 1.5 + r(), z = (r() - 0.5) * 3.4; g.blob(1.7 + r() * 0.8, 1, x, h * 0.42, z, f, { sy: h / 2.6, jitter: 0.17, seed: i * 3 + seed, glow: -4 }); }
  for (let i = 0; i < 6; i++) g.blob(0.5 + r() * 0.5, 0, (r() - 0.5) * 16, 0.2, 2.5 + r() * 2.5, f, { jitter: 0.2, seed: i, glow: -4 });
  return { near: g.build(), r: 5.5, blobs: g.blobs, solid: true, shadow: true, tint: 0.04, max: 900 };
}

function bush(cols, seed) {
  const g = new GB(), r = rng(seed);
  for (let k = 0; k < 4; k++) { const b = 0.5 + r() * 0.24, x = (r() - 0.5) * 1.15, z = (r() - 0.5) * 1.15, y = 0.34 + r() * 0.2; g.blob(b * 0.7, 0, x, y, z, cols[0], { sy: 0.85, jitter: 0.15, seed: k + seed, sway: 0.02 });
    for (let i = 0; i < 15; i++) { const u = 1 - (1.5 * (i + 0.5)) / 15, a = i * 2.4 + k, q = Math.sqrt(1 - u * u), n = [q * Math.cos(a), u, q * Math.sin(a)], c = [x + n[0] * b * 0.85, y + u * b * 0.75, z + n[2] * b * 0.85]; g.leaves(c, [n[0] + (r() - 0.5), n[1] + (r() - 0.5), n[2] + (r() - 0.5)], b * 1.05, r() * 6.28, mix(mix(cols[0], cols[1], Math.min(1, 0.35 + c[1] * 0.6)), cols[2], r() * 0.4), [n[0] * 0.8, n[1] * 0.5 + 0.5, n[2] * 0.8], 0.03); } }
  return { near: g.build(), shadow: true, tint: 0.18, max: 170 };
}

function fern(c0, c1, seed) { const g = new GB(), r = rng(seed); for (let k = 0; k < 7; k++) { const a = k * 0.9 + r(), h = 0.75 + r() * 0.45, l = 0.25 + r() * 0.35, x = Math.cos(a) * (0.1 + r() * 0.5), z = Math.sin(a) * (0.1 + r() * 0.5), w = h * 0.62; g.cardUp('fern', [x, -0.08, z], [Math.cos(a) * l, h, Math.sin(a) * l], [-Math.sin(a) * w, 0, Math.cos(a) * w], c0, mix(c1, c0, r() * 0.4), [Math.cos(a) * 0.35, 0.94, Math.sin(a) * 0.35], 0.05); } return { near: g.build(), max: 95, tint: 0.2 }; }
function reeds() {
  const g = new GB(), r = rng(4);
  for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = r() * 0.9, x = Math.cos(a) * q, z = Math.sin(a) * q, h = 1.2 + r() * 1.0, b = r() * 6.28, w = 0.035; g.tri([x - Math.cos(b) * w, -0.4, z - Math.sin(b) * w], [x + Math.cos(b) * w, -0.4, z + Math.sin(b) * w], [x + (r() - 0.5) * 0.4, h, z + (r() - 0.5) * 0.4], i % 3 ? 0x93a04a : 0x6f8238, 0, 0.06); if (i % 4 === 0) g.cyl(0.035, 0.035, 0.24, 5, x, h * 0.95, z, 0x5a3820, { sway: 0.05 }); }
  return { near: g.build(), tint: 0.12, max: 200 };
}

function snowdrift() { const g = new GB(); g.blob(1.3, 2, 0, 0, 0, 0xe4ecf9, { sy: 0.42, jitter: 0.03, seed: 2 }); g.blob(0.8, 2, 1.1, -0.05, 0.3, 0xdbe6f6, { sy: 0.4, jitter: 0.03 }); return { near: g.build(), tint: 0.02, max: 150 }; }
function twig() { const g = new GB(), r = rng(8); for (let i = 0; i < 9; i++) { const a = r() * 6.28, h = 0.5 + r() * 0.7; const e = [Math.cos(a) * 0.4, h, Math.sin(a) * 0.4]; g.beam([0, 0, 0], e, 0.025, 0x4c3b34); g.beam([e[0] * 0.6, h * 0.6, e[2] * 0.6], [e[0] * 1.3, h * 0.95, e[2] * 0.5], 0.018, 0x5a463c); } return { near: g.build(), max: 110 }; }
function bale() { const g = new GB(); g.cyl(0.75, 0.75, 1.25, 16, 0, 0.72, 0, (x, y, z, ny) => (Math.sin(x * 30) > 0.4 ? 0xb58f3c : 0xd9b75a), { rz: Math.PI / 2 }); return { near: g.build(), r: 0.9, solid: true, shadow: true, tint: 0.06, max: 320 }; }
function flowers(cols) { const g = new GB(), r = rng(12); for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * 1.8, z = (r() - 0.5) * 1.8, h = 0.2 + r() * 0.2; g.tri([x - 0.012, 0, z], [x + 0.012, 0, z], [x, h, z], 0x6b8f3a, 0, 0.03); for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.28; g.tri([x, h, z], [x + Math.cos(a) * 0.06, h + 0.03, z + Math.sin(a) * 0.06], [x + Math.cos(a + 1.7) * 0.06, h + 0.03, z + Math.sin(a + 1.7) * 0.06], cols[i % cols.length], 0, 0.03); } } return { near: g.build(), max: 75 }; }

function litter(cols, n, s0) { const g = new GB(), r = rng(21); for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 3.2, z = (r() - 0.5) * 3.2, a = r() * 6.28, s = s0 * (0.7 + r() * 0.7), p = (t, k) => [x + Math.cos(a + t) * s * k, 0.012 + r() * 0.03, z + Math.sin(a + t) * s * k], c = cols[(r() * cols.length) | 0], A = p(0, 1), B = p(1.6, 0.6), C = p(3.14, 1), D = p(4.7, 0.6); g.quad(A, D, C, B, c); } for (let i = 0; i < 9; i++) g.leaves([(r() - 0.5) * 3, 0.014 + i * 0.002, (r() - 0.5) * 3], [(r() - 0.5) * 0.04, 1, (r() - 0.5) * 0.04], s0 * (5 + r() * 3.5), r() * 6.28, cols[(r() * cols.length) | 0], [0, 1, 0], 0); return { near: g.build(), max: 110, tint: 0.1 }; }
function tallGrass(cols) { const g = new GB(), r = rng(31); for (let i = 0; i < 34; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.75, x = Math.cos(a) * q, z = Math.sin(a) * q, h = 0.55 + r() * 0.6, b = r() * 6.28, w = 0.028, lx = Math.cos(a) * 0.22 * r(), lz = Math.sin(a) * 0.22 * r(); g.tri([x - Math.cos(b) * w, -0.05, z - Math.sin(b) * w], [x + Math.cos(b) * w, -0.05, z + Math.sin(b) * w], [x + lx, h, z + lz], cols[i % cols.length], 0, 0.07); if (i % 5 === 0) g.box(0.03, 0.14, 0.03, x + lx, h, z + lz, cols[2], { sway: 0.07 }); } return { near: g.build(), max: 85, tint: 0.14 }; }
export const NATURE = {
  paproc: () => fern(0x2f4a22, 0x86a84a, 3), paprocSucha: () => fern(0x6a4a20, 0xcf9a48, 4), paprocWydma: () => fern(0x6f7a45, 0xb8b878, 6),
  liscie: () => litter([0xb8622a, 0xc98a34, 0x9c4420, 0xa8742e], 12, 0.085), platki: () => litter([0xffd3e2, 0xfbe9ee, 0xf4b6cb], 34, 0.05), piasek: () => { const g = new GB(); g.blob(1.6, 2, 0, -0.1, 0, 0xc4a76c, { sy: 0.16, jitter: 0.03, seed: 4 }); return { near: g.build(), max: 120, tint: 0.03 }; },
  trawa: () => tallGrass([0x6f8c36, 0x8ba044, 0xb0b45c]), trawaSucha: () => tallGrass([0xb98c3e, 0xcfa452, 0xe0bd74]), trawaWydma: () => tallGrass([0x9aa05a, 0xb5b06a, 0xcfc48a]),
  spruceSnow: () => spruce(true), spruce: () => spruce(false), larchGold: () => spruce(false, true),
  maple: () => leafy({ cols: [0xa84c18, 0xe0862a, 0xf4ae4c], seed: 2, R: 2.9, H: 8 }), oakRed: () => leafy({ cols: [0x9c3c1a, 0xd8602a, 0xf28c40], seed: 3, R: 2.7, H: 7 }),
  birchGold: () => leafy({ cols: [0xc58a1e, 0xf3c23c, 0xffe07a], birch: true, seed: 4, R: 2.0, H: 9.5, card: 0.2, cards: 760 }), birch: () => leafy({ cols: [0x55702c, 0x8fa646, 0xbcc566], birch: true, seed: 5, R: 2.0, H: 9.5, card: 0.2, cards: 760 }),
  linden: () => leafy({ cols: [0x3f5c26, 0x76923a, 0xa9b850], seed: 6, R: 2.8, H: 7.6 }),
  cherry: () => leafy({ cols: [0xd9809f, 0xf7bcd0, 0xffe6ee], seed: 7, R: 2.7, H: 6, trunk: 0x4d342c, cards: 900, card: 0.22 }), cherryWhite: () => leafy({ cols: [0xc9cdb8, 0xf4f2ec, 0xffffff], seed: 8, R: 2.3, H: 5.4, trunk: 0x54413a, cards: 900, card: 0.21 }),
  pine,
  rock1: () => rock([0x757a80, 0x979b9c], 0.75, 1), rock2: () => rock([0x6c7076, 0x8f9394], 0.6, 2), rockSnow: () => rock([0x505a69, 0x6d7787], 0.7, 3, true),
  crag1: () => crag(1), crag2: () => crag(6),
  bushGreen: () => bush([0x445f28, 0x7a953c, 0xacb856], 2), bushRed: () => bush([0x8c2a18, 0xcf5a22, 0xf59a3a], 3), bushSand: () => bush([0x5c7040, 0x8c9a58, 0xb9bd7c], 4),
  reeds, snowdrift, twig, bale,
  flowersMix: () => flowers([0xffffff, 0xffe04a, 0xffffff, 0xe86aa0, 0x8aa4ff]),
};
