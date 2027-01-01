// Who knocks people over: every car, whatever a car has sent flying, and people who were knocked over themselves.
import * as THREE from 'three';
import { Doll, touches } from './doll.js';
import { knock } from './ragdoll.js';
import { clamp } from '../util/math.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), J = V(), UP = new THREE.Vector3(0, 1, 0);
/** Loose things as rods: [axis, half length, thickness] */
const ROD = { cone: ['y', 0.2, 0.14], crate: ['x', 0.12, 0.25], tyre: ['y', 0, 0.28], bale: ['x', 0.25, 0.25], can: ['y', 0.2, 0.17], rail: ['z', 0.9, 0.08], post: ['y', 0.5, 0.1], beam: ['z', 0.9, 0.13], pales: ['y', 0.45, 0.18], szewron: ['z', 0.9, 0.2], 'pachołek': ['y', 0.42, 0.07] }, R = 0.2, LEAST = 7;

/** P: people with S, their figure. movers: [{P, me, local, q}], see Live.movers(). Returns where somebody was knocked over in this frame. */
export function topple(people, g, dt, movers) {
  const w = g.world, T = w.terrain, F = people.F, L = g.loose?.active ? g.loose.act.filter((o) => o.b && ROD[o.kind]) : [], cam = g.cam.position; let down = null; if (dt <= 0) return null;
  const fly = L.map((o) => { const v = o.b.linvel(); return { o, x: v.x, y: v.y, z: v.z, s: Math.hypot(v.x, v.y, v.z) }; }).filter((q) => q.s > 1.2), limp = people.P.filter((p) => p.S.on && p.S.rag && !p.S.rag.still).map((p) => ({ p, D: p.S.rag, v: p.S.rag.vel(V()) })).filter((q) => q.v.lengthSq() > 6), loud = (x, z, k, me) => { const d = Math.hypot(x - cam.x, z - cam.z); if (me) g.audio.hit?.(k); else if (d < 80) g.audio.hit?.(k * 0.7 * (1 - d / 90)); };
  const fall = (p, by) => { const D = (p.S.rag = F.limp(p.i, people.hands)); p.by = by; if (by.me) by.P.struck = true; p.pan = null; p.S.scare = 0; (down ||= []).push([p.S.x, p.S.z]); return D; };
  for (const p of people.P) {
    const S = p.S; if (!S.on) continue;
    if (S.rag) { const D = S.rag, near = movers.filter(({ P }) => Math.abs(P.p.x - D.c.x) < P.spec.L / 2 + 1.5 && Math.abs(P.p.z - D.c.z) < P.spec.L / 2 + 1.5 && (!D.still || Math.hypot(P.v.x, P.v.z) > 0.4)); D.step(dt, T, w.colliders, near); if (!Number.isFinite(D.c.x + D.c.y + D.p[13].z)) { S.rag = null; S.on = p.on = false; continue; } S.x = D.c.x; S.y = D.c.y - 1; S.z = D.c.z; p.over = (p.over || 0) - dt;
      if (D.touch && p.over <= 0) for (const A of near) { const P = A.P, dx = D.c.x - P.p.x, dz = D.c.z - P.p.z, al = dx * P.fw.x + dz * P.fw.z, sp = Math.hypot(P.v.x, P.v.z); if (sp > 2 && Math.abs(al) < P.spec.L * 0.4 && Math.abs(dx * P.fw.z - dz * P.fw.x) < P.spec.W * 0.55 && D.c.y < P.p.y) { p.over = 0.7; if (P.q) P.v.y += 0.3; loud(D.c.x, D.c.z, 0.3, A.me); } }
      for (const q of fly) { const h = meets(q, S, D, dt); if (h && D.age > 0.25) strike(D, q, h); } if (!D.still && L.length + (g.loose?.items?.length || 0) && g.loose.active) shove(g.loose, D, dt); continue; }
    let hit = false;
    for (const A of movers) { const h = touches(A, S); if (!h) continue; const P = A.P; if (h.vn < 0.7) { /* a car that only leans against somebody moves them aside */ S.x += h.n.x * h.pen; S.z += h.n.z * h.pen; people.shift?.(p, h.n.x * h.pen, h.n.z * h.pen); continue; }
      const D = fall(p, A), K = knock(P.m, D.m, h.vn), sp = Math.hypot(P.v.x, P.v.z), r = Math.random; a.copy(h.n); a.y = 0; if (a.lengthSq() < 0.05) a.set(P.v.x, 0, P.v.z); a.normalize(); b.set(P.v.x, 0, P.v.z).addScaledVector(a, -(P.v.x * a.x + P.v.z * a.z)); // along the side of a car one is only dragged a little
      c.set(-a.z, 0, a.x); const side = Math.sign((S.x - P.p.x) * c.x + (S.z - P.p.z) * c.z) || 1; J.copy(a).multiplyScalar(K.go).addScaledVector(b, 0.3).addScaledVector(c, side * K.go * (0.05 + r() * 0.13)); J.y = K.up * (0.8 + r() * 0.4) + Math.max(0, P.v.y * 0.5); c.copy(a).cross(UP).multiplyScalar(K.spin * (0.7 + r() * 0.5)); c.y = side * K.spin * (r() - 0.35) * 0.7; D.fling(J, c);
      const k = K.loss / Math.max(sp, K.loss, 0.1); P.v.x -= a.x * K.loss; P.v.z -= a.z * K.loss; if (A.local) { A.local.v *= 1 - k; A.local.stop = Math.max(A.local.stop, 4); } /* whoever drives there stops */ if (A.me) P.impact = Math.max(P.impact, Math.min(1 + K.loss, 4)); p.last = { vn: h.vn, ...K, m: P.m }; loud(S.x, S.z, clamp(h.vn / 20, 0.25, 0.9), A.me); hit = true; break; }
    if (hit) continue;
    for (const q of fly) { const h = meets(q, S, null, dt); if (!h || q.o.m * h.v < LEAST) continue; const D = fall(p, q.o); strike(D, q, h); p.last = { kind: q.o.kind, vn: h.v, m: q.o.m, go: D.vel(a).length() }; loud(S.x, S.z, clamp((q.o.m * h.v) / 160, 0.15, 0.7)); hit = true; break; }
    if (hit) continue;
    for (const q of limp) { const D0 = q.D; if (Math.hypot(D0.c.x - S.x, D0.c.z - S.z) > 0.62 || D0.c.y > S.y + 1.9 || D0.c.y < S.y) continue; const D = fall(p, q.p); J.copy(q.v).multiplyScalar((D0.m * D.m * 1.1) / (D0.m + D.m)); D.push(D0.c.x, D0.c.y, D0.c.z, J); for (const v of D0.v) v.addScaledVector(J, -1 / D0.m); q.v.addScaledVector(J, -1 / D0.m); p.last = { kind: 'człowiek', vn: q.v.length(), m: D0.m }; loud(S.x, S.z, 0.3); break; }
  }
  return down;
}

