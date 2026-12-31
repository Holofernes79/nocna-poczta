import * as THREE from 'three';
import { GB, rng } from '../props/builder.js';

const G = 9.81;
let _mg, _mm; const markGeo = () => (_mg ||= new THREE.CylinderGeometry(0.42, 0.62, 5.5, 14, 1, true).translate(0, 2.75, 0)), markMat = () => (_mm ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying float v; void main(){ v = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor = vec4(vec3(1., .5, .22) * pow(max(1. - v, 0.), 1.6) * .75, 1.); }' }));
/** Parcels on the rack or in the bed: they slide on their straps, shift for good and finally fall off. */
export class Cargo {
  constructor(scene, car, count, terrain, colliders = null) {
    this.col = colliders; this.track = terrain.track;
    this.car = car; this.T = terrain; this.scene = scene; this.items = []; this.group = new THREE.Group(); car.body.add(this.group); this.cover = car.spec.cover || 0; if (car.rackMesh) car.rackMesh.visible = true; const s = car.spec, bed = car.info?.bed, box = s.box, r = rng(5);
    let area; if (bed) area = { y: bed.y, z0: bed.z0 - 0.1, z1: bed.z1 + 0.1, w: s.W * 0.36 }; else if (box) { const f = car.info; area = { y: 0.62, z0: f.zT + 1.55, z1: f.zT + 0.15, w: s.W * 0.34, hide: 1 }; } else area = { y: car.rack.y + 0.015, z0: car.rack.z0, z1: car.rack.z1, w: car.rack.w };
    const rows = Math.ceil(count / 2), len = Math.abs(area.z0 - area.z1), cell = Math.min(0.62, len / rows), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.35 }), C = [0xb98a55, 0xc79a63, 0xa67a48, 0xd4b48a];
    for (let i = 0; i < count; i++) { const row = Math.floor(i / 2), side = i % 2 ? -1 : 1, w = Math.min(area.w * 0.9, 0.34 + r() * 0.14), d = cell * (0.72 + r() * 0.18), h = 0.2 + r() * 0.2, g = new GB(), c = C[i % 4], K = 0x6d6962, t = 0.013, X = w * 0.06, Z = -d * 0.05; // brown paper tied with grey twine
      g.box(w, h, d, 0, h / 2, 0, c).box(w + t, h + t, t, 0, h / 2, Z, K).box(t, h + t, d + t, X, h / 2, 0, K).box(w * 0.34, 0.004, d * 0.26, w * 0.26, h + 0.002, d * 0.28, 0xece6d6).box(0.034, 0.022, 0.034, X, h + 0.012, Z, K, { ry: 0.6 });
      for (const [a, l] of [[0.5, 0.075], [2.3, 0.06], [3.6, 0.085], [5.2, 0.055]]) g.box(l, 0.009, 0.009, X + Math.cos(a) * l * 0.5, h + 0.012, Z - Math.sin(a) * l * 0.5, K, { ry: a, rz: -0.12 }); const m = new THREE.Mesh(g.build(), mat); m.castShadow = true; const base = new THREE.Vector3(side * area.w * 0.48, area.y, area.z0 - Math.sign(area.z0 - area.z1) * (row + 0.5) * (len / rows)); m.position.copy(base); m.rotation.y = (r() - 0.5) * 0.12; this.group.add(m); this.items.push({ i, m, base, ry: m.rotation.y, h, ox: 0, oz: 0, vx: 0, vz: 0, care: 1, state: 'on' }); }
    if (car.drape) { const cm = new THREE.Mesh(car.drape, mat); cm.castShadow = false; this.group.add(cm); } this.shift = 0; this.lost = [];
  }
  get onboard() { return this.items.filter((p) => p.state === 'on').length; }
  get care() { const a = this.items.filter((p) => p.state === 'on'); return a.length ? a.reduce((s, p) => s + p.care, 0) / a.length : 1; }
  take() { const p = [...this.items].reverse().find((q) => q.state === 'on'); if (!p) return null; p.state = 'done'; p.m.visible = false; return p; }
  /** returns 'lost' | 'shift' | null */
  update(dt, ph, on = true) {
    this.wait = Math.max(0, (this.wait || 0) - dt); let ev = null; const k = 1 - this.cover, gl = -ph.g.x * k * 0.72, gf = -ph.g.z * k * 0.55, /* the straps take the rest: the tyres now brake at over 1 g */ hit = ph.impact * k, gv = Math.max(0, Math.abs(ph.g.y) - 0.7) * k;
    for (const p of this.items) {
      if (p.state === 'on') {
        const a = Math.hypot(gl, gf), top = 1 + p.h * 0.6, mu = 0.6; let ax = gl * G, az = gf * G; const slide = a * top > mu; if (slide || Math.hypot(p.vx, p.vz) > 0.02) { p.vx += (ax * (slide ? 1 - mu / (a * top || 1) : 0) - p.ox * 26 - p.vx * 5) * dt; p.vz += (az * (slide ? 1 - mu / (a * top || 1) : 0) - p.oz * 26 - p.vz * 5) * dt; p.ox += p.vx * dt; p.oz += p.vz * dt; } else { p.vx = p.vz = 0; }
        if (hit > 1.5) { p.vx += (Math.random() - 0.5) * hit * 0.5; p.vz += (Math.random() - 0.5) * hit * 0.5; } const o = Math.hypot(p.ox, p.oz); const before = p.care; p.care = Math.max(0, p.care - (Math.max(0, a - 0.62) * 0.22 + gv * 0.35) * dt - (hit > 1.5 ? hit * 0.03 : 0)); if (before > 0.6 && p.care <= 0.6) ev = ev || 'shift';
        p.m.position.set(p.base.x + p.ox, p.base.y + Math.abs(p.oz + p.ox) * 0.05 + (p.hop = Math.max(0, (p.hop || 0) + 0)) , p.base.z + p.oz); p.m.rotation.set(p.vz * 0.05 + p.oz * 0.25, p.ry + (p.ox - p.oz) * 0.6, -p.vx * 0.05 - p.ox * 0.25);
        if (on && !(this.wait > 0) && (o > 0.2 || (hit > 6.5 && this.cover < 0.5 && p.i % 3 === 0) || ph.flip > 0.3)) { ev = 'lost'; this.wait = 0.45; this._drop(p, ph); }
      } else if (p.state === 'fall') { p.ft = (p.ft || 0) + dt; p.v.y -= G * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.w.x * dt; p.m.rotation.z += p.w.z * dt; const y = this.T.groundAt(p.m.position.x, p.m.position.z); if (p.m.position.y < y) { p.m.position.y = y; if (p.v.y < -1.2) { p.v.y *= -0.32; p.v.x *= 0.7; p.v.z *= 0.7; p.w.multiplyScalar(0.6); } else { p.state = 'ground'; p.m.rotation.x = Math.round(p.m.rotation.x / 1.5708) * 1.5708; p.m.rotation.z = 0; p.m.position.y = y + 0.02; } }
        // landed (or still flying) where no car can get to: behind a barrier, under a bridge, in the water
        if (p.state === 'ground' ? !this.reachable(p.m.position) : p.ft > 3.5 || !this.over(p.m.position)) this._return(p); }
      else if (p.state === 'back') { p.bt = Math.min(1, p.bt + dt / 0.9); const k = p.bt * p.bt * (3 - 2 * p.bt); p.m.position.lerpVectors(p.from, p.to, k); p.m.position.y += Math.sin(p.bt * Math.PI) * (1.6 + Math.max(0, p.to.y - p.from.y) * 0.2); p.m.rotation.set(0, p.ry + p.bt * 6.28, 0); if (p.bt >= 1) { p.state = 'ground'; p.m.position.copy(p.to); } }
      if (p.state !== 'on' && p.state !== 'done') this._mark(p, dt); else if (p.mark) p.mark.visible = false;
    }
    return ev;
  }
  /** Is the parcel still above ground a car could stand on? Bridges end at the railing. */
  over(q) { const T = this.T, t = this.track.project(q.x, q.z); return !(this.track.bridge[t.i] && Math.abs(t.lat) > T.hw - 0.3 && t.d < 40) && !(T.hasWater && T.terrainAt(q.x, q.z) < 0 && q.y < 0.2 && Math.abs(t.lat) > T.hw); }
  reachable(q) {
    const T = this.T, t = this.track.project(q.x, q.z), lat = Math.abs(t.lat); if (lat < T.hw + 0.2 && !this.track.bridge[t.i]) return true; if (lat < T.hw - 0.3) return true; if (!this.over(q) || lat > T.hw + 5 || Math.abs(q.y - this.track.h[t.i]) > 1.6) return false;
    for (let l = T.hw - 1; l < lat + 0.4; l += 0.5) { const s = Math.sign(t.lat), x = q.x + this.track.tz[t.i] * (l - lat) * s, z = q.z - this.track.tx[t.i] * (l - lat) * s; for (const o of this.col?.near(x, z) || []) { const dx = x - o.x, dz = z - o.z; if (o.t === 0 ? Math.hypot(dx, dz) < o.r + 0.7 : Math.abs(dx * o.c - dz * o.s) < o.hw + 0.7 && Math.abs(dx * o.s + dz * o.c) < o.hd + 0.7) return false; } }
    return true;
  }
  /** Hop back to the edge of the carriageway next to where it fell. */
  _return(p) { const t = this.track, q = t.project(p.m.position.x, p.m.position.z), a = t.at(q.s + (p.i % 3 - 1) * 1.1), l = (Math.sign(q.lat) || 1) * (this.T.hw - 1.3); p.from = p.m.position.clone(); if (p.from.y < a.y - 4) p.from.y = a.y - 4; p.to = new THREE.Vector3(a.x + a.tz * l, 0, a.z - a.tx * l); p.to.y = this.T.groundAt(p.to.x, p.to.z) + 0.02; p.bt = 0; p.state = 'back'; }
  /** Soft column of light over a lost parcel, so it can be found from a distance. */
  _mark(p, dt) {
    if (!p.mark) { p.mark = new THREE.Mesh(markGeo(), markMat()); p.mark.renderOrder = 5; this.scene.add(p.mark); } p.mark.visible = p.state !== 'fall'; p.mt = (p.mt || 0) + dt; p.mark.position.copy(p.m.position); p.mark.rotation.y = p.mt; p.mark.scale.set(0.5, 1 + Math.sin(p.mt * 3) * 0.06, 0.5);
  }
  _drop(p, ph) { const w = new THREE.Vector3(); p.m.getWorldPosition(w); const q = new THREE.Quaternion(); p.m.getWorldQuaternion(q); this.scene.add(p.m); p.m.position.copy(w); p.m.quaternion.copy(q); p.v = ph.v.clone().multiplyScalar(0.85).add(new THREE.Vector3((Math.random() - 0.5) * 1.5 + ph.lf.x * p.ox * 6, 1.6, (Math.random() - 0.5) * 1.5 + ph.lf.z * p.ox * 6)); p.w = new THREE.Vector3(Math.random() * 6 - 3, 0, Math.random() * 6 - 3); p.ft = 0; p.state = 'fall'; }
  /** drive next to a lost parcel to pick it up again */
  pickup(pos, speed) { const R = 2.9 + this.car.spec.L / 2; for (const p of this.items) if (p.state === 'ground' && Math.abs(speed) < 9 && Math.hypot(p.m.position.x - pos.x, p.m.position.z - pos.z) < R) { p.state = 'on'; p.care = Math.min(p.care, 0.3); p.ox = p.oz = p.vx = p.vz = 0; this.group.add(p.m); p.m.position.copy(p.base); p.m.rotation.set(0, p.ry, 0); return p; } return null; }
  dispose() { if (this.car.rackMesh) this.car.rackMesh.visible = false; this.group.removeFromParent(); this.group.traverse((o) => o.geometry?.dispose()); for (const p of this.items) { p.mark?.removeFromParent(); p.m.removeFromParent(); p.m.geometry.dispose(); } }
}
