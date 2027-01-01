import * as THREE from 'three';
import { GB } from '../props/builder.js';
import { mulberry32, clamp, wrap } from '../util/math.js';
import { DS } from '../core/track.js';

const H = 1 / 60, FAR = 130;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3();

/** Everything that may be knocked over. h = half height, m = kilograms. */
const KINDS = {
  cone: { h: 0.27, m: 2.5, geo: () => new GB().box(0.36, 0.035, 0.36, 0, -0.2525, 0, 0x2a2624).add(new THREE.CylinderGeometry(0.028, 0.125, 0.5, 14, 1, true), 0, 0.02, 0, 0xe2561c, { smooth: 1 }).add(new THREE.CylinderGeometry(0.063, 0.088, 0.13, 14, 1, true), 0, 0.06, 0, 0xf2eee4, { smooth: 1 }).cyl(0.028, 0.028, 0.01, 10, 0, 0.268, 0, 0xc94a16), shape: (R) => [R.ColliderDesc.cuboid(0.18, 0.0175, 0.18).setTranslation(0, -0.2525, 0).setMass(1.7), R.ColliderDesc.cone(0.25, 0.12).setTranslation(0, 0.015, 0).setMass(0.8)] },
  crate: { h: 0.22, m: 9, geo: () => { const g = new GB(), c = [0xb58a55, 0xa57a47, 0xc29a66]; for (const s of [1, -1]) { for (let i = 0; i < 3; i++) { const y = -0.145 + i * 0.145; g.box(0.6, 0.125, 0.02, 0, y, s * 0.2, c[i]).box(0.02, 0.125, 0.4, s * 0.29, y, 0, c[(i + 1) % 3]); } for (const q of [1, -1]) g.box(0.045, 0.43, 0.045, s * 0.262, 0, q * 0.172, 0x8a6238); } for (let i = 0; i < 4; i++) g.box(0.58, 0.018, 0.088, 0, -0.205, -0.15 + i * 0.1, c[i % 3]); return g.box(0.55, 0.16, 0.36, 0, -0.07, 0, (x, y, z, ny) => (ny > 0.5 ? 0x8c3a22 : 0x6a4a2c)); }, shape: (R) => [R.ColliderDesc.cuboid(0.3, 0.215, 0.21).setMass(9)] },
  tyre: { h: 0.085, m: 8, geo: () => new GB().add(new THREE.TorusGeometry(0.215, 0.082, 10, 22).rotateX(Math.PI / 2), 0, 0, 0, 0x1d1c1d, { smooth: 1 }), shape: (R) => [R.ColliderDesc.roundCylinder(0.05, 0.262, 0.033).setMass(8)] },
  bale: { h: 0.2, m: 14, geo: () => { const g = new GB().box(0.9, 0.4, 0.46, 0, 0, 0, (x, y, z) => (Math.sin(x * 41 + y * 67 + z * 53) > 0 ? 0xd6b257 : 0xc19a42)); for (const s of [1, -1]) g.box(0.014, 0.41, 0.47, s * 0.24, 0, 0, 0x7a5a2c); return g; }, shape: (R) => [R.ColliderDesc.cuboid(0.45, 0.2, 0.23).setMass(14)] },
  can: { h: 0.32, m: 7, geo: () => { const S = { smooth: 1 }; return new GB().add(new THREE.LatheGeometry([[0.001, -0.32], [0.16, -0.32], [0.168, -0.3], [0.168, 0.1], [0.16, 0.15], [0.1, 0.215], [0.094, 0.27], [0.115, 0.285], [0.115, 0.315], [0.001, 0.32]].map(([r, y]) => new THREE.Vector2(r, y)), 18), 0, 0, 0, 0xb4b8ba, S).add(new THREE.TorusGeometry(0.045, 0.009, 6, 12), 0.175, 0.13, 0, 0x8e9294, S).add(new THREE.TorusGeometry(0.045, 0.009, 6, 12), -0.175, 0.13, 0, 0x8e9294, S); }, shape: (R) => [R.ColliderDesc.cylinder(0.2, 0.168).setTranslation(0, -0.12, 0).setMass(5.5), R.ColliderDesc.cylinder(0.12, 0.112).setTranslation(0, 0.2, 0).setMass(1.5)] },
};

/**
 * Loose things along the road, moved by Rapier. The cars keep their own physics: here they are only
 * moving obstacles, and what they give to a crate in momentum is taken from them in return.
 */
export class Loose {
  constructor(g, world) { this.g = g; this.w = world; this.on = true; this.ready = false; this.acc = 0; this.ms = 0; this.cars = new Map(); this.quiet = 0; this.tick = 1; this.act = []; this.dead = false; }

