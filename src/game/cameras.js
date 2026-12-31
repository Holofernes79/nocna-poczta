import * as THREE from 'three';
import { clamp, damp, lerp } from '../util/math.js';

export const CAMS = ['chase', 'cabin', 'high', 'bonnet'];
const a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();

export class CameraRig {
  constructor(cam, world) { this.cam = cam; this.world = world; this.mode = 0; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3(); this.yaw = 0; this.snap = true; this.roll = 0; this.fov = 58; this.sh = 0; this.orbit = 0; this.free = { yaw: 0, pitch: 0, fov: 50, keys: {} }; }
  cycle() { this.mode = (this.mode + 1) % CAMS.length; this.snap = true; return CAMS[this.mode]; }
  get name() { return CAMS[this.mode]; }
  update(dt, ph, car, back) {
    const c = this.cam, s = ph.spec, v = ph.speed, av = Math.abs(v), pos = car.group.position, T = this.world.terrain; let fov = 58, yawC = Math.atan2(ph.fw.x, ph.fw.z);
    this.sh = damp(this.sh, clamp(av / 45, 0, 1) * 0.012 + Math.min(ph.impact * 0.05, 0.4), ph.impact > 0.5 ? 40 : 6, dt); const n = (k) => (Math.sin(ph.time * 31 * k) + Math.sin(ph.time * 47.3 * k + 1.7)) * 0.5 * this.sh, body = car.body;
    if (this.mode === 0 || this.mode === 2) {
      const velYaw = av > 3 ? Math.atan2(ph.v.x, ph.v.z) : yawC, dv = Math.atan2(Math.sin(velYaw - yawC), Math.cos(velYaw - yawC)), want = yawC + (v > 3 ? clamp(dv, -0.7, 0.7) * 0.55 : 0) + ph.steer * 0.12 + (back ? Math.PI : 0); let d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); if (this.snap) this.yaw = want; else this.yaw += d * (1 - Math.exp(-dt * (back ? 14 : 3.4 + av * 0.09)));
      const hi = this.mode === 2, D = hi ? 9 + s.L : 3.1 + s.L * 0.62 + clamp(av / 40, 0, 1) * 1.5, Hh = hi ? 11 : s.H * 0.72 + 1.02 + clamp(av / 60, 0, 1) * 0.25; fov = hi ? 52 : 56 + clamp(av / 42, 0, 1) * 15;
      a.set(pos.x - Math.sin(this.yaw) * D, 0, pos.z - Math.cos(this.yaw) * D); const gy = T.inside(a.x, a.z, 2) ? T.groundAt(a.x, a.z) : pos.y; a.y = Math.max(pos.y + Hh, gy + (hi ? 4 : 0.95)); // keep houses from hiding the car
      if (!hi) for (let k = 0.35; k < 1; k += 0.13) { const x = lerp(pos.x, a.x, k), z = lerp(pos.z, a.z, k); if (this.world.colliders.near(x, z).some((o) => o.t === 1 && o.h > 3 && o.hw > 0.5 && inBox(o, x, z, 0.4))) { a.x = lerp(pos.x, a.x, k - 0.12); a.z = lerp(pos.z, a.z, k - 0.12); a.y += 0.5; break; } }
      this.y = this.snap ? a.y : damp(this.y, a.y, 7, dt); this.pos.set(a.x, this.y, a.z); const la = hi ? 4 : 5.5 + av * 0.12; b.set(pos.x + Math.sin(this.yaw) * la, pos.y + (hi ? 0.4 : s.H * 0.62 + 0.15), pos.z + Math.cos(this.yaw) * la); if (this.snap) this.look.copy(b); else { this.look.x = b.x; this.look.z = b.z; this.look.y = damp(this.look.y, b.y, 8, dt); }
      c.position.copy(this.pos); c.up.set(0, 1, 0); c.lookAt(this.look); this.roll = damp(this.roll, clamp(-ph.g.x * 0.03, -0.045, 0.045), 4, dt); c.rotateZ(this.roll + n(0.7) * 0.25); c.position.y += n(1) * 0.4; c.near = 0.3;
    } else {
      const cab = this.mode === 1; if (cab) a.set(car.eye[0], car.eye[1], car.eye[2] + (back ? 0 : 0.06)); else a.set(0, (car.info ? car.info.dash[1] : 0.92) + 0.16, (car.info ? car.info.dash[0] : 0.75) + 0.3); a.x += clamp(-ph.g.x, -1, 1) * -0.03; a.z -= clamp(ph.g.z, -1, 1) * 0.04; a.y += n(1.3) * 0.5; body.localToWorld(a); c.position.copy(a); body.getWorldQuaternion(q); e.set(cab ? -0.045 : -0.06, Math.PI + (back ? Math.PI : ph.steer * 0.35), 0, 'YXZ'); c.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, e.y, 0))).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(e.x, 0, 0))); fov = (cab ? 66 : 62) + clamp(av / 42, 0, 1) * 8; c.near = 0.08;
    }
    this.fov = this.snap ? fov : damp(this.fov, fov, 4, dt); if (Math.abs(c.fov - this.fov) > 0.02 || this.near !== c.near) { c.fov = this.fov; this.near = c.near; c.updateProjectionMatrix(); } this.snap = false; c.updateMatrixWorld();
  }
  menu(dt, car, w) { this.orbit += dt * 0.14; const p = car.group.position, yaw = Math.atan2(car.fwd?.x || 0, car.fwd?.z || 1), an = yaw + 0.75 + Math.sin(this.orbit) * 0.5, D = 3.6 + car.spec.L * 0.75, T = this.world.terrain, c = this.cam; c.position.set(p.x + Math.sin(an) * D, 0, p.z + Math.cos(an) * D); c.position.y = Math.max(p.y + 1.55, T.groundAt(c.position.x, c.position.z) + 0.8); c.up.set(0, 1, 0); const sh = innerWidth > 900 ? 0.2 : 0; c.lookAt(p.x, p.y + car.spec.H * 0.45, p.z); c.rotateY(sh * 1.05); c.rotateX(innerWidth > 900 ? -0.03 : -0.17); if (c.fov !== 42 || c.near !== 0.3) { c.fov = 42; c.near = 0.3; c.updateProjectionMatrix(); } c.updateMatrixWorld(); this.snap = true; }
  photoStart() { e.setFromQuaternion(this.cam.quaternion, 'YXZ'); Object.assign(this.free, { yaw: e.y, pitch: e.x, fov: this.cam.fov, keys: {} }); }
  photo(dt, keys) { const f = this.free, c = this.cam, sp = (keys.ShiftLeft ? 18 : 5) * dt; c.quaternion.setFromEuler(e.set(f.pitch, f.yaw, 0, 'YXZ')); const k = (p, m) => (keys[p] ? 1 : 0) - (keys[m] ? 1 : 0); a.set(k('KeyD', 'KeyA') + k('ArrowRight', 'ArrowLeft'), 0, k('KeyS', 'KeyW') + k('ArrowDown', 'ArrowUp')).multiplyScalar(sp).applyQuaternion(c.quaternion); a.y += k('KeyE', 'KeyQ') * sp; c.position.add(a); const T = this.world.terrain; if (T.inside(c.position.x, c.position.z, 2)) c.position.y = Math.max(c.position.y, T.groundAt(c.position.x, c.position.z) + 0.25); if (c.fov !== f.fov) { c.fov = f.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld(); this.snap = true; }
}
function inBox(o, x, z, m) { const dx = x - o.x, dz = z - o.z; return Math.abs(dx * o.c - dz * o.s) < o.hw + m && Math.abs(dx * o.s + dz * o.c) < o.hd + m; }
