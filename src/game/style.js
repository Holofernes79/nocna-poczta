// Points for style: close shaves and clean bends, and a series of them that multiplies until something is hit.
import { corners } from '../vehicles/contact.js';
import { shared } from '../core/materials.js';
import { gripOf } from './rivals.js';
import { clamp } from '../util/math.js';

const CAR = 0.95, WALL = 0.75, MAN = 1.1, HAIR = 0.3, WINDOW = 12, MAX = 5; // metres that still count as close, seconds a series waits for the next move
const $ = (s) => document.querySelector(s);

const toBox = (b, x, z) => { const dx = x - b.cx, dz = z - b.cz; return Math.hypot(Math.max(Math.abs(dx * b.fx + dz * b.fz) - b.hl, 0), Math.max(Math.abs(dx * b.fz - dz * b.fx) - b.hw, 0)); };
/** Free space between two boxes seen from above, in metres. */
export const boxGap = (a, b) => { let m = 1e9; for (const [x, z] of a.c) m = Math.min(m, toBox(b, x, z)); for (const [x, z] of b.c) m = Math.min(m, toBox(a, x, z)); return m; };
const solid = (o) => (o.box ||= { fx: o.s, fz: o.c, hw: o.hw, hl: o.hd, cx: o.x, cz: o.z, c: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [o.x + o.c * o.hw * a + o.s * o.hd * b, o.z - o.s * o.hw * a + o.c * o.hd * b]) });
/** Railings and fences run along the road for hundreds of metres: driving beside them is no feat. */
const fence = (o) => o.t === 1 && Math.min(o.hw, o.hd) < 0.4 && Math.max(o.hw, o.hd) > 0.9;

export class Style {
  constructor(g) { this.g = g; this.score = 0; this.near = 0; this.clean = 0; this.best = 1; this.chain = 0; this.mult = 1; this.left = 0; this.seen = new Map(); this.cool = 0; this.off = 0; this.bend = null; this.pop = 0; this.time = 0; this.mu = gripOf(g.world, g.spec, shared.uWet.value > 0.6); this.el = $('#style'); this.el.classList.remove('on', 'bad'); this._draw(); }

  award(name, pts) { this.chain++; this.mult = Math.min(MAX, this.chain); this.best = Math.max(this.best, this.mult); this.left = WINDOW; const n = Math.round(pts / 10) * 10 * this.mult; this.score += n; this._show(`+${n}`, name, this.mult > 1 ? `×${this.mult}` : ''); this.g.audio.style?.(this.mult); this._draw(); }
  /** A knock, the verge or a lift back to the road ends the series; points already won stay. */
  fail() { if (this.mult > 1) this._show('', this.g.t.style.broken, '', true); this.chain = 0; this.mult = 1; this.left = 0; if (this.bend) this.bend.bad = true; for (const e of this.seen.values()) e.touch = true; this._draw(); }

