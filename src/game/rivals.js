import * as THREE from 'three';
import { Car } from '../vehicles/car.js';
import { addLod } from '../vehicles/lod.js';
import { CARS, axles } from '../vehicles/specs.js';
import { CarPhysics, SURFACES } from '../vehicles/physics.js';
import { DS } from '../core/track.js';
import { clamp, wrap } from '../util/math.js';

const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** The line through the bends: the shortest smooth path that stays on the carriageway, and its curvature. Worked out once per route. */
export function racingLine(t, hw) {
  if (t.line) return t.line; const n = t.n, l = new Float64Array(n), m = Math.max(0.6, hw - 1.25);
  for (const k of [16, 8, 4, 2]) for (let pass = 0; pass < 60; pass++) for (let i = pass % 2; i < n; i += 2) { const a = wrap(i - k, n), b = (i + k) % n, X = (t.x[a] + t.tz[a] * l[a] + t.x[b] + t.tz[b] * l[b]) / 2, Z = (t.z[a] - t.tx[a] * l[a] + t.z[b] - t.tx[b] * l[b]) / 2, want = (X - t.x[i]) * t.tz[i] - (Z - t.z[i]) * t.tx[i]; l[i] += (clamp(want, -m, m) - l[i]) * 0.6; }
  const s = new Float64Array(n); for (let i = 0; i < n; i++) { let v = 0; for (let k = -4; k <= 4; k++) v += l[wrap(i + k, n)]; s[i] = v / 9; }
  const c = new Float64Array(n), P = (i) => [t.x[i] + t.tz[i] * s[i], t.z[i] - t.tx[i] * s[i]], q = 5; for (let i = 0; i < n; i++) { const a = P(wrap(i - q, n)), b = P(i), d = P((i + q) % n), h = angle(Math.atan2(d[0] - b[0], d[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1])); c[i] = Math.abs(h) / ((Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(d[0] - b[0], d[1] - b[1])) / 2); }
  return (t.line = { lat: s, curv: c });
}
/** Speed for every sample of the line: what the tyres hold in the bend, and early enough braking before it. */
export function speedPlan(t, line, mu, vmax, skill = 1) {
  const n = t.n, v = new Float64Array(n), g = 9.81; for (let i = 0; i < n; i++) v[i] = Math.min(vmax, Math.sqrt((mu * g * 0.8 * skill) / Math.max(line.curv[i], 1e-4)));
  for (let k = 2 * n - 1; k >= 0; k--) { const i = k % n, j = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * mu * g * 0.62 * skill * DS)); } return v;
}
export function gripOf(world, spec, wet) { const a = world.track.at(20), s = world.terrain.surfaceAt(a.x, a.z), S = SURFACES[s], t = spec.phys, k = s === 'bruk2' || s === 'brukMokry' ? 'bruk' : s === 'piasek' ? 'asphalt' : s; return S.mu * t.mu * (t.surf[k] || 1) * (wet && S.fx !== 'snow' && s !== 'brukMokry' ? 0.8 : 1); }

/** Cars with close enough numbers, so that a Maluch does not have to chase a Polonez. */
export function pickRivals(spec, n) { const f = (s) => s.phys.P / s.phys.mass * 1000 + s.phys.vmax * 0.35; const me = f(spec); return CARS.filter((c) => c.id !== spec.id).sort((a, b) => Math.abs(f(a) - me) - Math.abs(f(b) - me)).slice(0, n); }

