import * as THREE from 'three';
import { clamp } from '../util/math.js';

const V = () => new THREE.Vector3(), a1 = V(), a2 = V(), a3 = V(), X = V(), Y = V(), Z = V(), q1 = new THREE.Quaternion(), m1 = new THREE.Matrix4(), S = V(), H = 1 / 120, G = 9.81;

/** Keeps a ball out of a house, a trunk or a fence. */
export function outOf(q, r, c) { if (q.y > c.y + c.h || q.y < c.y - 0.5) return; const dx = q.x - c.x, dz = q.z - c.z; if (c.t === 0) { const d = Math.hypot(dx, dz), e = c.r + r - d; if (e > 0 && d > 1e-4) { const k = Math.min(e, 0.2) / d; q.x += dx * k; q.z += dz * k; } } else { const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c, ex = c.hw + r - Math.abs(lx), ez = c.hd + r - Math.abs(lz); if (ex > 0 && ez > 0) { let mx = 0, mz = 0; if (ex < ez) mx = Math.sign(lx) * Math.min(ex, 0.2); else mz = Math.sign(lz) * Math.min(ez, 0.2); q.x += mx * c.c + mz * c.s; q.z += -mx * c.s + mz * c.c; } } }

/**
 * A four-legged body that has lost its footing: sixteen points with weight, held together by bones of fixed length. The trunk is stiff,
 * the neck and the legs are limp. Points: 0-3 hips, 4-5 middle of the trunk, as thick as it is, 6 root of the neck, 7 muzzle, 8-11 knees, 12-15 hooves.
 */
