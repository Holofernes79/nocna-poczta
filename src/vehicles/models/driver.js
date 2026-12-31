// The postman from the character sheet: red bobble hat, moustache, navy scarf, blue jacket with a
// post horn, leather bag. Numbers are sheet pixels (front view centred on x = 450, side view on
// x = 1000, ground at y = 1310); K turns them into metres. One figure, two poses: `stand` (the
// sheet's own pose) and `sit` (hands on the wheel, limbs solved from their targets).
// Outfits follow the season of the route: zima, wiosna, lato from their own sheets; jesień is the
// spring jacket and flat cap with the winter scarf.
import * as THREE from 'three';
import { GB } from '../../props/builder.js';

export const K = 1.8 / 1082, HIP = 878;
const C = { jacket: 0x2e4b70, jacketD: 0x243c5b, jacketL: 0x355479, seam: 0x182a41, shirt: 0x8fb9dc, shirtD: 0x6f9cc4, shirtL: 0x9dc4e4, shirtS: 0x4d7aa5, navy: 0x2f3a50, navyD: 0x253044, belt: 0x4b3322, scarf: 0x2b3054, scarfD: 0x22264a, pants: 0x3d3f45, pantsD: 0x313338, boot: 0x66432d, bootD: 0x523422, cuff: 0x857565, sole: 0x2d2a26, bag: 0xa9733b, bagD: 0x8c5c2d, glove: 0x5c3b27, gloveL: 0x7d5836, skin: 0xeab08a, skinL: 0xefb993, skinD: 0xdc9f78, blush: 0xec9a80, nose: 0xe58a72, hair: 0x4a3323, hat: 0xc93434, hatD: 0xa62529, gold: 0xf4c22e, metal: 0x9a9da2 };
const px = (v) => v * K, Y = (y) => (HIP - y) * K; // origin at the hips

const sup = (a, n) => { const c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** (2 / n), Math.sign(s) * Math.abs(s) ** (2 / n)]; };
/** Rings [y, half width, front z, back z] skinned into a closed faceted shell. */
function loft(g, R, col, { n = 18, e = 2.7, tilt = 0, caps = true, rib = 0 } = {}) {
  const up0 = R[0][0] > R.at(-1)[0];
  const ring = (r, k) => { const [s, c] = sup((k / n) * Math.PI * 2, e), q = rib && k % 2 ? 1 - rib : 1, z = (c > 0 ? c * r[2] : -c * r[3]) * q; return [px(s * r[1] * q), Y(r[0]) - px(z * tilt), px(z)]; };
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const a = ring(R[i], k), b = ring(R[i], (k + 1) % n), c = ring(R[i + 1], (k + 1) % n), d = ring(R[i + 1], k), q = typeof col === 'function' ? col(i, k, (R[i][0] + R[i + 1][0]) / 2) : col; if (up0) g.quad(a, b, c, d, q); else g.quad(d, c, b, a, q); }
  if (caps) for (const [r, up] of [[R[0], R[0][0] < R[1][0]], [R.at(-1), R.at(-1)[0] < R.at(-2)[0]]]) { const m = [0, Y(r[0]) - px(((r[2] + r[3]) / 2) * tilt), px((r[2] + r[3]) / 2)]; for (let k = 0; k < n; k++) { const a = ring(r, k), b = ring(r, (k + 1) % n), q = typeof col === 'function' ? col(0, k, r[0]) : col; up ? g.tri(m, a, b, q) : g.tri(m, b, a, q); } }
}
const TORSO = [[862, 129, 108, -94], [832, 131, 110, -96], [824, 140, 118, -108], [775, 139, 118, -109], [700, 132, 113, -105], [625, 129, 105, -101], [560, 131, 92, -96], [522, 128, 76, -84], [500, 110, 62, -68], [486, 90, 52, -58], [474, 56, 40, -48]];
const HEAD = [[479, 26, 86, 24], [466, 46, 92, 0], [444, 62, 94, -38], [412, 67, 95, -70], [380, 67, 92, -80], [345, 66, 88, -82], [310, 60, 70, -78]];
/** Panel lying on the torso: outline follows the cloth, `k` px proud of it. */
function patch(g, T, x0, x1, y0, y1, k, col, nx = 3, ny = 3, skew = 0) {
  const P = (u, v, q) => { const y = y0 + (y1 - y0) * v, x = x0 + (x1 - x0) * u + skew * v; return [px(x), Y(y), px(skin(T, x, y) + q)]; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g.quad(P(i / nx, (j + 1) / ny, k), P((i + 1) / nx, (j + 1) / ny, k), P((i + 1) / nx, j / ny, k), P(i / nx, j / ny, k), col);
  for (let j = 0; j < ny; j++) { g.quad(P(0, (j + 1) / ny, -3), P(0, (j + 1) / ny, k), P(0, j / ny, k), P(0, j / ny, -3), col); g.quad(P(1, (j + 1) / ny, k), P(1, (j + 1) / ny, -3), P(1, j / ny, -3), P(1, j / ny, k), col); }
  for (let i = 0; i < nx; i++) { g.quad(P(i / nx, 1, -3), P((i + 1) / nx, 1, -3), P((i + 1) / nx, 1, k), P(i / nx, 1, k), col); g.quad(P(i / nx, 0, k), P((i + 1) / nx, 0, k), P((i + 1) / nx, 0, -3), P(i / nx, 0, -3), col); }
}
/** Outer surface of a shell at x, y (sheet pixels from the centre line). */
function skin(R, x, y, back = false, e = 2.7) { let i = 0; const s = R[0][0] > R.at(-1)[0] ? 1 : -1; while (i < R.length - 2 && (y - R[i + 1][0]) * s < 0) i++; const t = Math.max(0, Math.min(1, (y - R[i][0]) / (R[i + 1][0] - R[i][0]))), L = (k) => R[i][k] + (R[i + 1][k] - R[i][k]) * t, u = Math.min(1, Math.abs(x) / L(1)); return (1 - u ** e) ** (1 / e) * L(back ? 3 : 2); }

const V = (a) => new THREE.Vector3(...a);
function frame(a, b, roll = 0) { const A = V(a), y = V(b).sub(A), L = y.length(); y.normalize(); const ref = Math.abs(y.z) > 0.95 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1), x = new THREE.Vector3().crossVectors(y, ref).normalize(), z = new THREE.Vector3().crossVectors(x, y); const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(A); if (roll) m.multiply(new THREE.Matrix4().makeRotationY(roll)); return [m, L]; }
const within = (g, m, fn) => { g.stack.push(g.top.clone().multiply(m)); fn(); g.stack.pop(); };
/** Tapered sleeve or leg from a to b; rs = [[t, radius px]...]. */
function limb(g, a, b, rs, col, n = 9) { const [m, L] = frame(a, b); within(g, m, () => { for (let i = 0; i < rs.length - 1; i++) { const [t0, r0] = rs[i], [t1, r1] = rs[i + 1]; for (let k = 0; k < n; k++) { const p = (t, r, q) => [Math.cos((q / n) * 6.2832) * px(r), t * L, Math.sin((q / n) * 6.2832) * px(r)]; g.quad(p(t0, r0, k + 1), p(t0, r0, k), p(t1, r1, k), p(t1, r1, k + 1), typeof col === 'function' ? col(i, k) : col); } } }); }
const joint = (g, p, r, col) => g.blob(px(r), 1, ...p, col, { jitter: 0.02 });
/** Two-bone solve; the bones stretch a little when the target is out of reach. */
function elbow(a, b, l1, l2, pole) { const A = V(a), B = V(b), d = B.clone().sub(A), D = d.length(), s = Math.max(1, (D * 1.002) / (l1 + l2)); l1 *= s; l2 *= s; const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0)); d.normalize(); const p = V(pole); p.addScaledVector(d, -p.dot(d)).normalize(); return A.addScaledVector(d, x).addScaledVector(p, h).toArray(); }

