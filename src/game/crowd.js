import * as THREE from 'three';
import { GB } from '../props/builder.js';
import { People } from './free.js';
import { Tape } from './tape.js';
import { BONE } from './people.js';
import { topple } from './topple.js';
import { panic } from './panic.js';
import { clamp, wrap } from '../util/math.js';

const JOY = ['cheer1', 'clap', 'cheer2', 'wave', 'cheer3', 'clap'], BROLLY = [0xc8281e, 0x1d58a8, 0xf0b428, 0x2a8a50, 0x7a2a80];
const loop = (d, L) => (d > L / 2 ? d - L : d < -L / 2 ? d + L : d);

/** Spectators behind the tape at the sharper bends: bright jackets, umbrellas and cameras. A small pool of figures serves the nearest stands. */
export class Crowd extends People {
  constructor(g, world, count) {
    super({ g: { map: world.map, world } }, count); this.w = world; this.g0 = g; const S = { smooth: 1 }, c = new THREE.Color(); this.near = []; this.noise = 0; this.wet = false; this.I = {};
    for (const p of this.P) { p.kind = p.i % 7 === 3 ? 'photo' : p.i % 14 === 5 ? 'brolly' : 'fan'; p.joy = JOY[(p.i * 3 + (p.i >> 3)) % JOY.length]; p.fl = 1 + Math.random() * 3; p.up = 0; p.on = false; }
    const u = new GB(), top = [0.12, 1.28, -0.08], hand = [0, 0.02, 0]; u.beam(hand, top, 0.014, 0x3a3a3c).beam([0, -0.07, 0.005], hand, 0.026, 0x2a1c12); const cap = new THREE.SphereGeometry(0.72, 16, 5, 0, Math.PI * 2, 0, 0.86), pp = cap.attributes.position; for (let i = 0; i < pp.count; i++) { const a = Math.atan2(pp.getZ(i), pp.getX(i)), r = Math.hypot(pp.getX(i), pp.getZ(i)), e = Math.abs(Math.sin(a * 4)); pp.setY(i, pp.getY(i) + (1 - e) * r * r * -0.12); } cap.computeVertexNormals(); u.add(cap, top[0], top[1] - 0.7, top[2], (x, y, z) => (Math.floor(((Math.atan2(z - top[2], x - top[0]) / Math.PI + 1) * 4)) % 2 ? 0xffffff : 0xb8b8b8), S); u.beam(top, [top[0] + 0.01, top[1] + 0.09, top[2] - 0.02], 0.014, 0x3a3a3c);
    const ph = new GB().push(0, -1.655, -0.2).box(0.135, 0.085, 0.055, 0, 1.655, 0.2, 0x1a1a1c).box(0.05, 0.03, 0.045, 0, 1.71, 0.2, 0x8a8d90).cyl(0.034, 0.038, 0.075, 14, 0, 1.65, 0.262, 0x101012, { rx: Math.PI / 2, ...S }).box(0.05, 0.05, 0.05, 0, 1.752, 0.2, 0x2a2a2c).box(0.044, 0.034, 0.006, 0, 1.755, 0.228, 0xe8ecef);
    const mk = (geo, side) => { const I = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.4, side }), count); I.castShadow = true; I.frustumCulled = false; world.scene.add(I); return I; }; this.I.brolly = mk(u.build(), THREE.DoubleSide); this.I.camera = mk(ph.build(), THREE.FrontSide); for (const p of this.P) this.I.brolly.setColorAt(p.i, c.set(BROLLY[(p.i >> 2) % BROLLY.length]));
    { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, '#fff'); gr.addColorStop(0.18, 'rgba(235,242,255,.95)'); gr.addColorStop(0.45, 'rgba(200,220,255,.18)'); gr.addColorStop(1, 'rgba(200,220,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(cv); this.fl = [0, 1, 2].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: new THREE.Color(5, 5.2, 5.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(0.42); s.visible = false; s.t = 0; world.scene.add(s); return s; }); }
    this.hands = (i, pose, s, M) => this._hold(this.P[i], i, pose, s, M); this._stands(); this.show(true);
  }
  /** Tape on posts, a few straw bales: one mesh for each stand. */
  _stands() {
    const { w } = this, t = w.track, T = w.terrain, hw = w.map.width / 2, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, envMapIntensity: 0.4 }); this.props = new THREE.Group(); w.scene.add(this.props); this.tapes = []; w.bales = w.loose ? [] : null;
    for (const z of w.events.zones) {
      const g = new GB(), P = z.S.map((j) => { const l = z.side * (hw + z.back - 1.05), x = t.x[j] + t.tz[j] * l, q = t.z[j] - t.tx[j] * l; return [x, T.groundAt(x, q), q]; }); this.tapes.push(new Tape(this.props, T, P, mat));
      const js = [z.S[(z.S.length * 0.25) | 0], z.S[(z.S.length * 0.5) | 0], z.S[(z.S.length * 0.75) | 0]]; js.forEach((j, n) => { const l = z.side * (hw + z.back - 1.75), x = t.x[j] + t.tz[j] * l, q = t.z[j] - t.tx[j] * l, y = T.groundAt(x, q); if (w.colliders.near(x, q).some((o) => Math.hypot(o.x - x, o.z - q) < 1.4 + (o.r || 1))) return; const ry = Math.atan2(t.tx[j], t.tz[j]); if (w.bales) { for (const [bz, up] of n === 1 ? [[-0.52, 0], [0.52, 0], [0, 0.41]] : [[0, 0]]) w.bales.push({ kind: 'bale', x: x + Math.sin(ry) * bz, z: q + Math.cos(ry) * bz, up, yaw: ry + Math.PI / 2 }); return; } g.push(x, y, q, ry); for (const [bx, by, bz] of n === 1 ? [[0, 0.22, -0.52], [0, 0.22, 0.52], [0, 0.65, 0]] : [[0, 0.22, 0]]) { g.box(0.46, 0.43, 0.98, bx, by, bz, w.map.winter ? 0xc9b98c : 0xcfae62); for (const e of [-0.24, 0.24]) g.box(0.475, 0.445, 0.025, bx, by, bz + e, 0x9a7c3c); } g.pop(); w.colliders.box(x, q, 0.3, n === 1 ? 1.0 : 0.5, ry, y, 0.9); });
      const m = new THREE.Mesh(g.build(), mat); m.castShadow = m.receiveShadow = true; m.geometry.computeBoundingSphere(); this.props.add(m);
    }
  }
  show(on) { this.on = on; for (const p of this.P) { p.S.rag = p.drop = p.pan = null; p.S.scare = 0; p.S.row = -1; } this.hush = 0; if (on) for (const q of this.tapes) q.reset(); this.props.visible = on; this.F.visible = false; for (const k in this.I) this.I[k].visible = false; this.F.draw(0, this.g0.cam); this.at = null; for (const s of this.fl) s.visible = false; this.noise = 0; }
  _seat(z, z2) { // hands the pool out: two thirds to the nearest stand when another one is close too
    const n = this.n, k = z2 ? Math.round(n * 0.62) : n; this.P.forEach((p, i) => { if (p.S.rag && Math.hypot(p.S.x - this.g0.cam.position.x, p.S.z - this.g0.cam.position.z) < 110 && this.at0) return; /* who lies in sight stays there */ p.S.rag = p.drop = p.pan = null; p.S.scare = 0; p.S.row = -1; const Z = i < k ? z : z2, q = i < k ? i : i - k, m = i < k ? k : n - k, row = q % 3, u = (q + 0.5) / m, S = Z.S, f = u * (S.length - 1), j = S[Math.round(f)]; p.z = Z; p.s = wrap(j * (this.w.track.length / this.w.track.n) + (((q * 29) % 17) / 17 - 0.5) * 1.6, this.w.track.length); p.base = p.lat = Z.side * (this.w.map.width / 2 + Z.back + row * 0.95 + ((q * 13) % 7) * 0.07); p.on = this.free(...this._xz(p.s, p.lat)); p.yaw = undefined; p.cheer = 0; });
  }
  _xz(s, lat) { const a = this.w.track.at(s); return [a.x + a.tz * lat, a.z - a.tx * lat]; }
  /** acts: [{P, me}] the cars worth watching */
  update(dt, me, acts, rain, night, movers = acts) {
    this.torn = 0; if (this.on) { const B = acts.map((a) => a.P); for (const q of this.tapes) this.torn = Math.max(this.torn, q.update(dt, B, this.g0.cam)); }
    if (!this.on || !this.w.events.zones.length || !this.n) return; const { w, I, F } = this, t = w.track, L = t.length, Z = w.events.zones.map((z) => [Math.abs(loop(z.s - me.s, L)), z]).sort((a, q) => a[0] - q[0]), vis = Z[0][0] < 260; this.noise = 0; F.visible = vis; for (const k in I) I[k].visible = vis; if (!vis) { for (const s of this.fl) s.visible = false; if (this.at) F.draw(0, this.g0.cam); this.at = null; return; }
    const near2 = Z[1] && Z[1][0] < 240 ? Z[1][1] : null; if (this.at !== Z[0][1] || (near2 && this.at2 !== near2 && Z[0][0] > 60)) { this.at0 = this.at; if (this.at2 !== Z[0][1] || Z[0][0] < 30 || !this.at) { this.at = Z[0][1]; this.at2 = near2; this._seat(this.at, near2); } }
    let loud = 0; for (const p of this.P) {
      let [x, z] = this._xz(p.s, p.lat), best = 1e9, A = acts[0].P; for (const { P } of acts) { const dx = x - P.p.x, dz = z - P.p.z, d = Math.hypot(dx, dz); if (d < best) { best = d; A = P; } }
      if (p.S.rag) { this._loose(p, dt); continue; } if (this.hush > 0 && Math.hypot(x - this.hx, z - this.hz) < 16) p.cheer = 0;
      if (p.on && p.S.on && panic(p, this, w, movers, dt, [x, z])) { p.cheer = 0; p.up = Math.max(0, p.up - dt * 5); loud = Math.max(loud, clamp(1 - best / 48, 0, 1)); continue; }
      const S = p.S, fan = clamp(1 - best / 48, 0, 1) * (this.hush > 0 ? 0.3 : 1), cx = A.p.x + A.v.x * 0.25 - x, cz = A.p.z + A.v.z * 0.25 - z, tc = t.at(p.s); loud = Math.max(loud, fan); S.x = x; S.z = z; S.y = w.terrain.groundAt(x, z); S.on = p.on; this.turn(p, best < 130 ? Math.atan2(cx, cz) : Math.atan2(-tc.tz * p.z.side, tc.tx * p.z.side) + Math.sin(p.i * 2.3) * 0.5, false, dt);
      const wild = !(this.hush > 0) && best < 36 + (p.i % 5) * 5; p.cheer = wild ? 1.6 + (p.i % 4) * 0.5 : p.cheer - dt; /* the joy lasts a moment longer than the car */ p.brolly = p.kind === 'brolly' || (rain && p.i % 3 === 0 && p.kind !== 'photo'); p.up += ((p.kind === 'photo' && best < 75 ? 1 : 0) - p.up) * Math.min(1, dt * 5);
      F.play(p.i, p.brolly ? 'brolly' : p.kind === 'photo' ? 'idle' : p.cheer > 0 ? p.joy : p.i % 3 ? 'idle' : 'look', 1); if (!p.on) for (const k in I) I[k].setMatrixAt(p.i, _none);
      if (p.up > 0.9 && p.on && best < 45 && (p.fl -= dt) < 0) { p.fl = 1.2 + Math.random() * 2.6; const s = this.fl.find((k) => !k.visible); if (s && p.lens) { s.position.copy(p.lens); s.visible = true; s.t = 0.07; } }
    }
    this.hush = (this.hush || 0) - dt; const down = topple(this, this.g0, dt, movers); if (down) { this.hush = 7; [this.hx, this.hz] = down[0]; } F.draw(dt, this.g0.cam, this.hands);
    for (const s of this.fl) if (s.visible && (s.t -= dt) < 0) s.visible = false; else s.scale.setScalar(0.42 + night * 0.5); this.noise = loud; for (const k in I) I[k].instanceMatrix.needsUpdate = true;
  }
  /** What somebody held when they fell: it drops beside them. */
  _loose(p, dt) {
    const k = p.kind === 'photo' ? 'camera' : p.brolly ? 'brolly' : null, o = this.I[k]; for (const q in this.I) if (q !== k) this.I[q].setMatrixAt(p.i, _none); if (!o) return; let d = p.drop; if (!d) { const m = new THREE.Matrix4(); o.getMatrixAt(p.i, m); d = p.drop = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), v: p.S.rag.vel(new THREE.Vector3()).multiplyScalar(0.6), w: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), m, k: k === 'brolly' ? 1 : 0 }; m.decompose(d.p, d.q, d.s); d.v.y += 1.5; d.ok = d.s.x > 0.01; } if (!d.ok || d.done) return;
    d.v.y -= (d.k ? 4 : 9.8) * dt; d.v.multiplyScalar(Math.exp(-dt * (d.k ? 1.2 : 0.1))); d.p.addScaledVector(d.v, dt); d.q.premultiply(_dq.setFromAxisAngle(d.w, dt * (d.k ? 2.5 : 7))); const g = this.w.terrain.groundAt(d.p.x, d.p.z, d.p.y + 0.5) + (d.k ? 0.5 : 0.05); if (d.p.y < g) { d.p.y = g; d.done = true; } o.setMatrixAt(p.i, d.m.compose(d.p, d.q, d.s));
  }
  /** Cameras at the eye, umbrellas in the right hand. */
  _hold(p, i, pose, s, M) {
    if (s.rag) return; /* _loose has it */ const { I } = this, h = this.H || (this.H = { v: new THREE.Vector3(), w: new THREE.Vector3(), q: new THREE.Quaternion(), m: new THREE.Matrix4(), e: new THREE.Euler(), one: new THREE.Vector3(1, 1, 1) }); if (!pose) { I.camera.setMatrixAt(i, _none); I.brolly.setMatrixAt(i, _none); return; }
    if (p.kind === 'photo') { const k = p.up * p.up * (3 - 2 * p.up), X = pose.X[BONE.head], a = s.look; h.q.setFromEuler(h.e.set(0, a, 0)); h.v.set(0, 0.085 - 0.42 * (1 - k), 0.17 + 0.03 * (1 - k)).applyQuaternion(h.q).add(X); for (const q of [0, 1]) { const n = q ? -1 : 1; h.w.set(n * 0.1, -0.06, -0.02).applyQuaternion(h.q).add(h.v); pose.reach(s.a, 0, q, h.w, ELBOW[q]); } h.m.compose(h.v, h.q, h.one).premultiply(M); I.camera.setMatrixAt(i, h.m); p.lens = (p.lens || new THREE.Vector3()).set(0, 0.1, 0.08).applyMatrix4(h.m); } else I.camera.setMatrixAt(i, _none);
    if (p.brolly && (s.now === 'brolly' || p.pan)) { const g = pose.X[BONE.grip[1]], X = pose.X[BONE.hand[1]]; h.v.lerpVectors(X, g, 0.9); h.q.setFromEuler(h.e.set(0.1, 0, 0.08)); h.m.compose(h.v, h.q, h.one).premultiply(M); I.brolly.setMatrixAt(i, h.m); } else I.brolly.setMatrixAt(i, _none);
  }
}
const _dq = new THREE.Quaternion(), _none = new THREE.Matrix4().makeScale(0, 0, 0), ELBOW = [new THREE.Vector3(0.7, -1, -0.1), new THREE.Vector3(-0.7, -1, -0.1)];
