import * as THREE from 'three';

/*
 * Panel toolkit: car bodies built from outlines read off a drawing.
 * A surface is a function (u, v) -> [x, y, z]; every part is a 2D outline laid on such a surface.
 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, off = (p, n, h) => [p[0] + n[0] * h, p[1] + n[1] * h, p[2] + n[2] * h];
export const V3 = { sub, cross, dot, unit, off };

/** Monotone cubic through points [[x, y], …]; no overshoot. */
export function curve(pts) {
  const n = pts.length, X = pts.map((p) => p[0]), Y = pts.map((p) => p[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]));
  return (x) => { if (x <= X[0]) return Y[0]; if (x >= X[n - 1]) return Y[n - 1]; let i = 0; while (x > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (x - X[i]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * Y[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * Y[i + 1] + (b - a) * h * m[i + 1]; };
}
/** Several monotone curves joined at sharp creases. */
export function creased(pts, creases) { const cut = [0]; pts.forEach((p, i) => { if (creases.includes(p[0]) && i && i < pts.length - 1) cut.push(i); }); cut.push(pts.length - 1); const f = cut.slice(1).map((c, i) => [pts[c][0], curve(pts.slice(cut[i], c + 1))]); return (x) => (f.find((q) => x <= q[0]) || f[f.length - 1])[1](x); }

/** Rounded corners; r is one radius or one per vertex. */
export function round(poly, r, seg = 4) {
  const out = [], n = poly.length;
  poly.forEach((p, i) => {
    let R = Array.isArray(r) ? r[i] : r; if (!R) return out.push(p);
    const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]); R = Math.min(R, la * 0.49, lb * 0.49);
    const s = [p[0] + ((a[0] - p[0]) / la) * R, p[1] + ((a[1] - p[1]) / la) * R], e = [p[0] + ((b[0] - p[0]) / lb) * R, p[1] + ((b[1] - p[1]) / lb) * R];
    for (let k = 0; k <= seg; k++) { const t = k / seg, q = 1 - t; out.push([q * q * s[0] + 2 * q * t * p[0] + t * t * e[0], q * q * s[1] + 2 * q * t * p[1] + t * t * e[1]]); }
  }); return out;
}
export const rect = (x0, y0, x1, y1, r = 0, seg = 3) => round([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], r, seg);
const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** Moves the outline inwards by d. */
export function inset(poly, d) {
  const n = poly.length, s = area(poly) > 0 ? 1 : -1;
  return poly.map((p, i) => { const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], e1 = [p[0] - a[0], p[1] - a[1]], e2 = [b[0] - p[0], b[1] - p[1]], l1 = Math.hypot(...e1) || 1, l2 = Math.hypot(...e2) || 1, n1 = [-e1[1] / l1 * s, e1[0] / l1 * s], n2 = [-e2[1] / l2 * s, e2[0] / l2 * s], m = [n1[0] + n2[0], n1[1] + n2[1]], q = Math.max(0.5, (m[0] * n1[0] + m[1] * n1[1])); return [p[0] + (m[0] / q) * d, p[1] + (m[1] / q) * d]; });
}
export function dense(pts, step, closed) { const o = []; const n = pts.length; for (let i = 0; i < (closed ? n : n - 1); i++) { const a = pts[i], b = pts[(i + 1) % n], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let j = 0; j < k; j++) o.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); } if (!closed) o.push(pts[n - 1]); return o; }
export const range = (a, b, step) => { const n = Math.max(1, Math.round((b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
export const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });

function normalAt(fn, u, v, e) { const a = fn(u + e, v), b = fn(u - e, v), c = fn(u, v + e), d = fn(u, v - e); return unit(cross(sub(a, b), sub(c, d))); }
function slice(tris, ax, at) { // cuts triangles along coordinate ax = at, sharing the cut points
  const out = []; for (const t of tris) {
    const a0 = t[0][ax] - at, a1 = t[1][ax] - at, a2 = t[2][ax] - at, up = (a0 > 1e-6) + (a1 > 1e-6) + (a2 > 1e-6), dn = (a0 < -1e-6) + (a1 < -1e-6) + (a2 < -1e-6); if (!up || !dn) { out.push(t); continue; } const s = [a0, a1, a2];
    const cut = (i, j) => { const k = s[i] / (s[i] - s[j]), a = t[i], b = t[j], q = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; q[ax] = at; return q; };
    const z = s.findIndex((x) => Math.abs(x) <= 1e-6); if (z >= 0) { const i = (z + 1) % 3, j = (z + 2) % 3, m = cut(i, j); out.push([t[z], t[i], m], [t[z], m, t[j]]); continue; }
    const k = s.findIndex((x) => (up === 1 ? x > 0 : x < 0)), i = (k + 1) % 3, j = (k + 2) % 3, a = cut(k, i), b = cut(k, j); out.push([t[k], a, b], [a, t[i], t[j]], [a, t[j], b]);
  } return out;
}

/** Every grid cell gets one clean outline and is triangulated anew: points left by the first triangulation go, the longest thin triangles are flipped away. */
function remesh(T, P, holes, poly, us, vs) {
  const asc = (a) => [...a].sort((x, y) => x - y), U = asc(us), W = asc(vs), at = (A, x) => { let i = 0; while (i < A.length && A[i] < x) i++; return i; }, key = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`, near = (A, x) => A.some((y) => Math.abs(x - y) < 1e-4);
  const rings = [poly, ...holes], corner = new Set(P.map(key)), memo = new Map();
  const G = []; for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y; if (l > 1e-12) G.push(a[0], a[1], x, y, l, Math.min(a[0], b[0]) - 2e-4, Math.max(a[0], b[0]) + 2e-4, Math.min(a[1], b[1]) - 2e-4, Math.max(a[1], b[1]) + 2e-4); } const F = Float64Array.from(G);
  const edge = (p) => { const x = p[0], y = p[1]; for (let i = 0; i < F.length; i += 9) { if (x < F[i + 5] || x > F[i + 6] || y < F[i + 7] || y > F[i + 8]) continue; const dx = x - F[i], dy = y - F[i + 1], t = Math.max(0, Math.min(1, (dx * F[i + 2] + dy * F[i + 3]) / F[i + 4])); if (Math.hypot(dx - F[i + 2] * t, dy - F[i + 3] * t) < 2e-4) return true; } return false; };
  const keep = (p) => { const k = key(p); if (!memo.has(k)) memo.set(k, corner.has(k) || (near(U, p[0]) && near(W, p[1])) || edge(p)); return memo.get(k); };
  const cells = new Map(); for (const t of T) { if (Math.abs(area(t)) < 1e-7) continue; const k = at(U, (t[0][0] + t[1][0] + t[2][0]) / 3) * 1000 + at(W, (t[0][1] + t[1][1] + t[2][1]) / 3); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(area(t) > 0 ? t : [t[0], t[2], t[1]]); }
  const out = [], sum = (q) => q.reduce((s, t) => s + Math.abs(area(t)), 0);
  for (const q of cells.values()) {
    const E = new Map(), pt = new Map(); for (const t of q) for (let i = 0; i < 3; i++) { const a = key(t[i]), b = key(t[(i + 1) % 3]); pt.set(a, t[i]); if (a === b) continue; if (E.has(b + '|' + a)) E.delete(b + '|' + a); else E.set(a + '|' + b, [a, b]); }
    const next = new Map(); for (const [a, b] of E.values()) (next.get(a) || next.set(a, []).get(a)).push(b); const turn = (w, k, n) => { const a = pt.get(w), b = pt.get(k), c = pt.get(n), x = [b[0] - a[0], b[1] - a[1]], y = [c[0] - b[0], c[1] - b[1]]; return Math.atan2(x[0] * y[1] - x[1] * y[0], x[0] * y[0] + x[1] * y[1]); };
    const loops = []; while (next.size) { const L = [], s = next.keys().next().value; let k = s, w = null; do { L.push(pt.get(k)); const c = next.get(k); if (!c) { k = null; break; } /* outlines that touch in a point part to the left */ let i = 0; if (w && c.length > 1) for (let j = 1; j < c.length; j++) if (turn(w, k, c[j]) > turn(w, k, c[i])) i = j; const n = c.splice(i, 1)[0]; if (!c.length) next.delete(k); w = k; k = n; } while (k !== s && L.length < 999); if (k === s) loops.push(L.filter(keep)); }
    const ar = (L) => L.reduce((s, p, i) => { const r = L[(i + 1) % L.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0), o = loops.filter((L) => ar(L) > 1e-3), h = loops.filter((L) => ar(L) < -1e-3); if (!o.length || (h.length && o.length > 1)) { out.push(...q); continue; }
    const R = []; for (const L of o) { const V = (a) => a.map((p) => new THREE.Vector2(p[0], p[1])), A = [...L, ...h.flat()]; R.push(...THREE.ShapeUtils.triangulateShape(V(L), h.map(V)).map((t) => t.map((i) => A[i])).filter((t) => Math.abs(area(t)) > 1e-7)); }
    if (Math.abs(sum(R) - sum(q)) > sum(q) * 2e-3 + 1e-4) { out.push(...q); continue; } flip(R); out.push(...R);
  } return out;
}
/** Swaps diagonals until the smallest angle of every pair is as large as it can be. */
function flip(R) {
  const cs = (a, b, c) => { const x = [a[0] - c[0], a[1] - c[1]], y = [b[0] - c[0], b[1] - c[1]]; return (x[0] * y[0] + x[1] * y[1]) / (Math.hypot(...x) * Math.hypot(...y) || 1); }, worst = (t) => Math.max(cs(t[1], t[2], t[0]), cs(t[2], t[0], t[1]), cs(t[0], t[1], t[2]));
  for (let pass = 0, more = true; more && pass < 12; pass++) { more = false;
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) for (let k = 0; k < 3; k++) {
      const a = R[i][k], b = R[i][(k + 1) % 3], c = R[i][(k + 2) % 3], m = R[j].indexOf(b); if (m < 0 || R[j][(m + 1) % 3] !== a) continue; const d = R[j][(m + 2) % 3], x = [c, a, d], y = [c, d, b], g = Math.sign(area(R[i]));
      if (area(x) * g > 1e-6 && area(y) * g > 1e-6 && Math.max(worst(x), worst(y)) < Math.max(worst(R[i]), worst(R[j])) - 1e-6) { R[i] = x; R[j] = y; more = true; break; }
    } }
}

/** Vertex buffer with explicit normals. */
export class PB {
  constructor() { this.P = []; this.N = []; this.C = []; this.c = new THREE.Color(); }
  tri(p, n, col, mirror, way) {
    const f = cross(sub(p[1], p[0]), sub(p[2], p[0])), l = Math.hypot(...f); if (l < 1e-10) return this; const m = [n[0][0] + n[1][0] + n[2][0], n[0][1] + n[1][1] + n[2][1], n[0][2] + n[1][2] + n[2][2]], o = (way ?? dot(f, m)) >= 0 ? [0, 1, 2] : [0, 2, 1]; this.c.set(col);
    for (const i of o) { this.P.push(...p[i]); this.N.push(...n[i]); this.C.push(this.c.r, this.c.g, this.c.b); }
    if (mirror) for (const i of [o[0], o[2], o[1]]) { this.P.push(-p[i][0], p[i][1], p[i][2]); this.N.push(-n[i][0], n[i][1], n[i][2]); this.C.push(this.c.r, this.c.g, this.c.b); }
    return this;
  }
  quad(a, b, c, d, n, col, mirror) { const N = Array.isArray(n[0]) ? n : [n, n, n, n]; return this.tri([a, b, c], [N[0], N[1], N[2]], col, mirror).tri([a, c, d], [N[0], N[2], N[3]], col, mirror); }
  flat(a, b, c, d, col, out, mirror) { let n = unit(cross(sub(c, a), sub(d, b))); if (dot(n, out) < 0) n = n.map((x) => -x); return this.quad(a, b, c, d, n, col, mirror); }

  /** Outline (with holes) laid on a surface. o: holes, us, vs (cut lines), out (direction of the visible side), h (offset), mirror, eps */
  patch(fn, poly, col, o = {}) {
    const holes = o.holes || [], all = [...poly, ...holes.flat()], S = THREE.ShapeUtils, toV = (q) => q.map((p) => new THREE.Vector2(p[0], p[1]));
    let c = toV(poly), hs = holes.map(toV), P = all; if (S.isClockWise(c)) { c = c.reverse(); P = [...[...poly].reverse(), ...holes.flat()]; } let T = S.triangulateShape(c, hs).map((t) => t.map((i) => P[i]));
    for (const u of o.us || []) T = slice(T, 0, u); for (const v of o.vs || []) T = slice(T, 1, v);
    if (o.us && o.vs) { // whole grid cells become two triangles again
      T = remesh(T, P, holes, poly, o.us, o.vs);
    }
    const e = o.eps || 0.4, out = o.out || [1, 0, 0]; let s = 0; for (const t of T) { const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3]; s += dot(normalAt(fn, m[0], m[1], e), out) * Math.abs(area(t)); } s = s >= 0 ? 1 : -1;
    for (const t of T) {
      const g = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3]; // creases: stay on this side of the fold
      const N = t.map((p) => { let v = p[1]; for (const c of o.folds || []) if (Math.abs(v - c) < e * 1.3) v = c + Math.sign(g[1] - c) * e * 1.3; return normalAt(fn, p[0], v, e).map((x) => x * s); });
      this.tri(t.map((p, i) => (o.h ? off(fn(p[0], p[1]), N[i], o.h) : fn(p[0], p[1]))), N, typeof col === 'function' ? col(g[0], g[1]) : col, o.mirror, area(t) * s);
    } return this;
  }
  /** Regular mesh: columns us (numbers or functions of v) by rows vs. */
  grid(fn, us, vs, col, o = {}) {
    const e = o.eps || 0.25, out = o.out || [0, 1, 0], U = (i, v) => (typeof us[i] === 'function' ? us[i](v) : us[i]), n = us.length, R = vs.map((v) => us.map((_, i) => { const u = U(i, v), p = fn(u, v), N = normalAt(fn, u, v, e); return { p, N }; })), c = R[vs.length >> 1][0], s = dot(c.N, out) >= 0 ? 1 : -1; for (const r of R) for (const q of r) { q.N = q.N.map((x) => x * s); if (o.h) q.p = off(q.p, q.N, o.h); }
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = R[j][i], b = R[j][i + 1], d = R[j + 1][i + 1], f = R[j + 1][i]; this.quad(a.p, b.p, d.p, f.p, [a.N, b.N, d.N, f.N], col, o.mirror); } return this;
  }
  /** Raised part: outline lifted by h with sloping edges (b = bevel in outline units). */
  pad(fn, poly, h, col, o = {}) {
    if (o.fine) { const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), r = (a) => range(Math.min(...a), Math.max(...a), o.fine); o = { ...o, us: r(xs), vs: r(ys) }; } const b = o.b ?? 1, P = dense(poly, o.step || 14, true), top = b ? inset(P, b) : P, holes = (o.holes || []).map((q) => dense(q, o.step || 14, true)), ht = holes.map((q) => inset(q, -(o.hb ?? b))); this.patch(fn, top, o.top ?? col, { ...o, holes: ht, h });
    const e = o.eps || 0.4, out = o.out || [1, 0, 0]; for (const [lo, hi] of [[P, top], ...holes.map((q, i) => [q, ht[i]])]) for (let i = 0; i < lo.length; i++) {
      const j = (i + 1) % lo.length, q = (p, H) => { let n = normalAt(fn, p[0], p[1], e); if (dot(n, out) < 0) n = n.map((x) => -x); return off(fn(p[0], p[1]), n, H); }, a = q(lo[i], o.h0 || -0.002), c = q(lo[j], o.h0 || -0.002), d = q(hi[j], h), f = q(hi[i], h);
      let n = unit(cross(sub(c, a), sub(f, a))), mid = [(hi[i][0] + hi[j][0]) / 2, (hi[i][1] + hi[j][1]) / 2], lm = [(lo[i][0] + lo[j][0]) / 2, (lo[i][1] + lo[j][1]) / 2]; const w = b ? sub(fn(lm[0], lm[1]), fn(mid[0], mid[1])) : null; let nn = normalAt(fn, lm[0], lm[1], e); if (dot(nn, out) < 0) nn = nn.map((x) => -x);
      const ref = w && Math.hypot(...w) > 1e-6 ? unit(w).map((x, k) => x + nn[k]) : nn; if (dot(n, ref) < 0) n = n.map((x) => -x); this.quad(a, c, d, f, n, col, o.mirror);
    } return this;
  }
  /** Strip along a line on a surface: w wide and h high (metres); h small = shut line. */
  trim(fn, pts, w, h, col, o = {}) {
    const Q = dense(pts, o.step || 12, o.closed), n = Q.length, e = o.eps || 0.4, out = o.out || [1, 0, 0], F = Q.map((q) => fn(q[0], q[1])), base = o.base || 0;
    const R = Q.map((q, i) => { let N = normalAt(fn, q[0], q[1], e); if (dot(N, out) < 0) N = N.map((x) => -x); const a = F[o.closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = F[o.closed ? (i + 1) % n : Math.min(n - 1, i + 1)], t = unit(sub(b, a)), B = unit(cross(N, t)), d = unit(sub(b, F[i])), k = 1 / Math.max(0.6, Math.sqrt(Math.max(0, 1 - dot(d, B) ** 2)) || 1); return { p: F[i], N, B, k }; });
    const prof = h > 0.0021 ? [[-0.5, -0.0015 - base], [-0.3, h], [0.3, h], [0.5, -0.0015 - base]] : [[-0.5, h], [0.5, h]], at = (r, q) => off(off(r.p, r.B, q[0] * w * r.k), r.N, q[1] + base);
    for (let i = 0; i < (o.closed ? n : n - 1); i++) { const a = R[i], b = R[(i + 1) % n]; for (let k = 0; k < prof.length - 1; k++) { const s = prof.length > 2 ? [-0.8, 0, 0.8][k] : 0, nn = (r) => unit(off(r.N, r.B, s)); this.quad(at(a, prof[k]), at(b, prof[k]), at(b, prof[k + 1]), at(a, prof[k + 1]), [nn(a), nn(b), nn(b), nn(a)], col, o.mirror); } }
    if (!o.closed && prof.length > 2) for (const [r] of [[R[0]], [R[n - 1]]]) this.quad(at(r, prof[0]), at(r, prof[1]), at(r, prof[2]), at(r, prof[3]), unit(cross(r.N, r.B)), col, o.mirror).quad(at(r, prof[3]), at(r, prof[2]), at(r, prof[1]), at(r, prof[0]), unit(cross(r.B, r.N)), col, o.mirror);
    return this;
  }
  /** Section [[inwards, y], …] swept along a plan path [[x, z], …] (metres). sec may be a function of the path point index. */
  sweep(path, sec, col, o = {}) {
    const n = path.length, D = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...t) || 1; let m = [t[1] / l, -t[0] / l]; if (m[0] * p[0] + m[1] * (p[1] - (o.cz || 0)) < 0) m = [-m[0], -m[1]]; return m; });
    const S = (i) => (typeof sec === 'function' ? sec(i) : sec), at = (i, k) => { const q = S(i)[k]; return [path[i][0] - D[i][0] * q[0], q[1], path[i][1] - D[i][1] * q[0]]; }, m = S(0).length;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < m - 1; k++) { const nn = (j) => { const a = S(j)[k], b = S(j)[k + 1], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, no = -d[1] / l, ny = -d[0] / l; return unit([D[j][0] * no, -ny * -1, D[j][1] * no]); }; this.quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), [nn(i), nn(i + 1), nn(i + 1), nn(i)], typeof col === 'function' ? col(k) : col, o.mirror); }
    return this;
  }
  /** Copies everything a GB collected. */
  take(gb) { for (const k of ['P', 'N', 'C']) for (const x of gb[k]) this[k].push(x); return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}

/** Surface between two mirrored edges. rows: [zEdge, yEdge, zCentre, yCentre, a, r0] in drawing units; edge half width from side(z, y). a = share of the soft crown, r0 = where the edge rounding starts. */
export function loft(rows, side, M) {
  const c = (k) => curve(rows.map((r) => [r[2], r[k]])), ze = c(0), ye = c(1), yc = c(3), A = c(4), R0 = c(5), ex = (z) => side(ze(z), ye(z)), bump = M.bump || (() => 0);
  const f = (x, z) => { const E = ex(z), r = Math.min(1, Math.abs(x) / E), a = A(z), r0 = R0(z), q = Math.max(0, (r - r0) / (1 - r0)), d = a * r * r + (1 - a) * (1 - Math.sqrt(Math.max(0, 1 - q * q))); return [Math.sign(x) * r * E * M.kx, M.Y(yc(z) + (ye(z) - yc(z)) * d + bump(x, z)), M.Z(z + (ze(z) - z) * (M.zs ? M.zs(r, z) : r * r))]; };
  f.edge = ex; f.ze = ze; f.ye = ye; f.yc = yc; return f;
}