function glove(g, m, side, grip, G0, G1) { // local: +y along the forearm, +z thumb side, x = back of the hand outwards
  within(g, m, () => {
    const q = (w, h, d, x, y, z, c, o) => g.box(px(w), px(h), px(d), px(x), px(y), px(z), c, o), s = side;
    g.cyl(px(26), px(28), px(20), 8, 0, px(6), 0, G0); q(26, 52, 56, 0, 38, 0, G0); q(6, 26, 40, s * 14, 24, 0, G1);
    for (let i = 0; i < 4; i++) { const z = 20 - i * 13.5, L = [30, 34, 32, 25][i]; if (grip) { q(17, 26, 12.5, -s * 4, 70, z, G0, { rz: s * 0.7 }); q(16, 24, 12, -s * 24, 74, z, G0, { rz: s * 1.9 }); q(14, 18, 11.5, -s * 30, 56, z, G0, { rz: s * 2.8 }); } else { q(17, L, 12.5, -s * 2, 62 + L / 2, z, G0, { rz: s * 0.12 }); q(15, L * 0.8, 11.5, -s * 6, 62 + L * 1.25, z, G0, { rz: s * 0.3 }); } }
    if (grip) { q(15, 34, 15, -s * 16, 46, 32, G0, { rz: s * 0.8 }); q(14, 20, 14, -s * 34, 58, 30, G0, { rz: s * 1.6 }); } else { q(16, 34, 16, -s * 4, 38, 34, G0, { rx: 0.55 }); q(14, 24, 14, -s * 6, 62, 46, G0, { rx: 0.3 }); }
  });
}
function boot(g, top, dir, cuff) { // from the trouser hem down; `dir` = rotation about x for the seated foot
  const m = new THREE.Matrix4().makeRotationX(dir).setPosition(...top);
  within(g, m, () => {
    const y = (v) => px(1158 - v), r = (a, b, R0, R1, col, n = 10) => { for (let k = 0; k < n; k++) { const p = (h, R, q) => [Math.cos((q / n) * 6.2832) * px(R) * 0.96, y(h), Math.sin((q / n) * 6.2832) * px(R) + px(-8)]; g.quad(p(a, R0, k), p(a, R0, k + 1), p(b, R1, k + 1), p(b, R1, k), typeof col === 'function' ? col(k) : col); } };
    r(1150, 1190, 48, 47, cuff); r(1190, 1250, 43, 47, (k) => (k % 2 ? C.boot : 0x6e4a33)); r(1250, 1292, 47, 52, C.boot); g.cyl(px(48), px(48), px(4), 10, 0, y(1152), px(-8), 0x4a3f36);
    const B = [[-60, 1236, 46], [-10, 1222, 48], [18, 1190, 27], [38, 1194, 27], [54, 1238, 46], [70, 1254, 52], [92, 1262, 50], [110, 1276, 38]]; // toe box
    for (let i = 0; i < B.length - 1; i++) { const [z0, h0, w0] = B[i], [z1, h1, w1] = B[i + 1], P = (z, h, w) => [[-w, 1292], [-w, (h + 1292) / 2], [-w * 0.62, h], [w * 0.62, h], [w, (h + 1292) / 2], [w, 1292]].map(([x, v]) => [px(x), y(v), px(z)]); const a = P(z0, h0, w0), b = P(z1, h1, w1); for (let k = 0; k < 5; k++) g.quad(a[k], b[k], b[k + 1], a[k + 1], k === 2 ? 0x74503a : i > 4 ? 0x6c4830 : C.boot); if (i === B.length - 2) for (let k = 1; k < 5; k++) g.tri(b[0], b[k + 1], b[k], C.bootD); }
    g.box(px(108), px(20), px(120), 0, y(1300), px(-4), C.sole).box(px(102), px(20), px(66), 0, y(1300), px(82), C.sole); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.box(px(6), px(9), px(12), px(s * 54), y(1306), px(-52 + i * 31), 0x1f1d1a);
    for (let i = 0; i < 5; i++) { const h = 1196 + i * 12, z = 36 + i * 3.4; for (const s of [-1, 1]) { g.beam([px(-s * 17), y(h), px(z + 6)], [px(s * 17), y(h + 11), px(z + 9)], px(4), 0x1d1a18); g.box(px(5), px(5), px(5), px(s * 19), y(h), px(z + 3), 0xb9b3a6); } }
  });
}

