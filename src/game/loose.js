import * as THREE from 'three';
import { GB } from '../props/builder.js';
import { corners, nudge, overlap } from '../vehicles/contact.js';
import { STREET } from '../props/street.js';
import { mulberry32, clamp, wrap } from '../util/math.js';
import { DS } from '../core/track.js';

const RATE = 60, FAR = 130, GROUND = 1, WALL = 2, ITEM = 4, CAR = 8, GHOST = 16, ALL = 31, g = (is, hits) => ((is << 16) | hits) >>> 0;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3();

/** Everything that may be knocked over. h = half height, m = kilograms. */
const KINDS = {
  cone: { h: 0.27, m: 2.5, geo: () => new GB().box(0.36, 0.035, 0.36, 0, -0.2525, 0, 0x2a2624).add(new THREE.CylinderGeometry(0.028, 0.125, 0.5, 14, 1, true), 0, 0.02, 0, 0xe2561c, { smooth: 1 }).add(new THREE.CylinderGeometry(0.063, 0.088, 0.13, 14, 1, true), 0, 0.06, 0, 0xf2eee4, { smooth: 1 }).cyl(0.028, 0.028, 0.01, 10, 0, 0.268, 0, 0xc94a16), shape: (R) => [R.ColliderDesc.cuboid(0.18, 0.0175, 0.18).setTranslation(0, -0.2525, 0).setMass(1.7), R.ColliderDesc.cone(0.25, 0.12).setTranslation(0, 0.015, 0).setMass(0.8)] },
  crate: { h: 0.22, m: 9, geo: () => { const g = new GB(), c = [0xb58a55, 0xa57a47, 0xc29a66]; for (const s of [1, -1]) { for (let i = 0; i < 3; i++) { const y = -0.145 + i * 0.145; g.box(0.6, 0.125, 0.02, 0, y, s * 0.2, c[i]).box(0.02, 0.125, 0.4, s * 0.29, y, 0, c[(i + 1) % 3]); } for (const q of [1, -1]) g.box(0.045, 0.43, 0.045, s * 0.262, 0, q * 0.172, 0x8a6238); } for (let i = 0; i < 4; i++) g.box(0.58, 0.018, 0.088, 0, -0.205, -0.15 + i * 0.1, c[i % 3]); return g.box(0.55, 0.16, 0.36, 0, -0.07, 0, (x, y, z, ny) => (ny > 0.5 ? 0x8c3a22 : 0x6a4a2c)); }, shape: (R) => [R.ColliderDesc.cuboid(0.3, 0.215, 0.21).setMass(9)] },
  tyre: { h: 0.085, m: 8, geo: () => new GB().add(new THREE.TorusGeometry(0.215, 0.082, 10, 22).rotateX(Math.PI / 2), 0, 0, 0, 0x1d1c1d, { smooth: 1 }), shape: (R) => [R.ColliderDesc.roundCylinder(0.05, 0.262, 0.033).setMass(8)] },
  bale: { h: 0.2, m: 14, geo: () => { const g = new GB().box(0.9, 0.4, 0.46, 0, 0, 0, (x, y, z) => (Math.sin(x * 41 + y * 67 + z * 53) > 0 ? 0xd6b257 : 0xc19a42)); for (const s of [1, -1]) g.box(0.014, 0.41, 0.47, s * 0.24, 0, 0, 0x7a5a2c); return g; }, shape: (R) => [R.ColliderDesc.cuboid(0.45, 0.2, 0.23).setMass(14)] },
  can: { h: 0.32, m: 7, geo: () => { const S = { smooth: 1 }; return new GB().add(new THREE.LatheGeometry([[0.001, -0.32], [0.16, -0.32], [0.168, -0.3], [0.168, 0.1], [0.16, 0.15], [0.1, 0.215], [0.094, 0.27], [0.115, 0.285], [0.115, 0.315], [0.001, 0.32]].map(([r, y]) => new THREE.Vector2(r, y)), 18), 0, 0, 0, 0xb4b8ba, S).add(new THREE.TorusGeometry(0.045, 0.009, 6, 12), 0.175, 0.13, 0, 0x8e9294, S).add(new THREE.TorusGeometry(0.045, 0.009, 6, 12), -0.175, 0.13, 0, 0x8e9294, S); }, shape: (R) => [R.ColliderDesc.cylinder(0.2, 0.168).setTranslation(0, -0.12, 0).setMass(5.5), R.ColliderDesc.cylinder(0.12, 0.112).setTranslation(0, 0.2, 0).setMass(1.5)] },
};


