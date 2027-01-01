import * as THREE from 'three';
import { outOf } from './ragdoll.js';
import { BONE } from './people.js';

const V = () => new THREE.Vector3(), a1 = V(), a2 = V(), a3 = V(), X = V(), Y = V(), Z = V(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), dP = new THREE.Quaternion(), dC = new THREE.Quaternion(), I4 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), H = 1 / 120, G = 9.81, N = 14;
// 0, 1 hips  2, 3 shoulders  4 waist  5 head  6, 7 elbows  8, 9 wrists  10, 11 knees  12, 13 ankles; even ones are on the left
const PART = [0.14, 0.14, 0.13, 0.13, 0.16, 0.07, 0.025, 0.025, 0.02, 0.02, 0.06, 0.06, 0.03, 0.03], THICK = [0.11, 0.11, 0.095, 0.095, 0.12, 0.115, 0.05, 0.05, 0.045, 0.045, 0.065, 0.065, 0.06, 0.06];
const frame = (out, l, r, lo, hi) => { X.subVectors(l, r).normalize(); Y.copy(hi).sub(lo); Y.addScaledVector(X, -Y.dot(X)).normalize(); Z.crossVectors(X, Y); return out.setFromRotationMatrix(m1.makeBasis(X, Y, Z)); };
const mid = (o, a, b) => o.addVectors(a, b).multiplyScalar(0.5);

