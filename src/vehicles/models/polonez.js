import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GB } from '../../props/builder.js';
import { axles } from '../specs.js';
import { PB, loft, curve, creased, round, rect, inset, dense, range, arc, V3 } from '../panel.js';

/*
 * FSO Polonez MR'78. Every number below is a pixel read off the owner's reference sheet:
 * z = side view (nose left, ground at y 723), x = distance from the centre line in the front and rear views.
 */
const TRIM = 0x292b2d, RUB = 0x34383a, DARK = 0x0e0f10, SEAM = 0x140c0b, CHR = 0xd9dde0, SEAT = 0x4d4a46, SEAT2 = 0x5b5751, LINER = 0x3c3b39;

export function buildPolonez(s, color) {
  const [zf, zr] = axles(s), k = (zf - zr) / 714, kx = 0.00358, Z = (p) => zf - (p < 361 ? (p - 361) * 1.044 : p > 1075 ? 714 + (p - 1075) * 1.044 : p - 361) * k, Y = (p) => (723 - p) * k * 1.003, M = { kx, Y, Z };
  const paint = new PB(), matte = new PB(), chrome = new PB(), glass = new PB(), mg = new GB(), cg = new GB(), L = { head: new PB(), tail: new PB(), amber: new PB(), rev: new PB(), fog: new PB() };
  const pair = (f) => { f(1); f(-1); };

  // ---------------------------------------------------------------- side surface
  const prof = creased([[318, 148], [330, 154], [340, 159], [400, 181], [440, 195.5], [461, 203], [468, 208.4], [475, 214.1], [481, 219], [490, 221.5], [510, 224], [535, 227], [556, 228], [562, 226.5], [578, 222], [600, 213.5], [612, 208], [629, 205], [656, 199], [670, 194]], [461, 481, 556]);
  const plan = curve([[150, 0.845], [175, 0.875], [200, 0.905], [250, 0.947], [300, 0.967], [400, 0.988], [520, 1], [1000, 1], [1120, 0.988], [1200, 0.968], [1260, 0.943], [1300, 0.915], [1335, 0.86]]);
  const crease = curve([[190, 503], [240, 493], [300, 487], [400, 482], [500, 481], [900, 481], [1200, 482.5], [1310, 485]]), bell = curve([[425, 0], [470, 1], [500, 1], [553, 0]]);
  const q2y = (z, q) => q + (crease(z) - 481) * bell(q), y2q = (z, y) => { let q = y; for (let i = 0; i < 7; i++) q = y - (crease(z) - 481) * bell(q); return q; };
  const wq = (z, q) => prof(q) * plan(z), side = (z, y) => wq(z, y2q(z, y));
  const S = (z, y) => [side(z, y) * kx, Y(y), Z(z)], Sq = (z, q) => { const y = q2y(z, q); return [wq(z, q) * kx, Y(y), Z(z)]; };
  const sidePatch = (G, poly, col, o = {}) => { const f = (p) => dense(p, 14, true).map(([z, y]) => [z, y2q(z, y)]); G.patch(Sq, f(poly), col, { mirror: 1, out: [1, 0, 0], folds: [461, 481, 556], eps: 0.3, us: range(200, 1310, o.du || 22), vs: o.vs || [370, 415, 440, 461, 468, 475, 481, 490, 510, 535, 556, 562, 578, 600], ...o, holes: (o.holes || []).map(f) }); };

  // ---------------------------------------------------------------- upper surfaces
  const bulge = (x, z) => { const t = Math.min(1, Math.max(0, (80 - Math.abs(x)) / 8)), m = Math.min(1, Math.max(0, (z - 250) / 120)); return -1.6 * t * t * (3 - 2 * t) * m; };
  const bonnetRows = [[196, 503, 185, 497.5, 0.35, 0.93], [203, 496.5, 191, 489.8, 0.35, 0.93], [224, 490, 216, 482.8, 0.35, 0.93], [300, 477.5, 293, 470, 0.4, 0.93], [368, 467, 361, 460.5, 0.45, 0.93], [430, 460, 408, 456, 0.5, 0.93], [462, 456.5, 430, 453.5, 0.6, 0.93]];
  const bonnet = loft(bonnetRows, side, { ...M, bump: bulge }), cowl = loft([[462, 456.5, 430, 453.5, 0.6, 0.93], [500, 451, 461, 447, 0.8, 0.95]], side, M), screen = loft([[500, 451, 461, 447, 1, 0.97], [645, 339, 627, 333, 1, 0.97]], side, M);
  const roof = loft([[645, 339, 627, 333, 1, 0.9], [660, 337.5, 645, 327, 0.6, 0.9], [700, 337.5, 690, 322.5, 0.42, 0.9], [760, 338, 755, 320, 0.38, 0.9], [860, 339, 860, 320, 0.38, 0.9], [940, 341, 940, 322.5, 0.38, 0.9], [1010, 343.5, 1010, 326.5, 0.4, 0.9], [1044, 346, 1046, 335, 0.55, 0.9]], side, M);
  const hatch = loft([[1044, 346, 1046, 335, 0.55, 0.9], [1062, 354, 1066, 344, 0.5, 0.9], [1150, 398, 1150, 387.5, 0.42, 0.9], [1252, 453, 1258, 444.5, 0.42, 0.9], [1283, 470, 1286, 457, 0.42, 0.9], [1296, 480, 1302, 470, 0.5, 0.92], [1301, 488, 1309, 482, 0.6, 0.94]], side, M);
  const UP = [0, 1, 0.2], RS = [0, 0.13, 0.27, 0.4, 0.55, 0.7, 0.82, 0.9, 0.93, 0.955, 0.975, 0.99, 1], strip = (G, f, z0, z1, col, nz, rs = RS, o = {}) => G.grid(f, rs.map((r) => (z) => r * f.edge(z)), o.zs || range(z0, z1, (z1 - z0) / nz), col, { mirror: 1, out: UP, ...o });
  const BZ = [185, 188, 191, 196, ...range(203, 430, 227 / 14)]; strip(paint, bonnet, 185, 430, color, 16, [0, 0.2, 0.355, 0.375, 0.395, 0.415, 0.55, 0.7, 0.85, 0.93, 0.955, 0.975, 0.99, 1], { zs: BZ }); strip(paint, cowl, 430, 461, color, 3); strip(paint, roof, 627, 1046, color, 22);
  const line = (f, x, a, b, n, w = 0.0055) => paint.trim(f, range(a, b, (b - a) / n).map((z) => [typeof x === 'function' ? x(z) : x, z]), w, 0.0012, SEAM, { mirror: 1, out: UP });
  line(bonnet, (z) => 188.5 + 9.5 * ((z - 185) / 245) ** 0.8 - 1.2, 186, 430, 12); paint.trim(bonnet, range(0, 197, 20).map((x) => [x, 429.6]), 0.0055, 0.0012, SEAM, { mirror: 1, out: UP });

  // windscreen, rubber and bright strip
  const wsEdge = (z, d) => screen.edge(z) - d, wsPoly = (d, dz) => { const a = [], zs = range(461 + dz, 627 - dz, 12); for (const x of [0, 40, 80, 120, 155]) a.push([x, 461 + dz]); for (const z of zs) a.push([wsEdge(z, d), z]); for (const x of [120, 80, 40, 0]) a.push([x, 627 - dz]); return a; };
  glass.patch(screen, wsPoly(5, 3), 0xffffff, { mirror: 1, out: UP, us: [30, 60, 90, 120, 150, 170], vs: range(461, 627, 24), h: -0.004 });
  matte.trim(screen, wsPoly(4.5, 4.5), 0.032, 0.006, DARK, { mirror: 1, out: UP }); chrome.trim(screen, wsPoly(5.2, 5.4), 0.011, 0.0095, CHR, { mirror: 1, out: UP });

  // tailgate with its glass
  const gx = curve([[1066, 137], [1150, 143], [1248, 150]]), hg = round([[-137, 1066], [137, 1066], [149.5, 1250], [-149.5, 1250]], 14, 5), half = (p) => { const o = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[0] >= 0) o.push(a); if ((a[0] < 0) !== (b[0] < 0)) { const t = a[0] / (a[0] - b[0]); o.push([0, a[1] + (b[1] - a[1]) * t]); } }); return o; };
  { const o = { mirror: 1, out: [0, 1, -0.6] }, rs = [0, 0.2, 0.4, 0.6, 0.75, 0.86, 0.9, 0.93, 0.955, 0.975, 0.99, 1]; paint.grid(hatch, rs.map((q) => (z) => q * hatch.edge(z)), [1046, 1054, 1062, 1070], color, o).grid(hatch, rs.map((q) => (z) => q * hatch.edge(z)), [1246, 1256, 1266, 1276, 1284, 1290, 1296, 1300, 1304, 1309], color, o); const m = (q) => (z) => { const a = gx(z) - 3; return a + (hatch.edge(z) - a) * q; }; paint.grid(hatch, [0, 0.35, 0.6, 0.72, 0.82, 0.9, 0.96, 1].map(m), range(1070, 1246, 16), color, o); }
  const hgD = dense(hg, 12, true); glass.patch(hatch, hgD, 0xffffff, { out: [0, 1, -0.6], us: range(-150, 150, 40), vs: range(1066, 1250, 26), h: -0.004 });
  matte.trim(hatch, inset(hg, 2), 0.036, 0.006, DARK, { closed: 1, out: [0, 1, -0.6] }); chrome.trim(hatch, inset(hg, 3.2), 0.0095, 0.0092, CHR, { closed: 1, out: [0, 1, -0.6] });
  for (let i = 0; i < 15; i++) { const z = 1084 + i * 10.6, w = gx(z) - 14; matte.trim(hatch, [[-w, z], [w, z]], 0.0022, 0.0004, 0x6d4a2e, { out: [0, 1, -0.6], base: -0.007, step: 60 }); }
  const cut = curve([[1046, 149], [1290, 183.5], [1309, 191]]); line(hatch, cut, 1047, 1300, 16); paint.trim(hatch, range(0, 150, 15).map((x) => [x, 1047]), 0.0055, 0.0012, SEAM, { mirror: 1, out: UP }); matte.pad(hatch, rect(-6, 1050, 6, 1056, 2), 0.008, DARK, { out: UP });

  // ---------------------------------------------------------------- side panels
  const arch = (c, a, b) => { const p = (y, s) => { const q = Math.asin((640 - y) / 99); return s < 0 ? Math.PI + q : 2 * Math.PI - q; }; return arc(c, 640, 99, p(a, -1), p(b, 1), 26); };
  const F = arch(361, 617, 629), R = arch(1075, 629, 612), ed = (f, zs) => zs.map((z) => [f.ze(z), f.ye(z)]), top = [...ed(bonnet, BZ), ...ed(cowl, range(430, 461, 10.4)).slice(1), ...ed(roof, range(627, 1046, 419 / 22)), ...ed(hatch, [1054, 1062, ...range(1070, 1246, 16), 1256, 1266, 1276, 1284, 1290, 1296, 1300, 1304, 1309])], up = [[185, 503], [500, 451], [645, 339], [700, 337.5], [860, 339], [1044, 346], [1062, 354], [1150, 398], [1252, 453]];
  const shell = [...top, [1301, 552], [1281, 598], ...[...R].reverse(), ...[...F].reverse(), [207, 609], [196, 600]];
  const win = (p, R) => (d) => round(inset(p, d), R.map((x) => Math.max(0.8, x - d)), 3), wf = win([[521, 462], [660, 343.5], [792, 343], [781, 461]], [5, 9, 6, 5]), wr = win([[803, 461], [807, 343.5], [963, 346], [1047, 460]], [5, 6, 7, 7]);
  sidePatch(paint, shell, color, { holes: [wf(2), wr(2)] });
  const liner = [...up.slice(1), [1240, 560], [1172, 560], [1172, 500], [978, 500], [978, 640], [470, 640], [470, 500]]; matte.patch(Sq, dense(liner, 30, true).map(([z, y]) => [z, y2q(z, y)]), (z, q) => (q > 462 ? LINER : 0x6a6761), { mirror: 1, out: [-1, 0, 0], us: range(470, 1240, 50), vs: [400, 461, 481, 560], h: 0.03, holes: [wf, wr].map((w) => w(4).map(([z, y]) => [z, y2q(z, y)])) });
  for (const w of [wf, wr]) { glass.patch(S, w(1), 0xffffff, { mirror: 1, h: -0.012, us: range(520, 1050, 40), vs: [380, 420] }); matte.trim(S, w(5.4), 0.018, 0.003, DARK, { mirror: 1, closed: 1 }); chrome.trim(S, w(2.2), 0.0185, 0.0075, CHR, { mirror: 1, closed: 1 }); }
  { const a = [968.5, 349], b = [972, 459]; matte.trim(S, [a, b], 0.031, 0.006, DARK, { mirror: 1, base: -0.004 }); chrome.trim(S, [[964.6, 347], [968, 459]], 0.006, 0.0085, CHR, { mirror: 1 }); chrome.trim(S, [[972.8, 354], [976, 459]], 0.006, 0.0085, CHR, { mirror: 1 }); }
  // black louvre panel on the rear pillar
  const lou = round([[968, 346], [1002, 347], [1117, 449], [1110, 461], [1051, 461]], [2, 3, 8, 4, 2], 3); matte.pad(S, lou, 0.004, TRIM, { mirror: 1, b: 1.2, vs: [380, 420] });
  for (let i = 0; i < 6; i++) { const y = 416 + i * 7, a = 1022 + i * 5.1, b = 1074 + i * 7.1; matte.trim(S, [[a, y], [b, y + 0.6]], 0.0125, 0.0092, 0x35383a, { mirror: 1, base: 0.001 }); matte.trim(S, [[a, y + 3.6], [b, y + 4.2]], 0.01, 0.002, 0x050505, { mirror: 1, base: 0.004 }); }
  // drip rail
  matte.trim(S, [[648, 341], [660, 339], [760, 339.5], [860, 340.5], [940, 342.5], [1044, 347]], 0.02, 0.008, DARK, { mirror: 1 }); chrome.trim(S, [[655, 338.6], [760, 338.2], [860, 339.2], [940, 341.2], [1046, 346]], 0.014, 0.0145, CHR, { mirror: 1 });

  // shut lines
  const seam = (pts, w = 0.0058) => paint.trim(S, pts, w, 0.0012, SEAM, { mirror: 1, step: 8 });
  seam([[503, 451], [518, 463], [516, 481], [510, 505], [508, 530], [508, 560], [511, 595], [516, 629]]); seam([[792, 463], [790, 510], [789, 560], [790, 600], [792, 629]]); seam([[1049, 463], [1048, 482], [1046, 500], [1040, 517], [1027, 530], [1008, 540], [994, 553], [983, 571], [974, 592], [968, 612], [965, 629]]); seam([[792, 343], [797, 400], [792, 463]].map(([z, y]) => [z + 0.5, y]), 0.004);
  // bright line of the belt: a soft pressed edge
  paint.trim(S, [[512, 463.6], [780, 463.6], [1046, 463.6]], 0.004, 0.0011, SEAM, { mirror: 1 });

  // rub strips
  for (const [a, b, c, d] of [[230, 230, 300, 292], [430, 422, 505, 505.5], [513, 513.5, 786, 786.5], [794, 794.5, 1006, 998], [1144, 1150, 1262, 1264]]) matte.pad(S, [[a, 559.5], [c, 559.5], [d, 577], [b, 577]].map((p) => p), 0.0095, RUB, { mirror: 1, b: 2.4, us: range(a, c, 22), top: RUB });
  // door handles
  for (const [a, b] of [[735, 488], [986, 485.5]]) { chrome.pad(S, rect(a, b, a + 41, b + 20, 3), 0.007, CHR, { mirror: 1, b: 1.4 }); matte.pad(S, rect(a + 6, b + 4.6, a + 37, b + 15.6, 1.6), 0.0074, DARK, { mirror: 1, b: 0.2 }); matte.pad(S, rect(a + 12, b + 5, a + 37, b + 12.4, 1.2), 0.012, TRIM, { mirror: 1, b: 0.8 }); chrome.pad(S, arc(a + 9, b + 10, 2, 0, 5.6, 7), 0.0095, 0xa8acb0, { mirror: 1, b: 0.3, step: 4 }); }
  // side repeater
  matte.pad(S, round([[214, 513], [226, 512], [233.4, 542], [221, 543]], 1.6), 0.006, DARK, { mirror: 1, b: 0.8 }); L.amber.pad(S, round([[216, 515], [224.4, 514.2], [231, 540], [222.6, 541]], 1), 0.0105, 0xc4600c, { mirror: 1, b: 1 });
  // fuel flap (right-hand side in the sheet's drawing is mirrored on both views; it stays on one side)
  { const f1 = (z, y) => { const p = S(z, y); return [p[0], p[1], p[2]]; }; paint.trim(f1, round([[1200, 497], [1251, 497.5], [1249, 533], [1202, 533.5]], 4), 0.005, 0.0012, SEAM, { closed: 1 }); chrome.pad(f1, arc(1243, 512, 3, 0, 5.7, 9), 0.004, CHR, { b: 0.6, step: 4 }); }

  // ---------------------------------------------------------------- sills, valances, arches, underbody
  sidePatch(matte, [[460, 628.5], [976, 628.5], [975, 655], [463, 655]], TRIM, { vs: [642] }); sidePatch(matte, [[207, 608.6], [265, 616.6], [264, 640], [246, 651], [212, 629], [200, 607]], TRIM); sidePatch(matte, [[1172, 611.6], [1282, 597.6], [1277, 621], [1240, 640], [1174, 655]], TRIM);
  seam([[460, 629], [976, 629]], 0.006);
  for (const c of [361, 1075]) { // pressed flare around the opening
    const a0 = Math.PI + 0.86, a1 = Math.PI * 2 - 0.86, o = arc(c, 640, 116, a0, a1, 22), i = arc(c, 640, 99, a0 - 0.12, a1 + 0.12, 22).reverse(); paint.pad(S, [...o, ...i], 0.009, color, { mirror: 1, b: 3.5, step: 30, h0: 0 });
  }
  for (const c of [361, 1075]) { // rolled lip and wheel housing
    const P = arc(c, 640, 99, Math.PI * 0.97, Math.PI * 2.03, 30); matte.trim(S, P.filter((p) => p[1] < 652), 0.012, 0.004, DARK, { mirror: 1, step: 20 });
    for (let i = 0; i < P.length - 1; i++) { const a = S(...P[i]), b = S(...P[i + 1]), xi = 0.5; matte.flat(a, b, [xi, b[1], b[2]], [xi, a[1], a[2]], 0x0a0a0b, [0, -1, 0], 1); } const hub = [0.5, Y(640), Z(c)]; for (let i = 0; i < P.length - 1; i++) { const a = [0.5, Y(P[i][1]), Z(P[i][0])], b = [0.5, Y(P[i + 1][1]), Z(P[i + 1][0])]; matte.tri([a, b, hub], [[1, 0, 0], [1, 0, 0], [1, 0, 0]], 0x070708, 1); }
  }
  const slab = (a, b, y0, y1, w, c) => mg.box(w * 2 * kx, Y(y0) - Y(y1), Z(a) - Z(b), 0, (Y(y0) + Y(y1)) / 2, (Z(a) + Z(b)) / 2, c); slab(464, 972, 640, 661, 180, 0x141516); slab(500, 930, 655, 668, 120, 0x111213); slab(205, 1180, 612, 652, 136, 0x101112); slab(215, 262, 600, 650, 180, 0x121314); slab(1178, 1275, 596, 622, 180, 0x121314); slab(1180, 1262, 620, 646, 92, 0x1a1b1c);
  mg.cyl(0.055, 0.055, 0.13, 16, 0, Y(664), zr, 0x161718, { rx: Math.PI / 2, smooth: 1 }).beam([-0.6, Y(645), zr], [0.6, Y(645), zr], 0.06, 0x131415).beam([-0.6, Y(668), zf], [0.6, Y(668), zf], 0.045, 0x131415); pair((q) => mg.cyl(0.03, 0.03, 0.2, 10, q * 0.51, Y(652), zr - 0.12, 0x1b1c1d));

  // ---------------------------------------------------------------- nose
  const corner = (x, a, r) => { const t = Math.max(0, (Math.abs(x) - a) / r); return 22 * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, t) ** 2))); }, face = (z0) => (x, y) => { const X = Math.min(208, Math.abs(x)); return [x * kx, Y(y), Z(z0 + 8.5 * (X / 187) ** 2 + corner(X, 190, 19))]; }, FW = [0, 0, 1], sweepF = (z0, x1, r, z1) => { const p = []; for (const x of range(0, x1, 22)) p.push([x * kx, Z(z0 + 8.5 * (x / 187) ** 2)]); const zc = z0 + 8.5 * (x1 / 187) ** 2; for (let i = 1; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; p.push([(x1 + r * Math.sin(a)) * kx, Z(zc + r * 1.5 * (1 - Math.cos(a)))]); } if (z1) p.push([(x1 + r + 1.5) * kx, Z(z1)]); return p; };
  const fc = face(180), at = (f, x, y, h = 0) => { const p = f(x, y); return [p[0], p[1], p[2] + h]; };
  { // black lip over the grille
    const p = sweepF(167, 186, 14, 199), sc = [[24, 497], [13, 498.5], [3, 503], [0, 506.5], [3, 511.5], [9, 514.5], [30, 515]].map(([d, y]) => [d * k, Y(y)]); matte.sweep(p, sc, (i) => (i < 2 ? 0x343739 : TRIM), { mirror: 1, cz: 0 });
  }
  // grille board, side pieces and the mesh
  matte.patch(face(190), rect(-190, 512, 190, 582), DARK, { out: FW, us: range(-190, 190, 38) });
  pair((q) => { matte.pad(fc, rect(q > 0 ? 86 : -188, 516, q > 0 ? 188 : -86, 569, 3), 0.004, 0x191a1c, { out: FW, b: 1, h0: -0.03 }); });
  { const g = face(184); for (let i = 0; i <= 26; i++) { const x = -81 + i * (162 / 26); mg.box(0.0045, 51 * k, 0.012, ...at(g, x, 543.5), 0x2b2d2f); } for (let i = 0; i <= 8; i++) for (const [a, b] of [[-81, -40], [-40, 0], [0, 40], [40, 81]]) mg.beam(at(g, a, 519 + i * 6.1), at(g, b, 519 + i * 6.1), 0.004, 0x303234); matte.trim(face(181), rect(-83, 517, 83, 569, 2), 0.012, 0.006, TRIM, { closed: 1, out: FW });
    for (const y of [540.6, 545.6]) pair((q) => { for (const [a, b] of [[17, 50], [50, 81]]) mg.beam(at(face(178.5), q * a, y), at(face(178.5), q * b, y), 0.0085, 0xc6cacc); });
    const e = at(face(176), 0, 543); cg.add(new THREE.TorusGeometry(0.0475, 0.0058, 8, 32), ...e, CHR, { smooth: 1 }); mg.box(0.0075, 0.088, 0.008, e[0], e[1], e[2], 0xc6cacc).box(0.088, 0.0075, 0.008, e[0], e[1], e[2], 0xc6cacc).cyl(0.046, 0.046, 0.012, 28, e[0], e[1], e[2] - 0.012, 0x131416, { rx: Math.PI / 2 }); }
  // twin round headlamps
  const lens = (G, x, y, z, r) => { const f = (a, b) => [x + a * r, y + b * r, z + 0.016 * (1 - a * a - b * b)], o = { out: FW, eps: 0.01 }, C = (q, n = 32) => arc(0, 0, q, 0, 6.2832 * (1 - 1 / n), n - 1); G.patch(f, C(1, 40), (a, b) => (Math.floor((a + 1) * 11) % 2 ? 0xc3c6c4 : 0x9ea4a6), { ...o, us: range(-0.91, 0.91, 0.0909), vs: [0] }); G.patch(f, C(1, 40), 0x81878a, { ...o, holes: [C(0.9, 40)], h: 0.0008 }); G.patch(f, C(0.33), 0x5a6063, { ...o, holes: [C(0.24)], h: 0.0008 }); G.patch(f, C(0.24, 20), 0x9da2a4, { ...o, h: 0.0012 }); for (const v of [-0.36, 0.42]) G.trim(f, [[-0.82, v], [0.82, v]], 0.0022, 0.001, 0x7b8184, { ...o, step: 0.3 }); };
  pair((q) => { for (const x of [111.5, 159.5]) { const p = at(face(177.5), q * x, 543), r = 0.071; cg.add(new THREE.TorusGeometry(r + 0.0035, 0.0055, 8, 36), ...p, 0xc8ccd0, { smooth: 1 }); mg.add(new THREE.TorusGeometry(r + 0.012, 0.007, 8, 36), p[0], p[1], p[2] - 0.004, 0x08090a, { smooth: 1 }); lens(L.head, p[0], p[1], p[2] - 0.004, r); } });
  chrome.trim(fc, round([[-188.5, 524], [-188.5, 572], [188.5, 572], [188.5, 524]], [0, 11, 11, 0], 5), 0.0085, 0.008, CHR, { out: FW, base: 0.004 });
  // corner indicators
  pair((q) => { const X = (a) => q * a, P = (a, b, c, d) => (q > 0 ? [a, b, c, d] : [a, b, c, d]).map(([x, y]) => [X(x), y]); const f = face(179); matte.pad(f, P([188.8, 516], [207.4, 516], [207.8, 558], [188.8, 556]), 0.004, DARK, { out: [q * 0.5, 0, 1], b: 0.4, step: 5, h0: -0.03 }); L.head.pad(f, P([190.2, 518], [205.6, 518], [206.6, 535], [190.2, 535]), 0.012, 0xb4b3ab, { out: [q * 0.5, 0, 1], b: 0.8, step: 4 }); L.amber.pad(f, P([190.2, 536.4], [206.8, 536.4], [207.2, 555], [190.2, 553.4]), 0.012, 0xc25a0a, { out: [q * 0.5, 0, 1], b: 0.8, step: 4 }); });
  // front bumper
  const mix = (a, b, t) => a + (b - a) * t, bump = (p, C, top) => matte.sweep(p, (i) => C(Math.min(1, Math.max(0, (Math.abs(p[i][0]) / kx - 180) / 14))).map(([d, y]) => [d * k, Y(y)]), (i) => (i < 1 ? 0x3d4042 : i === 1 ? 0x373a3c : i === 2 ? 0x2c2f31 : TRIM), { mirror: 1 });
  const pf = sweepF(153, 193, 14, 207); bump(pf, (t) => [[22, mix(577, 551, t)], [8, mix(579, 563, t)], [7, mix(580.5, 575, t)], [0, 575.5 + mix(5.5, 0, t)], [0, 586], [7, 607], [22, 617], [44, 626]]); chrome.sweep(pf.slice(0, -1), [[4, 583.6], [-1.6, 583.8], [-2, 586.4], [-1.6, 589.8], [4, 590]].map(([d, y]) => [d * k, Y(y)]), CHR, { mirror: 1 });
  sidePatch(matte, [[199, 550.5], [230, 550.5], [230, 577.5], [206, 577.5], [212, 622], [196, 612]], RUB, { h: 0.006, du: 10 });
  matte.patch(face(192), [[-196, 606], [196, 606], [186, 643], [176, 648], [150, 656], [-150, 656], [-176, 648], [-186, 643]], 0x18191b, { out: FW, us: range(-190, 190, 38) });
  // fog lamps
  pair((q) => { const p = at(face(188), q * 149, 636.5); mg.add(new RoundedBoxGeometry(0.187, 0.094, 0.07, 3, 0.02), ...p, 0x26282a, { smooth: 1 }); const P = rect(q * 149 - 24.6, 624.4, q * 149 + 24.6, 648.8, 5, 4), f = face(177); chrome.pad(f, P, 0.006, 0xb9bdc0, { out: FW, b: 1.4, h0: -0.03, step: 8, holes: [inset(P, 3)] }); const I = inset(P, 3.2); L.fog.patch(f, dense(I, 5, true), (x, y) => (Math.abs(x - q * 149) < 9 && Math.abs(y - 635) < 5 ? 0xcfcbbb : Math.floor((x + 400) / 2.6) % 2 ? 0xb9b4a2 : 0x98947f), { out: FW, h: 0.001, us: range(q * 149 - 21, q * 149 + 21, 2.6), vs: [630, 640] }); mg.box(0.02, 0.05, 0.03, p[0], p[1] + 0.055, p[2] - 0.01, DARK); });
  const plateFrame = (f, x0, y0, x1, y1, out) => { matte.pad(f, rect(x0, y0, x1, y1, 3), 0.006, 0x4a4d4d, { out, b: 0.8, h0: -0.03 }); chrome.trim(f, rect(x0 + 1.4, y0 + 1.4, x1 - 1.4, y1 - 1.4, 2.5), 0.007, 0.009, 0x9fa3a5, { out, closed: 1 }); };
  const plates = [];
  { const f = (x, y) => [x * kx, Y(y), Z(180)]; plateFrame(f, -70, 622.5, 70, 654.5, FW); plates.push([0, Y(638.5), Z(180) + 0.004, 1]); }

  // bonnet vent
  { const v = (x, z) => bonnet(x, z), P = round([[-61, 369], [61, 369], [71, 417], [-71, 417]], 6, 4), H = round([[-54, 375], [54, 375], [59, 404], [-59, 404]], 3, 3); matte.pad(v, P, 0.017, 0x2a2d2e, { out: UP, b: 5, hb: 0.6, holes: [H], vs: [375, 404], us: range(-60, 60, 30) }); matte.patch(v, H, 0x040404, { out: UP, h: 0.003 }); for (let i = 1; i < 15; i++) { const x = -57 + i * 7.6; matte.trim(v, [[x * 0.95, 375], [x * 1.02, 404]], 0.0065, 0.014, 0x484c4e, { out: UP }); } }
  // washer jets and wipers
  const solve = (f, x, y, a, b) => { for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(x, m)[1] < Y(y)) a = m; else b = m; } return (a + b) / 2; }, on = (f, x, z, h) => { const p = f(x, z), e = 0.5, n = V3.unit(V3.cross(V3.sub(f(x, z + e), f(x, z - e)), V3.sub(f(x + e, z), f(x - e, z)))); return V3.off(p, n[1] > 0 ? n : n.map((t) => -t), h); };
  for (const x of [-68, 66]) mg.cyl(0.008, 0.011, 0.018, 8, ...on(cowl, x, 442, 0.006), DARK);
  const WP = [], wipe = (f, px, pz, ex, ez, b0, b1) => { const a = on(f === screen ? cowl : f, px, pz, 0.012), b = on(f, ex, ez, 0.022), m = V3.off(a, V3.sub(b, a), 0.5); m[1] += 0.006; if (f === screen) { WP.push({ a, m, b, c: 0x131415, cap: 0x101112, r: 0.016, blade: Array.from({ length: 6 }, (_, i) => on(f, mix(b0[0], b1[0], i / 5), mix(b0[1], b1[1], i / 5), 0.007)) }); return; } mg.cyl(0.017, 0.02, 0.034, 12, a[0], a[1] - 0.006, a[2], 0x101112, { smooth: 1 }).beam(a, m, 0.016, 0x131415).beam(m, b, 0.011, 0x131415); const n = 5; for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, P = (t) => [mix(b0[0], b1[0], t), mix(b0[1], b1[1], t)], c = on(f, ...P(t0), 0.007), d = on(f, ...P(t1), 0.007), e = on(f, ...P(t0), 0.017), g = on(f, ...P(t1), 0.017); mg.beam(c, d, 0.009, 0x0c0c0d); if (i > 0 && i < n - 1) mg.beam(e, g, 0.009, 0x17181a); } };
  const sz = (x, y) => solve(screen, x, y, 461, 627); wipe(screen, -33, 449, -124, sz(-124, 428), [-180, sz(-180, 435)], [-78, sz(-78, 434)]); wipe(screen, 101, 453, 0, sz(0, 426), [-51, sz(-51, 429)], [57, sz(57, 431)]);
  const hz = (x, y) => { let a = 1066, b = 1300; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (hatch(x, m)[1] > Y(y)) a = m; else b = m; } return a; }; wipe(hatch, 0, hz(0, 451), -96, hz(-96, 409), [-54, hz(-54, 430)], [-143, hz(-143, 404)]);

  // mirrors
  pair((q) => { const y = Y(445.5), ry = q * 0.5, c = [q * 231 * kx, y, Z(566)], ax = [Math.cos(ry), 0, -Math.sin(ry)], bk = [-Math.sin(ry), 0, -Math.cos(ry)], P = (a, b, d) => [c[0] + ax[0] * a + bk[0] * d, c[1] + b, c[2] + ax[2] * a + bk[2] * d]; mg.add(new RoundedBoxGeometry(0.182, 0.112, 0.05, 4, 0.024), ...c, 0x202224, { smooth: 1, ry }); mg.add(new RoundedBoxGeometry(0.14, 0.086, 0.05, 3, 0.022), ...P(0, 0, -0.016), 0x1c1e20, { smooth: 1, ry }); chrome.patch((a, b) => P(a, b, 0.0256), rect(-0.078, -0.044, 0.078, 0.044, 0.014, 3), 0xbfc6cb, { out: [0, 0, -1], eps: 0.001 }); mg.beam(P(-q * 0.06, -0.045, 0), [q * 209 * kx, Y(471), Z(553)], 0.026, TRIM); mg.add(new RoundedBoxGeometry(0.03, 0.028, 0.095, 2, 0.01), q * (side(552, 472) + 2) * kx, Y(471), Z(553), TRIM, { smooth: 1 }); });

  // ---------------------------------------------------------------- tail
  const BW = [0, 0, -1], tface = (z0) => (x, y) => { const X = Math.min(208, Math.abs(x)); return [x * kx, Y(y), Z(z0 - 7 * (X / 187) ** 2 - corner(X, 192, 17))]; }, sweepT = (z0, x1, r, z1) => { const p = []; for (const x of range(0, x1, 22)) p.push([x * kx, Z(z0 - 7 * (x / 187) ** 2)]); const zc = z0 - 7 * (x1 / 187) ** 2; for (let i = 1; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; p.push([(x1 + r * Math.sin(a)) * kx, Z(zc - r * 1.6 * (1 - Math.cos(a)))]); } if (z1) p.push([(x1 + r + 1.5) * kx, Z(z1)]); return p; };
  matte.sweep(sweepT(1327, 188, 14, 1303), [[26, 482], [14, 482.6], [5, 484.5], [0, 492], [2, 495], [24, 498.6]].map(([d, y]) => [d * k, Y(y)]), (i) => (i < 2 ? 0x383b3d : TRIM), { mirror: 1 });
  const tin = tface(1306); paint.patch(tin, rect(-206, 488, 206, 560), color, { out: BW, us: range(-200, 200, 25), vs: [500, 520, 540] });
  { const q = -1, P = (...a) => a.map(([x, y]) => [q * x, y]), f = tface(1314), o = { mirror: 1, out: [q * 0.3, 0, -1], b: 0.9, step: 6 }; matte.pad(f, P([106.5, 499], [207, 499], [208, 552.5], [106.5, 552.5]), 0.004, DARK, { ...o, h0: -0.04 }); L.amber.pad(f, P([156, 501.5], [206, 501.5], [206.4, 524], [156, 524]), 0.013, 0xb95e0a, o); L.rev.pad(f, P([110, 501.5], [154, 501.5], [154, 524], [110, 524]), 0.013, 0xb2b1a9, o); for (const [a, b, c] of [[108.5, 140.5, 0x7d1016], [141.5, 173.5, 0xc01a18], [174.5, 207.4, 0x7d1016]]) L.tail.pad(f, P([a, 526.5], [b, 526.5], [b, 550.5], [a, 550.5]), 0.013, c, o); for (const [a, b, y0, y1, n, c, G] of [[157, 205, 503, 522, 4, 0x8a4305, L.amber], [111, 153, 503, 522, 4, 0x8b8a83, L.rev], [110, 206, 528, 549, 9, 0x5c0b10, L.tail]]) for (let i = 1; i < n; i++) { const x = mix(a, b, i / n); G.trim(f, P([x, y0], [x, y1]), 0.0035, 0.0142, c, { out: o.out, mirror: 1 }); } }
  { const f = (x, y) => [x * kx, Y(y), Z(1308)]; plateFrame(f, -74, 513.5, 74, 547, BW); plates.push([0, Y(530.3), Z(1308) - 0.004, -1]); }
  // badge
  for (let i = 0; i < 3; i++) { const a = -121 - i * 18.6, o = { out: [0, 1, -0.6], b: 0.6, step: 9 }; chrome.pad(hatch, rect(a - 17, 1287, a, 1298, 1.5), 0.007, CHR, o); matte.pad(hatch, rect(a - 14, 1290, a - 3, 1295.5, 1), 0.0078, 0x15171a, { ...o, b: 0.2 }); }
  // rear bumper
  const pr = sweepT(1344, 193, 14, 1288); bump(pr, () => [[24, 551], [14, 552], [2, 562], [0, 566], [2, 584], [14, 610], [30, 621], [50, 632]]); chrome.sweep(pr.slice(0, -1), [[3, 581], [-1.6, 581.4], [-1.8, 584], [-0.8, 587], [4, 587.4]].map(([d, y]) => [d * k, Y(y)]), CHR, { mirror: 1 }); pair((q) => mg.box(0.066, 0.016, 0.01, q * 158 * kx, Y(604), Z(1331), 0x141516));
  sidePatch(matte, [[1257, 550], [1306, 550], [1306, 616], [1281, 619], [1289, 577.5], [1257, 577.5]], RUB, { h: 0.006, du: 10 });
  mg.box(185 * 2 * kx, 32 * k, 60 * k, 0, Y(606), Z(1290), 0x121314); matte.patch(tface(1296), rect(-198, 612, 198, 634, 4), 0x161719, { out: BW, us: range(-190, 190, 38) });
  // mudflaps, silencer
  pair((q) => mg.box(58 * kx, 69 * k, 0.008, q * 188 * kx, Y(649.5), Z(1211), 0x1c1e1f, { rx: 0.07 }));
  mg.cyl(0.075, 0.075, 0.42, 22, -104 * kx, Y(638), Z(1200), 0x3c3f40, { rx: Math.PI / 2, smooth: 1, sx: 1.12 }).cyl(0.03, 0.03, 0.22, 16, -111 * kx, Y(643), Z(1290), 0x8b8e90, { rx: Math.PI / 2, smooth: 1 }).cyl(0.023, 0.023, 0.222, 12, -111 * kx, Y(643), Z(1290.6), 0x050505, { rx: Math.PI / 2 });

  // ---------------------------------------------------------------- interior
  const fl = Y(648), rb = (w, h, d, r, x, y, z, c, o = {}) => mg.add(new RoundedBoxGeometry(w, h, d, 3, r), x, y, z, c, { smooth: 1, ...o });
  mg.box(1.36, 0.02, Z(470) - Z(1180), 0, fl, (Z(470) + Z(1180)) / 2, 0x1d1d1e).box(1.34, 0.5, 0.03, 0, fl + 0.24, Z(476), 0x161617).box(0.22, 0.16, 1.1, 0, fl + 0.08, Z(690), 0x1f2021);
  rb(1.4, 0.15, 0.36, 0.05, 0, Y(470), Z(532), 0x26282a); rb(1.36, 0.16, 0.2, 0.04, 0, Y(500), Z(548), 0x1f2123); rb(0.44, 0.1, 0.24, 0.03, 0.36, Y(458), Z(543), 0x202224); rb(0.3, 0.3, 0.2, 0.03, 0, Y(530), Z(560), 0x1c1e20); mg.beam([0, fl + 0.1, Z(630)], [0, fl + 0.34, Z(645)], 0.018, 0x101112).blob(0.028, 2, 0, fl + 0.36, Z(646), 0x141516, { jitter: 0, smooth: 1 });
  const seatAt = (x, z) => { rb(0.5, 0.15, 0.5, 0.055, x, 0.39, z, SEAT, { rx: -0.08 }); rb(0.35, 0.05, 0.4, 0.022, x, 0.462, z + 0.01, SEAT2, { rx: -0.08 }); rb(0.49, 0.56, 0.14, 0.06, x, 0.7, z - 0.29, SEAT, { rx: -0.2 }); rb(0.33, 0.46, 0.05, 0.022, x, 0.7, z - 0.218, SEAT2, { rx: -0.2 }); rb(0.255, 0.21, 0.09, 0.042, x, Y(414), Z(828), SEAT, { rx: -0.12 }); mg.beam([x, 0.95, Z(822)], [x, Y(430), Z(827)], 0.05, 0x26282a).box(0.42, 0.1, 0.42, x, 0.29, z, 0x151617); };
  const zs = Z(722), sx = 0.337; seatAt(sx, zs); seatAt(-sx, zs); rb(1.26, 0.16, 0.5, 0.06, 0, 0.42, Z(935), SEAT); rb(1.26, 0.5, 0.15, 0.06, 0, 0.7, Z(1022), SEAT, { rx: -0.3 }); for (const x of [-0.34, 0.34]) { rb(0.52, 0.42, 0.05, 0.02, x, 0.71, Z(1003), SEAT2, { rx: -0.3 }); rb(0.5, 0.05, 0.4, 0.02, x, 0.5, Z(930), SEAT2); }
  mg.box(1.36, 0.02, Z(1045) - Z(1235), 0, Y(468), (Z(1035) + Z(1225)) / 2, 0x2a2a2b); strip(matte, roof, 640, 1040, 0x77746d, 6, [0, 0.4, 0.8, 0.96], { h: 0.03, out: [0, -1, 0] });
  rb(0.21, 0.062, 0.03, 0.014, 0, Y(366), Z(610), 0x202224); chrome.patch((a, b) => [a, Y(366) + b, Z(610) - 0.0165], rect(-0.092, -0.024, 0.092, 0.024, 0.01), 0x9fa8ae, { out: BW, eps: 0.001 }); mg.beam([0, Y(362), Z(612)], [0, Y(337), Z(634)], 0.012, 0x202224);

  // a roof rack appears only when there are parcels to carry; the car itself has none on the sheet
  const rk = new GB(), ry = Y(320) + 0.055, rw = 128 * kx; for (const z of [700, 790, 890, 990]) { rk.beam([-rw - 0.05, ry, Z(z)], [rw + 0.05, ry, Z(z)], 0.028, TRIM, { rh: 0.02 }); pair((q) => rk.beam([q * (rw + 0.05), ry, Z(z)], [q * 159 * kx, Y(338), Z(z)], 0.026, TRIM)); } for (const x of [-1, -0.6, -0.2, 0.2, 0.6, 1]) rk.beam([x * rw, ry + 0.02, Z(685)], [x * rw, ry + 0.02, Z(1005)], Math.abs(x) === 1 ? 0.024 : 0.034, Math.abs(x) === 1 ? TRIM : 0x7d5f40, { rh: 0.016 });
  matte.take(mg); chrome.take(cg); 
  return { wipers: WP, geo: { paint: paint.build(), matte: matte.build(), chrome: chrome.build(), glass: glass.build(), head: L.head.build(), tail: L.tail.build(), amber: L.amber.build(), rev: L.rev.build(), fog: L.fog.build() }, tinted: 1, glassOp: 0.2, plates, roofRack: rk.build(), rack: { z0: Z(695), z1: Z(995), y: ry + 0.022, w: rw }, seat: [sx, 0.42, zs - 0.05, fl], dash: [Z(478), Y(462)], eye: [sx, 1.13, zs - 0.05], zN: Z(153), zT: Z(1344), bed: null };
}