/** Post horn drawn through P(x, y, k): sheet pixels from its centre, k = px in front of the cloth. */
function horn(P, g, sc = 1) {
  const pt = (x, y, k = 5) => P(x * sc, y * sc, k), H = [[-37, -3, 6], [-24, 5, 3.4], [-14, 16, 4], [0, 21, 5.4], [14, 17, 7], [25, 5, 8.5], [36, -9, 12]];
  for (let i = 0; i < H.length - 1; i++) { const [xa, ya, wa] = H[i], [xb, yb, wb] = H[i + 1], dx = xb - xa, dy = yb - ya, l = Math.hypot(dx, dy), nx = -dy / l, ny = dx / l; g.quad(pt(xa + nx * wa, ya + ny * wa), pt(xb + nx * wb, yb + ny * wb), pt(xb - nx * wb, yb - ny * wb), pt(xa - nx * wa, ya - ny * wa), C.gold); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832, b = ((i + 1) / 16) * 6.2832, r0 = 12, r1 = 18, q = (t, r) => pt(Math.cos(t) * r, Math.sin(t) * r - 1, 6); g.quad(q(b, r0), q(b, r1), q(a, r1), q(a, r0), C.gold); }
}
const HATS = {
  bobble(g) { // tilted group, brim higher at the front
  const hm = new THREE.Matrix4().makeRotationX(-0.36).setPosition(0, Y(350), px(5));
    within(g, hm, () => {
      const n = 44, P = (R, k, y) => { const t = (k / n) * 6.2832, q = R * (k % 4 === 0 ? 0.972 : 1); return [Math.sin(t) * px(q), px(y), Math.cos(t) * px(q * 1.05)]; }; const band = [[82, -25], [90, -23], [92, 0], [89, 21], [82, 25]];
      for (let i = 0; i < 4; i++) for (let k = 0; k < n; k++) g.quad(P(band[i][0], k, band[i][1]), P(band[i][0], k + 1, band[i][1]), P(band[i + 1][0], k + 1, band[i + 1][1]), P(band[i + 1][0], k, band[i + 1][1]), k % 4 === 0 || k % 4 === 3 ? C.hatD : [C.hat, 0xd23c3a][(k >> 2) % 2]);
      const D = [[82, 22], [80, 44], [68, 68], [44, 86], [16, 95], [0, 96]], m = 14, Q = (R, k, y) => { const t = (k / m) * 6.2832; return [Math.sin(t) * px(R), px(y), Math.cos(t) * px(R * 1.05)]; }; for (let i = 0; i < 5; i++) for (let k = 0; k < m; k++) g.quad(Q(D[i][0], k, D[i][1]), Q(D[i][0], k + 1, D[i][1]), Q(D[i + 1][0], k + 1, D[i + 1][1]), Q(D[i + 1][0], k, D[i + 1][1]), [C.hat, 0xbd2d2f, 0xd5403c][(k * 5 + i * 2) % 3]);
      g.blob(px(33), 2, 0, px(112), px(-10), (x, y, zz) => ((Math.sin(x * 900) + Math.cos(zz * 800 + y * 500)) > 0 ? 0xd8423e : 0xbf2f31), { jitter: 0.09, seed: 3 });
    });
  },
  peaked(g) { // service cap: band, wide crown rising to the front, black peak, horn badge
    const n = 22, ring = (R, k, y, zs, lift) => { const t = (k / n) * 6.2832, c = Math.cos(t); return [Math.sin(t) * px(R), px(y + (lift * (c + 1)) / 2), c * px(R * 1.06) + px(zs)]; };
    within(g, new THREE.Matrix4().makeRotationX(-0.2).setPosition(0, Y(352), px(2)), () => {
      const D = [[79, -12, 0, 0], [81, 10, 0, 6], [82, 16, 0, 8], [104, 30, 2, 24], [106, 40, 2, 30], [98, 52, 0, 38], [60, 66, -2, 34], [0, 72, -2, 22]];
      for (let i = 0; i < D.length - 1; i++) for (let k = 0; k < n; k++) { const f = (d, q) => ring(d[0], q, d[1], d[2], d[3]); g.quad(f(D[i], k), f(D[i], k + 1), f(D[i + 1], k + 1), f(D[i + 1], k), i < 2 ? C.jacketD : i === 2 ? 0x223a59 : [C.jacket, 0x2a4568, C.jacketL][(k * 5 + i) % 3]); }
      for (let k = -4; k < 4; k++) { const a = k * 0.27, b = (k + 1) * 0.27, p = (t, R, y) => [Math.sin(t) * px(R), px(y), Math.cos(t) * px(R * 1.06)], o1 = (t) => 80 + 42 * Math.cos(t * 1.36); const A = p(a, 80, -6), B = p(b, 80, -6), Cc = p(b, o1(b), -17 * Math.cos(b * 1.3) - 6), Dd = p(a, o1(a), -17 * Math.cos(a * 1.3) - 6), dn = (q) => [q[0], q[1] - px(4), q[2]]; g.quad(Dd, Cc, B, A, k % 2 ? 0x1d1f23 : 0x2a2d32).quad(dn(A), dn(B), dn(Cc), dn(Dd), 0x111215).quad(dn(Dd), dn(Cc), Cc, Dd, 0x111215); }
      for (let k = -5; k < 5; k++) g.quad(ring(83.5, k * 0.9, -6, 0, 0), ring(83.5, (k + 1) * 0.9, -6, 0, 0), ring(84, (k + 1) * 0.9, 4, 0, 3), ring(84, k * 0.9, 4, 0, 3), 0x1b1d21); for (const s of [-1, 1]) g.blob(px(5.5), 1, px(s * 80), px(-1), px(24), C.gold, { jitter: 0 });
      const m = new THREE.Matrix4().makeRotationX(0.08).setPosition(0, px(49), px(107)); within(g, m, () => horn((x, y, k) => [px(x), -px(y), px(k - (x * x) / 260)], g, 0.72));
    });
  },
  flat(g) { // flat cap, crown pulled forward over a short peak
    const n = 20, D = [[78, -14, 80, -92], [86, 2, 88, -98], [90, 24, 100, -98], [80, 48, 100, -84], [48, 62, 66, -50], [0, 66, 0, 0]], f = (d, q) => { const [s, c] = sup((q / n) * 6.2832, 2.3), z = c > 0 ? c * d[2] : -c * d[3]; return [px(s * d[0]), px(d[1] - z * 0.05), px(z)]; };
    within(g, new THREE.Matrix4().makeRotationX(-0.14).setPosition(0, Y(345), px(4)), () => {
      for (let i = 0; i < D.length - 1; i++) for (let k = 0; k < n; k++) g.quad(f(D[i], k), f(D[i], k + 1), f(D[i + 1], k + 1), f(D[i + 1], k), i === 0 ? C.jacketD : [C.jacket, 0x2a4568, C.jacketL][(k * 3 + i) % 3]);
      for (let k = -4; k < 4; k++) { const p = (t, R, y) => [Math.sin(t) * px(R * 0.92), px(y), Math.cos(t) * px(R * 1.02)], a = k * 0.29, b = (k + 1) * 0.29, R = (t) => 84 + 46 * Math.cos(t * 1.3), u = (t) => 2 - 12 * Math.cos(t); const A = p(a, 80, 8), B = p(b, 80, 8), Cc = p(b, R(b), u(b)), Dd = p(a, R(a), u(a)), dn = (q) => [q[0], q[1] - px(7), q[2]]; g.quad(Dd, Cc, B, A, k % 2 ? C.jacket : 0x2a4568).quad(dn(A), dn(B), dn(Cc), dn(Dd), C.jacketD).quad(dn(Dd), dn(Cc), Cc, Dd, C.jacketD); }
    });
  },
};