const NAMES = ['Wilk', 'Baran', 'Halicka', 'Wrona', 'Mazurek', 'Sikora', 'Lis', 'Kania'];
/** A car driven by the game: the same physics as the player's, at half the step rate. */
export class Rival {
  constructor(world, spec, i, me, skill, season, wet) {
    this.world = world; this.spec = spec; this.name = NAMES[i % NAMES.length]; this.i = i; this.car = new Car(spec, (i + 1) % spec.colors.length, season); this.car.lodded = false; this.car.ready.then(() => { addLod(this.car); this.ok = true; });
    const p = me.phys, q = spec.phys, mix = (a, b) => a + (b - a) * 0.8; // the rally office balances the entry: most of the way to the player's own figures
    this.phys = new CarPhysics(spec, axles(spec), world); this.phys.h = 1 / 120; this.phys.T = { ...q, P: q.mass * mix(q.P / q.mass, p.P / p.mass) * 1.02, vmax: mix(q.vmax, p.vmax), mu: mix(q.mu, p.mu) }; this.phys.setup(); this.phys.aid = { grip: 1.04, slide: 1, yaw: 1.15, tc: true }; this.phys.analog = true; this.phys.wet = wet;
    this.skill = skill * (1 - i * 0.013); const sp = { ...spec, phys: this.phys.T }; this.line = racingLine(world.track, world.map.width / 2); this.plan = speedPlan(world.track, this.line, gripOf(world, sp, wet), this.phys.T.vmax / 3.6, this.skill); this.off = 0; this.hint = -1; this.stuck = 0; this.pace = 1; world.scene.add(this.car.group);
  }
  place(s, lat) { const a = this.world.track.at(s); this.phys.place(a.x + a.tz * lat, a.z - a.tx * lat, a.yaw); this.phys.apply(this.car); this.hint = -1; this.off = lat - this.line.lat[a.i]; }
  /** others: [{s, lat, v}] of every other car on the road, metres along the loop */
  drive(dt, others, go) {
    const p = this.phys, t = this.world.track, I = p.in, v = Math.max(p.speed, 0), pr = t.project(p.p.x, p.p.z, this.hint, 8), hw = this.world.map.width / 2; if (this.hint >= 0 && pr.d > 25) this.hint = -1; else this.hint = pr.i; this.s = pr.s; this.lat = pr.lat;
    if (!go) { I.throttle = 0; I.brake = 0; I.hand = 1; I.steer = 0; return; }
    let cap = 1e9, want = 0, near = 1e9; for (const o of others) { let d = o.s - pr.s; if (d < -t.length / 2) d += t.length; else if (d > t.length / 2) d -= t.length; const dl = o.lat - pr.lat, reach = 9 + v * 0.9, cl = v - o.v; if (d > 0.5 && d < reach && d < near && Math.abs(dl) < 2.3 && cl > -1.5) { near = d; const L = this.line.lat[(pr.i + 6) % t.n], left = hw - 0.9 - o.lat, right = hw - 0.9 + o.lat, side = Math.abs(left - right) < 0.8 ? (dl > 0 ? -1 : 1) : left > right ? 1 : -1; want = o.lat + side * 2.35 - L; if (d < 5.5 + Math.max(cl, 0) * 0.45 && Math.abs(dl) < 1.75) cap = Math.max(2, o.v - 0.6); } else if (Math.abs(d) < 4.6 && Math.abs(dl) < 2.5) want = this.off - Math.sign(dl) * 0.5; }
    this.off += clamp(want - this.off, -2.6 * dt, 2.6 * dt); const la = 5.5 + v * 0.42, a = t.at(pr.s + la), lat = clamp(this.line.lat[a.i] + this.off, 1.05 - hw, hw - 1.05), tx = a.x + a.tz * lat, tz = a.z - a.tx * lat, e = angle(Math.atan2(tx - p.p.x, tz - p.p.z) - Math.atan2(p.fw.x, p.fw.z));
    const vt = Math.min(this.plan[(pr.i + Math.round((2 + v * 0.12) / DS)) % t.n] * this.pace, cap, Math.abs(pr.lat) > hw + 0.6 ? 14 : 1e9); I.steer = clamp(e * 3, -1, 1); I.throttle = v < vt ? clamp((vt - v) * 0.7 + 0.12, 0, 1) : 0; I.brake = v > vt + 0.4 ? clamp((v - vt) * 0.32, 0, 1) : 0; I.hand = 0;
    // stuck against something: back out first, then the marshals help
    if (v < 1 && !(near < 7)) this.stuck += dt; else if (v > 3) this.stuck = 0; if (this.stuck > 1.6 && this.stuck < 3.2) { I.throttle = 0; I.brake = 1; I.steer = -I.steer; } if (this.stuck > 5 || p.flip > 1.2 || pr.d > 22) { this.stuck = 0; this.place(pr.s + 2, clamp(this.line.lat[pr.i], -1.5, 1.5)); this.resets = (this.resets || 0) + 1; }
  }
  step(dt) { this.phys.step(dt); if (!Number.isFinite(this.phys.p.x + this.phys.q.w)) this.place(this.s || 0, 0); }
  show(cam, night, lights) { const p = this.phys, d = cam.position.distanceTo(this.car.group.position); p.apply(this.car); if (!this.ok) return d; this.car.lod(d * cam.fov / 50); this.car.driver && (this.car.driver.steer.rotation.z = -p.steer * 3.2); const f = this._v || (this._v = new THREE.Vector3()); f.subVectors(cam.position, this.car.group.position).normalize(); this.car.setLamps({ lights, brake: p.brk > 0.05, reverse: p.gear < 0, night, facing: f.dot(p.fw) }); return d; }
  dispose() { this.car.ready.then(() => this.car.dispose(), () => {}); }
}

