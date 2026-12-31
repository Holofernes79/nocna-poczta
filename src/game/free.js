import * as THREE from 'three';
import { Car } from '../vehicles/car.js';
import { addLod } from '../vehicles/lod.js';
import { CARS } from '../vehicles/specs.js';
import { bump, racingLine, speedPlan } from './rivals.js';
import { GB } from '../props/builder.js';
import { shared } from '../core/materials.js';
import { clamp } from '../util/math.js';

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const loop = (d, L) => (d > L / 2 ? d - L : d < -L / 2 ? d + L : d);

/** Everyday traffic: keeps right, slows for bends and for whoever is in front. It rolls on the real ground but needs no full physics. */
class Local {
  constructor(m, i, dir) { const g = m.g, spec = CARS[(i * 3 + 1 + CARS.findIndex((c) => c.id === g.spec.id)) % CARS.length]; this.m = m; this.spec = spec; this.dir = dir; this.v = 9; this.cruise = 11 + ((i * 37) % 10) * 0.55; this.stop = 0; this.push = 0; this.car = new Car(spec, (i * 2 + 1) % spec.colors.length, g.car.season); this.car.ready.then(() => { addLod(this.car); this.ok = true; }); this.car.group.visible = false; g.world.scene.add(this.car.group); this.roll = 0;
    const W = spec.W, L = spec.L, ms = spec.phys.mass; this.body = { spec, m: ms, cgz: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), fw: new THREE.Vector3(), I: new THREE.Vector3(1, (ms / 12) * (W * W + L * L), 1) }; }
  update(dt, others, cam, night, lon) {
    const { m } = this, g = m.g, t = g.world.track, T = g.world.terrain, hw = g.map.width / 2, L = t.length; let want = Math.min(this.cruise, m.plan[t.at(this.s + this.dir * 10).i]); for (const o of others) { if (o === this) continue; const d = loop(o.s - this.s, L) * this.dir; if (d > 0 && d < 8 + this.v * 1.9 && Math.abs(o.lat - this.lat) < 1.9) want = Math.min(want, Math.max(0, (d - 6.5) * 0.7 + (o.dir === undefined || o.dir === this.dir ? Math.max(0, o.v * 0.6) : 0))); }
    if (this.stop > 0) { this.stop -= dt; want = 0; } this.v += clamp(want - this.v, -7 * dt, 1.8 * dt); this.v = Math.max(0, this.v); this.s = (this.s + this.dir * this.v * dt + L) % L; this.push *= Math.exp(-dt * (this.stop > 0 ? 0.2 : 0.8)); this.lat = -this.dir * hw * 0.47 + this.push;
    const e = this.spec.L * 0.3, P = (d, out) => { const a = t.at((this.s + d * this.dir + L) % L); out.set(a.x + a.tz * this.lat, 0, a.z - a.tx * this.lat); out.y = T.groundAt(out.x, out.z); return a; }; P(e, v1); P(-e, v2); const G = this.car.group; G.position.addVectors(v1, v2).multiplyScalar(0.5); v1.sub(v2).normalize(); const n = T.normalAt(G.position.x, G.position.z, this.n || (this.n = new THREE.Vector3())); q1.setFromUnitVectors(UP, n); q2.setFromAxisAngle(UP, Math.atan2(v1.x, v1.z) + this.push * 0.12); G.quaternion.copy(q1).multiply(q2); this.body.fw.copy(v1); this.body.p.copy(G.position); this.body.p.y += 0.5; this.body.v.copy(v1).multiplyScalar(this.v); this.body.w.set(0, 0, 0);
    this.roll += (this.v / this.spec.wr) * dt; const d = cam.position.distanceTo(G.position); G.visible = this.ok; if (!this.ok) return; this.car.lod(d * cam.fov / 50); if (d < 90) for (const w of this.car.wheels) { if (w.axis === 'z') w.spin.rotation.z = -this.roll; else w.spin.rotation.x = this.roll * (w.dir || 1); } this.car.setLamps({ lights: lon, brake: want < this.v - 0.5, reverse: false, night, facing: v2.subVectors(cam.position, G.position).normalize().dot(v1) });
  }
}

/** People on the roadside: one instanced mesh for each part of the body, so the whole village costs six draw calls. */
class People {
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
    const all = [...this.cars, this.me], n = shared.uNight.value, way = al >= 0 ? 1 : -1; for (const c of this.cars) { const d = loop(c.s - q.s, L) * way; if (d < -170 || d > 430) { c.s = (q.s + way * (d < 0 ? 300 + Math.random() * 90 : -120) + L) % L; if (all.some((o) => o !== c && Math.abs(loop(o.s - c.s, L)) < 14)) c.s = (c.s + way * 26 + L) % L; c.push = 0; c.stop = 0; } c.update(dt, all, g.cam, n, g.lightsOn); const v = c.ok ? bump(p, c.body) : 0; if (v > 0.6) { g.phys.impact = Math.max(g.phys.impact, v * 0.8); g.audio.thud?.(Math.min(1, v / 7)); c.stop = 3.5; const side = (c.car.group.position.x - p.p.x) * a.tz - (c.car.group.position.z - p.p.z) * a.tx; c.push = clamp(c.push + Math.sign(side) * Math.min(v * 0.12, 0.6), -1.6, 1.6); } }
    this.people.update(dt, q.s, { v: al * p.speed });
  }
  cargo() {}
  dispose() { for (const c of this.cars) c.car.ready.then(() => c.car.dispose(), () => {}); this.people.dispose(); }
}