/** A person who has been knocked over: fourteen points with weight and the bones between them. The waist, neck, shoulders and hips give way up to a limit, knees bend one way only. */
export class Doll {
  /** a: the person (people.js), M: where the figure stands, pose: how it was drawn last, h: its size */
  constructor(a, pose, M, h) {
    this.a = a; this.h = h; this.m = a.sex === 'f' ? 62 : 80; const at = (L) => { const o = [L[BONE.thigh[0]], L[BONE.thigh[1]], L[BONE.arm[0]], L[BONE.arm[1]], L[2], null, L[BONE.fore[0]], L[BONE.fore[1]], L[BONE.hand[0]], L[BONE.hand[1]], L[BONE.calf[0]], L[BONE.calf[1]], L[BONE.foot[0]], L[BONE.foot[1]]].map((v) => v && v.clone()); o[5] = L[5].clone().add(a1.subVectors(L[5], L[4]).normalize().multiplyScalar(0.1)); return o; };
    const R = at(a.X).map((v) => v.multiplyScalar(h)), d = (i, j) => R[i].distanceTo(R[j]), C = (this.C = []); // [i, j, shortest, longest]
    this.w = PART.map((k) => 1 / k); this.r = THICK.map((k) => k * h); this.p = at(pose.X).map((v) => v.applyMatrix4(M)); this.o = this.p.map(V); this.v = this.p.map(V);
    const fix = (i, j) => C.push([i, j, d(i, j), d(i, j)]), lim = (i, j, lo, hi = 1e3) => C.push([i, j, lo, hi]); fix(0, 1); fix(2, 3); for (const i of [0, 1, 2, 3]) fix(i, 4); for (const i of [0, 1]) for (const j of [2, 3]) lim(i, j, d(i, j) * 0.74, d(i, j) * 1.03); lim(5, 2, d(5, 2) * 0.82, d(5, 2) * 1.12); lim(5, 3, d(5, 3) * 0.82, d(5, 3) * 1.12); lim(5, 4, d(5, 4) * 0.84, d(5, 4) * 1.02);
    for (const s of [0, 1]) { const S = 2 + s, E = 6 + s, W = 8 + s, K = 10 + s, A = 12 + s, t = 1 - s; fix(S, E); fix(E, W); fix(s, K); fix(K, A); this.leg = d(s, K); lim(S, W, (d(S, E) + d(E, W)) * 0.36); lim(E, 2 + t, d(2, 3) * 0.85); lim(E, 4, 0.19 * h); lim(W, 4, 0.18 * h); lim(W, 5, 0.17 * h); lim(W, s, 0.15 * h); lim(s, A, (d(s, K) + d(K, A)) * 0.42); lim(K, 4, 0.3 * h); lim(K, t, d(s, K) * 0.72); lim(K, S, d(K, S) * 0.42); }
    lim(10, 11, 0.13 * h); lim(12, 13, 0.12 * h); lim(8, 9, 0.09 * h);
    // what the bones looked like at that moment; from here on they follow the points
    M.decompose(a1, q1, a2); this.G0 = pose.G.map((g) => q1.clone().multiply(g)); this.X0 = pose.X.map((x) => x.clone().applyMatrix4(M)); const p = this.p; this.P0 = frame(new THREE.Quaternion(), p[0], p[1], mid(a3, p[0], p[1]), p[4]).invert(); this.C0 = frame(new THREE.Quaternion(), p[2], p[3], p[4], mid(a3, p[2], p[3])).invert(); this.p0 = p.map((v) => v.clone());
    this.g = new Float32Array(N); this.c = V(); this.acc = 0; this.calm = 0; this.age = 0; this.still = false; this.touch = false; this.took = []; this._mid();
  }
  _mid() { this.c.set(0, 0, 0); for (let i = 0; i < 5; i++) this.c.addScaledVector(this.p[i], PART[i] / 0.7); }
  /** Speed for the whole body and a turn about its middle, on top of what it has. */
  fling(u, w) { this._mid(); for (let i = 0; i < N; i++) this.v[i].add(a1.copy(w).cross(a2.subVectors(this.p[i], this.c)).add(u)); this.wake(); }
  /** A push at one place: the parts close to it get most of it, the joints carry the rest on. J: kilograms times metres per second */
  push(x, y, z, J) { let s = 0; const k = this.p.map((p, i) => { const q = Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2) / 0.12) + 0.03; s += q * PART[i]; return q; }); for (let i = 0; i < N; i++) { this.v[i].addScaledVector(J, k[i] / s / this.m); if (this.v[i].lengthSq() > 900) this.v[i].setLength(30); } this.wake(); }
  wake() { this.still = false; this.calm = 0; }
  vel(out) { out.set(0, 0, 0); for (let i = 0; i < 5; i++) out.addScaledVector(this.v[i], PART[i] / 0.7); return out; }
  /** cars: [{P}] those close by */
  step(dt, T, colliders, cars) { this.age += dt; if (this.still) { if (!cars.length) return; this.wake(); } this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= H) { this.acc -= H; this._sub(T, colliders, cars); } }
  _sub(T, colliders, cars) {
    const { p, o, v, w, r, C, g } = this, near = colliders?.near(this.c.x, this.c.z) || []; let hit = false;
    for (let i = 0; i < N; i++) { v[i].y -= G * H; o[i].copy(p[i]); p[i].addScaledVector(v[i], H); g[i] = T.groundAt(p[i].x, p[i].z, p[i].y + 0.5) + r[i]; }
    for (let n = 0; n < 6; n++) {
      for (let c = 0; c < C.length; c++) { const [i, j, lo, hi] = C[c]; a1.subVectors(p[j], p[i]); const d = a1.length(), l = d < lo ? lo : d > hi ? hi : d; if (l === d || d < 1e-6) continue; a1.multiplyScalar((d - l) / d / (w[i] + w[j])); p[i].addScaledVector(a1, w[i]); p[j].addScaledVector(a1, -w[j]); }
      X.subVectors(p[0], p[1]); mid(a2, p[0], p[1]); Y.subVectors(p[4], a2); Z.crossVectors(X, Y).normalize(); // where the belly points
      for (const s of [0, 1]) { const q = p[s], k = p[10 + s], e = p[12 + s]; mid(a1, q, e); const b = a2.subVectors(k, a1).dot(Z); if (b < 0) { k.addScaledVector(Z, -b * 0.5); e.addScaledVector(Z, b * 0.5); } /* a knee does not bend forwards */ const f = a2.subVectors(k, q).dot(Z) + this.leg * 0.4; if (f < 0) { k.addScaledVector(Z, -f * 0.5); q.addScaledVector(Z, f * 0.2); } }
      for (let i = 0; i < N; i++) { const q = p[i], d = g[i] - q.y; if (d <= 0) continue; q.y += Math.min(d, 0.25); hit = true; const tx = q.x - o[i].x, tz = q.z - o[i].z, l = Math.hypot(tx, tz); if (l > 1e-7) { const k = Math.min(1, (0.8 * d) / l); q.x -= tx * k; q.z -= tz * k; } }
    }
    for (let i = 0; i < N; i++) for (const c of near) outOf(p[i], r[i], c); for (const A of cars) this._car(A);
    let top = 0; const f = Math.exp(-H * (hit ? 1.6 : 0.12)); for (let i = 0; i < N; i++) { v[i].subVectors(p[i], o[i]).multiplyScalar(f / H); const s = v[i].lengthSq(); if (s > 1600) v[i].setLength(40); top = Math.max(top, i < 6 ? s : s * 0.5); } this.touch = hit; this._mid();
    if (hit && top < 0.1) { if ((this.calm += H) > 0.3) { this.still = true; for (const q of v) q.set(0, 0, 0); } } else this.calm = 0;
  }
  /** Keeps the body out of a car. What touches the metal takes over its speed, and the car pays for that. */
  _car(A) {
    const P = A.P, L = local(P, A); for (let i = 0; i < N; i++) { const h = inside(L, this.p[i], this.r[i], this.v[i]); if (!h) continue; const n = a1.copy(h.n).applyQuaternion(L.q), q = Math.min(h.pen, 0.09); this.p[i].addScaledVector(n, q); this.o[i].addScaledVector(n, q * 0.9); rim(P, this.p[i], a2); const c = a3.subVectors(this.v[i], a2).dot(n); if (c < 0) { this.o[i].addScaledVector(n, c * H); const k = (-c * PART[i] * this.m) / P.m; P.v.x -= n.x * k; P.v.z -= n.z * k; if (A.local) A.local.v = Math.max(0, A.local.v - k); } }
  }
  /** The bones for people.js, in the space of a figure of its size that stands at `at` and looks along z. */
  pose(P, at) {
    const { p, p0, G0, X0, h } = this, B = BONE; frame(dP, p[0], p[1], mid(a3, p[0], p[1]), p[4]).multiply(this.P0); frame(dC, p[2], p[3], p[4], mid(a3, p[2], p[3])).multiply(this.C0); at.copy(this.c); const g = (b, q, x) => { P.G[b].multiplyQuaternions(q, G0[b]); P.X[b].copy(x); }, off = (b, a, q, o) => o.subVectors(X0[b], X0[a]).applyQuaternion(q);
    mid(a1, p0[0], p0[1]); g(0, dP, a2.subVectors(X0[0], a1).applyQuaternion(dP).add(mid(a1, p[0], p[1]))); q1.copy(dP).slerp(dC, 0.4); g(1, q1, off(1, 0, dP, a1).add(P.X[0])); q1.copy(dP).slerp(dC, 0.75); g(2, q1, p[4]); g(3, dC, off(3, 2, dC, a1).add(p[4])); g(4, dC, off(4, 2, dC, a1).add(p[4])); for (const k of [6, 11]) g(k, dC, off(k, 2, dC, a1).add(p[4])); // collarbones
    a1.subVectors(p0[5], X0[4]).applyQuaternion(dC).normalize(); a2.subVectors(p[5], P.X[4]).normalize(); q1.setFromUnitVectors(a1, a2); q2.copy(I4).slerp(q1, 0.6).multiply(dC); P.G[4].multiplyQuaternions(q2, G0[4]); q1.multiply(dC); g(5, q1, off(5, 4, q2, a1).add(P.X[4]));
    for (const s of [0, 1]) {
      const two = (q, u, l, e, i, j, k) => { a1.subVectors(p0[j], p0[i]).applyQuaternion(q).normalize(); q1.setFromUnitVectors(a1, a2.subVectors(p[j], p[i]).normalize()).multiply(q); g(u, q1, p[i]); a1.subVectors(p0[k], p0[j]).applyQuaternion(q1).normalize(); q2.setFromUnitVectors(a1, a2.subVectors(p[k], p[j]).normalize()).multiply(q1); g(l, q2, p[j]); g(e, q2, p[k]); };
      two(dP, B.thigh[s], B.calf[s], B.foot[s], s, 10 + s, 12 + s); two(dC, B.arm[s], B.fore[s], B.hand[s], 2 + s, 6 + s, 8 + s); g(B.grip[s], q2, off(B.grip[s], B.hand[s], q2, a1).add(p[8 + s]));
    }
    for (const x of P.X) x.sub(at).divideScalar(h);
  }
}