function head(o) {
  const g = new GB(), z = (x, y) => px(skin(HEAD, x, y)), at = (w, h, d, x, y, dz, c, o) => g.box(px(w), px(h), px(d), px(x), Y(y), z(x, y) + px(dz), c, o);
  loft(g, HEAD, (i, k, y) => (y > 446 ? 0xdba57f : [C.skin, 0xe7ac85, C.skinL][(k * 7 + i * 3) % 3]), { n: 16 }); g.cyl(px(44), px(50), px(54), 10, 0, Y(478), px(-14), 0xd9a27c);
  loft(g, o.hat === 'bobble' ? [[438, 62, 2, -62], [418, 71, 4, -80], [380, 72, 6, -88], [340, 70, 8, -90]] : [[446, 56, 2, -56], [432, 68, 4, -70], [405, 73, 4, -84], [370, 74, 6, -91], [325, 73, 20, -90]], (i, k) => (k % 2 ? C.hair : 0x553b29), { n: 16 }); for (const s of [-1, 1]) g.box(px(7), px(46), px(22), px(s * 66), Y(382), px(16), C.hair).box(px(6), px(30), px(40), px(s * 66), Y(362), px(-6), C.hair);
  for (const s of [-1, 1]) {
    g.blob(px(20), 1, px(s * 75), Y(402), px(-8), C.skin, { jitter: 0.03, smooth: 1, sy: 1.2 }).blob(px(11), 1, px(s * 84), Y(402), px(-3), 0xd8916f, { jitter: 0, sy: 1.25 });
    g.blob(px(7), 2, px(s * 32), Y(384), z(32, 384) + px(1), 0x1d1712, { jitter: 0, smooth: 1, sy: 1.6 }); g.box(px(2.6), px(3), px(2), px(s * 32 + 2), Y(379), z(32, 379) + px(8), 0xffffff);
    at(38, 12, 8, s * 35, 361, 2, C.hair, { rz: -s * 0.1, ry: s * 0.25 });
    g.cyl(px(13.5), px(13.5), px(1.5), 14, px(s * 46), Y(407), z(46, 407) + px(0.2), C.blush, { rx: Math.PI / 2, rz: 0, ry: s * 0.42 });
  }
  const N = (x, y, d) => [px(x), Y(y), z(0, y) + px(d)], a = N(-6, 368, -1), b = N(6, 368, -1), c = N(-19, 416, -3), d = N(19, 416, -3), e = N(-7, 409, 25), f = N(7, 409, 25), u = N(0, 421, 6); g.quad(a, e, f, b, 0xf0a08a).quad(a, c, e, e, C.nose).quad(b, f, d, d, C.nose).tri(c, u, e, 0xcf725c).tri(e, u, f, 0xcf725c).tri(f, u, d, 0xcf725c);
  const M = [[0, 423, 434], [12, 418, 437], [26, 424, 439], [41, 437, 440]]; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const [x0, t0, b0] = M[i], [x1, t1, b1] = M[i + 1], q = (x, y, k) => [px(s * x), Y(y), z(x, y) + px(k)], F = [q(x0, t0, 2), q(x1, t1, 2), q(x1, b1, 3), q(x0, b0, 3)], G = [q(x0, (t0 + b0) / 2, 13 - i * 2.4), q(x1, (t1 + b1) / 2, 10.6 - i * 3.2)], w = (p, r, m, o, cc) => (s > 0 ? g.quad(o, m, r, p, cc) : g.quad(p, r, m, o, cc)); w(F[0], F[1], G[1], G[0], 0x553b29); w(G[0], G[1], F[2], F[3], 0x402b1d); }
  at(26, 3, 3, 0, 448, 0.4, 0xc07d62); at(20, 5, 5, 0, 453, 0, 0xeaa88a);
  HATS[o.hat](g);
  return g.build();
}

