import * as THREE from 'three';
import { GB, rng } from '../props/builder.js';

const G = 9.81;
/** Parcels on the rack or in the bed: they slide on their straps, shift for good and finally fall off. */
export class Cargo {
  constructor(scene, car, count, terrain) {
    this.car = car; this.T = terrain; this.scene = scene; this.items = []; this.group = new THREE.Group(); car.body.add(this.group); this.cover = car.spec.cover || 0; const s = car.spec, bed = car.info?.bed, box = s.box, r = rng(5);
    let area; if (bed) area = { y: bed.y, z0: bed.z0 - 0.1, z1: bed.z1 + 0.1, w: s.W * 0.36 }; else if (box) { const f = car.info; area = { y: 0.62, z0: f.zT + 1.55, z1: f.zT + 0.15, w: s.W * 0.34, hide: 1 }; } else area = { y: car.rack.y + 0.015, z0: car.rack.z0, z1: car.rack.z1, w: car.rack.w };
    const rows = Math.ceil(count / 2), len = Math.abs(area.z0 - area.z1), cell = Math.min(0.62, len / rows), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.35 }), C = [0xb98a55, 0xc79a63, 0xa67a48, 0xd4b48a], R = [0xb3261e, 0x2f5fa0, 0x2f7a4a, 0xd9a52a];
    for (let i = 0; i < count; i++) { const row = Math.floor(i / 2), side = i % 2 ? -1 : 1, w = Math.min(area.w * 0.9, 0.34 + r() * 0.14), d = cell * (0.72 + r() * 0.18), h = 0.2 + r() * 0.2, g = new GB(), c = C[i % 4], b = R[(i * 3 + 1) % 4]; g.box(w, h, d, 0, h / 2, 0, c).box(w + 0.008, h + 0.006, 0.035, 0, h / 2, 0, b).box(0.035, h + 0.006, d + 0.008, 0, h / 2, 0, b).box(0.12, 0.004, 0.08, w * 0.25, h + 0.002, d * 0.25, 0xf2efe6).box(0.08, 0.05, 0.05, 0.03, h + 0.02, 0, b, { rz: 0.5 }).box(0.08, 0.05, 0.05, -0.03, h + 0.02, 0, b, { rz: -0.5 }); const m = new THREE.Mesh(g.build(), mat); m.castShadow = true; const base = new THREE.Vector3(side * area.w * 0.48, area.y, area.z0 - Math.sign(area.z0 - area.z1) * (row + 0.5) * (len / rows)); m.position.copy(base); m.rotation.y = (r() - 0.5) * 0.12; this.group.add(m); this.items.push({ i, m, base, ry: m.rotation.y, h, ox: 0, oz: 0, vx: 0, vz: 0, care: 1, state: 'on' }); }
    if (car.spec.glb) { const g = new GB(); g.box(1.02, 0.012, 1.35, 0, car.rack.y - 0.004, (area.z0 + area.z1) / 2, 0x5a3a34); for (const z of [area.z0 - 0.12, (area.z0 + area.z1) / 2, area.z1 + 0.12]) g.box(1.08, 0.014, 0.05, 0, car.rack.y + 0.001, z, 0x2c4a78); this.group.add(new THREE.Mesh(g.build(), mat)); } this.shift = 0; this.lost = [];
  }
  get onboard() { return this.items.filter((p) => p.state === 'on').length; }
  get care() { const a = this.items.filter((p) => p.state === 'on'); return a.length ? a.reduce((s, p) => s + p.care, 0) / a.length : 1; }
  take() { const p = [...this.items].reverse().find((q) => q.state === 'on'); if (!p) return null; p.state = 'done'; p.m.visible = false; return p; }
  /** returns 'lost' | 'shift' | null */
  update(dt, ph, on = true) {
    let ev = null; const k = 1 - this.cover, gl = -ph.g.x * k, gf = -ph.g.z * k, hit = ph.impact * k, gv = Math.max(0, Math.abs(ph.g.y) - 0.7) * k;
    for (const p of this.items) {
      if (p.state === 'on') {
        const a = Math.hypot(gl, gf), top = 1 + p.h * 0.6, mu = 0.6; let ax = gl * G, az = gf * G; const slide = a * top > mu; if (slide || Math.hypot(p.vx, p.vz) > 0.02) { p.vx += (ax * (slide ? 1 - mu / (a * top || 1) : 0) - p.ox * 26 - p.vx * 5) * dt; p.vz += (az * (slide ? 1 - mu / (a * top || 1) : 0) - p.oz * 26 - p.vz * 5) * dt; p.ox += p.vx * dt; p.oz += p.vz * dt; } else { p.vx = p.vz = 0; }
        if (hit > 1.5) { p.vx += (Math.random() - 0.5) * hit * 0.5; p.vz += (Math.random() - 0.5) * hit * 0.5; } const o = Math.hypot(p.ox, p.oz); const before = p.care; p.care = Math.max(0, p.care - (Math.max(0, a - 0.62) * 0.22 + gv * 0.35) * dt - (hit > 1.5 ? hit * 0.03 : 0)); if (before > 0.6 && p.care <= 0.6) ev = ev || 'shift';
        p.m.position.set(p.base.x + p.ox, p.base.y + Math.abs(p.oz + p.ox) * 0.05 + (p.hop = Math.max(0, (p.hop || 0) + 0)) , p.base.z + p.oz); p.m.rotation.set(p.vz * 0.05 + p.oz * 0.25, p.ry + (p.ox - p.oz) * 0.6, -p.vx * 0.05 - p.ox * 0.25);
        if (on && (o > 0.2 || (hit > 6.5 && this.cover < 0.5 && p.i % 3 === 0) || ph.flip > 0.3)) { ev = 'lost'; this._drop(p, ph); }
      } else if (p.state === 'fall') { p.v.y -= G * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.w.x * dt; p.m.rotation.z += p.w.z * dt; const y = this.T.groundAt(p.m.position.x, p.m.position.z); if (p.m.position.y < y) { p.m.position.y = y; if (p.v.y < -1.2) { p.v.y *= -0.32; p.v.x *= 0.7; p.v.z *= 0.7; p.w.multiplyScalar(0.6); } else { p.state = 'ground'; p.m.rotation.x = Math.round(p.m.rotation.x / 1.5708) * 1.5708; p.m.rotation.z = 0; p.m.position.y = y + 0.02; } } }
    }
    return ev;
  }
  _drop(p, ph) { const w = new THREE.Vector3(); p.m.getWorldPosition(w); const q = new THREE.Quaternion(); p.m.getWorldQuaternion(q); this.scene.add(p.m); p.m.position.copy(w); p.m.quaternion.copy(q); p.v = ph.v.clone().multiplyScalar(0.85).add(new THREE.Vector3((Math.random() - 0.5) * 1.5 + ph.lf.x * p.ox * 6, 1.6, (Math.random() - 0.5) * 1.5 + ph.lf.z * p.ox * 6)); p.w = new THREE.Vector3(Math.random() * 6 - 3, 0, Math.random() * 6 - 3); p.state = 'fall'; }
  /** drive next to a lost parcel to pick it up again */
  pickup(pos, speed) { for (const p of this.items) if (p.state === 'ground' && Math.abs(speed) < 6 && Math.hypot(p.m.position.x - pos.x, p.m.position.z - pos.z) < 4) { p.state = 'on'; p.care = Math.min(p.care, 0.3); p.ox = p.oz = p.vx = p.vz = 0; this.group.add(p.m); p.m.position.copy(p.base); p.m.rotation.set(0, p.ry, 0); return p; } return null; }
  dispose() { for (const p of this.items) { p.m.removeFromParent(); p.m.geometry.dispose(); } }
}
