import * as THREE from 'three';
import { Car } from '../vehicles/car.js';
import { addLod } from '../vehicles/lod.js';
import { CARS, axles } from '../vehicles/specs.js';
import { CarPhysics, SURFACES } from '../vehicles/physics.js';
import { settle } from '../vehicles/contact.js';
import { DS } from '../core/track.js';
import { PALETTE } from '../vehicles/livery.js';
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

/** One-make series: the player's own model for everyone, each in a colour and on plates of its own. */
export function sameRivals(spec, n, mine) {
  const rgb = (c) => [c >> 16, (c >> 8) & 255, c & 255], gap = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i])), used = [mine], out = [], pool = [...spec.colors, ...PALETTE.map((c) => parseInt(c.slice(1), 16))];
  for (const c of pool) if (out.length < n && used.every((u) => gap(u, c) > 62)) { used.push(c); out.push(c); }
  return out.map((c, i) => ({ ...spec, colors: [c], plate: `NP ${2014 + i * 1137}`, same: true }));
}

const NAMES = ['Wilk', 'Baran', 'Halicka', 'Wrona', 'Mazurek', 'Sikora', 'Lis', 'Kania'];
/** A car driven by the game: the same physics as the player's, at half the step rate. */
export class Rival {
  constructor(world, spec, i, me, skill, season, wet) {
    this.world = world; this.spec = spec; this.name = NAMES[i % NAMES.length]; this.i = i; this.car = new Car(spec, (i + 1) % spec.colors.length, season, i + 1); this.car.lodded = false; this.car.ready.then(() => { addLod(this.car); this.ok = true; });
    const p = me.phys, q = spec.phys, mix = (a, b) => a + (b - a) * 0.8; // the rally office balances the entry: most of the way to the player's own figures
    this.phys = new CarPhysics(spec, axles(spec), world); this.phys.h = 1 / 120; this.phys.T = { ...q, P: q.mass * mix(q.P / q.mass, p.P / p.mass) * (spec.same ? 1 : 1.02), vmax: mix(q.vmax, p.vmax), mu: mix(q.mu, p.mu) }; this.phys.setup(); this.phys.aid = { grip: spec.same ? 1 : 1.04, slide: 1, yaw: 1.15, tc: true }; this.phys.analog = true; this.phys.wet = wet;
    this.skill = skill * (1 - i * 0.013); const sp = { ...spec, phys: this.phys.T }; this.line = racingLine(world.track, world.map.width / 2); this.plan = speedPlan(world.track, this.line, gripOf(world, sp, wet), this.phys.T.vmax / 3.6, this.skill); this.off = 0; this.hint = -1; this.stuck = 0; this.pace = 1; world.scene.add(this.car.group);
  }
  place(s, lat) { const a = this.world.track.at(s); this.phys.place(a.x + a.tz * lat, a.z - a.tx * lat, a.yaw); this.phys.apply(this.car); this.hint = -1; this.off = lat - this.line.lat[a.i]; }
  /** others: [{s, lat, v}] of every other car on the road, metres along the loop */
  drive(dt, others, go) {
    const p = this.phys, t = this.world.track, I = p.in, v = Math.max(p.speed, 0), pr = t.project(p.p.x, p.p.z, this.hint, 8), hw = this.world.map.width / 2; if (this.hint >= 0 && pr.d > 25) this.hint = -1; else this.hint = pr.i; this.s = pr.s; this.lat = pr.lat;
    p.clutch = !go; if (!go) { this.blip = (this.blip || this.i) + dt; I.throttle = Math.sin(this.blip * (1.9 + this.i * 0.23)) > 0.2 ? 0.75 : 0; I.brake = 0; I.hand = 1; I.steer = 0; return; }
    if (p.upset > 0) { I.throttle = 0; I.hand = 0; I.brake = Math.abs(p.slipA) > 0.6 ? 0.7 : 0.15; I.steer = clamp(p.slipA * 1.6, -1, 1); this.off = clamp(pr.lat - this.line.lat[pr.i], -3, 3); return; } // knocked sideways: catch it, brake, then carry on
    let cap = this.max ?? 1e9, want = this.edge0 === undefined ? 0 : this.edge0 - this.line.lat[(pr.i + 6) % t.n], near = 1e9, hold = false; for (const o of others) { let d = o.s - pr.s; if (d < -t.length / 2) d += t.length; else if (d > t.length / 2) d -= t.length; if (o.wall) { if (d > -1 && d < 130 && v * v < 15 * Math.max(d - 2, 0) + 3) { cap = Math.min(cap, d < 4.4 ? 0 : Math.sqrt(8.5 * (d - 4.2))); if (d < 16) hold = true; } continue; } if (o.beast === 1 && d > 0 && d < 45 && Math.abs(o.lat - pr.lat) < 3.4) cap = Math.min(cap, Math.max(8, Math.sqrt(64 + 14 * Math.max(d - 6, 0)))); /* deer: off the throttle and ready to swerve */ if (o.beast === 2 && d > 0 && d < 60 && Math.abs(o.lat - pr.lat) < 3.2) { cap = Math.min(cap, Math.max(1.2, Math.sqrt(9 * Math.max(d - 4, 0)))); if (d < 12) hold = true; } const dl = o.lat - pr.lat, reach = 9 + v * 0.9, cl = v - o.v; if (d > 0.5 && d < reach && d < near && Math.abs(dl) < 2.3 && cl > -1.5) { near = d; const L = this.line.lat[(pr.i + 6) % t.n], left = hw - 0.9 - o.lat, right = hw - 0.9 + o.lat, side = Math.abs(left - right) < 0.8 ? (dl > 0 ? -1 : 1) : left > right ? 1 : -1; want = o.lat + side * 2.35 - L; if (d < 5.5 + Math.max(cl, 0) * 0.45 && Math.abs(dl) < 1.75) cap = Math.max(2, o.v - 0.6); } else if (Math.abs(d) < 4.6 && Math.abs(dl) < 2.5) want = this.off - Math.sign(dl) * 0.5; }
    this.off += clamp(want - this.off, -2.6 * dt, 2.6 * dt); const la = 5.5 + v * 0.42, a = t.at(pr.s + la), lat = clamp(this.line.lat[a.i] + this.off, 1.05 - hw, hw - 1.05), tx = a.x + a.tz * lat, tz = a.z - a.tx * lat, e = angle(Math.atan2(tx - p.p.x, tz - p.p.z) - Math.atan2(p.fw.x, p.fw.z));
    const vt = Math.min(this.plan[(pr.i + Math.round((2 + v * 0.12) / DS)) % t.n] * this.pace, cap, Math.abs(pr.lat) > hw + 0.6 ? 14 : 1e9); I.steer = clamp(e * 3, -1, 1); I.throttle = v < vt ? clamp((vt - v) * 0.7 + 0.12, 0, 1) : 0; I.brake = v > vt + 0.4 ? clamp((v - vt) * 0.32, 0, 1) : 0; I.hand = 0;
    // stuck against something: back out first, then the marshals help
    if (hold && v < 1) this.stuck = 0; if (v < 1 && !hold && !(near < 7)) this.stuck += dt; else if (v > 3) this.stuck = 0; if (this.stuck > 1.6 && this.stuck < 3.2) { I.throttle = 0; I.brake = 0.5; I.steer = -I.steer; } if (this.stuck > 5 || p.flip > 1.2 || pr.d > 22) { this.stuck = 0; this.place(pr.s + 2, clamp(this.line.lat[pr.i], -1.5, 1.5)); this.resets = (this.resets || 0) + 1; }
  }
  step(dt) { settle(this.phys, dt); this.phys.step(dt); if (!Number.isFinite(this.phys.p.x + this.phys.q.w)) this.place(this.s || 0, 0); }
  show(cam, night, lights) { const p = this.phys, d = cam.position.distanceTo(this.car.group.position); p.apply(this.car); if (!this.ok) return d; this.car.lod(d * cam.fov / 50); if (this.car.driver) { const q = this.car.driver; q.steer.rotation.z = -p.steer * 3.2; if (d < 30) { q.head.rotation.y = p.steer * 0.5; q.move(); } } const f = this._v || (this._v = new THREE.Vector3()); f.subVectors(cam.position, this.car.group.position).normalize(); this.car.setLamps({ lights, brake: p.brk > 0.05, reverse: p.gear < 0, night, facing: f.dot(p.fw) }); return d; }
  dispose() { this.car.ready.then(() => this.car.dispose(), () => {}); }
}