  async load() {
    const R = (await import('@dimforge/rapier3d-compat')).default; await R.init(); if (this.dead) return; this.R = R; const t0 = performance.now(), W = (this.W = new R.World({ x: 0, y: -9.81, z: 0 })); W.timestep = H; this._ground(); this._walls(); this._plan(); this._meshes(); this._settle(); this.built = performance.now() - t0; this.ready = true; this.reset();
  }

  _ground() {
    const { R, W } = this, T = this.w.terrain, t = this.w.track, nr = T.H - 1, nc = T.W - 1, h = new Float32Array(T.H * T.W); for (let x = 0; x <= nc; x++) for (let z = 0; z <= nr; z++) h[x * T.H + z] = T.h[z * T.W + x];
    W.createCollider(R.ColliderDesc.heightfield(nr, nc, h, { x: T.x1 - T.x0, y: 1, z: T.z1 - T.z0 }).setTranslation((T.x0 + T.x1) / 2, 0, (T.z0 + T.z1) / 2).setFriction(0.9));
    // the carriageway is a ribbon of its own, 0.4 m above the height grid
    const P = new Float32Array(t.n * 12), I = new Uint32Array(t.n * 18), L = [[-T.hw - 1.3, -0.5], [-T.hw, 0], [T.hw, 0], [T.hw + 1.3, -0.5]]; for (let i = 0; i < t.n; i++) { L.forEach(([l, y], k) => P.set([t.x[i] + t.tz[i] * l, t.h[i] + y, t.z[i] - t.tx[i] * l], (i * 4 + k) * 3)); const j = (i + 1) % t.n; for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = j * 4 + k; I.set([a, b, a + 1, a + 1, b, b + 1], (i * 3 + k) * 6); } }
    W.createCollider(R.ColliderDesc.trimesh(P, I).setFriction(0.85));
  }
  _walls() { // houses, trunks and railings near the road
    const { R, W } = this, T = this.w.terrain; this.fixed = 0; for (const o of this.w.colliders.list) { if (T.field(T.roadDist, o.x, o.z) > 26) continue; const hh = Math.max(o.h, 0.4) / 2, d = o.t === 0 ? R.ColliderDesc.cylinder(hh, o.r) : R.ColliderDesc.cuboid(o.hw, hh, o.hd).setRotation(_q.setFromAxisAngle(_v.set(0, 1, 0), Math.atan2(o.s, o.c))); W.createCollider(d.setTranslation(o.x, o.y + hh, o.z)); this.fixed++; }
  }

  /** The same things in the same places every time: bales and tyres at the bends, crates and milk cans by the road, cones in rows. */
  _plan() {
    const { w } = this, t = w.track, E = w.events, hw = w.terrain.hw, r = mulberry32(w.map.len * 7 + 3), L = (this.items = []);
    this.by = new Map(); const gap = (s, q) => Math.abs(wrap(s - q + t.length / 2, t.length) - t.length / 2), clear = (x, z, d) => !w.colliders.near(x, z).some((o) => Math.hypot(x - o.x, z - o.z) < (o.t === 0 ? o.r : Math.hypot(o.hw, o.hd)) + d);
    const ok = (s) => !t.at(s).bridge && !(E.crossing && gap(s, E.crossing.s) < 32) && !E.zones.some((z) => gap(s, z.s) < 20);
    const put = (kind, s, lat, up = 0, yaw = 0, jit = 0.05) => { const a = t.at(wrap(s, t.length)), x = a.x + a.tz * lat, z = a.z - a.tx * lat; if (!clear(x, z, 0.45)) return; L.push({ kind, x, z, up, yaw: a.yaw + yaw + (r() - 0.5) * jit }); };
    const sets = {
      crates: (s, d) => { const n = [3, 2, 1]; n.forEach((c, k) => { for (let i = 0; i < c; i++) put('crate', s + (i - (c - 1) / 2) * 0.68, d * (hw - 0.1), k * 0.44, Math.PI / 2, 0.06); }); put('can', s + 1.9, d * (hw - 0.3)); put('can', s + 2.35, d * (hw - 0.1)); },
      cones: (s, d) => { for (let i = 0; i < 7; i++) put('cone', s + i * 2.4, d * (hw - 0.3)); },
      tyres: (s, d) => { for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) put('tyre', s + i * 0.72, d * (hw - 0.05), k * 0.17); },
      bales: (s, d) => { for (let i = 0; i < 4; i++) put('bale', s + i * 0.98, d * (hw - 0.05), 0, Math.PI / 2, 0.03); for (let i = 0; i < 3; i++) put('bale', s + 0.49 + i * 0.98, d * (hw - 0.05), 0.4, Math.PI / 2, 0.03); },
      cans: (s, d) => { for (let i = 0; i < 5; i++) put('can', s + i * 0.42 + r() * 0.06, d * (hw - 0.5 + (i % 2) * 0.36)); },
    }, K = ['crates', 'cones', 'tyres', 'bales', 'cans', 'cones']; let k = 0;
    for (let s = 95; s < t.length - 40; s += 62 + r() * 30) { const c = t.curv[wrap(Math.round(s / DS), t.n)], n = Math.abs(c) > 0.008 ? (r() < 0.5 ? 'bales' : 'tyres') : K[k++ % K.length], d = Math.abs(c) > 0.008 ? (r() < 0.6 ? Math.sign(c) : -Math.sign(c)) : r() < 0.5 ? 1 : -1; if (ok(s) && ok(s + 15)) sets[n](s, d); }
    const { R, W, w: { terrain: T } } = this; for (const o of L) { const q = KINDS[o.kind]; o.y = T.groundAt(o.x, o.z) + q.h + o.up + 0.006; o.q = new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), o.yaw); const n = T.normalAt(o.x, o.z, _v); if (!o.up && Math.abs(n.y) > 0.9) o.q.premultiply(_q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)); const B = (o.b = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setRotation(o.q).setLinearDamping(0.12).setAngularDamping(0.5).setSoftCcdPrediction(0.6).setSleeping(true))); for (const d of q.shape(R)) W.createCollider(d.setFriction(0.7).setRestitution(o.kind === 'tyre' ? 0.45 : 0.15), B); o.m = q.m; this.by.set(B.handle, o); o.p0 = new THREE.Vector3(); o.p1 = new THREE.Vector3(); o.q0 = new THREE.Quaternion(); o.q1 = new THREE.Quaternion(); o.v = new THREE.Vector3(); }
  }
  _meshes() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.4 }); this.I = {}; this.mat = mat; for (const k in KINDS) { const n = this.items.filter((o) => o.kind === k).length; if (!n) continue; const m = (this.I[k] = new THREE.InstancedMesh(KINDS[k].geo().build(), mat, n)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.name = `loose:${k}`; this.w.scene.add(m); }
  }

  reset() { if (!this.ready) return; for (const o of this.items) { const q = o.b.translation(), far = Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) > 0.02 || !o.b.isSleeping(); if (far) { o.b.setTranslation(o, false); o.b.setRotation(o.q, false); o.b.setLinvel({ x: 0, y: 0, z: 0 }, false); o.b.setAngvel({ x: 0, y: 0, z: 0 }, false); o.b.sleep(); } o.live = false; o.p0.set(o.x, o.y, o.z); o.p1.copy(o.p0); o.q0.copy(o.q); o.q1.copy(o.q); o.v.set(0, 0, 0); o.hit = false; } for (const c of this.cars.values()) this.W.removeRigidBody(c.b); this.cars.clear(); this.acc = 0; this.awake = 0; this.act = []; }
  toggle(v = !this.on) { this.on = v; if (!v) for (const k in this.I) this.I[k].visible = false; else this.reset(); return v; }

  /** Let everything come to rest once, behind the picture of the route: that pose is home. */
  _settle() { for (const o of this.items) o.b.wakeUp(); for (let i = 0, n = 1; i < 400 && n; i++) { this.W.step(); n = 0; if (i % 20 === 19) this.W.forEachActiveRigidBody(() => n++); else n = 1; } for (let i = 0; i < 2; i++) this.W.step(); for (const o of this.items) { const p = o.b.translation(), q = o.b.rotation(); if (Math.hypot(p.x - o.x, p.z - o.z) < 0.5) { o.x = p.x; o.y = p.y; o.z = p.z; o.q.set(q.x, q.y, q.z, q.w); } else o.live = true; if (o.b.isSleeping()) continue; o.b.setLinvel({ x: 0, y: 0, z: 0 }, false); o.b.setAngvel({ x: 0, y: 0, z: 0 }, false); o.b.sleep(); } }

  /** A car as Rapier sees it: a lower box and a cabin, clear of the ground. */
  _car(P) {
    const { R, W } = this, s = P.spec, cy = P.cgy || 0.5, cz = P.cgz || 0, lo = 0.16, hi = Math.min(s.H * 0.58, 1.1), b = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(P.p.x, P.p.y, P.p.z)), box = (hx, y0, y1, hz, z) => W.createCollider(R.ColliderDesc.cuboid(hx, (y1 - y0) / 2, hz).setTranslation(0, (y0 + y1) / 2 - cy, z - cz).setFriction(0.35), b); return { b, c: [box(s.W * 0.48, lo, hi, s.L * 0.49, 0), box(s.W * 0.42, hi, s.H * 0.97, s.L * 0.28, -s.L * 0.06)] };
  }
  _cars(list) {
    const seen = new Set(); for (const P of list) { seen.add(P); let c = this.cars.get(P); if (!c) this.cars.set(P, (c = this._car(P))); const o = c.b.translation(); if (!P.q) { _q.setFromAxisAngle(_v.set(0, 1, 0), Math.atan2(P.fw.x, P.fw.z)); } else _q.copy(P.q); c.dead = Math.hypot(o.x - P.p.x, o.z - P.p.z) > 4; if (c.dead) { c.b.setTranslation(P.p, false); c.b.setRotation(_q, false); } else { c.b.setNextKinematicTranslation(P.p); c.b.setNextKinematicRotation(_q); } }
    for (const [P, c] of this.cars) if (!seen.has(P)) { this.W.removeRigidBody(c.b); this.cars.delete(P); }
  }

  /** bodies: physics of every car that is on the road now; the first is the player's. */
  update(dt, bodies, cam) {
    if (!this.ready || !this.on) return; const t0 = performance.now(); this.acc = Math.min(this.acc + dt, 0.1); this.quiet -= dt;
    while (this.acc >= H) {
      this.acc -= H; if (!this.act.length && !this._near(bodies)) continue; // nothing moves and nobody is close: Rapier may rest
      this._cars(bodies); for (const o of this.act) { const v = o.b.linvel(); o.v.set(v.x, v.y, v.z); } const was = this.act, act = (this.act = []); this.W.step();
      this.W.forEachActiveRigidBody((b) => { const o = this.by.get(b.handle); if (!o) return; if (!o.live) { o.live = true; o.v.set(0, 0, 0); } o.p0.copy(o.p1); o.q0.copy(o.q1); this._read(o); o.n = this.tick; act.push(o); if (o.p1.y < o.y - 60) { b.setTranslation(o, false); b.setLinvel({ x: 0, y: 0, z: 0 }, false); } });
      for (const o of was) if (o.n !== this.tick) { o.live = false; this._read(o); o.p0.copy(o.p1); o.q0.copy(o.q1); } this.tick++; this.awake = act.length; if (act.length) this._react(bodies);
    }
    this._draw(cam, this.acc / H); this.ms += (performance.now() - t0 - this.ms) * 0.05;
  }
  _near(bodies) { for (const P of bodies) { const d = 9 + Math.hypot(P.v.x, P.v.z) * 0.1; for (const o of this.items) if (Math.abs(o.p1.x - P.p.x) < d && Math.abs(o.p1.z - P.p.z) < d) return true; } return false; }
  _read(o) { const p = o.b.translation(), q = o.b.rotation(); o.p1.set(p.x, p.y, p.z); o.q1.set(q.x, q.y, q.z, q.w); }
  /** Momentum gained by a thing that touches a car is lost by the car. */
  _react(bodies) {
    for (const P of bodies) {
      const C = this.cars.get(P); if (!C || C.dead) continue; const reach = P.spec.L / 2 + 1.6; for (const o of this.act) {
        if (Math.hypot(o.p1.x - P.p.x, o.p1.z - P.p.z) > reach) continue; let hit = false; for (const c of C.c) for (let i = 0; i < o.b.numColliders() && !hit; i++) this.W.contactPair(c, o.b.collider(i), (m) => { if (m.numContacts() > 0) hit = true; }); if (!hit) continue;
        const v = o.b.linvel(), jx = (v.x - o.v.x) * o.m, jz = (v.z - o.v.z) * o.m, j = Math.hypot(jx, jz); if (j < 0.5) continue; P.v.x -= jx / P.m; P.v.z -= jz / P.m; const rx = clamp(o.p1.x - P.p.x, -3, 3), rz = clamp(o.p1.z - P.p.z, -3, 3); P.w.y -= (rz * jx - rx * jz) / P.I.y; this.hits = (this.hits || 0) + 1; o.hit = true;
        if (P === bodies[0] && this.quiet <= 0 && j > 6) { this.quiet = 0.07; this.g.audio.thud?.(clamp(j / 320, 0.06, 0.6)); }
      }
    }
  }
  _draw(cam, k) {
    const n = {}, c = cam.position; for (const key in this.I) { n[key] = 0; } for (const o of this.items) { if (Math.hypot(o.p1.x - c.x, o.p1.z - c.z) > FAR) continue; const I = this.I[o.kind]; if (o.live) { _p.lerpVectors(o.p0, o.p1, k); _q.slerpQuaternions(o.q0, o.q1, k); } else { _p.copy(o.p1); _q.copy(o.q1); } I.setMatrixAt(n[o.kind]++, _m.compose(_p, _q, _s)); }
    for (const key in this.I) { const I = this.I[key]; I.count = n[key]; I.visible = n[key] > 0; if (n[key]) I.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.dead = true; this.ready = false; this.W?.free(); this.W = null; for (const k in this.I) this.I[k].dispose(); this.mat?.dispose(); }
}
