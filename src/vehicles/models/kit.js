import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GB } from '../../props/builder.js';
import { axles } from '../specs.js';
import { PB, loft, curve, creased, round, rect, inset, dense, range, arc, V3 } from '../panel.js';

/*
 * Shared parts for cars traced from the reference sheets. A model file gives outlines in sheet pixels:
 * z along the side view (nose left), y down with the ground at o.g, x from the centre line of the front and rear views.
 */
export const C = { TRIM: 0x292b2d, RUB: 0x34383a, DARK: 0x0e0f10, SEAM: 0x140c0b, CHR: 0xd9dde0, LINER: 0x3c3b39 };
export const UP = [0, 1, 0.2], FW = [0, 0, 1], BW = [0, 0, -1], RS = [0, 0.13, 0.27, 0.4, 0.55, 0.7, 0.8, 0.87, 0.91, 0.94, 0.965, 0.985, 1];
export const mix = (a, b, t) => a + (b - a) * t;
/** 0 on the centre line, 1 at the edge: soft crown up to r0, then a quarter round. */
export const bow = (r, a, r0) => { const q = Math.max(0, (Math.min(1, r) - r0) / (1 - r0)); return a * r * r + (1 - a) * (1 - Math.sqrt(Math.max(0, 1 - q * q))); };

