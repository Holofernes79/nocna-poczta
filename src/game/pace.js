// Pace notes: the bends of a route, read once from its middle line, and the board at the top of the screen that counts down to the next one.
import { DS } from '../core/track.js';
import { clamp, wrap } from '../util/math.js';

const $ = (s) => document.querySelector(s), SVG = 'http://www.w3.org/2000/svg';
/** Largest radius in metres of each grade: 1 is the tightest, 6 is nearly flat out. */
const GRADES = [27, 42, 65, 100, 150, 260], COL = ['#e23a2e', '#e23a2e', '#f0662b', '#f5972c', '#f0c93a', '#a9cf45', '#5cc46a'], BEND = [180, 128, 102, 78, 56, 38, 22];

/** Bends in the driving direction of the loop: from / to / apex in metres, dir 1 = right, grade 1 to 6, 0 = hairpin. */
export function corners(t) {
  if (t.corners) return t.corners; const n = t.n, c = new Float64Array(n), W = 3; for (let i = 0; i < n; i++) { let v = 0; for (let k = -W; k <= W; k++) v += t.curv[wrap(i + k, n)]; c[i] = v / (2 * W + 1); }
  const K = 1 / GRADES[5], side = (i) => { const v = c[wrap(i, n)]; return Math.abs(v) < K ? 0 : Math.sign(v); }; let i0 = 0; while (i0 < n && side(i0)) i0++; // start on a straight, so that no bend is cut in two
  const A = []; for (let i = i0; i < i0 + n; i++) { const s = side(i), l = A[A.length - 1]; if (!s) continue; if (l && l.dir === s && i - l.b <= 12 / DS) l.b = i; else A.push({ dir: s, a: i, b: i }); }
  const out = []; for (const q of A) {
    let turn = 0, peak = 0, m = q.a; const part = [0, 0], mid = (q.a + q.b) / 2; for (let i = q.a; i <= q.b; i++) { const v = Math.abs(c[wrap(i, n)]); turn += v * DS; if (v > peak) { peak = v; m = i; } const h = i < mid ? 0 : 1; part[h] = Math.max(part[h], v); }
    const deg = (turn * 180) / Math.PI, R = 1 / peak; if (deg < 13) continue; const lo = Math.max(K, peak * 0.4); while (Math.abs(c[wrap(q.a, n)]) < lo) q.a++; while (Math.abs(c[wrap(q.b, n)]) < lo) q.b--; /* the note counts down to where one has to turn in, not to the first hint of a curve */ const g = R < 36 && deg > 135 ? 0 : GRADES.findIndex((r) => R <= r) + 1, len = (q.b - q.a + 1) * DS;
    out.push({ dir: q.dir, grade: g, R, deg, len, long: len > 90, tight: part[1] / part[0], from: wrap(q.a * DS, t.length), to: wrap(q.b * DS, t.length), apex: wrap(m * DS, t.length) });
  }
  return (t.corners = out.sort((a, b) => a.from - b.from));
}

/** An arrow that bends as much as the road does. */
function arrow(g, dir) {
  const a = (BEND[g] * Math.PI) / 180, r = g === 0 ? 9 : 7 + g * 2.6, P = [[0, 0], [0, -(g === 0 ? 17 : 13)]], y0 = P[1][1]; for (let k = 1; k <= 14; k++) { const q = (a * k) / 14; P.push([r * (1 - Math.cos(q)), y0 - r * Math.sin(q)]); }
  const dx = Math.sin(a), dy = -Math.cos(a), [ex, ey] = P[P.length - 1], l = g === 0 ? 5 : 9; P.push([ex + dx * l, ey + dy * l]); const [x, y] = P[P.length - 1], h = 8.5, H = [[x + dx * h, y + dy * h], [x - dy * h * 0.86, y + dx * h * 0.86], [x + dy * h * 0.86, y - dx * h * 0.86]];
  const all = [...P, ...H], X = all.map((p) => p[0]), Y = all.map((p) => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y1 = Math.min(...Y), y2 = Math.max(...Y), s = 46 / Math.max(x1 - x0 + 7, y2 - y1 + 5), f = ([p, q]) => `${(((p - (x0 + x1) / 2) * s * dir) + 32).toFixed(1)} ${((q - (y1 + y2) / 2) * s + 32).toFixed(1)}`;
  return [`M${P.map(f).join('L')}`, `M${H.map(f).join('L')}Z`, (7 * s).toFixed(1)];
}
const draw = (svg, g, dir) => { const [a, b, w] = arrow(g, dir); svg.innerHTML = ''; for (const [d, st] of [[a, `fill:none;stroke:currentColor;stroke-width:${w};stroke-linecap:round;stroke-linejoin:round`], [b, 'fill:currentColor;stroke:currentColor;stroke-width:2;stroke-linejoin:round']]) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); p.setAttribute('style', st); svg.append(p); } };

