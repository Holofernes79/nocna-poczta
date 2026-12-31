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
    const parts = { torso: new GB().cyl(winter ? 0.2 : 0.165, winter ? 0.235 : 0.17, 0.56, 12, 0, 1.13, 0, W, S).blob(winter ? 0.195 : 0.16, 2, 0, 1.38, 0, W, { jitter: 0, smooth: 1 }).cyl(0.05, 0.06, 0.12, 8, 0, 1.5, 0, sk, S), head: new GB().blob(0.115, 2, 0, 1.64, 0.01, sk, { jitter: 0, smooth: 1 }).blob(0.022, 1, 0, 1.63, 0.125, sk, { jitter: 0, smooth: 1 }), hat: new GB().blob(0.122, 2, 0, 1.685, -0.012, W, { jitter: 0, smooth: 1 }), leg: new GB().cyl(0.082, 0.06, 0.82, 10, 0, -0.41, 0, W, S).box(0.1, 0.075, 0.25, 0, -0.84, 0.045, 0x1c1916), arm: new GB().cyl(winter ? 0.068 : 0.05, winter ? 0.055 : 0.042, 0.56, 9, 0, -0.27, 0, W, S).blob(0.05, 1, 0, -0.58, 0, sk, { jitter: 0, smooth: 1 }) };
    this.I = {}; for (const k in parts) { const c = k === 'leg' || k === 'arm' ? count * 2 : count, I = (this.I[k] = new THREE.InstancedMesh(parts[k].build(), mat, c)); I.castShadow = true; I.receiveShadow = true; I.frustumCulled = false; g.world.scene.add(I); }
    const C = [0x7a2f2a, 0x2f4a68, 0x4b5a3a, 0xb08a4a, 0x5a4668, 0x8c8a80, 0x2c3035, 0xa8553a, 0x3f6a66], c = new THREE.Color(); this.P = Array.from({ length: count }, (_, i) => { const p = { i, v: 0.95 + (i % 5) * 0.13, h: 0.92 + ((i * 7) % 9) * 0.02, ph: i * 1.7, dir: i % 2 ? 1 : -1, side: i % 4 < 2 ? 1 : -1, fear: 0 }; c.set(C[(i * 4 + 1) % C.length]); this.I.torso.setColorAt(i, c); this.I.arm.setColorAt(i * 2, c); this.I.arm.setColorAt(i * 2 + 1, c); c.set([0x2a2e38, 0x3c342c, 0x4a4a48, 0x26262a][i % 4]); this.I.leg.setColorAt(i * 2, c); this.I.leg.setColorAt(i * 2 + 1, c); c.set(winter ? C[(i * 5 + 3) % C.length] : [0x3a2a1c, 0x1c1814, 0x6e4a28, 0x8a8478][i % 4]); this.I.hat.setColorAt(i, c); return p; }); this.o = new THREE.Object3D(); this.b = new THREE.Object3D(); this.o.add(this.b);
  }
  free(x, z) { return !this.m.g.world.colliders.near(x, z).some((o) => (o.t === 0 ? Math.hypot(x - o.x, z - o.z) < o.r + 0.35 : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hw + 0.35 && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hd + 0.35)); }
  put(p, s) { const g = this.m.g, t = g.world.track, hw = g.map.width / 2; for (let k = 0; k < 14; k++) { const a = t.at(s + k * 5); if (a.bridge) continue; for (const l of [1.1, 1.7, 2.4]) { const lat = p.side * (hw + l); if (this.free(a.x + a.tz * lat, a.z - a.tx * lat)) { p.s = (s + k * 5) % t.length; p.base = p.lat = lat; p.on = true; return; } } } p.on = false; p.s = s; p.base = p.lat = p.side * (hw + 1.2); }
  update(dt, s0, me) {
    const g = this.m.g, t = g.world.track, T = g.world.terrain, L = t.length, hw = g.map.width / 2, { o, b, I } = this, set = (k, i, y, rx) => { b.position.set(k === 'leg' ? (i % 2 ? -0.09 : 0.09) : k === 'arm' ? (i % 2 ? -1 : 1) * (g.map.winter ? 0.245 : 0.2) : 0, y, 0); b.rotation.set(rx, 0, k === 'arm' ? (i % 2 ? -0.09 : 0.09) : 0); o.updateMatrixWorld(true); I[k].setMatrixAt(i, b.matrixWorld); };
    for (const p of this.P) {
      let d = loop(p.s - s0, L); if (Math.abs(d) > 210) { this.put(p, (s0 + (me.v >= 0 ? 1 : -1) * (120 + ((p.i * 53) % 85)) + L) % L); d = loop(p.s - s0, L); }
      const a = t.at(p.s), x = a.x + a.tz * p.lat, z = a.z - a.tx * p.lat, dx = x - g.phys.p.x, dz = z - g.phys.p.z, far = Math.hypot(dx, dz), V = g.phys.v, sp = Math.hypot(V.x, V.z), hot = far < 4 + sp * 0.95 && sp > 1.5 && (dx * V.x + dz * V.z > 0 || far < 4); p.fear = clamp(p.fear + (hot && Math.abs(dx * V.z - dz * V.x) / Math.max(sp, 1) < 3.4 ? dt * 5 : -dt * 0.8), 0, 1); // steps off the verge when a car comes close
      const goal = p.base + Math.sign(p.base) * 2.6 * p.fear, mv = clamp(goal - p.lat, -4.6 * dt, 3.2 * dt * 1.4), nl = p.lat + mv, X = a.x + a.tz * nl, Z = a.z - a.tx * nl; if (this.free(X, Z)) p.lat = nl; if (far < 2.1) { const q = (2.1 - far) * Math.sign(p.lat || 1); p.lat += q; }
      const run = Math.abs(mv) > 0.02, v = run ? 2.4 : p.fear > 0.3 ? 0 : p.v, ns = (p.s + p.dir * v * dt * (run ? 0.3 : 1) + L) % L, A = t.at(ns + p.dir * 0.6); if (A.bridge || !this.free(A.x + A.tz * p.lat, A.z - A.tx * p.lat)) { if ((p.turn = (p.turn || 0) + 1) > 2) { p.dir *= -1; p.turn = 0; } } else { p.s = ns; p.turn = 0; } p.ph += v * dt * 3.6 + dt * 0.2 * (v ? 0 : 1);
      const c = t.at(p.s), y = T.groundAt(c.x + c.tz * p.lat, c.z - c.tx * p.lat), sw = v ? Math.sin(p.ph) * Math.min(0.62, 0.3 + v * 0.16) : 0; o.position.set(c.x + c.tz * p.lat, y + (v ? Math.abs(Math.cos(p.ph)) * 0.025 : 0), c.z - c.tx * p.lat); const face = run ? c.yaw + (mv > 0 ? 1 : -1) * Math.PI / 2 : p.fear > 0.3 ? Math.atan2(-dx, -dz) : c.yaw + (p.dir < 0 ? Math.PI : 0); let dy = face - (p.yaw ?? face); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); p.yaw = (p.yaw ?? face) + dy * Math.min(1, dt * 7); o.rotation.set(0, p.yaw, 0); o.scale.setScalar(p.on === false ? 0.0001 : p.h);
      const i = p.i; set('torso', i, 0, 0); set('head', i, 0, 0); set('hat', i, 0, 0); set('leg', i * 2, 0.88, sw); set('leg', i * 2 + 1, 0.88, -sw); set('arm', i * 2, 1.4, -sw * 0.9); set('arm', i * 2 + 1, 1.4, sw * 0.9);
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
