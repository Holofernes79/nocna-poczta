import * as THREE from 'three';
import { clamp } from '../util/math.js';

const N = 12, W = 0.075, NEAR = 85, RED = [0.62, 0.025, 0.015], PALE = [0.88, 0.85, 0.77], G = 9.81, STEP = 1 / 60;

/** Barrier tape in front of one stand: strips of plastic that hang between posts, flutter, get pushed by the draught of a car, and snap when it drives through. */
export class Tape {
  constructor(scene, T, posts, mat) {
    this.T = T; this.posts = posts.map(([x, y, z]) => ({ x, y, z, ax: 1, az: 0, a: 0, w: 0, hit: false })); this.runs = []; this.acc = 0; this.t = Math.random() * 50; this.c = posts.reduce((s, p) => [s[0] + p[0] / posts.length, s[1] + p[1] / posts.length, s[2] + p[2] / posts.length], [0, 0, 0]);
    for (let i = 0; i < posts.length - 1; i++) { const l = Math.hypot(posts[i][0] - posts[i + 1][0], posts[i][2] - posts[i + 1][2]); if (l > 6.5) continue; for (const [h, slack] of [[0.99, 1.012], [0.59, 1.02]]) { const d = Math.hypot(l, posts[i][1] - posts[i + 1][1]); this.runs.push({ a: i, b: i + 1, h, len: (d * slack) / N, P: new Float32Array((N + 1) * 3), O: new Float32Array((N + 1) * 3), cut: -1, free: [0, 0], ph: i * 1.7 + h * 5 }); } }
    const q = this.runs.length * N, g = new THREE.BufferGeometry(), C = new Float32Array(q * 12), I = []; this.pos = new THREE.BufferAttribute(new Float32Array(q * 12), 3).setUsage(THREE.DynamicDrawUsage); this.nor = new THREE.BufferAttribute(new Float32Array(q * 12), 3).setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < q; i++) { for (let k = 0; k < 4; k++) C.set((i % N) % 2 ? PALE : RED, (i * 4 + k) * 3); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); } g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(I);
    this.m = new THREE.Mesh(g, mat); this.m.castShadow = true; this.m.receiveShadow = true; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...this.c), 45); scene.add(this.m);
    this.pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028, 0.03, 1.15, 8).translate(0, 0.5, 0), Tape.wood ||= new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9, envMapIntensity: 0.4 }), posts.length); this.pm.castShadow = this.pm.receiveShadow = true; this.pm.frustumCulled = false; scene.add(this.pm); this.reset();
  }
  reset() { for (const p of this.posts) { p.a = p.w = 0; p.hit = false; } for (const r of this.runs) { r.cut = -1; const a = this._top(this.posts[r.a], r.h), b = this._top(this.posts[r.b], r.h); for (let i = 0; i <= N; i++) { const u = i / N, s = 0.16 * u * (1 - u) * (r.h > 0.8 ? 1 : 1.4); for (let k = 0; k < 3; k++) r.P[i * 3 + k] = r.O[i * 3 + k] = a[k] + (b[k] - a[k]) * u - (k === 1 ? s : 0); } } this._posts(); this._write(); }
  /** a point on a post that may be leaning over */
  _top(p, h) { const s = Math.sin(p.a) * h; return [p.x + p.ax * s, p.y + Math.cos(p.a) * h + 0.02, p.z + p.az * s]; }
  _posts() { const m = Tape._m, q = Tape._q, v = Tape._v, s = Tape._s, p0 = Tape._p; this.posts.forEach((p, i) => { q.setFromAxisAngle(v.set(p.az, 0, -p.ax), p.a); this.pm.setMatrixAt(i, m.compose(p0.set(p.x, p.y, p.z), q, s)); }); this.pm.instanceMatrix.needsUpdate = true; }

  /** cars: bodies with p, v, fw, spec and cgz. Returns how hard something was torn just now. */
  update(dt, cars, cam) {
    const far = Math.hypot(cam.position.x - this.c[0], cam.position.z - this.c[2]); this.m.visible = this.pm.visible = far < 260; if (far > NEAR) return 0; this.acc = Math.min(this.acc + dt, 0.05); let torn = 0;
    const B = []; for (const P of cars) { if (Math.hypot(P.p.x - this.c[0], P.p.z - this.c[2]) > 45) continue; const l = Math.hypot(P.fw.x, P.fw.z) || 1, fx = P.fw.x / l, fz = P.fw.z / l, cz = P.cgz || 0, v = Math.hypot(P.v.x, P.v.z); B.push({ x: P.p.x - fx * cz, z: P.p.z - fz * cz, y: P.p.y - (P.cgy || 0.5), fx, fz, hw: P.spec.W / 2, hl: P.spec.L / 2, top: P.spec.H, vx: P.v.x, vz: P.v.z, v }); }
    while (this.acc >= STEP) { this.acc -= STEP; torn = Math.max(torn, this._step(STEP, B)); } this._write(); return torn;
  }
  _step(h, B) {
    this.t += h; let torn = 0, lean = false; const t = this.t, gust = 0.55 + 0.45 * Math.sin(t * 0.43) * Math.sin(t * 0.19 + 1.3), wx = 4.2 * gust, wz = 2.9 * gust;
    for (const p of this.posts) {
      if (!p.hit) for (const b of B) { const dx = p.x - b.x, dz = p.z - b.z; if (Math.abs(dx * b.fx + dz * b.fz) < b.hl + 0.04 && Math.abs(dx * b.fz - dz * b.fx) < b.hw + 0.03 && Math.abs(p.y - b.y) < 1.2 && b.v > 0.4) { p.hit = true; p.ax = b.vx / b.v; p.az = b.vz / b.v; p.w = clamp(b.v * 0.9, 1.5, 11); torn = Math.max(torn, 0.25); } }
      if (p.hit && p.a < 1.5) { p.w += Math.sin(p.a) * 9 * h; p.a = Math.min(1.5, p.a + p.w * h); lean = true; }
    }
    if (lean) this._posts();
    for (const r of this.runs) {
      const { P, O } = r, a = this._top(this.posts[r.a], r.h), b = this._top(this.posts[r.b], r.h);
      for (let i = 0; i <= N; i++) { const k = i * 3, x = P[k], y = P[k + 1], z = P[k + 2], f = Math.sin(t * 7.3 + i * 0.9 + r.ph) + 0.6 * Math.sin(t * 12.1 - i * 1.7 + r.ph * 2); let ax = wx * (1 + f * 0.9), az = wz * (1 + f * 0.9), ay = -G * 0.55 + f * 1.1;
        for (const c of B) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d < 9 && c.v > 5) { const g = ((c.v - 5) * (1 - d / 9) ** 2) * 1.5; ax += ((dx / d) * 0.6 + (c.vx / c.v) * 0.8) * g; az += ((dz / d) * 0.6 + (c.vz / c.v) * 0.8) * g; ay += g * 0.35 * (1 + f); } }
        const D = 0.965; P[k] += clamp((x - O[k]) * D, -0.5, 0.5) + ax * h * h; P[k + 1] += clamp((y - O[k + 1]) * D, -0.5, 0.5) + ay * h * h; P[k + 2] += clamp((z - O[k + 2]) * D, -0.5, 0.5) + az * h * h; O[k] = x; O[k + 1] = y; O[k + 2] = z; }
      let worst = 0, at = -1; for (let it = 0; it < 7; it++) {
        P[0] = a[0]; P[1] = a[1]; P[2] = a[2]; P[N * 3] = b[0]; P[N * 3 + 1] = b[1]; P[N * 3 + 2] = b[2];
        for (const c of B) for (let i = 1; i < N; i++) { const k = i * 3, dx = P[k] - c.x, dz = P[k + 2] - c.z, al = dx * c.fx + dz * c.fz, la = dx * c.fz - dz * c.fx, y = P[k + 1] - c.y; if (Math.abs(al) > c.hl || Math.abs(la) > c.hw || y > c.top * (Math.abs(al) > c.hl * 0.45 ? 0.62 : 1) || y < 0) continue; const ea = c.hl - Math.abs(al), el = c.hw - Math.abs(la); if (ea < el) { const s = Math.sign(al) * ea; P[k] += c.fx * s; P[k + 2] += c.fz * s; } else { const s = Math.sign(la) * el; P[k] += c.fz * s; P[k + 2] -= c.fx * s; } }
        for (let i = 0; i < N; i++) { if (i === r.cut) continue; const k = i * 3, q = k + 3, dx = P[q] - P[k], dy = P[q + 1] - P[k + 1], dz = P[q + 2] - P[k + 2], d = Math.hypot(dx, dy, dz) || 1e-6, e = (d - r.len) / d; if (it === 6 && d / r.len > worst) { worst = d / r.len; at = i; } if (e < 0) continue; /* a strip cannot push */ const w0 = i === 0 ? 0 : 0.5, w1 = i + 1 === N ? 0 : 0.5, s = e / (w0 + w1 || 1); P[k] += dx * s * w0; P[k + 1] += dy * s * w0; P[k + 2] += dz * s * w0; P[q] -= dx * s * w1; P[q + 1] -= dy * s * w1; P[q + 2] -= dz * s * w1; }
      }
      if (r.cut < 0 && worst > 1.32) { r.cut = at; torn = Math.max(torn, 0.5); } if (r.cut >= 0 || this.posts[r.a].hit || this.posts[r.b].hit) for (let i = 0; i <= N; i++) { const k = i * 3, y = this.T.groundAt(P[k], P[k + 2], P[k + 1]) + 0.02; if (P[k + 1] < y) { P[k + 1] = y; O[k] += (P[k] - O[k]) * 0.5; O[k + 2] += (P[k + 2] - O[k + 2]) * 0.5; } }
    } return torn;
  }
  _write() { // the ribbon stands on edge near the posts and twists in the wind between them
    const A = this.pos.array, M = this.nor.array, t = this.t, nn = [0, 0, 0]; let o = 0; const edge = (r, i, out) => { const P = r.P, k = Math.max(0, i - 1) * 3, q = Math.min(N, i + 1) * 3; let tx = P[q] - P[k], ty = P[q + 1] - P[k + 1], tz = P[q + 2] - P[k + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; const h = Math.hypot(tx, tz) || 1e-3, sx = tz / h, sz = -tx / h, ux = -ty * (tx / h), uy = h, uz = -ty * (tz / h), u = i / N, loose = r.cut >= 0 ? 1 : 4 * u * (1 - u), tw = loose * (0.75 * Math.sin(t * 5.1 + i * 0.8 + r.ph) + 0.45 * Math.sin(t * 9.7 - i * 1.3)), c = Math.cos(tw), s = Math.sin(tw); out[0] = ux * c + sx * s; out[1] = uy * c; out[2] = uz * c + sz * s; out[3] = sx * c - ux * s; out[4] = -uy * s; out[5] = sz * c - uz * s; };
    const e = this._e ||= [[], []], W2 = W / 2; for (const r of this.runs) { edge(r, 0, e[0]); for (let i = 0; i < N; i++) { const a = e[i % 2], b = e[(i + 1) % 2], k = i * 3, q = k + 3, P = r.P; edge(r, i + 1, b); if (i === r.cut) { for (let j = 0; j < 12; j++) { A[o + j] = P[k + (j % 3)]; M[o + j] = j % 3 === 1 ? 1 : 0; } o += 12; continue; } for (let j = 0; j < 3; j++) { A[o + j] = P[k + j] - a[j] * W2; A[o + 3 + j] = P[q + j] - b[j] * W2; A[o + 6 + j] = P[q + j] + b[j] * W2; A[o + 9 + j] = P[k + j] + a[j] * W2; M[o + j] = M[o + 9 + j] = a[3 + j]; M[o + 3 + j] = M[o + 6 + j] = b[3 + j]; } o += 12; } } this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
  show(v) { this.m.visible = this.pm.visible = v; }
}
Tape._m = new THREE.Matrix4(); Tape._q = new THREE.Quaternion(); Tape._v = new THREE.Vector3(); Tape._p = new THREE.Vector3(); Tape._s = new THREE.Vector3(1, 1, 1);