/** Does a flying thing meet somebody who stands, or a body D? Looks at its whole length, half a step back too, so that nothing fast slips through. */
function meets(q, S, D, dt) {
  const { o } = q, p = o.p1, x0 = D ? D.c.x : S.x, z0 = D ? D.c.z : S.z; if (Math.abs(p.x - x0) > 2 || Math.abs(p.z - z0) > 2) return null; const [ax, half, th] = ROD[o.kind], n = half > 0.3 ? 2 : half ? 1 : 0; a.set(ax === 'x' ? 1 : 0, ax === 'y' ? 1 : 0, ax === 'z' ? 1 : 0).applyQuaternion(o.q1); let best = null, m = 1e9;
  for (let back = 0; back < 2; back++) for (let i = -n; i <= n; i++) { const k = n ? (i / n) * half : 0, t = back * dt * 0.5, x = p.x + a.x * k - q.x * t, y = p.y + a.y * k - q.y * t, z = p.z + a.z * k - q.z * t; if (D ? Math.abs(y - D.c.y) > 0.3 + th : y < S.y - th * 0.5 || y > S.y + 1.75 * S.h + th) continue; const dx = x0 - x, dz = z0 - z, d = Math.hypot(dx, dz); if (d < th + R && d < m) { m = d; best = { x, y, z, dx: dx / (d || 1), dz: dz / (d || 1) }; } }
  if (!best) return null; if (D) D.vel(b); else b.set(0, 0, 0); best.v = (q.x - b.x) * best.dx + (q.z - b.z) * best.dz; if (best.v < 1) return null; best.rx = q.x - b.x; best.ry = q.y - b.y; best.rz = q.z - b.z; return best;
}
/** Both share the push by their weight: a cone trips somebody, a flying tyre takes them off their feet. */
function strike(D, q, h) { const { o } = q, k = (o.m * D.m * 1.3) / (o.m + D.m); J.set(h.rx, h.ry * 0.3, h.rz).multiplyScalar(k); D.push(h.x, h.y, h.z, J); J.multiplyScalar(-1 / o.m); q.x += J.x; q.y += J.y; q.z += J.z; o.b.setLinvel({ x: q.x, y: q.y, z: q.z }, true); }
/** A body that flies into loose things moves them. */
function shove(L, D) { D.vel(b); if (b.lengthSq() < 2) return; for (const o of L.items) { const dx = o.p1.x - D.c.x, dy = o.p1.y - D.c.y, dz = o.p1.z - D.c.z; if (Math.abs(dx) > 0.55 || Math.abs(dz) > 0.55 || Math.abs(dy) > 0.5) continue; const v = o.b.linvel(), d = Math.hypot(dx, dz) || 1, c = ((b.x - v.x) * dx + (b.z - v.z) * dz) / d; if (c < 0.5) continue; const k = (o.m * D.m * 1.1 * c) / (o.m + D.m); J.set((dx / d) * k, k * 0.15, (dz / d) * k); o.b.applyImpulse(J, true); if (!L.act.includes(o)) L.act.push(o); for (const q of D.v) q.addScaledVector(J, -1 / D.m); } }