const Lq = new THREE.Quaternion(), R0 = { n: V(), pen: 0, t: 0 }, b1 = V(), b2 = V(), b3 = V();
/** Speed of the metal of a car at a point of the world. */
const rim = (P, at, out) => { out.subVectors(at, P.p); const { x, y, z } = out, w = P.w; return out.set(P.v.x + w.y * z - w.z * y, P.v.y + w.z * x - w.x * z, P.v.z + w.x * y - w.y * x); };
/** A car as boxes in its own frame: bonnet and boot, and the cabin on top. Everyday traffic brings its quaternion along in A. */
const local = (P, A) => { const s = P.spec, q = P.q || A.q; return { P, q, i: Lq.copy(q).invert(), cy: P.q ? P.cgy : 0.5, cz: P.cgz || 0, hw: s.W / 2, hl: s.L / 2, H: s.H, low: s.van ? s.H : Math.min(s.H * 0.6, 1)}; };
/** Is a ball in the metal? The side that it came in by is the one that it needed the least time for. */
function inside(L, at, r, v) {
  const q = b1.subVectors(at, L.P.p).applyQuaternion(L.i), y = q.y + L.cy, z = q.z + L.cz, ex = L.hw + r - Math.abs(q.x), ez = L.hl + r - Math.abs(z); if (ex <= 0 || ez <= 0 || y > L.H + r || y < 0.24 - r) return null; const cab = L.low === L.H || (z > -L.hl * 0.6 && z < L.hl * 0.3), top = cab ? L.H : L.low, ey = top + r - y; if (ey <= 0) return null;
  const u = b2.copy(v).sub(rim(L.P, at, b3)).applyQuaternion(L.i), sx = Math.sign(q.x) || 1, sz = Math.sign(z) || 1, T = (e, s) => e / Math.max(-s, 0.6), tx = T(ex, u.x * sx), tz = T(ez, u.z * sz), ty = T(ey, u.y), o = R0; if (cab && L.low !== L.H && y > L.low && z > 0) { /* the windscreen leans back: one rolls up it */ const e = L.hl * 0.3 + r - z; if (e < ey || u.z < -2) { o.n.set(0, 0.55, 0.835); o.pen = Math.max(0, Math.min(e, ey)); o.t = 0; return o; } }
  if (ty <= tx && ty <= tz) { o.n.set(0, 1, 0); o.pen = ey; o.t = ty; } else if (tx < tz) { o.n.set(sx, 0, 0); o.pen = ex; o.t = tx; } else { o.n.set(0, 0, sz); o.pen = ez; o.t = tz; } return o;
}
const ZERO = V(), FEET = [0.3, 0.75, 1.2, 1.6];
/** Does this car touch somebody who stands at S? Returns where, the way out of the metal and the closing speed. */
export function touches(A, S) {
  const P = A.P, R = P.spec.L / 2 + 1; if (Math.abs(P.p.x - S.x) > R || Math.abs(P.p.z - S.z) > R || Math.abs(P.p.y - S.y - 0.6) > 3) return null; const L = local(P, A); let best = null; for (const y of FEET) { b3.set(S.x, S.y + y * S.h, S.z); const at = b3.clone(), h = inside(L, at, 0.2, ZERO); if (!h || (best && h.t >= best.t)) continue; const n = h.n.clone().applyQuaternion(L.q); best = { at, n, pen: h.pen, t: h.t, vn: rim(P, at, b2).dot(n) }; } return best;
}