/** Two cars touching: three circles along each body, one push shared by both. Returns the closing speed. */
export function bump(A, B) {
  if (Math.abs(A.p.y - B.p.y) > 1.8 || Math.hypot(A.p.x - B.p.x, A.p.z - B.p.z) > 5.6) return 0; const C = (P) => { const s = P.spec, r = s.W / 2, e = s.L / 2 - r; return [e, 0, -e].map((z) => ({ x: P.p.x + P.fw.x * (z - P.cgz), z: P.p.z + P.fw.z * (z - P.cgz), r })); }; let best = null;
  for (const a of C(A)) for (const b of C(B)) { const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz) || 1e-3, pen = a.r + b.r - d; if (pen > 0 && (!best || pen > best.pen)) best = { pen, nx: dx / d, nz: dz / d, x: b.x + (dx / d) * b.r, z: b.z + (dz / d) * b.r }; } if (!best) return 0;
  const { nx, nz, pen, x, z } = best, k = B.m / (A.m + B.m), q = Math.min(pen, 0.3); A.p.x += nx * q * k; A.p.z += nz * q * k; B.p.x -= nx * q * (1 - k); B.p.z -= nz * q * (1 - k);
  const ra = [x - A.p.x, z - A.p.z], rb = [x - B.p.x, z - B.p.z], vx = A.v.x + A.w.y * ra[1] - B.v.x - B.w.y * rb[1], vz = A.v.z - A.w.y * ra[0] - B.v.z + B.w.y * rb[0], vn = vx * nx + vz * nz; if (vn >= 0) return 0;
  const na = ra[1] * nx - ra[0] * nz, nb = rb[1] * nx - rb[0] * nz, im = 1 / (1 / A.m + 1 / B.m + (na * na) / (A.I.y * 2.5) + (nb * nb) / (B.I.y * 2.5)), j = -vn * 1.15 * im, tx = -nz, tz = nx, jt = clamp(-(vx * tx + vz * tz) * im * 0.4, -j * 0.15, j * 0.15), ix = nx * j + tx * jt, iz = nz * j + tz * jt;
  A.v.x += ix / A.m; A.v.z += iz / A.m; A.w.y += (ra[1] * ix - ra[0] * iz) / (A.I.y * 2.5); B.v.x -= ix / B.m; B.v.z -= iz / B.m; B.w.y -= (rb[1] * ix - rb[0] * iz) / (B.I.y * 2.5); return -vn;
}
