// What people do when a car comes straight at them: a start, hands up, a run or a leap to the side, then a look back and a walk to where they were. Not everybody is quick enough.
import { clamp } from '../util/math.js';

const TAU = Math.PI * 2, part = (i, k) => (((i * k) % 97) / 97);

/** How soon and how close will this car pass? It goes on turning the way it turns now. */
function threat(P, x, z) {
  const vx = P.v.x, vz = P.v.z, v = Math.hypot(vx, vz); if (v < 4) return null; const dx = x - P.p.x, dz = z - P.p.z; if (Math.abs(dx) + Math.abs(dz) > 80) return null; const fx = vx / v, fz = vz / v, t = (dx * fx + dz * fz - P.spec.L * 0.4) / v; if (t < -0.15 || t > 2) return null; const k = Math.max(t, 0);
  return { P, t: k, v, fx, fz, off: dx * fz - dz * fx - 0.5 * clamp(P.w.y, -1.5, 1.5) * v * k * k }; // off: to the left of its path
}

/** Moves p while they are frightened. Returns false when they are calm and the usual life goes on. home: [x, z], where they belong. p.brave: stands still, for tests */
export function panic(p, people, w, movers, dt, home) {
  const S = p.S, T = w.terrain; if (S.rag || p.brave) { p.pan = null; S.scare = 0; return false; } let q = p.pan; const x = q ? q.x : S.x, z = q ? q.z : S.z; let hit = null, near = null;
  for (const { P } of movers) { if (Math.abs(P.p.y - S.y) > 3.5) continue; const h = threat(P, x, z); if (!h) continue; const wild = T.field(T.roadDist, P.p.x, P.p.z) > T.hw + 0.5, r = P.spec.W / 2, m = Math.abs(h.off); if (m < r + 0.75 + part(p.i, 31) * 0.5 && h.t < (wild ? 1.05 : 0.75) + part(p.i, 53) * 0.4) { if (!hit || h.t < hit.t) hit = h; } else if (m < r + 1.7 && h.t < 0.55 && h.v > 9 && (!near || h.t < near.t)) near = h; }
  if (!q) { if (!hit && !near) { if (S.scare) S.scare = Math.max(0, S.scare - dt * 2); return false; } q = p.pan = { x, z, y: 0, vy: 0, v: 0, t: 0, run: 0, calm: 0, back: 0, yaw: p.yaw || 0, wait: part(p.i, 41) < 0.16 ? 0.9 : 0.16 + part(p.i, 67) * 0.3, /* some freeze for a moment */ top: 4.6 + part(p.i, 23) * 1.3 }; }
  const face = (a, k) => { let d = a - (p.yaw ?? a); d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw = (p.yaw ?? a) + d * Math.min(1, dt * k); S.yaw = p.yaw; }, clear = (X, Z) => T.inside(X, Z, 8) && people.free(X, Z) && Math.abs(T.groundAt(X, Z) - T.groundAt(q.x, q.z)) < 1.3, F = people.F, pace = S.a.hip * S.h, C = S.a.clips;
  q.t += dt; const h = hit || near; if (h) { q.P = h.P; q.calm = 0; q.back = 0; } else q.calm += dt;
  if (hit && q.t > q.wait && (!q.run || (q.stuck && q.stuck < 3))) { // out of its way, to the nearer side; if that one is shut, the other
    const s = Math.abs(hit.off) > 0.25 ? Math.sign(hit.off) : q.side || (part(p.i, 71) < 0.5 ? 1 : -1), A = Math.atan2(hit.fz * s, -hit.fx * s), along = Math.atan2(hit.fx, hit.fz), to = (k) => A + Math.sign(Math.sin(along - A)) * k; q.dir = null; for (const a of [to(0.25), to(-0.3), to(0.8), A + Math.PI, A + Math.PI + 0.5, along]) if ([0.7, 1.5, 2.4].every((d) => clear(q.x + Math.sin(a) * d, q.z + Math.cos(a) * d))) { q.dir = a; break; } q.dir ??= to(0.25); q.side = s; q.run = 1; q.stuck = 0; q.far = 0;
  }
  if (q.run && q.calm < 0.35 + part(p.i, 37) * 0.5) {
    if (hit && !q.leap && hit.t < 0.42 && Math.abs(hit.off) < hit.P.spec.W / 2 + 0.5) { q.leap = 1; q.vy = 2.3; q.v = Math.max(q.v, 3.6); } // the last moment: a leap
    if (!q.y) q.v = Math.min(q.top, q.v + 13 * dt); const X = q.x + Math.sin(q.dir) * q.v * dt, Z = q.z + Math.cos(q.dir) * q.v * dt; if (clear(X, Z)) { q.x = X; q.z = Z; q.far += q.v * dt; } else { q.v *= 0.5; q.stuck = (q.stuck || 0) + 1; } face(q.dir, 15); S.look += (Math.sin(q.t * 7) * 0.5 - S.look) * Math.min(1, dt * 8); F.play(p.i, 'run', clamp(q.v / (C.run.v * pace), 0.6, 2)); S.scare = Math.min(1, (S.scare || 0) + dt * 7); S.guard = Math.max(0, (S.guard || 0) - dt * 6);
  } else if (h || q.calm < 1.6 + part(p.i, 59) * 1.5) { // startled, or already safe: eyes on the car
    q.v = Math.max(0, q.v - 12 * dt); if (q.v > 0.3) { const X = q.x + Math.sin(q.dir) * q.v * dt, Z = q.z + Math.cos(q.dir) * q.v * dt; if (clear(X, Z)) { q.x = X; q.z = Z; } } const P = q.P; people.turn(p, Math.atan2(P.p.x - q.x, P.p.z - q.z), false, dt); F.play(p.i, p.brolly ? 'brolly' : 'idle', 1.6); S.scare = h ? Math.min(1, (S.scare || 0) + dt * 6) : Math.max(0, (S.scare || 0) - dt * 1.1); S.guard = h ? Math.min(1, (S.guard || 0) + dt * 8) : Math.min(1, (S.guard || 0) + dt * 2);
  } else { // back to their place
    S.scare = Math.max(0, (S.scare || 0) - dt * 2); q.run = 0; q.leap = 0; q.back += dt; const dx = home[0] - q.x, dz = home[1] - q.z, d = Math.hypot(dx, dz), v = 1.25, a = Math.atan2(dx, dz); if (d < 0.12 || q.back > 14) { if (d > 0.3) people.settle?.(p, q.x, q.z); p.pan = null; S.scare = 0; return false; } const u = Math.min(v * dt, d), X = q.x + (dx / d) * u, Z = q.z + (dz / d) * u; if (people.free(X, Z)) { q.x = X; q.z = Z; } else q.back += dt * 6; face(a, 6); S.look += -S.look * Math.min(1, dt * 5); F.play(p.i, 'walk', v / (C.walk.v * pace)); q.t = 0;
  }
  q.vy -= 9.81 * dt; q.y = Math.max(0, q.y + q.vy * dt); if (!q.y) q.vy = 0; S.x = q.x; S.z = q.z; S.y = T.groundAt(q.x, q.z) + q.y; p.yaw = ((p.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI; return true;
}
