import { Crossing } from './crossing.js';
import { Animals } from './animals.js';
import { Crowd } from './crowd.js';
import { Ursus, URSUS } from './tractor.js';
import { Local } from './free.js';
import { racingLine, speedPlan } from './rivals.js';
import { bump } from '../vehicles/contact.js';
import { shared } from '../core/materials.js';
import { clamp } from '../util/math.js';

const loop = (d, L) => (d > L / 2 ? d - L : d < -L / 2 ? d + L : d);

/** Everything that happens along a route by itself: the level crossing, animals, a slow tractor, spectators, puddles and wipers. */
export class Live {
  constructor(g, world) {
    this.g = g; this.w = world; const t = world.track, E = world.events; this.x = E.crossing ? new Crossing(world) : null; this.a = new Animals(world, g.particles); this.c = new Crowd(g, world, g.touch.on ? 14 : 30); this.plan = speedPlan(t, { curv: racingLine(t, world.map.width / 2).curv }, 0.45, 25);
    if (!world.map.city) { const hw = world.map.width / 2; this.tr = new Local(this, 0, 1, { spec: URSUS, car: new Ursus(world.map.winter), cruise: 4.3, side: Math.max(hw * 0.47, hw - 0.75) }); } this.me = { s: 0, lat: 0, v: 0, dir: 1 }; this.reset(null);
  }
  reset(mode) {
    const id = (this.id = mode?.id); this.x?.reset(); this.a.reset(); this.g.car?.livery?.wash(); this.c.show(id !== 'deliver'); this.wipe = false; this.wetw = new WeakMap(); const t = this.w.track; if (this.tr) { this.tr.on = !!id && id !== 'trial'; this.tr.s = (this.w.events.crossing ? this.w.events.crossing.s + t.length * 0.32 : t.length * 0.45) % t.length; this.tr.v = this.tr.cruise; Object.assign(this.tr, { free: 0, turn: 0, push: 0, ease: 0, stop: 0, lat: -this.tr.side }); if (!this.tr.on) this.tr.car.group.visible = false; }
  }
  /** What the other drivers have to mind, besides cars. dir: their direction along the loop */
  obst(dir = 1, tractor = true) { const o = []; const w = this.x?.obstacle(dir); if (w) o.push(w); this.a.kind && this.a.obstacles(o); if (tractor && this.tr?.on) o.push(this.tr); return o; }
  /** Everything on wheels that can run into people: the player, the rivals, everyday traffic and the tractor. */
  movers() { const { g, tr } = this, M = g.mode, o = [{ P: g.phys, me: 1 }]; if (M?.rivals) for (const r of M.rivals) o.push({ P: r.phys }); for (const c of [...(M?.cars || []), ...(tr?.on ? [tr] : [])]) if (c.ok) o.push({ P: c.body, q: c.car.group.quaternion, local: c }); return o; }
  update(dt) {
    const { g, w, tr } = this, p = g.phys, t = w.track, L = t.length, M = g.mode, q = t.project(p.p.x, p.p.z, p.hintT ?? -1, 10), a = t.at(q.s), al = p.fw.x * a.tx + p.fw.z * a.tz, me = this.me; me.s = q.s; me.lat = q.lat; me.v = Math.abs(p.speed); me.dir = al * (p.speed < -1 ? -1 : 1) >= 0 ? 1 : -1; const night = shared.uNight.value, rain = w.sky.weather === 'opad' ? (w.map.winter ? 0.3 : 0.6) : 0;
    const acts = [{ P: p, me: 1, car: g.car }]; if (M?.rivals) for (const r of M.rivals) acts.push({ P: r.phys, r, car: r.car });
    if (this.x) { const X = this.x, dc = Math.hypot(g.cam.position.x - X.c.x, g.cam.position.z - X.c.z);
      if (this.id === 'race' && M.state === 'run') { const lead = M.runners.reduce((m, r) => (!r.finish && (!m || r.dist > m.dist) ? r : m), null); if (lead) { const d = loop(X.c.s - lead.s, L), lap = Math.floor(Math.max(lead.gate, 0) / M.n); if (d > 70 && d < 140 && lap % 2 === 0 && !X.laps.has(lap) && X.trigger()) X.laps.add(lap); } } else if (this.id === 'free' || this.id === 'deliver') { const d = loop(X.c.s - q.s, L) * me.dir; if (d > 60 && d < 100 + me.v * 2.6 && me.v > 4) { if (X.cool <= 0 && !X.skip) { if (Math.random() < 0.7) X.trigger(); X.skip = 1; } } else if (Math.abs(d) > 260) X.skip = 0; }
      X.update(dt, acts, g.audio, dc); if (X.crash) { g.crash(X.crash); X.crash = 0; } if (X.snapped) { X.snapped = 0; g.audio.thud(0.5); } }
    this.a.cam = g.cam.position; this.a.update(dt, me, this.id === 'trial' ? [] : acts, g.audio, this.id === 'race' ? 24 : 32); if (this.a.bumped) { this.a.bumped = 0; g.audio.thud(0.4); } if (this.id === 'trial') this.a.wait = 9;
    if (tr?.on) { if (this.id !== 'race') { const d = loop(tr.s - q.s, L) * me.dir; if (d < -200 || d > 700) { tr.s = (q.s + me.dir * (380 + Math.random() * 200) + L * 2) % L; tr.free = tr.turn = tr.push = tr.ease = 0; } } const o = [me, ...this.obst(tr.dir, false)]; if (M?.rivals) for (const r of M.runners) if (!r.me) o.push({ s: r.s, lat: r.lat, v: r.phys.speed }); if (M?.cars) o.push(...M.cars); tr.update(dt, o, g.cam, night, g.lightsOn); for (const { P, me: mine } of acts) { const v = bump(P, tr.body); if (v > 0.3) tr.knock(v); if (mine && v > 0.6) g.crash(v); } if (M?.cars) for (const c of M.cars) if (c.ok && (c.free > 0 || tr.free > 0)) { const v = bump(c.body, tr.body); if (v > 0.3) { c.knock(v); tr.knock(v); } } }
    this.c.update(dt, me, acts, rain > 0 && !w.map.winter, night, this.movers()); g.audio.crowd?.(this.c.noise, dt); if (this.c.torn) g.audio.snap?.(this.c.torn);
    // water: every car throws it up; whoever is close behind gets it on the glass
    const cab = g.rig.name === 'cabin', cp = g.cam.position; for (const A of acts) {
      const P = A.P, v = Math.hypot(P.v.x, P.v.z), far = Math.hypot(P.p.x - cp.x, P.p.z - cp.z); if (far < 90 && v > 1.5) P.wheels.forEach((W, i) => { let k = this.wetw.get(W) || 0; const on = W.ground && W.surf === 'kaluza'; if (on) { const f = clamp(v / 22, 0.1, 1); if (k <= 0) { this._sheet(P, W, i, f, v); if (A.me) { if (i < 2) A.car.screen?.splash(0.18 + f * 0.5, 0.62); g.audio.splash?.(f, cab); } else { if (far < 40) g.audio.splash?.(f * 0.5 * (1 - far / 40), cab); const dx = P.p.x - p.p.x, dz = P.p.z - p.p.z, d = Math.hypot(dx, dz); if (d < 15 && dx * p.fw.x + dz * p.fw.z > d * 0.6) g.car.screen?.splash((0.5 * f * (15 - d)) / 12, 0.6); } } k = 0.12; W.sp = (W.sp || 0) + dt * (40 + v * 6); while (W.sp > 1) { W.sp--; this._drop(P, W, i, f, v); } } else k -= dt; this.wetw.set(W, k); });
      const s = A.car.screen; if (s) { const near = far < 26; if (!A.me) for (const h of s.arms || []) h.h.visible = far < 45; s.update(dt, rain, v, A.me ? true : near, w.scene, night, A.me && this.wipe); if (A.me && s.beat) g.audio.wiper?.(cab); }
    }
    if (M?.cars) for (const c of M.cars) { const s = c.car.screen; if (!s || !c.ok) continue; const d = c.car.group.position.distanceTo(cp); for (const h of s.arms || []) h.h.visible = d < 45; if (d < 60) s.update(dt, rain, c.v, d < 20, w.scene, night, false); }
  }
  _sheet(P, W, i, f, v) { const n = Math.round(10 + 42 * f); for (let k = 0; k < n; k++) this._drop(P, W, i, f * 1.15, v); }
  _drop(P, W, i, f, v) { const out = i % 2 ? -1 : 1, R = Math.random, rx = P.fw.z, rz = -P.fw.x, a = R(), sd = (R() < 0.8 ? out : -out) * (0.8 + a * 6.5 * f), up = (0.7 + (1 - a * 0.6) * R() * 4.4 * f), k = 0.55 + R() * 0.42; this.g.particles.emit('splash', W.gx + rx * out * 0.12, W.gy + 0.04, W.gz + rz * out * 0.12, P.v.x * k + rx * sd, up, P.v.z * k + rz * sd, 0.7 + f * 0.8); if (R() < 0.16) this.g.particles.emit('mist', W.gx, W.gy + 0.15, W.gz, P.v.x * k + rx * sd * 0.6, 0.6 + f, P.v.z * k + rz * sd * 0.6, 0.7 + f); }
}
