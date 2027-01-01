import * as THREE from 'three';
import { buildGates, best } from './modes.js';
import { Rival, pickRivals, sameRivals } from './rivals.js';
import { bump, settle } from '../vehicles/contact.js';
import { shared } from '../core/materials.js';
import { clamp } from '../util/math.js';

export const LEVELS = [0.62, 0.76, 0.92];
const N = 6, GRID = 9, LINE = 62;

/** Six cars, a standing start, one to three laps. The player starts from the last place on the grid. */
export class RaceMode {
  constructor(g) {
    this.g = g; this.id = 'race'; const w = g.world, t = w.track; this.laps = g.sel.laps; this.n = N; this.cps = Array.from({ length: N }, (_, k) => t.at((LINE + ((k + 1) / N) * t.length) % t.length)); this.t = 0; this.state = 'count'; this.cd = 4.2; this.order = []; buildGates(this, g);
    this.best = best.get(`race:${g.map.id}:${this.laps}`, g.spec.id + g.rules); const wet = shared.uWet.value > 0.6;
    this.field = g.sel.field; const many = g.touch.on ? 3 : 5; this.rivals = (this.field === 'same' ? sameRivals(g.spec, many, g.car.livery?.u.uC1.value.getHex() ?? g.car.color) : pickRivals(g.spec, many)).map((s, i) => new Rival(w, s, i, g.spec, LEVELS[g.sel.level], g.car.season, wet)); this.runners = [...this.rivals.map((r) => ({ r, name: r.name, spec: r.spec, phys: r.phys })), (this.me = { me: true, name: g.lang === 'pl' ? 'Ty' : 'You', spec: g.spec, phys: g.phys })];
    const slot = (k) => [LINE - 7 - k * GRID / 1.4, k % 2 ? 1.75 : -1.75], last = this.rivals.length; this.rivals.forEach((r, i) => { r.place(...slot(i)); r.s0 = 0; }); { const [s, l] = slot(last), a = t.at(s); g.phys.place(a.x + a.tz * l, a.z - a.tx * l, a.yaw); g.phys.apply(g.car); g.car.fwd = g.phys.fw; g.rig.snap = true; }
    for (const r of this.runners) Object.assign(r, { gate: -1, done: 0, s: 0, lat: 0, hint: -1 }); this._where(true); this._mark(); this.pos = this.runners.length;
  }
  get i() { return ((this.me.gate % N) + N) % N; }
  get target() { return this.state === 'end' ? null : this.cps[this.me.gate < 0 ? N - 1 : this.i]; }
  get lap() { return clamp(Math.floor(this.me.gate / N) + 1, 1, this.laps); }
  _mark() { const k = this.me.gate < 0 ? N - 1 : this.i; this.gates.forEach((q, j) => { q.visible = j === k || j === (k + 1) % N || j === N - 1; q.getObjectByName('beam').visible = j === k; }); }
  /** Where everyone is: metres along the loop, and the gates passed in order. */
  _where(first) {
    const t = this.g.world.track, L = t.length; for (const r of this.runners) { if (r.finish) { if (!r.me) { const q = t.project(r.phys.p.x, r.phys.p.z, r.hint, 10); r.hint = q.i; r.s = q.s; r.lat = q.lat; } continue; } const p = r.phys.p; let q = t.project(p.x, p.z, r.hint, 10); if (q.d > 20) q = t.project(p.x, p.z); r.hint = q.i; r.s = q.s; r.lat = q.lat;
      const k = r.gate < 0 ? N - 1 : r.gate % N, c = this.cps[k], al = (p.x - c.x) * c.tx + (p.z - c.z) * c.tz, la = Math.abs((p.x - c.x) * c.tz - (p.z - c.z) * c.tx); if (!first && r.pa < 0 && al >= 0 && al < 8 && la < this.g.map.width / 2 + 9) { r.gate++; r.pa = undefined; this._gate(r); } else r.pa = al;
      const from = (LINE + (((r.gate % N) + N) % N / N) * L) % L; let d = q.s - from; d = ((d % L) + L) % L; if (r.gate < 0) r.dist = -((((LINE - q.s) % L) + L) % L); else r.dist = r.gate * L / N + (d > L * 0.6 ? 0 : Math.min(d, L / N)); }
  }
  _gate(r) {
    const g = this.g; if (r.gate >= this.laps * N) { r.finish = this.t; this.order.push(r); if (r.me) this._end(); return; } if (!r.me) return; this._mark(); if (r.gate === 0) return; g.audio.check(); const lead = this._rank()[0], lapped = r.gate % N === 0, a = lapped ? `${g.t.lapN} ${this.lap}/${this.laps}` : `${this.pos}. ${g.t.place}`; g.hud.toast(a, lead !== r && !lead.finish ? `−${Math.round(lead.dist - r.dist)} m` : ''); }
  _rank() { return [...this.runners].sort((a, b) => (a.finish ?? 1e9) - (b.finish ?? 1e9) || b.dist - a.dist); }
  update(dt) {
    const g = this.g; if (this.state === 'count') { const a = Math.ceil(this.cd); this.cd -= dt; const b = Math.ceil(this.cd); g.locked = true; if (b !== a && b >= 0 && b < 4) { g.hud.big(b > 0 ? b : g.t.go); g.audio.count(b === 0); } if (this.cd <= 0) { this.state = 'run'; g.locked = false; } }
    if (this.state === 'run') this.t += dt; this.sim(dt);
  }
  /** Everything that also goes on while the player looks at the results. */
  sim(dt) {
    const g = this.g, go = this.state !== 'count', all = this.runners.map((r) => ({ r, s: r.s, lat: r.lat, v: r.phys.speed })), ob = g.live.obst(1); this._where();
    for (const r of this.runners) { if (r.me) continue; const R = r.r; if (this.state === 'run' && !this.me.finish) { const d = r.dist - this.me.dist; R.pace = clamp(1 - (d > 0 ? Math.max(0, d - 60) / 1400 : Math.max(-0.1, (d + 60) / 1100) * (d < -60 ? 1 : 0)), 0.86, 1.08); } R.drive(dt, [...all.filter((o) => o.r !== r), ...ob], go); if (r.finish) R.phys.in.throttle *= 0.4; R.step(dt); }
    settle(g.phys, dt); const P = this.runners; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const v = g.loose?.active ? g.loose.met(P[i].phys, P[j].phys) : bump(P[i].phys, P[j].phys); if (v > 0.8 && (P[i].me || P[j].me)) { g.crash(v); } else if (v > 2.5) g.sparks(P[i].phys, v); }
    this.pos = this._rank().indexOf(this.me) + 1; const n = shared.uNight.value, lon = g.lightsOn; for (const R of this.rivals) { const d = R.show(g.cam, n, lon); if (R.phys.wheels.some((w) => w.slip > 0.25) && d < 60) g.particles.wheels(R.phys, dt, R.phys.wet); } g.audio.others(this.rivals.map(({ i, spec, phys: p }) => ({ key: `r${i}`, spec, pos: p.p, vel: p.v, fw: p.fw, rpm: p.rpm, thr: p.shift > 0 ? 0 : p.thr || 0, speed: p.speed, gear: p.gear, wheels: p.wheels, wet: p.wet })), g.cam, g.phys.v, g.rig.name === 'cabin');
  }
  results() { const rank = this._rank(), lead = rank[0].finish, L = this.laps * this.g.world.track.length, v = L / Math.max(lead || this.t, 1); return rank.map((r, i) => ({ pos: i + 1, name: r.name, car: r.spec.name, me: !!r.me, time: r.finish ?? this.t + Math.max(0.4, (L - r.dist) / Math.min(v, 28)) })); }
  _end() { const g = this.g; this.state = 'end'; this.pos = this._rank().indexOf(this.me) + 1; this.gates.forEach((c, j) => { c.visible = j === this.n - 1; c.getObjectByName('beam').visible = false; }); /* the finish stays for the film */ const rec = !this.best || this.t < this.best.t; if (rec) try { localStorage.setItem(best.key(`race:${g.map.id}:${this.laps}`, g.spec.id + g.rules), JSON.stringify({ t: this.t })); } catch { /* storage full */ } g.audio.win(); g.finish({ race: this.results(), pos: this.pos, time: this.t, record: rec, prev: this.best?.t }); }
  cargo() {}
  dispose() { this.g.audio.others(null); this.group.removeFromParent(); this.group.traverse((o) => o.geometry?.dispose()); for (const r of this.rivals) r.dispose(); this.dead = true; }
}