export const OUTFITS = {
  zima: { hat: 'bobble', top: 'parka', scarf: 1, glove: [C.glove, C.gloveL], pants: [C.pants, C.pantsD, 0x45474d], cargo: 1, cuff: C.cuff },
  wiosna: { hat: 'flat', top: 'blouson', glove: [C.skin, C.skinL], pants: [C.pants, C.pantsD, 0x45474d], cuff: 0x6e4a33 },
  jesien: { hat: 'flat', top: 'blouson', scarf: 1, glove: [C.skin, C.skinL], pants: [C.pants, C.pantsD, 0x45474d], cuff: 0x6e4a33 },
  lato: { hat: 'peaked', top: 'shirt', glove: [C.skin, C.skinL], pants: [C.navy, C.navyD, 0x37435b], cargo: 1, low: 1, cuff: C.boot },
};
const hem = (y1, y0, d) => [[y1, 129 - d, 108 - d, -94 + d], [y0, 131 - d, 110 - d, -96 + d]];
const SHELL = { parka: TORSO, blouson: [...hem(850, 822, 4), [812, 138, 114, -106], ...TORSO.slice(3)], shirt: [[782, 122, 98, -92], [768, 129, 106, -98], [740, 127, 108, -100], ...TORSO.slice(5)] };

/** Torso, collar or scarf, strap; also arms when hand targets are given (in this same frame). */
function upper(g, o, hands, grip, bag) {
  const T = SHELL[o.top], shirt = o.top === 'shirt', parka = o.top === 'parka', J = shirt ? [C.shirt, C.shirtL, 0x87b1d5] : [C.jacket, 0x2a4568, C.jacketL], D = shirt ? C.shirtD : C.jacketD, SE = shirt ? C.shirtS : C.seam;
  loft(g, T, (i, k, y) => (!shirt && i === 0 ? (k % 2 ? C.jacketD : C.jacket) : J[(k * 5 + i * 7) % 3]), { n: 24 });
  if (parka) { for (const s of [-1, 1]) { patch(g, T, s * 84 - 39, s * 84 + 39, 728, 824, 6, 0x2a4669); patch(g, T, s * 84 - 42, s * 84 + 42, 726, 758, 10, C.jacketL, 3, 1); patch(g, T, s * 84 - 39, s * 84 + 39, 758, 761, 9, C.seam, 3, 1); patch(g, T, s * 17 - 1.4, s * 17 + 1.4, 545, 858, 3.4, C.seam, 1, 8); } patch(g, T, -15, 15, 545, 860, 3, 0x335176, 1, 8); }
  else if (shirt) {
    patch(g, T, -13, 13, 520, 778, 2.4, C.shirtL, 1, 7); patch(g, T, -14.6, -13, 520, 778, 3, C.shirtS, 1, 7); for (const y of [557, 608, 660, 709, 760]) g.cyl(px(5), px(5), px(3), 8, 0, Y(y), px(skin(T, 0, y) + 3), 0xdce9f4, { rx: Math.PI / 2 });
    for (const s of [-1, 1]) { patch(g, T, s * 73 - 35, s * 73 + 35, 592, 666, 4, 0x89b3d7); patch(g, T, s * 73 - 37, s * 73 + 37, 588, 614, 7, C.shirtL, 3, 1); patch(g, T, s * 73 - 35, s * 73 + 35, 614, 616.5, 6.4, C.shirtS, 3, 1); g.cyl(px(4.5), px(4.5), px(3), 8, px(s * 73), Y(608), px(skin(T, 73, 608) + 8), 0xdce9f4, { rx: Math.PI / 2, ry: s * 0.4 }); for (const q of [-12, 12]) patch(g, T, s * 73 + q - 1, s * 73 + q + 1, 618, 664, 4.8, C.shirtS, 1, 2); }
  } else { patch(g, T, -3.4, 3.4, 600, 848, 3, 0x6c7d92, 1, 7); for (const s of [-1, 1]) patch(g, T, s * 68 - 7, s * 68 + 7, 706, 784, 2.6, C.seam, 1, 3, s * 28); if (!o.scarf) g.box(px(10), px(26), px(6), 0, Y(600), px(skin(T, 0, 600) + 6), C.metal, { rx: -0.1 }); }
  { const y0 = shirt ? 564 : 596, x0 = shirt ? 73 : 72; horn((x, y, k) => [px(x0 + x), Y(y0 + y), px(skin(T, x0 + x, y0 + y) + k)], g, shirt ? 0.8 : 1); }
  if (!o.scarf) { // open collar: skin in the V, a shirt under the jacket, two pointed leaves
    const tri = (a, b, c, col) => { const q = ([x, y, k]) => [px(x), Y(y), px(skin(T, x, y) + k)]; g.tri(q(a), q(b), q(c), col); }, V0 = shirt ? 532 : 590;
    if (!shirt) { tri([-50, 490, 10], [0, V0, 6], [50, 490, 10], C.shirt); for (const y of [543, 571]) g.cyl(px(4), px(4), px(3), 8, 0, Y(y), px(skin(T, 0, y) + 7), 0xdce9f4, { rx: Math.PI / 2 }); for (const s of [-1, 1]) { const q = [[s * 42, 492, 16], [s * 6, 520, 13], [s * 26, 534, 11]]; s > 0 ? tri(q[0], q[1], q[2], C.shirtL) : tri(q[0], q[2], q[1], C.shirtL); } }
    tri([-32, 490, 14], [0, shirt ? 530 : 522, 9], [32, 490, 14], C.skinD); g.cyl(px(43), px(47), px(50), 12, 0, Y(480), px(-6), C.skinD);
    const w = shirt ? 1 : 1.32, L = [[-56, 456, -50], [-46, 470, -64], [0, 0, 0]], col = shirt ? C.shirtL : C.jacketL; for (const s of [-1, 1]) {
      const pr = (x, y, z) => [px(s * x), Y(y), px(z)], f = (a, b, c, d, cc) => (s > 0 ? g.quad(a, b, c, d, cc) : g.quad(d, c, b, a, cc)), up = [pr(0, 450, -58), pr(44, 454, -44), pr(58, 466, -4), pr(48, 482, 46), [px(s * (shirt ? 10 : 20)), Y(shirt ? 512 : 524), px(skin(T, 14, shirt ? 512 : 524) + 11)]], dn = [pr(0, 482, -72), pr(58, 484, -58), pr(80, 494, -2), [px(s * 74 * w * 0.95), Y(522 + (w - 1) * 40), px(skin(T, 74 * w * 0.95, 522 + (w - 1) * 40) + 9)], [px(s * 44 * w), Y(536 + (w - 1) * 30), px(skin(T, 44 * w, 536 + (w - 1) * 30) + 12)]];
      for (let i = 0; i < 4; i++) { f(dn[i], dn[i + 1], up[i + 1], up[i], i % 2 ? col : J[0]); f(up[i], up[i + 1], dn[i + 1], dn[i], D); }
    }
  }
  // strap: right shoulder to left hip, front and back
  const S = (t, back) => { const x = -86 + t * 216, y = 492 + t * 280; return [x, y, skin(T, x, y, back) + (back ? -6 : 7)]; };
  for (const back of [false, true]) for (let i = 0; i < 14; i++) { const a = S(i / 14, back), b = S((i + 1) / 14, back), ux = 0.79 * 13, uy = -0.61 * 13, q = (p, k) => { const X = p[0] + ux * k, Yy = p[1] + uy * k; return [px(X), Y(Yy), px(skin(T, X, Yy, back) + (back ? -8 : 12))]; }; const A = [q(a, -1), q(b, -1), q(b, 1), q(a, 1)]; if (back) A.reverse(); g.quad(A[3], A[2], A[1], A[0], i % 2 ? C.bag : 0xa1692f); }
  g.box(px(27), px(6), px(124), px(-88), Y(487), px(-3), C.bag, { rz: 0.62 });
  if (bag) within(g, new THREE.Matrix4().compose(V([px(bag[0]), Y(bag[1]), px(bag[2])]), new THREE.Quaternion().setFromEuler(new THREE.Euler(bag[3] || 0, 0, -0.14)), V([1, 1, 1])), () => { const q = (w, h, d, x, y, z, c, o) => g.box(px(w), px(h), px(d), px(x), px(y), px(z), c, o); q(56, 140, 128, 0, 0, 0, C.bag); q(58, 16, 130, 0, -64, 0, C.bagD); q(12, 74, 134, 28, 34, 0, 0xb47e45); q(64, 10, 134, 0, 72, 0, 0xb47e45); q(6, 5, 134, 34, -3, 0, C.bagD); q(6, 40, 20, 36, 2, 0, C.metal); q(5, 14, 24, 37, -4, 0, 0x74777c); for (const s of [-1, 1]) q(30, 44, 5, 0, 48, s * 66, C.bagD); });
  if (o.scarf) {
  const wrap = (R, c1, c2) => loft(g, R, (i, k) => ((k * 3 + i * 5) % 4 < 2 ? c1 : c2), { n: 18, e: 2.3, tilt: 0.3 });
  wrap([[490, 84, 82, -86], [464, 93, 88, -92], [452, 86, 80, -86], [456, 66, 62, -66]], C.scarf, 0x30365e); wrap([[526, 60, 66, -52], [520, 86, 86, -76], [504, 104, 97, -97], [484, 101, 95, -98], [472, 88, 84, -86]], 0x2f355c, C.scarfD);
  for (let i = 0; i < 4; i++) { const y0 = 520 + i * 29, y1 = y0 + 29, w0 = 26 + i * 1.6, w1 = w0 + 1.6, x = -68, q = (X, yy, k) => [px(x + X), Y(yy), px(skin(T, x, yy) + k)]; for (const [xa, xb, c] of [[-1, -0.1, C.scarf], [-0.1, 1, 0x333a63]]) g.quad(q(xa * w1, y1, 16), q(xb * w1, y1, 16), q(xb * w0, y0, 18), q(xa * w0, y0, 18), c); for (const s of [-1, 1]) g.quad(q(s * w0, y0, 0), q(s * w1, y1, 0), q(s * w1, y1, 16), q(s * w0, y0, 18), C.scarfD); }
  for (let i = 0; i < 7; i++) g.box(px(7), px(28), px(9), px(-68 - 27 + i * 9), Y(650), px(skin(T, -68, 650) + 11), i % 2 ? C.scarf : C.scarfD);
  }
  for (const s of [-1, 1]) {
    const sh = [px(s * 103), Y(546), px(-6)], hd = hands[s > 0 ? 1 : 0], el = elbow(sh, hd, px(132), px(128), [s * 0.75, -1, -0.35]), jc = (i, k) => J[(k * 2 + i) % 3];
    joint(g, sh, 45, J[0]); const dir = V(hd).sub(V(el)), L = dir.length(); dir.divideScalar(L); const sk = (i, k) => (k % 3 ? C.skin : C.skinL);
    if (shirt) { limb(g, sh, el, [[0, 44], [0.5, 49], [0.93, 53], [0.94, 36]], jc); limb(g, sh, el, [[0.8, 54], [0.81, 54.6], [0.825, 54]], C.shirtS); limb(g, sh, el, [[0.7, 36], [1, 36]], sk); joint(g, el, 36, C.skin); limb(g, el, hd, [[0, 36], [0.35, 37], [1, 25]], sk); }
    else { limb(g, sh, el, [[0, 45], [0.5, 45], [1, 43]], jc); joint(g, el, 43, J[1]); const wr = V(el).addScaledVector(dir, L - px(24)).toArray(); limb(g, el, wr, [[0, 43], [0.6, 42], [0.93, 41], [1, 33]], jc); limb(g, wr, hd, [[0, 33], [0.1, 36], [0.9, 36], [1, 30]], (i, k) => (k % 2 ? C.jacketD : C.jacket), 14); }
    if (parka) { const mid = V(sh).lerp(V(el), 0.36), out = new THREE.Vector3(s, 0.75, 0.1); { const d2 = V(el).sub(V(sh)).normalize(); out.addScaledVector(d2, -out.dot(d2)).normalize(); const z2 = new THREE.Vector3().crossVectors(d2, out); within(g, new THREE.Matrix4().makeBasis(out, d2, z2).setPosition(mid.addScaledVector(out, px(43))), () => g.box(px(6), px(38), px(36), 0, 0, 0, C.jacketD).box(px(8), px(3), px(38), 0, px(-18), 0, C.seam)); } }
    const gz = grip ? new THREE.Vector3(-s * 0.35, 1, 0.1) : new THREE.Vector3(-s * 0.15, -0.1, 1); gz.addScaledVector(dir, -gz.dot(dir)).normalize(); const gx = new THREE.Vector3().crossVectors(dir, gz); glove(g, new THREE.Matrix4().makeBasis(gx, dir, gz).setPosition(...hd), gx.x * s > 0 ? 1 : -1, grip, ...o.glove);
  }
}
function legs(g, o, feet, sit) {
  const [P0, P1, P2] = o.pants;
  loft(g, sit ? [[905, 116, 96, -84], [880, 126, 104, -92], [840, 122, 98, -88]] : [[915, 118, 92, -84], [880, 124, 94, -88], [845, 122, 92, -86]], P0, { n: 14, e: 3 });
  if (o.top === 'shirt') { loft(g, [[848, 122, 94, -88], [815, 121, 95, -90], [776, 118, 95, -88]], P0, { n: 14, e: 3 }); loft(g, [[812, 122, 99, -93], [788, 121, 99, -92]], C.belt, { n: 20, e: 3 }); g.box(px(46), px(28), px(7), 0, Y(800), px(101), C.metal).box(px(36), px(18), px(8), 0, Y(800), px(101.5), 0xb5b8bc); }
  for (const s of [-1, 1]) {
    const hip = [px(s * 62), sit ? px(4) : Y(884), sit ? px(20) : 0], ft = feet[s > 0 ? 1 : 0], kn = elbow(hip, ft, px(157), px(119), sit ? [s * 0.12, 1, 0.5] : [0, 0, 1]), c = (i, k) => [P0, P1, P2][(k * 2 + i) % 3];
    limb(g, hip, kn, [[0, 62], [0.5, 58], [1, 51]], c); joint(g, kn, 51, P0); limb(g, kn, ft, o.low ? [[0, 51], [0.6, 49], [1.2, 50], [1.55, 54], [1.74, 50], [1.75, 40]] : o.cargo ? [[0, 51], [0.55, 50], [0.82, 57], [1, 45]] : [[0, 51], [0.55, 49], [1, 56], [1.2, 47]], c);
    if (o.cargo) { const m = V(hip).lerp(V(kn), 0.48), d = V(kn).sub(V(hip)).normalize(), o = new THREE.Vector3(s, 0, 0); o.addScaledVector(d, -o.dot(d)).normalize(); within(g, new THREE.Matrix4().makeBasis(o, d, new THREE.Vector3().crossVectors(o, d)).setPosition(m.addScaledVector(o, px(58))), () => g.box(px(16), px(92), px(76), 0, 0, 0, P1).box(px(22), px(30), px(82), 0, px(-34), 0, P2).box(px(23), px(3), px(82), 0, px(-18), 0, 0x232428)); }
    boot(g, ft, sit ? -0.35 : 0, o.cuff);
  }
}

