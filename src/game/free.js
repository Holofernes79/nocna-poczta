import * as THREE from 'three';
import { Car } from '../vehicles/car.js';
import { addLod } from '../vehicles/lod.js';
import { CARS, axles } from '../vehicles/specs.js';
import { racingLine, speedPlan } from './rivals.js';
import { bump, settle } from '../vehicles/contact.js';
import { GB } from '../props/builder.js';
import { SURFACES, CarPhysics } from '../vehicles/physics.js';

import { shared } from '../core/materials.js';
import { clamp } from '../util/math.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const loop = (d, L) => (d > L / 2 ? d - L : d < -L / 2 ? d + L : d);

/** Everyday traffic: keeps right, slows for bends and for whoever is in front. It rolls on the real ground but needs no full physics. */
export class Local {
  constructor(m, i, dir, o = {}) { const g = m.g, spec = o.spec || CARS[(i * 3 + 1 + CARS.findIndex((c) => c.id === g.spec.id)) % CARS.length]; this.m = m; this.spec = spec; this.dir = dir; this.v = 9; this.cruise = o.cruise || 11 + ((i * 37) % 10) * 0.55; this.side = o.side || g.map.width / 2 * 0.47; this.slow = !!o.spec; this.lat = -dir * this.side; this.stop = 0; this.push = 0; this.car = o.car || new Car(spec, (i * 2 + 1) % spec.colors.length, g.car.season); this.car.ready.then(() => { if (!o.car) addLod(this.car); this.ok = true; }); this.car.group.visible = false; g.world.scene.add(this.car.group); this.roll = 0;
    const W = spec.W, L = spec.L, ms = spec.phys.mass; this.body = { spec, m: ms, cgz: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), fw: new THREE.Vector3(), I: new THREE.Vector3(1, (ms / 12) * (W * W + L * L), 1) }; this.free = 0; this.turn = 0; }
  /** Someone has run into it: from now on it slides like any heavy box on tyres, until it stands still. */
  knock(v) {
    if (this.m.g.loose?.active && !this.slow && !this.P) { // on the route with Rapier it becomes a whole car: it can roll over and push others
      const B = this.box = this.body, P = (this.P = new CarPhysics(this.spec, axles(this.spec), this.m.g.world)), G = this.car.group.position; P.place(G.x, G.z, Math.atan2(B.fw.x, B.fw.z)); P.v.copy(B.v); P.w.y = B.w.y; P.upset = B.upset || 0; P.in.hand = 0; P.in.throttle = 0; P.in.brake = 0.45; this.body = P; }
    this.free = Math.max(this.free, 0.01); this.rest = 1.6 + Math.min(v * 0.25, 2); this.yaw = Math.atan2(this.body.fw.x, this.body.fw.z); }
  /** Back to the simple box on its lane. */
  calm() { if (!this.P) return; this.P.rb = null; this.box.p.copy(this.P.p); this.box.v.set(0, 0, 0); this.box.w.set(0, 0, 0); this.body = this.box; this.P = null; }
  slide(dt) {
    if (this.P) { const P = this.P; P.in.hand = P.speed < 1 ? 1 : 0; P.step(dt); if (!Number.isFinite(P.p.x + P.q.w)) { this.calm(); this.free = 0; return 0; } P.apply(this.car); this.yaw = Math.atan2(P.fw.x, P.fw.z); return this.lane(dt, P.up.y < 0.6); }
    const B = this.body, g = this.m.g, S = SURFACES[g.world.terrain.surfaceAt(B.p.x, B.p.z)] || SURFACES.asphalt, mu = S.mu * 9.81 * 0.82, n = 4, h = dt / n, L = this.spec.L, W = this.spec.W; for (let k = 0; k < n; k++) {
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); for (const q of [0.31, -0.31]) { const r = q * L, rx = fx * r, rz = fz * r, vx = B.v.x + B.w.y * rz, vz = B.v.z - B.w.y * rx, al = vx * fx + vz * fz, la = vx * fz - vz * fx, grip = mu * 0.5 * (q < 0 && B.upset > 0 ? 0.35 : 1), fl = -clamp(la / h * 0.35, -grip, grip), fa = -clamp(al / h * 0.35, -mu * 0.22, mu * 0.22), ax = fz * fl + fx * fa, az = -fx * fl + fz * fa; B.v.x += ax * h; B.v.z += az * h; B.w.y += ((rz * ax - rx * az) * B.m / B.I.y) * h; }
      B.w.y *= 1 - 0.5 * h; this.yaw += B.w.y * h; B.p.x += B.v.x * h; B.p.z += B.v.z * h; }
    for (const z of [L * 0.33, 0, -L * 0.33]) { const cx = B.p.x + Math.sin(this.yaw) * z, cz = B.p.z + Math.cos(this.yaw) * z, r = W / 2; for (const o of g.world.colliders.near(cx, cz)) { let nx = cx - o.x, nz = cz - o.z, pen; if (o.t === 0) { const d = Math.hypot(nx, nz) || 1; pen = r + o.r - d; nx /= d; nz /= d; } else { const lx = nx * o.c - nz * o.s, lz = nx * o.s + nz * o.c, qx = lx - clamp(lx, -o.hw, o.hw), qz = lz - clamp(lz, -o.hd, o.hd), d = Math.hypot(qx, qz); if (d < 1e-4) continue; pen = r - d; nx = (qx * o.c + qz * o.s) / d; nz = (-qx * o.s + qz * o.c) / d; } if (pen <= 0) continue; B.p.x += nx * pen; B.p.z += nz * pen; const vn = B.v.x * nx + B.v.z * nz; if (vn < 0) { B.v.x -= nx * vn * 1.15; B.v.z -= nz * vn * 1.15; B.w.y *= 0.7; } } }
    const T = g.world.terrain, x = clamp(B.p.x, T.x0 + 16, T.x1 - 16), z = clamp(B.p.z, T.z0 + 16, T.z1 - 16); B.p.x = x; B.p.z = z; return this.lane(dt);
  }
  /** Where it has got to, and whether it may drive on. */
  lane(dt, over) {
    const B = this.body, g = this.m.g, { x, z } = B.p; const t = g.world.track, q = t.project(x, z, t.at(this.s).i, 14); this.s = q.s; this.lat = q.lat; this.v = Math.hypot(B.v.x, B.v.z); this.free += dt;
    if (this.v < 0.35 && Math.abs(B.w.y) < 0.15) { this.rest -= dt; if (this.rest <= 0 && !over) { this.calm(); const a = t.at(this.s), hw = g.map.width / 2, far = Math.abs(this.lat) > 14; this.free = 0; this.v = 0; this.push = far ? 0 : this.lat + this.dir * this.side; const d = this.yaw - (a.yaw + (this.dir < 0 ? Math.PI : 0)); this.turn = far ? 0 : Math.atan2(Math.sin(d), Math.cos(d)); this.ease = 1; } } return this.v < 1 ? 0 : 1;
  }
  update(dt, others, cam, night, lon) {
    const { m } = this, g = m.g, t = g.world.track, T = g.world.terrain, hw = g.map.width / 2, L = t.length; let want = Math.min(this.cruise, m.plan[t.at(this.s + this.dir * 10).i]); let pass = false; for (const o of others) { if (o === this) continue; const d = loop(o.s - this.s, L) * this.dir; if (o.wall) { if (d > 0 && d < 90 && this.v ** 2 < 13 * d) want = Math.min(want, d < 4.2 ? 0 : Math.sqrt(5 * (d - 4))); continue; } if (o.beast && d > 0 && d < 45) { want = Math.min(want, d < 7 ? 0 : (d - 6) * 0.6); continue; } if (o.slow && !this.slow && o.dir === this.dir && d > -8 && d < 26 && !(o.free > 0) && !others.some((k) => k !== this && k !== o && k.dir === -this.dir && loop(k.s - this.s, L) * this.dir > -5 && loop(k.s - this.s, L) * this.dir < 60 + this.v * 4)) pass = true; if (d > 0 && d < 8 + this.v * 1.9 && Math.abs(o.lat - this.lat) < 1.9) want = Math.min(want, Math.max(0, (d - 6.5) * 0.7 + (o.dir === undefined || o.dir === this.dir ? Math.max(0, o.v * 0.6) : 0))); }
    if (this.stop > 0) { this.stop -= dt; want = 0; } settle(this.body, dt); const G = this.car.group, n = this.n || (this.n = new THREE.Vector3()), loose = this.free > 0;
    if (loose && this.P) { this.slide(dt); want = 0; v1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
    else if (loose) { this.slide(dt); want = 0; G.position.set(this.body.p.x, T.groundAt(this.body.p.x, this.body.p.z), this.body.p.z); v1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
    else {
      if (this.ease) want = Math.min(want, 3.5); this.v += clamp(want - this.v, -7 * dt, 1.8 * dt); this.v = Math.max(0, this.v); this.s = (this.s + this.dir * this.v * dt * Math.max(0.25, Math.cos(this.turn)) + L) % L; const back = Math.exp(-dt * this.v * 0.24); if (pass) this.push += clamp(this.dir * 2.1 - this.push, -1.7 * dt, 1.7 * dt); else if (this.passed && !this.ease) this.push -= clamp(this.push, -1.5 * dt, 1.5 * dt); else this.push *= back; this.passed = pass || (this.passed && Math.abs(this.push) > 0.05); this.turn *= back; if (this.ease && Math.abs(this.push) + Math.abs(this.turn) < 0.15) this.ease = 0; this.lat = -this.dir * this.side + this.push; // it finds its lane again only as it rolls
      const e = this.spec.L * 0.3, P = (d, out) => { const a = t.at((this.s + d * this.dir + L) % L); out.set(a.x + a.tz * this.lat, 0, a.z - a.tx * this.lat); out.y = T.groundAt(out.x, out.z); return a; }; P(e, v1); P(-e, v2); G.position.addVectors(v1, v2).multiplyScalar(0.5); v1.sub(v2).normalize(); if (this.turn) v1.applyAxisAngle(UP, this.turn);
      this.body.p.copy(G.position); this.body.p.y += 0.5; this.body.v.copy(v1).multiplyScalar(this.v); this.body.w.set(0, 0, 0);
    }
    if (!this.P && !(loose && this.free === 0)) { this.body.p.y = G.position.y + 0.5; T.normalAt(G.position.x, G.position.z, n); q1.setFromUnitVectors(UP, n); q2.setFromAxisAngle(UP, Math.atan2(v1.x, v1.z)); G.quaternion.copy(q1).multiply(q2); if (loose) G.rotateZ(clamp((this.body.v.x * v1.z - this.body.v.z * v1.x) * 0.012, -0.09, 0.09)); this.body.fw.copy(v1); }
    this.roll += (this.v / this.spec.wr) * dt; const d = cam.position.distanceTo(G.position); G.visible = this.ok; if (!this.ok) return; this.car.lod(d * cam.fov / 50); if (d < 90) if (!this.P) for (const w of this.car.wheels) { if (w.axis === 'z') w.spin.rotation.z = -this.roll; else w.spin.rotation.x = this.roll * (w.dir || 1); } this.car.setLamps({ lights: lon, brake: want < this.v - 0.5, reverse: false, night, facing: v2.subVectors(cam.position, G.position).normalize().dot(v1) });
  }
}

/** People on the roadside: one instanced mesh for each part of the body, so the whole village costs six draw calls. */
export class People {
  constructor(m, count) {
    const g = m.g; this.m = m; this.n = count; const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.4 }), winter = g.map.winter, W = 0xffffff, sk = 0xd9a887, S = { smooth: 1 };
    const lathe = (P, sx, sz, n = 16) => new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y)), n).scale(sx, 1, sz), limb = (P) => new THREE.LatheGeometry([[0.001, P[0][1] + P[0][0] * 0.7], ...P, [0.001, P.at(-1)[1] - P.at(-1)[0] * 0.6]].reverse().map(([r, y]) => new THREE.Vector2(r, y)), 10), w = winter ? 1.22 : 1, ball = (g2, r, x, y, z, c) => g2.blob(r, 2, x, y, z, c, { jitter: 0, smooth: 1 });
    // coat or jacket: hem, waist, chest, shoulders, collar
    const torso = new GB().add(lathe([[0.001, winter ? 0.7 : 0.84], [0.17 * w, winter ? 0.7 : 0.84], [0.165 * w, 0.95], [0.152 * w, 1.06], [0.172 * w, 1.24], [0.182 * w, 1.34], [0.15 * w, 1.415], [0.075, 1.46], [0.06, 1.475]], 1.12, 0.72), 0, 0, 0, W, S); if (winter) torso.add(new THREE.TorusGeometry(0.078, 0.034, 8, 16).rotateX(Math.PI / 2), 0, 1.475, 0.005, 0xc9b896, S);
    const head = ball(ball(ball(ball(new GB().cyl(0.05, 0.056, 0.14, 10, 0, 1.49, 0, sk, S).add(new THREE.SphereGeometry(0.108, 16, 12).scale(0.88, 1.14, 1), 0, 1.65, 0.008, sk, S), 0.018, 0, 1.635, 0.116, sk), 0.022, 0.095, 1.645, 0, sk), 0.022, -0.095, 1.645, 0, sk), 0.052, 0, 1.575, 0.05, sk); for (const q of [1, -1]) ball(head, 0.0115, q * 0.037, 1.665, 0.104, 0x1d1a18);
    const parts = { torso, head, hat: new GB().add(new THREE.SphereGeometry(0.117, 16, 8, 0, Math.PI * 2, 0, winter ? 1.75 : 1.5).scale(0.92, 1.08, 1.04), 0, 1.683, -0.012, W, S), thigh: new GB().add(limb([[0.088, 0], [0.078, -0.2], [0.06, -0.41]]), 0, 0, 0, W, S), shin: new GB().add(limb([[0.06, 0], [0.056, -0.14], [0.046, -0.36]]), 0, 0, 0, W, S).add(new THREE.SphereGeometry(0.056, 12, 8).scale(0.92, 0.78, 2.3), 0, -0.405, 0.058, 0x1c1916, S), arm: new GB().add(limb([[0.068 * w, 0], [0.054 * w, -0.12], [0.045 * w, -0.27]]), 0, 0, 0, W, S), fore: new GB().add(limb([[0.045 * w, 0], [0.037 * w, -0.23]]), 0, 0, 0, W, S), hand: new GB().add(new THREE.SphereGeometry(0.04, 10, 8).scale(0.72, 1.25, 1), 0, -0.285, 0.006, winter ? 0x3a3230 : sk, S),
      hair: new GB().add(new THREE.SphereGeometry(0.122, 14, 10, 0, Math.PI * 2, 0.6, 1.75).scale(0.98, 1.3, 0.92), 0, 1.635, -0.034, W, S), skirt: new GB().add(lathe([[0.15, 0.97], [0.17, 0.86], [0.205, 0.56], [0.19, 0.56], [0.001, 0.6]].reverse(), 1.08, 1.12), 0, 0, 0, W, S) };
    this.I = {}; for (const k in parts) { const c = k[0] === 't' && k !== 'torso' || k === 'shin' || k === 'arm' || k === 'fore' || k === 'hand' ? count * 2 : count, I = (this.I[k] = new THREE.InstancedMesh(parts[k].build(), mat, c)); I.castShadow = true; I.receiveShadow = true; I.frustumCulled = false; g.world.scene.add(I); }
    const C = [0x7a2f2a, 0x2f4a68, 0x4b5a3a, 0xb08a4a, 0x5a4668, 0x8c8a80, 0x2c3035, 0xa8553a, 0x3f6a66], c = new THREE.Color(); this.P = Array.from({ length: count }, (_, i) => { const p = { i, v: 0.95 + (i % 5) * 0.13, h: 0.92 + ((i * 7) % 9) * 0.02, ph: i * 1.7, dir: i % 2 ? 1 : -1, side: i % 4 < 2 ? 1 : -1, fear: 0 }; c.set(C[(i * 4 + 1) % C.length]); this.I.torso.setColorAt(i, c); for (const k of ['arm', 'fore']) for (const j of [0, 1]) this.I[k].setColorAt(i * 2 + j, c); c.set([0x2a2e38, 0x3c342c, 0x4a4a48, 0x26262a][i % 4]); for (const k of ['thigh', 'shin']) for (const j of [0, 1]) this.I[k].setColorAt(i * 2 + j, c); c.set(winter ? C[(i * 5 + 3) % C.length] : [0x3a2a1c, 0x1c1814, 0x6e4a28, 0x8a8478][i % 4]); this.I.hat.setColorAt(i, c); p.w = i % 2 === 1; c.set([0x3a2414, 0x7a4a22, 0xb98a4a, 0x1f1712][(i >> 1) % 4]); this.I.hair.setColorAt(i, c); if (p.w && !winter) this.I.hat.setColorAt(i, c); c.set([0x3b3f55, 0x5a3038, 0x4d5540, 0x6b5a44][(i >> 1) % 4]); this.I.skirt.setColorAt(i, c); return p; }); this.o = new THREE.Object3D(); this.b = new THREE.Object3D(); this.c = new THREE.Object3D(); this.o.add(this.b); this.b.add(this.c);
  }
  free(x, z) { return !this.m.g.world.colliders.near(x, z).some((o) => (o.t === 0 ? Math.hypot(x - o.x, z - o.z) < o.r + 0.35 : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hw + 0.35 && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hd + 0.35)); }
  put(p, s) { const g = this.m.g, t = g.world.track, hw = g.map.width / 2; for (let k = 0; k < 14; k++) { const a = t.at(s + k * 5); if (a.bridge) continue; for (const l of [1.1, 1.7, 2.4]) { const lat = p.side * (hw + l); if (this.free(a.x + a.tz * lat, a.z - a.tx * lat)) { p.s = (s + k * 5) % t.length; p.base = p.lat = lat; p.on = true; return; } } } p.on = false; p.s = s; p.base = p.lat = p.side * (hw + 1.2); }
  update(dt, s0, me) {
    const g = this.m.g, t = g.world.track, T = g.world.terrain, L = t.length, hw = g.map.width / 2, { o, b, c: e, I } = this, sh = g.map.winter ? 0.222 : 0.182;
    const put = (k, i, ob) => I[k].setMatrixAt(i, ob.matrixWorld), whole = (k, i, y, rx) => { b.position.set(0, y, 0); b.rotation.set(rx, 0, 0); b.updateMatrixWorld(true); put(k, i, b); };
    const limb = (K, i, x, y, rx, rz, L2, bend) => { b.position.set(x, y, 0); b.rotation.set(rx, 0, rz); e.position.set(0, -L2, 0); e.rotation.set(bend, 0, 0); b.updateMatrixWorld(true); put(K[0], i, b); put(K[1], i, e); if (K[2]) put(K[2], i, e); }, LEG = ['thigh', 'shin'], ARM = ['arm', 'fore', 'hand'], none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const p of this.P) {
      let d = loop(p.s - s0, L); if (Math.abs(d) > 210) { this.put(p, (s0 + (me.v >= 0 ? 1 : -1) * (120 + ((p.i * 53) % 85)) + L) % L); d = loop(p.s - s0, L); }
      const a = t.at(p.s), x = a.x + a.tz * p.lat, z = a.z - a.tx * p.lat, dx = x - g.phys.p.x, dz = z - g.phys.p.z, far = Math.hypot(dx, dz), V = g.phys.v, sp = Math.hypot(V.x, V.z), hot = far < 4 + sp * 0.95 && sp > 1.5 && (dx * V.x + dz * V.z > 0 || far < 4); p.fear = clamp(p.fear + (hot && Math.abs(dx * V.z - dz * V.x) / Math.max(sp, 1) < 3.4 ? dt * 5 : -dt * 0.8), 0, 1); // steps off the verge when a car comes close
      const goal = p.base + Math.sign(p.base) * 2.6 * p.fear, mv = clamp(goal - p.lat, -4.6 * dt, 3.2 * dt * 1.4), nl = p.lat + mv, X = a.x + a.tz * nl, Z = a.z - a.tx * nl; if (this.free(X, Z)) p.lat = nl; if (far < 2.1) { const q = (2.1 - far) * Math.sign(p.lat || 1); p.lat += q; }
      const run = Math.abs(mv) > 0.02, v = run ? 2.4 : p.fear > 0.3 ? 0 : p.v, ns = (p.s + p.dir * v * dt * (run ? 0.3 : 1) + L) % L, A = t.at(ns + p.dir * 0.6); if (A.bridge || !this.free(A.x + A.tz * p.lat, A.z - A.tx * p.lat)) { if ((p.turn = (p.turn || 0) + 1) > 2) { p.dir *= -1; p.turn = 0; } } else { p.s = ns; p.turn = 0; } p.ph += v * dt * 3.6 + dt * 0.2 * (v ? 0 : 1);
      const c = t.at(p.s), y = T.groundAt(c.x + c.tz * p.lat, c.z - c.tx * p.lat), sw = v ? Math.sin(p.ph) * Math.min(0.62, 0.3 + v * 0.16) * (p.w ? 0.72 : 1) : 0; o.position.set(c.x + c.tz * p.lat, y + (v ? Math.abs(Math.cos(p.ph)) * 0.025 : 0), c.z - c.tx * p.lat); const face = run ? c.yaw + (mv > 0 ? 1 : -1) * Math.PI / 2 : p.fear > 0.3 ? Math.atan2(-dx, -dz) : c.yaw + (p.dir < 0 ? Math.PI : 0); let dy = face - (p.yaw ?? face); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw = (p.yaw ?? face) + dy * Math.min(1, dt * 7); o.rotation.set(0, p.yaw, 0); o.scale.setScalar(p.on === false ? 0.0001 : p.h);
      o.updateMatrixWorld(true); const i = p.i, lean = v ? 0.03 + v * 0.02 : 0; for (const k of ['torso', 'head', 'hat']) whole(k, i, 0, lean * 0.6); if (p.w) { whole('hair', i, 0, lean * 0.6); whole('skirt', i, 0, 0); } else { I.hair.setMatrixAt(i, none); I.skirt.setMatrixAt(i, none); }
      for (const q of [0, 1]) { const f = p.ph + q * Math.PI, w = q ? -1 : 1, lift = v ? Math.max(0, Math.cos(f)) : 0; /* the knee folds while the leg swings forward */ limb(LEG, i * 2 + q, w * 0.088, 0.875, -sw * w, 0, 0.415, 0.06 + lift * (0.45 + v * 0.18)); limb(ARM, i * 2 + q, w * sh, 1.365, sw * w * 0.75, w * 0.085, 0.27, -(0.16 + (v ? 0.14 + v * 0.1 : 0) + Math.max(0, -sw * w) * 0.4)); }
    }
    for (const k in I) I[k].instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const k in this.I) { this.I[k].removeFromParent(); this.I[k].geometry.dispose(); this.I[k].dispose(); } }
}