const plank = (w, h, l, c) => () => { const q = new GB().box(w, h, l * 0.86, 0, 0, -l * 0.07, c), e = l / 2; /* the far end is torn: three splinters of bright wood */ for (const [x, y, k] of [[-0.25, 0.1, 1], [0.25, -0.2, 0.55], [0, 0.3, 0.75]]) q.add(new THREE.ConeGeometry(0.3, 1, 4).rotateX(Math.PI / 2), x * w, y * h, e - l * 0.14 + (l * 0.14 * k) / 2, 0xc9a26c, { sx: w, sy: h, sz: l * 0.14 * k }); return q; };
const slab = (x, y, z, m) => (R) => R.ColliderDesc.cuboid(x / 2, y / 2, z / 2).setMass(m);
/** What is left of a broken fence. n = how many lie about before the oldest one is used again. */
const PARTS = {
  rail: { n: 72, m: 5, geo: plank(0.09, 0.13, 1.95, 0x7d5b3e), shape: slab(0.09, 0.13, 1.95, 5) },
  post: { n: 40, m: 9, geo: () => new GB().box(0.17, 1.15, 0.17, 0, 0, 0, 0x6b4c33).box(0.12, 0.06, 0.13, 0.01, -0.6, 0, 0xc9a26c), shape: slab(0.17, 1.2, 0.17, 9) },
  beam: { n: 36, m: 15, geo: plank(0.12, 0.3, 1.95, 0x9b7a55), shape: slab(0.12, 0.3, 1.95, 15) },
  pales: { n: 84, m: 2.5, geo: () => { const q = new GB(); for (const [z, h, c] of [[-0.145, 1.0, 0x8f6c48], [0.145, 1.06, 0x9c7852]]) q.box(0.035, h, 0.18, 0, (h - 1.03) / 2, z, c).cone(0.12, 0.14, 4, 0, h - 0.45, z, c, { sx: 0.12, ry: Math.PI / 4 }); return q.box(0.04, 0.07, 0.5, -0.04, 0.2, 0.02, 0x82603f); }, shape: slab(0.05, 1.05, 0.46, 2.5) },
  szewron: { n: 8, m: 14, geo: () => ({ build: () => STREET.szewron().near.clone().translate(0, -0.85, 0) }), shape: (R) => R.ColliderDesc.cuboid(0.04, 0.3, 1.15).setTranslation(0, 0.5, 0).setMass(14) },
  'pachołek': { n: 24, m: 4, geo: () => ({ build: () => STREET['pachołek']().near.clone().translate(0, -0.47, 0) }), shape: slab(0.12, 0.94, 0.1, 4) },
};
/** v = speed across it that it withstands (m/s), E = work it takes to break it (J), parts = [kind, x, y, z, turned?] in its own frame, z along the fence. */
const WOOD = {
  zerdzie: { hw: 0.14, hl: 2, v: 2.6, E: 2600, parts: [['post', 0, 0.55, -2], ['post', 0, 0.55, 0], ...[0.42, 0.86].flatMap((y) => [['rail', 0.1, y, -1, 0], ['rail', 0.1, y, 1, 1]])] },
  sztachety: { hw: 0.12, hl: 2, v: 2, E: 1800, parts: [...Array.from({ length: 7 }, (_, i) => ['pales', 0, 0.52, -1.71 + i * 0.57]), ['rail', -0.05, 0.3, -1, 0], ['rail', -0.05, 0.75, 1, 1]] },
  balustrada: { hw: 0.16, hl: 2, v: 4.5, E: 9000, parts: [['post', 0.12, 0.35, -2], ['post', 0.12, 0.35, 0], ['beam', -0.02, 0.62, -1, 0], ['beam', -0.02, 0.62, 1, 1]] },
  szewron: { hw: 0.08, hl: 1.15, v: 0.6, E: 500, parts: [['szewron', 0, 0.85, 0]] },
  'pachołek': { hw: 0.07, hl: 0.07, v: 0.4, E: 80, parts: [['pachołek', 0, 0.47, 0]] },
};

WOOD.zerdzieSnow = WOOD.zerdzie; WOOD.sztachetySnow = WOOD.plotek = WOOD.sztachety;