/** Standing figure as drawn on the sheet: origin on the ground. */
export function buildPostman(season = 'zima', mat = null) {
  const o = OUTFITS[season] || OUTFITS.zima;
  const G = new THREE.Group(), g = new GB(), m = mat || new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.4 });
  legs(g, o, [[px(-73), Y(1158), 0], [px(73), Y(1158), 0]], false); upper(g, o, [[px(-290), Y(742), px(8)], [px(290), Y(742), px(8)]], false, [160, 815, 6]);
  const b = new THREE.Mesh(g.build(), m), h = new THREE.Mesh(head(o), m), u = new THREE.Group(); u.position.y = px(1310 - HIP); u.add(b, h); G.add(u); b.castShadow = h.castShadow = true; return { group: G, head: h, body: b, mat: m };
}

/** Seated behind the wheel. seat = [x, y, z, floor], wh = wheel hub, room = height left under the roof. */
export function buildSeated(seat, wh, tilt, R, foot, room, mat, season = 'zima') {
  const o = OUTFITS[season] || OUTFITS.zima;
  const [x, y, z] = seat, G = new THREE.Group(), g = new GB(), s = Math.min(1, room / (o.hat === 'bobble' ? 1.23 : 1.15)), hipY = y + 0.105 * s, hipZ = z - 0.08, lean = -0.13, inv = (p) => { const v = V(p).sub(V([x, hipY, hipZ])).divideScalar(s); return v; };
  const mm = new THREE.Matrix4().makeRotationX(lean), im = mm.clone().invert(), hand = (sd) => { const a = 0.32, hx = wh[0] + sd * Math.cos(a) * R, up = Math.sin(a) * R; const p = [hx + sd * 0.012, wh[1] + Math.cos(tilt) * up - 0.012, wh[2] - Math.sin(tilt) * up * -1 - 0.075]; return inv(p).applyMatrix4(im).toArray(); };
  legs(g, o, [-1, 1].map((sd) => inv([x + sd * 0.1, foot + 0.2 * s, z + 0.5]).toArray()), true); within(g, mm, () => upper(g, o, [hand(-1), hand(1)], true, null));
  const b = new THREE.Mesh(g.build(), mat), h = new THREE.Mesh(head(o), mat), hp = new THREE.Group(), piv = Y(470); h.geometry.translate(0, -piv, 0); h.position.set(0, piv, 0).applyMatrix4(mm); hp.add(b, h); hp.position.set(x, hipY, hipZ); hp.scale.setScalar(s); G.add(hp); return { group: G, head: h, body: b };
}