/** Free ride: no goal and no clock, only the road, other drivers and people on foot. */
export class FreeMode {
  constructor(g) {
    this.g = g; this.id = 'free'; this.dist = 0; this.top = 0; const t = g.world.track, mob = g.touch.on; this.plan = speedPlan(t, { curv: racingLine(t, g.map.width / 2).curv }, 0.45, 25); const n = mob ? 4 : 7; this.cars = Array.from({ length: n }, (_, i) => new Local(this, i, i % 2 ? 1 : -1)); this.people = new People(this, mob ? 8 : 18); const s = t.project(g.phys.p.x, g.phys.p.z).s; this.me = { s, lat: 0, v: 0 }; this.cars.forEach((c, i) => { c.s = (s + (c.dir > 0 ? 45 : 90) + i * 48) % t.length; c.lat = 0; }); this.people.P.forEach((p, i) => this.people.put(p, (s + 12 + i * 11) % t.length));
  }
  get target() { return null; }
  update(dt) {
    const g = this.g, t = g.world.track, p = g.phys, L = t.length, q = t.project(p.p.x, p.p.z, g.phys.hintT ?? -1, 10), a = t.at(q.s), al = p.fw.x * a.tx + p.fw.z * a.tz; this.me = { s: q.s, lat: q.lat, v: Math.abs(p.speed), dir: al > 0 ? 1 : -1 }; this.dist += Math.abs(p.speed) * dt; this.top = Math.max(this.top, Math.abs(p.speed) * 3.6);
    const ob = { 1: g.live.obst(1), '-1': g.live.obst(-1) }, all = [...this.cars, this.me], n = shared.uNight.value, way = al >= 0 ? 1 : -1; for (const c of this.cars) { const d = loop(c.s - q.s, L) * way; if (d < -170 || d > 430) { c.s = (q.s + way * (d < 0 ? 300 + Math.random() * 90 : -120) + L) % L; if (all.some((o) => o !== c && Math.abs(loop(o.s - c.s, L)) < 14)) c.s = (c.s + way * 26 + L) % L; c.push = 0; c.stop = 0; c.calm(); c.free = c.turn = c.ease = 0; } c.update(dt, [...all, ...ob[c.dir]], g.cam, n, g.lightsOn); const v = c.ok ? (c.P?.rb && p.rb ? g.loose.met(p, c.P) : bump(p, c.body)) : 0; if (v > 0.3) c.knock(v); if (v > 0.6) g.crash(v); }
    for (let i = 0; i < this.cars.length; i++) for (let j = i + 1; j < this.cars.length; j++) { const A = this.cars[i], B = this.cars[j]; if (!(A.free > 0 || B.free > 0) || !A.ok || !B.ok) continue; const v = A.P?.rb && B.P?.rb ? g.loose.met(A.P, B.P) : bump(A.body, B.body); if (v > 0.3) { A.knock(v); B.knock(v); } }
    settle(p, dt); { let N = null, nd = 60; const T = g.live.tr; for (const c of T?.on ? [...this.cars, T] : this.cars) { const d = g.cam.position.distanceTo(c.car.group.position); if (c.ok && d < nd) { nd = d; N = c; } } if (N) { const e = g.cam.matrixWorld.elements, k = N.car.group.position, v = N.v; g.audio.other({ spec: N.spec, rpm: N.slow ? 1250 + v * 60 : 950 + ((v * 3.6) % 24) * 75 + v * 20, thr: v > 1 ? 0.4 : 0.05, speed: v, gear: Math.min(4, 1 + (v / 6.7 | 0)), shift: 0 }, nd, ((k.x - g.cam.position.x) * e[0] + (k.z - g.cam.position.z) * e[2]) / Math.max(nd, 3), g.rig.name === 'cabin'); } else g.audio.other(null); }
    this.people.update(dt, q.s, { v: al * p.speed });
  }
  cargo() {}
  dispose() { this.g.audio.other(null); for (const c of this.cars) c.car.ready.then(() => c.car.dispose(), () => {}); this.people.dispose(); }
}