  update(dt) {
    const g = this.g, P = g.phys, v = Math.hypot(P.v.x, P.v.z); this.time += dt; this.cool -= dt; if (this.pop > 0 && (this.pop -= dt) <= 0) this.el.classList.remove('on');
    if (this.left > 0) { this.left -= dt; if (this.left <= 0) { this.chain = 0; this.mult = 1; this._draw(); } } $('#sty').style.setProperty('--p', this.mult > 1 ? clamp(this.left / WINDOW, 0, 1).toFixed(3) : 0);
    if (P.impact > 0.7 || P.struck) { P.struck = false; this.fail(); this.cool = 1.2; }
    const t = g.world.track, q = t.project(P.p.x, P.p.z, P.hintT ?? -1, 6), out = Math.abs(q.lat) - P.spec.W / 2 > g.map.width / 2; this.off = out ? this.off + dt : 0; if (this.off > 0.6) { if (this.bend) this.bend.bad = true; if (this.chain) this.fail(); }
    this._bend(v, dt); this._shaves(P, v);
  }
  _bend(v, dt) {
    const n = this.g.pace.now, B = this.bend; if (B && (!n?.in || n.c !== B.c)) { this.bend = null; if (!B.bad && B.t > 0.8 && !this.off && B.c.grade < 5 && (B.v * B.v) / B.c.R > 0.4 * 9.81 * this.mu) { this.clean++; this.award(this.g.t.style.clean, 40 + (4 - B.c.grade) * 10); } }
    if (!n?.in) return; if (!this.bend) { if (n.left > n.c.len * 0.6) this.bend = { c: n.c, v, t: 0, bad: this.off > 0 }; } else { this.bend.v = Math.min(this.bend.v, v); this.bend.t += dt; }
  }
  _shaves(P, v) {
    const g = this.g, M = g.mode, me = corners(P), X = P.p.x, Z = P.p.z, S = this.seen, now = this.time, look = (key, gap, x, z, vx, vz, car, half, lim = car ? CAR : WALL) => {
      let e = S.get(key); if (gap > 4) return; const al = (x - X) * me.fx + (z - Z) * me.fz; if (!e || now - e.last > 1) S.set(key, (e = { min: 9, front: al > 0, v: 0, touch: false, done: 0 })); e.last = now; if (e.done) { if (car && now - e.done > 4 && al > half) Object.assign(e, { min: 9, front: true, done: 0, touch: false }); return; } if (al > half) e.front = true;
      if (gap < 0.03) { e.touch = true; if (!car) this.cool = 1.2; } if (gap < e.min) { e.min = gap; e.v = Math.hypot(P.v.x - vx, P.v.z - vz); } if (al > -half) return; e.done = now; if (!e.front || e.touch || e.min > lim || v < 9 || e.v < (car ? 2 : 11)) return; if (!car) { if (this.cool > 0) return; this.cool = 1; }
      this.near++; const k = 1 - e.min / lim; this.award(e.min < HAIR ? g.t.style.hair : g.t.style.near, (60 + 120 * k) * clamp(v / 22, 0.7, 1.6));
    };
    const car = (B) => { if (Math.abs(B.p.x - X) > 14 || Math.abs(B.p.z - Z) > 14 || Math.abs(B.p.y - P.p.y) > 2.5) return; const b = corners(B); look(B, boxGap(me, b), b.cx, b.cz, B.v.x, B.v.z, true, 1.2); };
    if (M.rivals) for (const r of M.rivals) car(r.phys); if (M.cars) for (const c of M.cars) if (c.ok) car(c.body); const T = g.live.tr; if (T?.on) car(T.body);
    if (v < 9) return; const Y = P.p.y - P.cgy, C = g.world.colliders, got = new Set(); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of C.near(X + a * 8, Z + b * 8)) { if (got.has(o)) continue; got.add(o); if (fence(o) || Y > o.y + o.h || Y + P.spec.H < o.y) continue; look(o, o.t === 0 ? toBox(me, o.x, o.z) - o.r : boxGap(me, solid(o)), o.x, o.z, 0, 0, false, 1); }
    if (g.loose?.active) for (const o of g.loose.items) if (Math.abs(o.p1.x - X) < 6 && Math.abs(o.p1.z - Z) < 6) look(o, toBox(me, o.p1.x, o.p1.z) - 0.28, o.p1.x, o.p1.z, 0, 0, false, 1);
    for (const q of [g.live.c, M.people]) if (q && (q !== g.live.c || (q.on && q.F.visible))) for (const p of q.P) { const s = p.S; if (!s.on || s.rag || Math.abs(s.x - X) > 7 || Math.abs(s.z - Z) > 7 || Math.abs(s.y - Y) > 1.5) continue; look(s, toBox(me, s.x, s.z) - 0.22, s.x, s.z, 0, 0, false, 1, MAN); } // whoever walks or stands there, as long as they stay on their feet
    if (S.size > 160) for (const [k, e] of S) if (now - e.last > 2) S.delete(k);
  }

  _show(a, b, c, bad = false) { const e = this.el; $('#syP').textContent = a; $('#syL').textContent = b; $('#syM').textContent = c; e.classList.toggle('bad', bad); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); this.pop = 1.9; }
  _draw() { $('#stS').textContent = this.score; const m = $('#stM'); m.textContent = `×${this.mult}`; m.hidden = this.mult < 2; }
  dispose() { this.el.classList.remove('on'); }
}