export class Pace {
  constructor(g) { this.g = g; this.el = $('#pace'); this.key = ''; }
  setup(t) { this.t = t; this.list = corners(t); this.cur = null; }
  /** The bend one is in or comes to next, metres to it (0 inside), and the one after. way: 1 along the loop, -1 against it. */
  at(s, way = 1) {
    const L = this.t.length, A = this.list; if (!A.length) return null; let best = null, bd = 1e9; A.forEach((c, i) => { const a = way > 0 ? c.from : c.to, d = wrap((a - s) * way, L), left = wrap(((way > 0 ? c.to : c.from) - s) * way, L), in_ = left < d, k = in_ ? 0 : d; if (in_ ? bd > 0 : k < bd) { bd = k; best = { c, i, d: k, in: in_, left }; } });
    const n = A[(best.i + way + A.length) % A.length], e = way > 0 ? best.c.to : best.c.from; best.dir = best.c.dir * way; best.next = n; best.gap = wrap(((way > 0 ? n.from : n.to) - e) * way, L); return best;
  }
  update() {
    const g = this.g, m = g.mode, on = g.state === 'drive' && !!m && m.id !== 'deliver' && !!this.list?.length; this.el.classList.toggle('on', on); if (!on) return;
    const p = g.phys.p, t = this.t, q = t.project(p.x, p.z, g.phys.hintT ?? -1, 4), way = g.way < 0 ? -1 : 1, b = this.at(q.s, way), v = Math.abs(g.phys.speed), T = g.t.pace; this.now = b; if (!b) return;
    const { c } = b, near = b.in || b.d < clamp(v * 5, 75, 170) || (this.shown === c && b.d < 190); this.shown = near ? c : null; const sh = near && b.gap < 45 ? b.next : null, key = near ? `${b.i}:${way}:${b.in}:${g.lang}:${sh ? 1 : 0}` : `far:${g.lang}`;
    if (key !== this.key) {
      this.key = key; const e = this.el; e.classList.toggle('near', near); e.classList.toggle('in', b.in); if (near) { e.style.setProperty('--c', COL[c.grade]); draw($('#pcA'), c.grade, b.dir); $('#pcG').textContent = c.grade || ''; const tight = way > 0 ? c.tight : 1 / c.tight; $('#pcN').textContent = [c.grade ? (b.dir > 0 ? T.right : T.left) : b.dir > 0 ? T.hairR : T.hairL, tight > 1.45 ? T.tightens : c.long ? T.long : ''].filter(Boolean).join(', '); } else $('#pcN').textContent = T.next;
      const N = $('#pcX'); N.hidden = !sh; if (sh) { N.style.setProperty('--c', COL[sh.grade]); draw(N.querySelector('svg'), sh.grade, sh.dir * way); N.querySelector('b').textContent = sh.grade || ''; }
    }
    const d = b.in ? T.now : `${Math.round(b.d)} m`, D = $('#pcD'); if (D.textContent !== d) D.textContent = d; this.el.style.setProperty('--p', b.in ? 1 : clamp(1 - b.d / 170, 0, 1).toFixed(3));
  }
}