/* fit: [width, height, overhangs], the small correction from the drawing to the dimensions printed on the sheet. */
export function kit(s, color, o) { // o: f, r (wheel px), g (ground px), kx, prof, folds, plan, crease?, bell?
  const [zf, zr] = axles(s), k = (zf - zr) / (o.r - o.f), [fx, fy, fl] = o.fit || [1, 1, 1], kx = o.kx * fx, Z = (p) => zf - (p < o.f ? (p - o.f) * fl : p > o.r ? o.r - o.f + (p - o.r) * fl : p - o.f) * k, Y = (p) => (o.g - p) * k * fy, M = { kx, Y, Z };
  const paint = new PB(), matte = new PB(), chrome = new PB(), glass = new PB(), mg = new GB(), cg = new GB(), rk = new GB(), L = { head: new PB(), tail: new PB(), amber: new PB(), rev: new PB(), fog: new PB() }, plates = [], K = {}, pair = (f) => { f(1); f(-1); };
  const prof = creased(o.prof, o.folds), plan = curve(o.plan), ref = o.crease?.at || 0, crease = o.crease ? curve(o.crease.pts) : () => 0, bell = o.crease ? curve(o.crease.bell) : () => 0, q2y = (z, q) => q + (crease(z) - ref) * bell(q), y2q = (z, y) => { if (!o.crease) return y; let q = y; for (let i = 0; i < 7; i++) q = y - (crease(z) - ref) * bell(q); return q; };
  const extra = o.extra || (() => 0), side = (z, y) => prof(y2q(z, y)) * plan(z) + extra(z, y), S = (z, y) => [side(z, y) * kx, Y(y), Z(z)], Sq = (z, q) => S(z, q2y(z, q)), qd = (poly, st = 14) => (st ? dense(poly, st, true) : poly).map(([z, y]) => [z, y2q(z, y)]);
  const zmin = o.zE[0], zmax = o.zE[1];
  Object.assign(K, { zf, zr, k, kx, Z, Y, M, paint, matte, chrome, glass, mg, cg, L, pair, side, S, plates, color });

  K.loft = (rows, m = {}) => loft(rows, side, { ...M, ...m });
  /** Rows of a loft as the matching top edge of the side shell. */
  K.edge = (f, zs) => zs.map((z) => [f.ze(z), f.ye(z)]);
  K.sheet = (G, f, zs, col, rs = RS, p = {}) => G.grid(f, rs.map((r) => (z) => r * f.edge(z)), zs, col, { mirror: 1, out: UP, ...p });
  K.sidePatch = (G, poly, col, p = {}) => G.patch(Sq, qd(poly), col, { mirror: 1, folds: o.folds, eps: 0.3, us: range(zmin, zmax, p.du || 22), vs: p.vs || o.vs, ...p, holes: (p.holes || []).map((h) => qd(h)) });
  K.seam = (pts, w = 0.0055, p = {}) => paint.trim(S, pts, w, p.h || 0.0012, C.SEAM, { mirror: 1, step: 9, ...p });
  K.line = (f, pts, w = 0.0055, p = {}) => paint.trim(f, pts, w, 0.0012, C.SEAM, { mirror: 1, out: UP, ...p });

  /** Rounded nose or tail: closes the side shell at z = zE. Domain (x, y) of the front or rear view. zc(y): silhouette on the centre line. */
  K.cap = (zE, zc, a, r0) => { const c = curve(zc), f = (x, y) => { const E = side(zE, y), r = Math.min(1, Math.abs(x) / E); return [Math.sign(x) * r * E * kx, Y(y), Z(zE + (c(y) - zE) * (1 - (typeof a === 'function' ? a(r) : bow(r, a, r0))))]; }; f.edge = (y) => side(zE, y); f.zE = zE; return f; };
  /** Wrap-around end panel. Domain (u, y), u = -100..100 along the girth, so both corners stay evenly meshed. zE, zc: edge and centre line by height; r0 where the corner starts; lift(y) lowers the row towards the sides. */
  K.wrap = ({ zE, zc, a = 0.05, r0, R, lift = () => 0 }) => {
    const e = curve(zE), c = curve(zc), q0 = typeof r0 === 'number' ? () => r0 : curve(r0), par = (y) => { const r = q0(y), D = Math.abs(c(y) - e(y)) * k, A = (1 - r) * R * kx, l = (Math.PI * (3 * (A + D) - Math.sqrt((3 * A + D) * (A + 3 * D)))) / 4, fl = r * R * kx; return [r, fl / (fl + l), fl + l]; };
    const f = (u, y) => { const t = Math.abs(u) / 100, [r, t0] = par(y), th = (Math.max(0, t - t0) / (1 - t0)) * 1.5708, q = t <= t0 ? (t / t0) * r : r + (1 - r) * Math.sin(th), w = a * q * q + (1 - a) * (1 - Math.cos(th)), yy = y + lift(y) * bow(q, 0.12, 0.5), z = c(yy) + (e(yy) - c(yy)) * w; return [Math.sign(u) * q * side(e(yy), yy) * kx, Y(yy), Z(z)]; };
    f.u = (x, y) => { const [r, t0] = par(y), q = Math.min(1, Math.abs(x) / side(e(y), y)); return Math.sign(x) * 100 * (q <= r ? (q / r) * t0 : t0 + (Math.asin((q - r) / (1 - r)) / 1.5708) * (1 - t0)); }; f.len = (y) => par(y)[2]; return f;
  };
  /** Drawing units per unit of u at height y. */
  K.unroll = (f, y) => f.len(y) / k / 100;
  K.capSheet = (G, f, ys, col, out, rs = [0, 0.2, 0.4, 0.58, 0.72, 0.8, 0.86, 0.9, 0.93, 0.955, 0.975, 0.99, 1]) => G.grid(f, rs.map((r) => (y) => r * f.edge(y)), ys, col, { mirror: 1, out });

  /** Painted surface with a glass in it. w(z): half width of the glass. */
  K.glazed = (f, zs, w, z0, z1, R, p = {}) => {
    const out = p.out || UP, full = zs.filter((z) => z < z0 - 1), low = zs.filter((z) => z > z1 + 1), m = p.paintCol || color, in_ = p.under ?? 3; if (full.length) K.sheet(paint, f, [...full, z0 + in_], m, RS, { out }); if (low.length) K.sheet(paint, f, [z1 - in_, ...low], m, RS, { out });
    paint.grid(f, [0, 0.4, 0.7, 0.85, 0.95, 1].map((q) => (z) => { const a = w(z) - in_; return a + (f.edge(z) - a) * q; }), range(z0 + in_, z1 - in_, 14), m, { mirror: 1, out });
    const side1 = [z0, ...range(z0, z1, 12).filter((z) => z > z0 + R[0] * 1.1 + 4 && z < z1 - R[1] * 1.1 - 4), z1], poly = round([...[...side1].reverse().map((z) => [-w(z), z]), ...side1.map((z) => [w(z), z])], side1.length > 1 ? [R[1], ...side1.slice(1, -1).map(() => 0), R[0], R[0], ...side1.slice(1, -1).map(() => 0), R[1]] : R[0], 6);
    for (const [z, d, r] of [[z0, 1, R[0]], [z1, -1, R[1]]]) { if (r < 3) continue; const p0 = [w(z), z], a = [w(z) - r - 5, z], b = [w(z + d * (r + 5)), z + d * (r + 5)], A = [w(z) - r, z], B = [w(z + d * r), z + d * r], cv = range(0, 1, 0.17).map((t) => [(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * p0[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * p0[1] + t * t * B[1]]); paint.patch(f, [p0, a, ...cv, b], m, { mirror: 1, out }); }
    glass.patch(f, poly, 0xffffff, { out, us: range(-w(z1), w(z1), 40), vs: range(z0, z1, 24), h: -0.004 });
    const rub = p.rub ?? 0.03; if (rub) matte.trim(f, inset(poly, p.rin ?? 1.5), rub, p.rh ?? 0.009, p.rc ?? 0x1b1d1f, { closed: 1, out }); if (p.chr) chrome.trim(f, inset(poly, p.cin ?? 2), p.chr, (p.rh ?? 0.009) + 0.003, C.CHR, { closed: 1, out }); return poly;
  };
  /** Side window: w(d) = outline moved inwards by d. */
  K.win = (p, R, seg = 4) => (d) => round(inset(p, d), R.map((x) => Math.max(0.8, x - d)), seg);
  K.window = (w, p = {}) => { glass.patch(S, w(p.gi ?? 0), 0xffffff, { mirror: 1, h: -0.012, us: range(zmin, zmax, 40), vs: [360, 400, 440] }); if (p.rub !== 0) matte.trim(S, w(p.ri ?? 4), p.rub || 0.02, p.rh || 0.004, p.rc ?? 0x17191b, { mirror: 1, closed: 1 }); if (p.chr) chrome.trim(S, w(p.ci ?? 1.5), p.chr, 0.008, C.CHR, { mirror: 1, closed: 1 }); };
  K.liner = (poly, wins, p = {}) => { K.trim = { y: Y(p.belt || 462), low: p.low ?? C.LINER, top: p.top ?? 0x6a6761 }; matte.patch(Sq, qd(poly, 30), (z, q) => (q > (p.belt || 462) ? p.low ?? C.LINER : p.top ?? 0x6a6761), { mirror: 1, out: [-1, 0, 0], us: range(zmin, zmax, 50), vs: [...(p.vs || [400, 461, 520, 580]).filter((v) => Math.abs(v - (p.belt || 462)) > 6), p.belt || 462].sort((a, b) => a - b), h: 0.03, holes: wins.map((w) => w(4).map(([z, y]) => [z, y2q(z, y)])) }); };

  /** Wheel opening outline, rear to front or front to rear; r may be [rx, ry]. */
  K.arch = (c, y, R, yb, ye, n = 26) => { const [rx, ry] = Array.isArray(R) ? R : [R, R], q = (v) => Math.asin(Math.max(-1, Math.min(1, (y - v) / ry))), a0 = Math.PI + q(yb), a1 = 2 * Math.PI - q(ye); return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [c + rx * Math.cos(a), y + ry * Math.sin(a)]; }); };
  K.wheelhouse = (P, y, p = {}) => { matte.trim(S, P, 0.011, 0.003, C.DARK, { mirror: 1, step: 20 }); const xi = p.xi ?? 0.42, c = (P[0][0] + P[P.length - 1][0]) / 2, hub = [xi, Y(y), Z(c)]; for (let i = 0; i < P.length - 1; i++) { const a = S(...P[i]), b = S(...P[i + 1]), d = [xi, b[1], b[2]], e = [xi, a[1], a[2]]; matte.flat(a, b, d, e, 0x0a0a0b, [0, -1, 0], 1); matte.tri([e, d, hub], [[1, 0, 0], [1, 0, 0], [1, 0, 0]], 0x070708, 1); } };
  K.flare = (P, w, h, b, col = color) => paint.pad(S, [...P, ...w.reverse()], h, col, { mirror: 1, b, step: 30, h0: 0 });
  K.slab = (a, b, y0, y1, w, c = 0x141516) => mg.box(w * 2 * kx, Y(y0) - Y(y1), Z(a) - Z(b), 0, (Y(y0) + Y(y1)) / 2, (Z(a) + Z(b)) / 2, c);

  /** Bumper: outline [[x, z], …] from the centre outwards, section [[inwards, y], …], all in pixels. */
  K.bumper = (path, sec, G = chrome, col = C.CHR) => { const p = path.map(([x, z]) => [x * kx, Z(z)]); G.sweep(p, sec.map(([d, y]) => [d * k, Y(y)]), col, { mirror: 1 }); const e = p[p.length - 1], q = p[p.length - 2], t = V3.unit([e[0] - q[0], 0, e[1] - q[1]]), n = [t[2], -t[0]], sg = n[0] * e[0] + n[1] * e[1] < 0 ? -1 : 1, pt = ([d, y]) => [e[0] - n[0] * sg * d * k, Y(y), e[1] - n[1] * sg * d * k]; for (let i = 1; i < sec.length - 1; i++) { const a = pt(sec[0]), b = pt(sec[i]), c = pt(sec[i + 1]); G.tri([a, b, c], [t, t, t], typeof col === 'function' ? col(0) : col, 1); } };
  K.bend = (pts, n = 14) => { const x = curve(pts.map((p, i) => [i, p[0]])), z = curve(pts.map((p, i) => [i, p[1]])); return range(0, pts.length - 1, (pts.length - 1) / n).map((t) => [x(t), z(t)]); };

  // lamps
  K.at = (f, x, y, h = 0) => { const p = f(x, y); return [p[0], p[1], p[2] + h]; };
  /** Fluted glass of any outline laid on f. */
  K.lens = (G, f, poly, p = {}) => { const cx = p.c?.[0] ?? 0, cy = p.c?.[1] ?? 0, st = p.st || 4, xs = poly.map((q) => q[0]), d = { out: p.out || FW, eps: p.eps || 0.3 }; G.patch(f, poly, (x) => (Math.floor((x - cx + 1000 * st) / st) % 2 ? p.a ?? 0xc3c6c4 : p.b ?? 0x9ea4a6), { ...d, h: p.h || 0, us: Array.from({ length: Math.ceil((Math.max(...xs) - Math.min(...xs)) / st) + 1 }, (_, i) => cx + (Math.floor((Math.min(...xs) - cx) / st) + i) * st), vs: [cy] }); if (p.r) { const O = (q, n = 24) => arc(cx, cy, q, 0, 6.2832 * (1 - 1 / n), n - 1); G.patch(f, O(p.r), 0x5a6063, { ...d, holes: [O(p.r * 0.74)], h: (p.h || 0) + 0.0008 }); G.patch(f, O(p.r * 0.74), 0x9da2a4, { ...d, h: (p.h || 0) + 0.0012 }); } };
  /** Round lamp standing on the body: x, y in pixels, z in pixels of the side view, r in metres. */
  K.round = (G, x, y, z, r, p = {}) => pair((q) => { const c = [q * x * kx, Y(y), Z(z)], d = p.dir || 1, f = (a, b) => [c[0] + a * r, c[1] + b * r, c[2] + d * (p.dome ?? 0.2) * r * (1 - a * a - b * b)], O = arc(0, 0, 1, 0, 6.2832 * (1 - 1 / 36), 35), out = d > 0 ? FW : BW; if (p.col) G.patch(f, O, p.col, { out, eps: 0.01, us: range(-1, 1, 0.33), vs: range(-1, 1, 0.33) }); else K.lens(G, f, O, { st: 0.09, r: p.cap ?? 0.33, eps: 0.01, out }); (p.ringM ? mg : cg).add(new THREE.TorusGeometry(r + 0.004, p.ring || 0.006, 8, 36), ...c, p.ringM || 0xc8ccd0, { smooth: 1 }); if (p.can) mg.cyl(r + 0.006, r + 0.004, p.can, 28, c[0], c[1], c[2] - (d * p.can) / 2, p.canCol ?? 0x101112, { rx: Math.PI / 2, smooth: 1 }); });

  K.plate = (y0, y1, w, z, dir = 1, p = {}) => { const f = (x, y) => [x * kx, Y(y), Z(z)], out = dir > 0 ? FW : BW; matte.pad(f, rect(-w, y0, w, y1, 3), 0.006, 0x4a4d4d, { out, b: 0.8, h0: -0.03 }); chrome.trim(f, rect(-w + 1.4, y0 + 1.4, w - 1.4, y1 - 1.4, 2.5), 0.007, 0.009, 0x9fa3a5, { out, closed: 1 }); plates.push([0, Y((y0 + y1) / 2), Z(z) + dir * 0.004, dir]); };
  K.mirror = (x, y, z, w, h, p = {}) => (p.one ? [1] : [1, -1]).forEach((q) => { const ry = q * (p.ry ?? 0.45), c = [q * x * kx, Y(y), Z(z)], ax = [Math.cos(ry), 0, -Math.sin(ry)], bk = [-Math.sin(ry), 0, -Math.cos(ry)], P = (a, b, d) => [c[0] + ax[0] * a + bk[0] * d, c[1] + b, c[2] + ax[2] * a + bk[2] * d], G = p.chrome ? cg : mg, m = p.chrome ? 0xcfd3d6 : 0x202224; G.add(new RoundedBoxGeometry(w, h, p.d || 0.05, 4, Math.min(h * 0.32, (p.d || 0.05) * 0.48)), ...c, m, { smooth: 1, ry }); if (!p.flat) G.add(new RoundedBoxGeometry(w * 0.76, h * 0.76, 0.05, 3, 0.02), ...P(0, 0, -0.014), m, { smooth: 1, ry }); chrome.patch((a, b) => P(a, b, (p.d || 0.05) / 2 + 0.0006), rect(-w * 0.43, -h * 0.4, w * 0.43, h * 0.4, h * 0.14, 3), 0xbfc6cb, { out: BW, eps: 0.001 }); const f = p.foot || [side(z - 14, y + 24), y + 24, z - 14]; G.beam(P(-q * w * 0.3, -h * 0.4, 0), [q * f[0] * kx, Y(f[1]), Z(f[2])], p.arm || 0.022, m); if (!p.nofoot) G.add(new RoundedBoxGeometry(0.03, 0.026, 0.09, 2, 0.01), q * (f[0] + 2) * kx, Y(f[1]), Z(f[2]), m, { smooth: 1 }); });
  /** Point on a surface pushed outwards. */
  K.on = (f, x, z, h) => { const p = f(x, z), e = 0.5, n = V3.unit(V3.cross(V3.sub(f(x, z + e), f(x, z - e)), V3.sub(f(x + e, z), f(x - e, z)))); return V3.off(p, n[1] > 0 ? n : n.map((t) => -t), h); };
  K.zAt = (f, x, y, a, b) => { const up = f(x, b)[1] > f(x, a)[1]; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (f(x, m)[1] < Y(y) === up) a = m; else b = m; } return (a + b) / 2; };
  K.wiper = (base, f, p0, tip, b0, b1, p = {}) => { const c = p.col ?? 0x131415, a = K.on(base, ...p0, 0.012), b = K.on(f, ...tip, 0.022), m = V3.off(a, V3.sub(b, a), 0.5); m[1] += 0.006; mg.cyl(0.013, 0.016, 0.03, 12, a[0], a[1] - 0.004, a[2], p.col ? 0x8d9294 : 0x101112, { smooth: 1 }).beam(a, m, 0.013, c).beam(m, b, 0.01, c); for (let i = 0; i < 5; i++) { const P = (t) => [mix(b0[0], b1[0], t), mix(b0[1], b1[1], t)]; mg.beam(K.on(f, ...P(i / 5), 0.007), K.on(f, ...P((i + 1) / 5), 0.007), 0.009, 0x0c0c0d); if (i && i < 4) mg.beam(K.on(f, ...P(i / 5), 0.017), K.on(f, ...P((i + 1) / 5), 0.017), 0.008, c); } };

  // interior
  const rb = (K.rb = (w, h, d, r, x, y, z, c, q = {}) => mg.add(new RoundedBoxGeometry(w, h, d, 3, r), x, y, z, c, { smooth: 1, ...q }));
  K.seat = (x, y, z, p = {}) => { const a = p.a ?? 0x4d4a46, b = p.b ?? 0x5b5751, w = p.w ?? 0.48, h = p.h ?? 0.54; rb(w, 0.14, 0.48, 0.055, x, y - 0.03, z, a, { rx: -0.08 }); rb(w * 0.72, 0.05, 0.4, 0.022, x, y + 0.035, z + 0.01, b, { rx: -0.08 }); rb(w, h, 0.13, 0.06, x, y + h / 2, z - 0.28, a, { rx: -0.2 }); rb(w * 0.7, h * 0.84, 0.05, 0.022, x, y + h / 2, z - 0.215, b, { rx: -0.2 }); if (p.ribs) for (let i = -3; i <= 3; i++) mg.box(0.006, h * 0.74, 0.012, x + i * w * 0.095, y + h / 2, z - 0.193, a, { rx: -0.2 }); if (p.head) rb(0.25, 0.19, 0.09, 0.042, x, y + h + 0.13, z - 0.38, a, { rx: -0.12 }); mg.box(w * 0.85, Math.max(0.04, y - 0.1 - p.fl || 0.08), 0.4, x, y - 0.13, z, 0x151617); };
  K.bench = (y, z, w, p = {}) => { const a = p.a ?? 0x4d4a46, b = p.b ?? 0x5b5751, h = p.h ?? 0.5; rb(w, 0.16, 0.46, 0.06, 0, y, z, a); rb(w, h, 0.14, 0.06, 0, y + h / 2 + 0.04, z - 0.27, a, { rx: -0.25 }); for (const x of [-w / 4, w / 4]) { rb(w * 0.42, h * 0.85, 0.05, 0.02, x, y + h / 2 + 0.05, z - 0.2, b, { rx: -0.25 }); rb(w * 0.42, 0.05, 0.38, 0.02, x, y + 0.075, z, b); } };
  K.cabin = (p) => { const { fl, w, z0, z1, dz, dy } = p; mg.box(w, 0.02, Z(z0) - Z(z1), 0, fl, (Z(z0) + Z(z1)) / 2, 0x1d1d1e).box(w, Y(dy) - fl, 0.03, 0, (fl + Y(dy)) / 2 - 0.03, Z(z0), 0x161617); rb(w, 0.13, 0.3, 0.045, 0, Y(dy) - 0.05, Z(dz), p.dash ?? 0x26282a); rb(w * 0.97, 0.13, 0.16, 0.04, 0, Y(dy) - 0.15, Z(dz) + 0.02, 0x1f2123); rb(0.36, 0.09, 0.2, 0.03, p.sx, Y(dy) + 0.02, Z(dz) - 0.04, 0x202224); mg.beam([0, fl, Z(dz) - 0.35], [0, fl + 0.3, Z(dz) - 0.4], 0.016, 0x101112).blob(0.026, 2, 0, fl + 0.32, Z(dz) - 0.4, 0x141516, { jitter: 0, smooth: 1 }); };
  K.roofLiner = (f, z0, z1, c = 0x8a867c) => K.sheet(matte, f, range(z0, z1, 70), c, [0, 0.4, 0.8, 0.96], { h: 0.03, out: [0, -1, 0] });
  K.innerMirror = (y, z, p = {}) => { rb(0.2, 0.06, 0.03, 0.014, 0, Y(y), Z(z), 0x202224); chrome.patch((a, b) => [a, Y(y) + b, Z(z) - 0.0165], rect(-0.088, -0.023, 0.088, 0.023, 0.01), 0x9fa8ae, { out: BW, eps: 0.001 }); mg.beam([0, Y(y) + 0.02, Z(z)], [0, Y(p.top ?? y - 20), Z(z + 8)], 0.012, 0x202224); };
  /** Roof rack, shown only when parcels are aboard. */
  K.rack = (y, w, z0, z1, foot) => { const ry = Y(y) + 0.05, n = 4; for (let i = 0; i < n; i++) { const z = Z(mix(z0, z1, (i + 0.15) / (n - 0.7))); rk.beam([-w * kx - 0.05, ry, z], [w * kx + 0.05, ry, z], 0.028, C.TRIM, { rh: 0.02 }); pair((q) => rk.beam([q * (w * kx + 0.05), ry, z], [q * foot[0] * kx, Y(foot[1]), z], 0.024, C.TRIM)); } for (const x of [-1, -0.6, -0.2, 0.2, 0.6, 1]) rk.beam([x * w * kx, ry + 0.02, Z(z0)], [x * w * kx, ry + 0.02, Z(z1)], Math.abs(x) === 1 ? 0.024 : 0.034, Math.abs(x) === 1 ? C.TRIM : 0x7d5f40, { rh: 0.016 }); K.rackBox = { z0: Z(z0 + 3), z1: Z(z1 - 3), y: ry + 0.022, w: w * kx }; };
  K.done = (p) => { matte.take(mg); chrome.take(cg); return { geo: { paint: paint.build(), matte: matte.build(), chrome: chrome.build(), glass: glass.build(), head: L.head.build(), tail: L.tail.build(), amber: L.amber.build(), rev: L.rev.build(), fog: L.fog.build() }, tinted: 1, glassOp: 0.2, plates, roofRack: rk.P.length ? rk.build() : null, rack: K.rackBox, zN: zf + 0.6, zT: zr - 0.6, bed: null, trim: K.trim, ...p }; };
  return K;
}
