// After the line: the game takes the wheel, rolls the car to the side of the road and films it from outside while the results come up.
import * as THREE from 'three';
import { Rival, gripOf, racingLine, speedPlan } from './rivals.js';
import { shared } from '../core/materials.js';
import { clamp, damp, lerp } from '../util/math.js';

const ease = (x) => { const q = clamp(x, 0, 1); return q * q * (3 - 2 * q); }, _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion();
export const PANEL = 1.7; // seconds from the line to the results

/** The rivals' way of driving, in the player's car. */
class Pilot {
  constructor(g) { const w = g.world, hw = g.map.width / 2; this.world = w; this.phys = g.phys; this.i = 0; this.hint = -1; this.stuck = 0; this.pace = 1; this.mu = gripOf(w, g.spec, shared.uWet.value > 0.6); this.line = racingLine(w.track, hw); this.plan = speedPlan(w.track, this.line, this.mu, 60, 0.75); const p = g.phys.p, q = w.track.project(p.x, p.z); this.off = clamp(q.lat, -hw, hw) - this.line.lat[q.i]; this.edge = -(hw - 1.6); }
  place() { this.stuck = 0; }
}
Pilot.prototype.drive = Rival.prototype.drive;

export class Finish {
  constructor(g) {
    this.g = g; this.t = 0; this.run = 0; this.pilot = new Pilot(g); const v = Math.max(g.phys.speed, 0); this.v0 = v; this.dec = Math.min(4.5, this.pilot.mu * 9.81 * 0.45); this.S = Math.max(55, (v * v) / (2 * this.dec) + 12); this.sh = 0; this.k = 1;
    const c = g.cam, far = g.rig.name === 'chase' || g.rig.name === 'high', f = g.phys.fw; this.yaw = Math.atan2(f.x, f.z); this.from = far ? { p: c.position.clone().sub(g.car.group.position), q: c.quaternion.clone() } : null; this.fov = far ? c.fov : 44; g.rig.cine = (dt) => this.film(dt); g.rig.bk = 0; this.steady = g.phys.steady; g.phys.steady = 0.2; /* a nudge from behind must not spoil the picture */
  }
  drive(dt) {
    const { g, pilot: P } = this, p = g.phys, I = p.in, v = Math.max(p.speed, 0); this.t += dt; this.run += v * dt; p.analog = true; p.aid.steer = 1;
    const left = this.S - this.run, top = left > 0 ? Math.min(Math.max(this.v0, 11), Math.sqrt(2 * this.dec * left)) : 0; P.max = top; P.edge0 = this.run > 12 ? P.edge : undefined; const others = (g.mode?.runners || []).filter((r) => !r.me).map((r) => ({ s: r.s, lat: r.lat, v: r.phys.speed }));
    P.drive(dt, [...others, ...g.live.obst(1)], true); P.stuck = 0; if (top < 2.5 || this.still) { I.throttle = 0; I.brake = 0.45; if (v < 1.3) this.still = true; } if (this.still || (v < 1.3 && I.brake > 0)) { I.throttle = I.brake = 0; I.hand = 1; } /* the brake pedal of a standing car would be reverse */ if (this.still) I.steer = 0;
  }
  /** Round the car from behind to the front corner, over the road, then slowly on. Once the results are up, the car stands beside them. */
  film(dt) {
    const { g } = this, c = g.cam, T = g.world.terrain, pos = g.car.group.position, s = g.spec, f = g.phys.fw, want = Math.atan2(f.x, f.z), d = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)); this.yaw += d * (1 - Math.exp(-dt * 2.2)); this.sh = damp(this.sh, this.t > PANEL - 0.5 ? 1 : 0, 1.7, dt);
    const wide = innerWidth > innerHeight * 1.15, yw = this.yaw - (0.35 * !this.from + 2.35 * ease(this.t / 6.5) + Math.max(0, this.t - 5) * 0.035), D = (5.6 + s.L * 0.55 + this.sh * (wide ? 3.6 : 3.4)), H = lerp(2.5, 1.55, ease(this.t / 5)) + s.H * 0.15;
    let k = 1; for (let q = 0.4; q <= 1.05; q += 0.1) { const x = pos.x - Math.sin(yw) * D * q, z = pos.z - Math.cos(yw) * D * q; if (g.world.colliders.near(x, z).some((o) => o.h > 1.6 && (o.t === 0 ? Math.hypot(x - o.x, z - o.z) < o.r + 0.5 : Math.abs((x - o.x) * o.c - (z - o.z) * o.s) < o.hw + 0.5 && Math.abs((x - o.x) * o.s + (z - o.z) * o.c) < o.hd + 0.5))) { k = Math.max(0.45, q - 0.12); break; } } this.k = damp(this.k, k, k < this.k ? 9 : 1.5, dt);
    const R = D * this.k; _a.set(pos.x - Math.sin(yw) * R, 0, pos.z - Math.cos(yw) * R); { const t = g.world.track, q = t.project(_a.x, _a.z, t.project(pos.x, pos.z, g.phys.hintT ?? -1, 8).i, 9), w = g.map.width / 2 + 0.6; if (q.d < 20 && Math.abs(q.lat) > w) { const l = Math.sign(q.lat) * w - q.lat; _a.x += t.tz[q.i] * l; _a.z -= t.tx[q.i] * l; } } /* stays over the road: nothing but cars can get in front of the lens there */ { let up = 0; for (const o of [...(g.mode?.rivals || []).map((r) => r.phys.p), ...(g.live.tr?.on ? [g.live.tr.body.p] : [])]) up = Math.max(up, clamp((11 - Math.hypot(o.x - _a.x, o.z - _a.z)) / 5, 0, 1)); this.up = damp(this.up || 0, up, up > (this.up || 0) ? 7 : 1.2, dt); } /* rivals still pass on the road: the camera rises over them */ const gy = T.inside(_a.x, _a.z, 2) ? T.groundAt(_a.x, _a.z) : pos.y; _a.y = Math.max(pos.y + lerp(H, Math.max(H, 3.3), this.up), gy + 0.7); _b.set(pos.x, pos.y + s.H * 0.45, pos.z);
    const e = this.from ? ease(this.t / 1.5) : 1; if (e < 1) _a.lerp(_q0.copy(pos).add(this.from.p), 1 - e); c.position.copy(_a); c.up.set(0, 1, 0); c.lookAt(_b); this.fov = damp(this.fov, clamp((wide ? 40 : 52) * (D / Math.max(Math.hypot(_a.x - pos.x, _a.z - pos.z), 3)) ** 0.75, 40, 60), 3, dt); const half = Math.tan((this.fov * Math.PI) / 360); if (wide) c.rotateY(-Math.atan(0.68 * half * c.aspect) * this.sh); else c.rotateX(-Math.atan(0.68 * half) * this.sh); if (e < 1) { _q.copy(c.quaternion); c.quaternion.copy(this.from.q).slerp(_q, e); }
    if (Math.abs(c.fov - this.fov) > 0.01 || c.near !== 0.3) { c.fov = this.fov; c.near = 0.3; c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  dispose() { this.g.phys.steady = this.steady; const r = this.g.rig; if (r) { r.cine = null; r.near = -1; r.snap = true; } }
}
const _q0 = new THREE.Vector3();