/**
 * The world of Rapier: loose things, fences that break and the bodies of the cars. Engine, tyres and springs stay in
 * vehicles/physics.js. It says where a car would be after each step; Rapier moves it there, or finds what is in the way,
 * and the difference goes back into the car. Without contact the two agree exactly, so the handling does not change.
 */
export class Loose {
  constructor(g, world) { this.g = g; this.w = world; this.on = true; this.ready = false; this.ms = 0; this.cars = new Map(); this.quiet = 0; this.tick = 1; this.act = []; this.hits = []; this.parts = Object.fromEntries(Object.keys(PARTS).map((k) => [k, []])); this.next = {}; this.broken = 0; this.dead = false; }

  async load() {
    const R = (await import('@dimforge/rapier3d-compat')).default; await R.init(); if (this.dead) return; this.R = R; const t0 = performance.now(), W = (this.W = new R.World({ x: 0, y: -9.81, z: 0 })); W.timestep = 1 / RATE; W.integrationParameters.maxCcdSubsteps = 0; /* nothing here is both small and fast enough to slip through */ this._ground(); this._walls(); this._plan(); this._meshes(); this._settle(); this.built = performance.now() - t0; this.ready = true; this.reset();
  }

  _ground() {
    const { R, W } = this, T = this.w.terrain, t = this.w.track, nr = T.H - 1, nc = T.W - 1, h = new Float32Array(T.H * T.W); for (let x = 0; x <= nc; x++) for (let z = 0; z <= nr; z++) h[x * T.H + z] = T.h[z * T.W + x];
    W.createCollider(R.ColliderDesc.heightfield(nr, nc, h, { x: T.x1 - T.x0, y: 1, z: T.z1 - T.z0 }, R.HeightFieldFlags.FIX_INTERNAL_EDGES).setTranslation((T.x0 + T.x1) / 2, 0, (T.z0 + T.z1) / 2).setFriction(0.9).setCollisionGroups(g(GROUND, ITEM | CAR)));
    // the carriageway is a ribbon of its own, 0.4 m above the height grid
    const P = new Float32Array(t.n * 12), I = new Uint32Array(t.n * 18), L = [[-T.hw - 1.3, -0.5], [-T.hw, 0], [T.hw, 0], [T.hw + 1.3, -0.5]]; for (let i = 0; i < t.n; i++) { L.forEach(([l, y], k) => P.set([t.x[i] + t.tz[i] * l, t.h[i] + y, t.z[i] - t.tx[i] * l], (i * 4 + k) * 3)); const j = (i + 1) % t.n; for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = j * 4 + k; I.set([a, b, a + 1, a + 1, b, b + 1], (i * 3 + k) * 6); } }
    W.createCollider(R.ColliderDesc.trimesh(P, I, R.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.85).setCollisionGroups(g(GROUND, ITEM | CAR)));
  }
  _walls() { // houses, trunks and railings near the road; wooden ones are kept apart, they can give way
    const { R, W } = this, T = this.w.terrain; this.fixed = 0; this.solid = new Map(); for (const o of this.w.colliders.list) { if (T.field(T.roadDist, o.x, o.z) > 34) continue; this.solid.set(o, this._wall(o)); this.fixed++; }
    const at = new Map(), key = (n, x, z) => `${n}:${x.toFixed(2)}:${z.toFixed(2)}`; for (const n of Object.keys(WOOD)) { const k = this.w.scatter.kinds.get(n); if (k) for (let i = 0; i < k.n; i++) at.set(key(n, k.M[i * 16 + 12], k.M[i * 16 + 14]), i); }
    this.breaks = []; for (const b of this.w.breaks || []) { const i = at.get(key(b.name, Math.fround(b.m[12]), Math.fround(b.m[14]))), k = this.w.scatter.kinds.get(b.name); if (i === undefined) continue; const q = WOOD[b.name], m = b.m, l = Math.hypot(m[8], m[10]), x = m[12], z = m[14], fx = m[8] / l, fz = m[10] / l, hw = q.hw, hl = q.hl * l; this.breaks.push({ ...b, k, i, q, x, y: m[13], z, broken: false, was: k.M.slice(i * 16, i * 16 + 16), mat: new THREE.Matrix4().fromArray(m), box: { fx, fz, hw, hl, cx: x, cz: z, c: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, c]) => [x + fz * hw * a + fx * hl * c, z - fx * hw * a + fz * hl * c]) } }); }
  }
  /** A length of railing, pointed at both ends: where the next length turns away with the bend, a square end would stick out and stop a car that only brushes along. */
  _rail(o, hh) { const e = o.hd - Math.min(o.hd * 0.45, o.hw * 3.5), A = []; for (const y of [-hh, hh]) for (const k of [-1, 1]) A.push(-o.hw, y, e * k, o.hw, y, e * k, 0, y, o.hd * k); return this.R.ColliderDesc.convexHull(new Float32Array(A)); }
  _wall(o) { const { R, W } = this, hh = (Math.max(o.h, 0.4) + 0.5) / 2, d = o.t === 0 ? R.ColliderDesc.cylinder(hh, o.r) : (o.hw < 0.35 && o.hd > o.hw * 5 ? this._rail(o, hh) : R.ColliderDesc.cuboid(o.hw, hh, o.hd)).setRotation(_q.setFromAxisAngle(_v.set(0, 1, 0), Math.atan2(o.s, o.c))); return W.createCollider(d.setTranslation(o.x, o.y - 0.5 + hh, o.z).setFriction(0.3).setCollisionGroups(g(WALL, ITEM | CAR))); }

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
    }, town = !!w.map.city, K = town ? ['crates', 'cones', 'cones'] : ['crates', 'cones', 'tyres', 'bales', 'cans', 'cones']; let k = 0;
    for (let s = 95; s < t.length - 40; s += 62 + r() * 30) { const c = t.curv[wrap(Math.round(s / DS), t.n)], n = Math.abs(c) > 0.008 ? (r() < 0.5 && !town ? 'bales' : 'tyres') : K[k++ % K.length], d = Math.abs(c) > 0.008 ? (r() < 0.6 ? Math.sign(c) : -Math.sign(c)) : r() < 0.5 ? 1 : -1; if (ok(s) && ok(s + 15)) sets[n](s, d); }
    for (const b of w.bales || []) L.push({ ...b }); // those in front of the spectators
    const { R, W, w: { terrain: T } } = this; for (const o of L) { const q = KINDS[o.kind]; o.y = T.groundAt(o.x, o.z) + q.h + o.up + 0.006; o.q = new THREE.Quaternion().setFromAxisAngle(_v.set(0, 1, 0), o.yaw); const n = T.normalAt(o.x, o.z, _v); if (!o.up && Math.abs(n.y) > 0.9) o.q.premultiply(_q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)); const B = (o.b = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(o.x, o.y, o.z).setRotation(o.q).setLinearDamping(0.12).setAngularDamping(0.5).setSoftCcdPrediction(0.6).setSleeping(true))); for (const d of q.shape(R)) W.createCollider(d.setCollisionGroups(g(ITEM, ALL)).setFriction(0.7).setRestitution(o.kind === 'tyre' ? 0.45 : 0.15), B); o.m = q.m; this.by.set(B.handle, o); o.p1 = new THREE.Vector3(); o.q1 = new THREE.Quaternion(); }
  }
  _meshes() {
    for (const k in PARTS) for (let i = 0; i < PARTS[k].n; i++) this.parts[k].push({ kind: k, m: PARTS[k].m, b: null, off: true, p1: new THREE.Vector3(), q1: new THREE.Quaternion(), s: new THREE.Vector3(1, 1, 1) });
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.4 }); this.I = {}; this.mat = mat; for (const k in { ...KINDS, ...PARTS }) { const n = PARTS[k]?.n || this.items.filter((o) => o.kind === k).length; if (!n) continue; const m = (this.I[k] = new THREE.InstancedMesh((KINDS[k] || PARTS[k]).geo().build(), mat, n)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.name = `loose:${k}`; this.w.scene.add(m); }
  }

  get active() { return this.ready && this.on; }
  reset() {
    if (!this.ready) return; for (const o of this.items) { const q = o.b.translation(); if (Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) > 0.02 || !o.b.isSleeping()) { o.b.setTranslation(o, false); o.b.setRotation(o.q, false); o.b.setLinvel({ x: 0, y: 0, z: 0 }, false); o.b.setAngvel({ x: 0, y: 0, z: 0 }, false); o.b.sleep(); } o.p1.set(o.x, o.y, o.z); o.q1.copy(o.q); o.hit = false; }
    for (const k in this.parts) for (const o of this.parts[k]) this._drop(o); if (this.broken) { for (const b of this.breaks) if (b.broken) { b.broken = false; b.k.M.set(b.was, b.i * 16); if (b.o) { b.o.y = b.oy; if (!this.solid.has(b.o)) this.solid.set(b.o, this._wall(b.o)); } } this.w.scatter.last.x = 1e9; } this.broken = 0;
    for (const [P, c] of this.cars) { this.W.removeRigidBody(c.b); P.rb = null; P.rolled = false; } this.cars.clear(); this.awake = 0; this.act = []; this.hits = [];
  }
  toggle(v = !this.on) { this.reset(); this.on = v; if (!v) for (const k in this.I) this.I[k].visible = false; return v; }
  _drop(o) { if (o.b) { this.by.delete(o.b.handle); this.W.removeRigidBody(o.b); o.b = null; } o.off = true; }

  /** Let everything come to rest once, behind the picture of the route: that pose is home. */
  _settle() { for (const o of this.items) o.b.wakeUp(); for (let i = 0, n = 1; i < 400 && n; i++) { this.W.step(); n = 0; if (i % 20 === 19) this.W.forEachActiveRigidBody(() => n++); else n = 1; } for (let i = 0; i < 2; i++) this.W.step(); for (const o of this.items) { const p = o.b.translation(), q = o.b.rotation(); if (Math.hypot(p.x - o.x, p.z - o.z) < 0.5) { o.x = p.x; o.y = p.y; o.z = p.z; o.q.set(q.x, q.y, q.z, q.w); } if (o.b.isSleeping()) continue; o.b.setLinvel({ x: 0, y: 0, z: 0 }, false); o.b.setAngvel({ x: 0, y: 0, z: 0 }, false); o.b.sleep(); } }

  // ------------------------------------------------------------------ cars
  /** The shell: a tapered lower body and a narrower cabin. All the mass sits in the body, as the car's own figures say. */
  _car(P) {
    const { R, W } = this, s = P.spec, cy = P.cgy, cz = P.cgz, b = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(P.p.x, P.p.y, P.p.z).setRotation(P.q).setGravityScale(0).setCanSleep(false).setSoftCcdPrediction(0.3).setAdditionalMassProperties(P.m, { x: 0, y: 0, z: 0 }, P.I, { x: 0, y: 0, z: 0, w: 1 })), w = s.W / 2, l = s.L / 2, y = Math.min(s.H * 0.58, 1.15), hull = (L) => { const A = []; for (const [hx, h, z0, z1] of L) for (const q of [-hx, hx]) for (const z of [z0, z1]) A.push(q, h - cy, z - cz); return W.createCollider(R.ColliderDesc.convexHull(new Float32Array(A)).setDensity(0).setFriction(0.25).setRestitution(0.12).setCollisionGroups(g(CAR, ITEM | WALL | CAR)), b); };
    const c = [hull([[w * 0.93, 0.19, -l * 0.95, l * 0.95], [w * 0.98, 0.42, -l * 0.99, l * 0.99], [w * 0.95, y, -l * 0.97, l * 0.96]]), hull([[w * 0.93, y - 0.05, -l * (s.van ? 0.96 : 0.8), l * (s.van ? 0.9 : 0.42)], [w * 0.76, s.H - 0.02, -l * (s.van ? 0.93 : 0.58), l * (s.van ? 0.72 : 0.12)]])]; const wheels = P.wheels.map((q) => W.createCollider(R.ColliderDesc.ball(s.wr * 0.94).setTranslation(q.x, s.wr - cy, q.z - cz).setDensity(0).setFriction(0.5).setRestitution(0.1).setCollisionGroups(0), b)); return { b, c, wheels, p0: new THREE.Vector3(), q0: new THREE.Quaternion(), u: new THREE.Vector3(), wu: new THREE.Vector3() };
  }
  _ghost(P) { const { R, W } = this, s = P.spec, b = W.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(P.p.x, P.p.y, P.p.z)); W.createCollider(R.ColliderDesc.cuboid(s.W * 0.48, 0.5, s.L * 0.49).setTranslation(0, 0.2, 0).setFriction(0.35).setCollisionGroups(g(GHOST, ITEM)), b); return { b, ghost: true }; }

  /** Moves everything by dt. bodies: cars with full physics first (the player's leads), then the ones that only roll along their lane. Call it before their own step(). */
  update(dt, bodies, cam) {
    if (!this.ready || !this.on || dt <= 0) return; const t0 = performance.now(), { W } = this, seen = new Set(bodies), cars = [], ghosts = []; this.quiet -= dt; this.hits = []; this.work = 0;
    for (const [P, c] of this.cars) if (!seen.has(P)) { W.removeRigidBody(c.b); this.cars.delete(P); P.rb = null; P.rolled = false; }
    for (const P of bodies) { let c = this.cars.get(P); if (!c) this.cars.set(P, (c = P.q ? this._car(P) : this._ghost(P))); if (c.ghost) ghosts.push([P, c]); else { P.rb = c; P.v0 = (P.v0 || new THREE.Vector3()).copy(P.v); P.blow = 0; cars.push([P, c]); } }
    const near = cars.map(([P]) => { const r = 5 + P.v.length() * dt; return this.breaks.filter((b) => !b.broken && Math.abs(b.x - P.p.x) < r && Math.abs(b.z - P.p.z) < r && Math.abs(b.y - P.p.y) < 3); });
    const n = clamp(Math.round(dt * RATE), 1, 12), h = dt / n; W.timestep = h; for (let i = 0; i < n; i++) this._step(h, cars, ghosts, near, i === 0);
    this._draw(cam); this.ms += (performance.now() - t0 - this.ms) * 0.05;
  }
  _step(h, cars, ghosts, near, first) {
    const { W } = this;
    cars.forEach(([P, c], i) => { for (const b of near[i]) if (!b.broken) this._try(P, b, h, i === 0);
      c.p0.copy(P.p); c.q0.copy(P.q); const rolled = P.up.y < 0.72 || (P.rolled && P.up.y < 0.86); P.rolled = rolled; if (rolled !== !!c.rolled) { c.rolled = rolled; for (const q of c.c) q.setCollisionGroups(g(CAR, ITEM | WALL | CAR | (rolled ? GROUND : 0))); for (const q of c.wheels) q.setCollisionGroups(rolled ? g(CAR, GROUND) : 0); } // on its wheels a car feels the ground through the springs, on its side through the metal
      const k = Math.max(1, Math.round(h / P.h)), H = P.h; P.h = h / k; for (let j = 0; j < k; j++) P._sub(false); P.h = H;
      c.u.copy(P.p).sub(c.p0).divideScalar(h); _q.copy(c.q0).invert().premultiply(P.q); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); const s = Math.hypot(_q.x, _q.y, _q.z), a = s > 1e-9 ? (2 * Math.atan2(s, _q.w)) / s / h : 0; c.wu.set(_q.x * a, _q.y * a, _q.z * a); c.b.setTranslation(c.p0, false); c.b.setRotation(c.q0, false); c.b.setLinvel(c.u, true); c.b.setAngvel(c.wu, true); });
    if (first) for (const [P, c] of ghosts) { const o = c.b.translation(); _q.setFromAxisAngle(_v.set(0, 1, 0), Math.atan2(P.fw.x, P.fw.z)); if (Math.hypot(o.x - P.p.x, o.z - P.p.z) > 4) { c.b.setTranslation(P.p, false); c.b.setRotation(_q, false); } c.b.setNextKinematicTranslation(P.p); c.b.setNextKinematicRotation(_q); }
    if (!this.act.length && !this._near(cars)) { return; } // the way is clear and nothing moves: the cars are where their own physics put them
    this._go(); this.work++;
    for (const [P, c] of cars) {
      const p = c.b.translation(), v = c.b.linvel(), w = c.b.angvel(), q = c.b.rotation(), dv = (c.dv ||= new THREE.Vector3()).set(v.x - c.u.x, v.y - c.u.y, v.z - c.u.z), dw = _v.set(w.x - c.wu.x, w.y - c.wu.y, w.z - c.wu.z); if (dv.lengthSq() < 1e-6 && dw.lengthSq() < 1e-6 && Math.hypot(p.x - P.p.x, p.y - P.p.y, p.z - P.p.z) < 2e-3) { dv.set(0, 0, 0); continue; }
      P.p.set(p.x, p.y, p.z); P.q.set(q.x, q.y, q.z, q.w).normalize(); P.v.add(dv); P.w.add(dw); if (P.w.lengthSq() > 64) P.w.setLength(8); P._axes(); const b = dv.length(); P.blow = Math.max(P.blow, b); if (P === cars[0][0] && b * P.m > 12 && b < 0.6 && this.quiet <= 0) { this.quiet = 0.08; this.g.audio.thud?.(clamp((b * P.m) / 420, 0.06, 0.5)); }
    }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) this._meet(cars[i], cars[j]);
    const act = (this.act = []); W.forEachActiveRigidBody((b) => { const o = this.by.get(b.handle); if (!o) return; const p = b.translation(), q = b.rotation(); o.p1.set(p.x, p.y, p.z); o.q1.set(q.x, q.y, q.z, q.w); act.push(o); if (this.work % 10 === 0) { const y = this.w.terrain.groundAt(p.x, p.z); if (p.y < y - 0.6) { b.setTranslation({ x: p.x, y: y + 0.15, z: p.z }, true); b.setLinvel({ x: 0, y: 0, z: 0 }, true); } } /* a thin plank hit hard can slip through the ground */ }); this.awake = act.length;
  }
  /** World.step() without its second half, which looks through every body and collider for pieces of soft bodies. There are none here, and it cost twice as much as the step. */
  _go() { const W = this.W; W.physicsPipeline.step(W.gravity, W.integrationParameters, W.islands, W.broadPhase, W.narrowPhase, W.bodies, W.colliders, W.softBodies, W.impulseJoints, W.multibodyJoints, W.ccdSolver); }
  _near(cars) { for (let i = 0; i < cars.length; i++) { const P = cars[i][0], s = Math.hypot(P.v.x, P.v.z) * 0.1, d = 6 + s, X = P.p.x, Z = P.p.z; if (P.rolled) return true; for (let j = i + 1; j < cars.length; j++) { const Q = cars[j][0].p; if (Math.abs(Q.x - X) < 7 && Math.abs(Q.z - Z) < 7) return true; } const r = P.spec.L / 2 + 0.6 + s; for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const o of this.w.colliders.near(X + a * 8, Z + c * 8)) { const R = o.t === 0 ? o.r : Math.hypot(o.hw, o.hd); if (Math.hypot(o.x - X, o.z - Z) < R + r) return true; } for (const o of this.items) if (Math.abs(o.p1.x - X) < d && Math.abs(o.p1.z - Z) < d) return true; for (const k in this.parts) for (const o of this.parts[k]) if (!o.off && Math.abs(o.p1.x - X) < d && Math.abs(o.p1.z - Z) < d) return true; } return false; }
  /** Two cars that touch: how hard for the sound and the sparks, and whether the push has loosened a tail. */
  _meet([A, a], [B, b]) {
    if (Math.abs(A.p.x - B.p.x) > 7 || Math.abs(A.p.z - B.p.z) > 7 || (!a.dv.lengthSq() && !b.dv.lengthSq())) return; let n = 0, x = 0, y = 0, z = 0; for (const p of a.c) for (const q of b.c) this.W.contactPair(p, q, (m) => { for (let i = 0; i < m.numSolverContacts(); i++) { const c = m.solverContactPoint(i); x += c.x; y += c.y; z += c.z; n++; } }); if (!n) return; x /= n; y /= n; z /= n;
    const k = A === this.g.phys || B === this.g.phys ? 1 : 0.35; /* rivals brush each other all the time in a tight field: only a real shove may turn one round */ nudge(A, x, z, a.dv.x * k, a.dv.z * k); nudge(B, x, z, b.dv.x * k, b.dv.z * k); A.hitX = B.hitX = x; A.hitZ = B.hitZ = z; const v = a.dv.length() + b.dv.length(), h = this.hits.find((q) => q.A === A && q.B === B); if (h) h.v = Math.max(h.v, v); else this.hits.push({ A, B, v });
  }
  /** Closing speed of the worst knock between two cars in this frame. */
  met(A, B) { for (const h of this.hits) if ((h.A === A && h.B === B) || (h.A === B && h.B === A)) return h.v; return 0; }

  // ------------------------------------------------------------------ fences
  _try(P, b, h, me) {
    const s = P.spec, sp = P.v.length(), m = 0.05 + sp * h * 1.2, box = corners({ p: P.p, fw: P.fw, cgz: P.cgz, spec: { W: s.W + m * 2, L: s.L + m * 2 } }), o = overlap(box, b.box); if (!o) return; const rx = o.x - P.p.x, rz = o.z - P.p.z, vn = -((P.v.x + P.w.y * rz) * o.nx + (P.v.z - P.w.y * rx) * o.nz); if (vn < b.q.v) return;
    const d = vn - Math.sqrt(Math.max(vn * vn - (2 * b.q.E) / P.m, vn * vn * 0.12)); P.v.x += o.nx * d; P.v.z += o.nz * d; this._break(b, P, vn); P.blow = Math.max(P.blow, Math.min(d + b.q.E / 4000, 6)); const far = Math.hypot(b.x - this.g.cam.position.x, b.z - this.g.cam.position.z); if (me || far < 60) { const k = clamp((b.q.E / 4000) * 0.5 + vn / 40, 0.15, 1) * (me ? 1 : 1 - far / 70); if (b.q.E > 1000) this.g.audio.snap?.(k); else this.g.audio.thud?.(k * 0.6); }
  }
  _break(b, P, vn) {
    b.broken = true; this.broken++; const M = b.k.M, k = b.i * 16; for (let i = 0; i < 11; i++) M[k + i] = 0; this.w.scatter.last.x = 1e9; if (b.o) { const c = this.solid.get(b.o); if (c) this.W.removeCollider(c, false); this.solid.delete(b.o); b.oy = b.o.y; b.o.y = -1e5; }
    const r = Math.random; _m.copy(b.mat); _q2.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(b.box.fz, 0, -b.box.fx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(b.box.fx, 0, b.box.fz)));
    const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.atan(b.mat.elements[9])); for (const [kind, x, y, z, back] of b.q.parts) {
      const pool = this.parts[kind], i = (this.next[kind] = ((this.next[kind] ?? -1) + 1) % pool.length), o = pool[i]; this._drop(o); _p.set(x, y, z).applyMatrix4(_m); _q.copy(_q2); if (kind === 'rail' || kind === 'beam') _q.multiply(tilt); if (back) _q.multiply(new THREE.Quaternion(0, 1, 0, 0)); const near = Math.exp(-Math.hypot(_p.x - P.p.x, _p.z - P.p.z) * 0.35), { R, W } = this, kick = vn * 0.35 * near;
      const B = (o.b = W.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(_p.x, _p.y, _p.z).setRotation(_q).setLinvel(P.v.x * 0.3 * near + (r() - 0.5) * kick, 0.6 + r() * kick * 0.7, P.v.z * 0.3 * near + (r() - 0.5) * kick).setAngvel({ x: (r() - 0.5) * 5 * near, y: (r() - 0.5) * 5 * near, z: (r() - 0.5) * 5 * near }).setLinearDamping(0.1).setAngularDamping(0.7).setSoftCcdPrediction(0.3))); W.createCollider(PARTS[kind].shape(R).setFriction(0.75).setRestitution(0.18).setCollisionGroups(g(ITEM, ALL)), B); this.by.set(B.handle, o); o.off = false; o.p1.copy(_p); o.q1.copy(_q); this.act.push(o); }
    for (let i = 0; i < 7; i++) this.g.particles.emit('dust', b.x + (r() - 0.5) * 1.5, b.y + 0.3 + r() * 0.5, b.z + (r() - 0.5) * 1.5, P.v.x * 0.25 + (r() - 0.5) * 3, 0.6 + r(), P.v.z * 0.25 + (r() - 0.5) * 3, 0.9);
  }

  _draw(cam) {
    const n = {}, c = cam.position; for (const key in this.I) n[key] = 0; const put = (o) => { if (Math.hypot(o.p1.x - c.x, o.p1.z - c.z) < FAR) this.I[o.kind].setMatrixAt(n[o.kind]++, _m.compose(o.p1, o.q1, _s)); }; for (const o of this.items) put(o); for (const k in this.parts) for (const o of this.parts[k]) if (!o.off) put(o);
    for (const key in this.I) { const I = this.I[key]; I.count = n[key]; I.visible = n[key] > 0; if (n[key]) I.instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const P of this.cars.keys()) P.rb = null; this.dead = true; this.ready = false; this.W?.free(); this.W = null; for (const k in this.I) { this.I[k].geometry.dispose(); this.I[k].dispose(); } this.mat?.dispose(); }
}