export class Ragdoll {
  constructor(D, sc) {
    this.D = D; this.sc = sc; const [[fx, fy, fz], [bx, by, bz]] = D.legs, R = (this.R = [[fx, fy, fz], [-fx, fy, fz], [bx, by, bz], [-bx, by, bz], [0, D.back, fz], [0, D.back, bz], D.neck, D.neck.map((v, i) => v + D.nose[i])].map((v) => new THREE.Vector3(...v).multiplyScalar(sc))); for (const k of [D.ul, D.ul + D.ll]) for (let i = 0; i < 4; i++) R.push(R[i].clone().add(a1.set(0, -k * sc, 0)));
    this.p = R.map(V); this.o = R.map(V); this.v = R.map(V); this.w = R.map((_, i) => 1 / (i < 4 ? 0.06 : i < 6 ? 0.3 : i < 8 ? 0.06 : i < 12 ? 0.015 : 0.01)); this.r = R.map((_, i) => (i < 4 ? D.fat : i < 6 ? D.girth : i < 8 ? D.fat * 0.6 : D.shin) * sc);
    const d = (i, j) => R[i].distanceTo(R[j]), C = (this.C = []); for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) C.push([i, j, d(i, j), 1, 0]); C.push([6, 7, d(6, 7), 1, 0], [7, 4, d(7, 4), 0.03, 0], [7, 5, d(7, 5) * 0.72, 1, 1], [7, 0, d(7, 0) * 0.62, 1, 1], [7, 1, d(7, 1) * 0.62, 1, 1]);
    for (let i = 0; i < 4; i++) { const k = 8 + i, h = 12 + i, l = D.ul * sc, n = D.ll * sc; C.push([i, k, l, 1, 0], [k, h, n, 1, 0], [i, h, (l + n) * 0.5, 1, 1], [k, i < 2 ? 4 : 5, (D.girth + D.shin) * sc, 1, 1], [h, i < 2 ? 4 : 5, (D.girth + D.shin) * sc, 1, 1], [k, i ^ 2, d(k, i ^ 2) * 0.62, 1, 1], [k, i ^ 1, l * 0.85, 1, 1]); }
    this.rest = new THREE.Vector3().add(R[0]).add(R[1]).add(R[2]).add(R[3]).multiplyScalar(0.25); this.pos = V(); this.q = new THREE.Quaternion(); this.nose = this.R[7].clone().sub(this.R[6]).normalize(); this.acc = 0; this.calm = 0; this.still = false; this.touch = false; this.age = 0; this.c = V();
  }
  /** Takes over from the animation: every joint starts where it was drawn last. I: the instanced meshes, i: which animal */
  take(I, i) {
    const { p, R, D } = this; I.body.getMatrixAt(i, m1); for (let k = 0; k < 7; k++) p[k].copy(R[k]).divideScalar(this.sc).applyMatrix4(m1); I.head.getMatrixAt(i, m1); p[7].set(...D.nose).applyMatrix4(m1); for (let k = 0; k < 4; k++) { I.lo.getMatrixAt(i * 4 + k, m1); p[8 + k].setFromMatrixPosition(m1); p[12 + k].set(0, -D.ll, 0).applyMatrix4(m1); } this._mid(); return this;
  }
  _mid() { const c = this.c.set(0, 0, 0); for (let k = 0; k < 6; k++) c.add(this.p[k]); c.divideScalar(6); }
  /** u: speed given to all of it, w: spin about its middle. add: on top of what it has already */
  fling(u, w, add) { this._mid(); this.p.forEach((p, i) => { a1.copy(w).cross(a2.copy(p).sub(this.c)).add(u); if (add) this.v[i].add(a1); else this.v[i].copy(a1); }); this.still = false; this.calm = 0; this.acc = 0; }
  get speed() { a1.set(0, 0, 0); for (let i = 0; i < 6; i++) a1.add(this.v[i]); return a1.length() / 6; }
  step(dt, T, colliders, shapes) { this.age += dt; if (this.still) return; this.acc = Math.min(this.acc + dt, 0.1); while (this.acc >= H) { this.acc -= H; this._sub(T, colliders, shapes); } }
  _sub(T, colliders, shapes) {
    const { p, o, v, w, r, C } = this, near = colliders?.near(this.c.x, this.c.z) || []; let hit = false;
    for (let i = 0; i < 16; i++) { v[i].y -= G * H; if (v[i].lengthSq() > 2000) v[i].setLength(44); o[i].copy(p[i]); p[i].addScaledVector(v[i], H); }
    for (let n = 0; n < 7; n++) {
      for (const [i, j, l, k, far] of C) { a1.subVectors(p[j], p[i]); const d = a1.length(); if (d < 1e-6 || (far && d >= l)) continue; a1.multiplyScalar(((d - l) / d / (w[i] + w[j])) * k); p[i].addScaledVector(a1, w[i]); p[j].addScaledVector(a1, -w[j]); }
      for (let i = 0; i < 16; i++) { const q = p[i], g = T.groundAt(q.x, q.z, q.y + 0.5) + r[i], d = g - q.y; if (d <= 0) continue; q.y += Math.min(d, 0.25); if (i < 8) hit = true; /* rubbing takes off as much as the ground pushes back */ const tx = q.x - o[i].x, tz = q.z - o[i].z, l = Math.hypot(tx, tz); if (l > 1e-7) { const k = Math.min(1, (this.D.rub * d) / l); q.x -= tx * k; q.z -= tz * k; } }
    }
    for (let i = 0; i < 8; i++) for (const c of near) outOf(p[i], r[i], c);
    if (hit && this.age < 8) { /* nothing holds it up on its belly: it keels over to one side */ Z.copy(p[4]).sub(p[5]).normalize(); X.copy(p[0]).add(p[2]).sub(p[1]).sub(p[3]); Y.crossVectors(Z, X).normalize(); if (Y.y > 0.6) { if (!this.lean) this.lean = X.y > 0 ? -1 : 1; this.tip = true; for (let i = 0; i < 4; i++) { const k = (i % 2 ? 1 : -1) * this.lean * H * H * 16; p[i].y -= k; } } else this.tip = false; } else this.tip = false;
    for (const P of shapes) this._car(P); let top = 0; const f = Math.exp(-H * (hit ? 1.2 : 0.12)); for (let i = 0; i < 16; i++) { v[i].subVectors(p[i], o[i]).multiplyScalar(f / H); top = Math.max(top, v[i].lengthSq()); } this.touch = hit; this._mid();
    if (hit && !this.tip && top < 0.12) { if ((this.calm += H) > 0.35) { this.still = true; for (const q of v) q.set(0, 0, 0); } } else this.calm = 0;
  }
  /** Keeps the points out of a car: a low box for bonnet and boot, a second one for the cabin. */
  _car(P) {
    const s = P.spec, hw = s.W / 2, hl = s.L / 2, top = s.van ? s.H : Math.min(s.H * 0.6, 1); q1.copy(P.q).invert(); for (let i = 0; i < 16; i++) {
      const q = a1.copy(this.p[i]).sub(P.p).applyQuaternion(q1), r = this.r[i], y = q.y + P.cgy, z = q.z + P.cgz, cab = !s.van && z > -hl * 0.6 && z < hl * 0.3, t = cab && y > top - 0.1 ? s.H : top, ex = hw + r - Math.abs(q.x), ez = hl + r - Math.abs(z), ey = t + r - y; if (ex <= 0 || ez <= 0 || ey <= 0 || y < 0.3 - r) continue;
      if (ey < 0.3 || (ey < ex && ey < ez)) a2.set(0, Math.min(ey, 0.07), 0); else if (cab && y > top && z > 0) a2.set(0, 0.03, Math.min(0.06, hl * 0.3 + r - z)); else if (ex < ez) a2.set(Math.sign(q.x) * Math.min(ex, 0.07), 0, 0); else a2.set(0, 0, Math.sign(z) * Math.min(ez, 0.1)); this.p[i].add(a2.applyQuaternion(P.q)); this.o[i].addScaledVector(a2, 0.85); /* out of the metal, but not thrown off by it */ }
  }
  /** Where the trunk is: pos and q are those of the mesh of the body. */
  pose() { const p = this.p; Z.copy(p[0]).add(p[1]).sub(p[2]).sub(p[3]).normalize(); X.copy(p[0]).add(p[2]).sub(p[1]).sub(p[3]); Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); this.q.setFromRotationMatrix(m1.makeBasis(X, Y, Z)); this.pos.copy(p[0]).add(p[1]).add(p[2]).add(p[3]).multiplyScalar(0.25).sub(a1.copy(this.rest).applyQuaternion(this.q)); }
  draw(I, i) {
    this.pose(); const p = this.p; S.setScalar(this.sc); I.body.setMatrixAt(i, m1.compose(this.pos, this.q, S)); a1.subVectors(p[7], p[6]).normalize().applyQuaternion(q1.copy(this.q).invert()); q1.setFromUnitVectors(this.nose, a1).premultiply(this.q); I.head.setMatrixAt(i, m1.compose(p[6], q1, S)); a3.set(0, 0, 1).applyQuaternion(this.q);
    const bone = (M, n, a, b) => { Y.subVectors(a, b).normalize(); Z.copy(a3).addScaledVector(Y, -a3.dot(Y)); if (Z.lengthSq() < 0.01) { Z.set(0, 1, 0).applyQuaternion(this.q); Z.addScaledVector(Y, -Z.dot(Y)); } Z.normalize(); X.crossVectors(Y, Z); m1.makeBasis(X, Y, Z).scale(S).setPosition(a); M.setMatrixAt(n, m1); }; for (let k = 0; k < 4; k++) { bone(I.up, i * 4 + k, p[k], p[8 + k]); bone(I.lo, i * 4 + k, p[8 + k], p[12 + k]); }
  }
}

/** What a knock does to a car of mass M and to an animal of mass m (kilograms) at the closing speed vn (m/s). The legs go first and the trunk rolls off, so a heavy animal takes less of the speed than a block of its weight would. */
export function knock(M, m, vn) { const e = m * (m > 200 ? 0.6 : 1), light = Math.exp(-m / 150), go = (vn * 1.1 * M) / (M + e); return { loss: (vn * 1.08 * e) / (M + e), go, up: 0.5 + go * (0.05 + 0.17 * light), spin: Math.min(go * (0.1 + 0.2 * light), 3.5 + 6 * light) }; }
