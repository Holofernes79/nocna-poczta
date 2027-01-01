import { clamp } from '../util/math.js';

/** Car against car. Bodies need: p (centre of mass), fw, v, w, m, I.y, cgz and spec.W / spec.L. */
export const corners = (P) => { const s = P.spec, l = Math.hypot(P.fw.x, P.fw.z) || 1, fx = P.fw.x / l, fz = P.fw.z / l, hw = s.W * 0.485, hl = s.L * 0.49, cx = P.p.x - fx * P.cgz, cz = P.p.z - fz * P.cgz; /* left = (fz, -fx) */ return { fx, fz, hw, hl, cx, cz, c: [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [cx + fz * hw * a + fx * hl * b, cz - fx * hw * a + fz * hl * b]) }; };
const inside = (B, x, z) => { const dx = x - B.cx, dz = z - B.cz; return Math.abs(dx * B.fx + dz * B.fz) <= B.hl + 0.03 && Math.abs(dx * B.fz - dz * B.fx) <= B.hw + 0.03; };

/** Overlap of two boxes seen from above: the axis of the least overlap (from b to a), its depth and the middle of the touching patch. */
export function overlap(a, b) {
  let pen = 1e9, nx = 0, nz = 0; const dx = a.cx - b.cx, dz = a.cz - b.cz;
  for (const [q, ax, az] of [[a, a.fx, a.fz], [a, a.fz, -a.fx], [b, b.fx, b.fz], [b, b.fz, -b.fx]]) { const r = (o) => Math.abs(o.fx * ax + o.fz * az) * o.hl + Math.abs(o.fz * ax - o.fx * az) * o.hw, d = dx * ax + dz * az, o = r(a) + r(b) - Math.abs(d); if (o <= 0) return null; if (o < pen - (q === b ? 1e-4 : 0)) { pen = o; const s = d < 0 ? -1 : 1; nx = ax * s; nz = az * s; } }
  const pts = [...a.c.filter((p) => inside(b, p[0], p[1])), ...b.c.filter((p) => inside(a, p[0], p[1]))];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const p = a.c[i], q = a.c[(i + 1) % 4], r = b.c[j], s = b.c[(j + 1) % 4], ux = q[0] - p[0], uz = q[1] - p[1], vx = s[0] - r[0], vz = s[1] - r[1], D = ux * vz - uz * vx; if (Math.abs(D) < 1e-9) continue; const t = ((r[0] - p[0]) * vz - (r[1] - p[1]) * vx) / D, k = ((r[0] - p[0]) * uz - (r[1] - p[1]) * ux) / D; if (t >= 0 && t <= 1 && k >= 0 && k <= 1) pts.push([p[0] + ux * t, p[1] + uz * t]); }
  if (!pts.length) return null; let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } return { pen, nx, nz, x: x / pts.length, z: z / pts.length };
}

/** A shove on the side of the tail: small pushes add up, then the rear tyres let go and the car swings round. */
function tail(P, box, x, z, dvx, dvz, least = 0.02) {
  const along = (x - box.cx) * box.fx + (z - box.cz) * box.fz, side = Math.abs(dvx * box.fz - dvz * box.fx); if (along > -box.hl * 0.28 || side < least) return; const speed = Math.hypot(P.v.x, P.v.z); if (speed < 4) return;
  P.shove = (P.shove || 0) + side * clamp((-along / box.hl) * 1.5, 0, 1); if (P.shove > 0.7) { P.upset = Math.max(P.upset || 0, clamp(0.7 + P.shove * 0.42, 0.9, 2.3) * (P.steady || 1)); P.spins = (P.spins || 0) + (P.pit ? 0 : 1); P.pit = true; }
}

/** The same for a contact that Rapier has solved: (x, z) where, (dvx, dvz) what it did to the speed of P. */
export const nudge = (P, x, z, dvx, dvz) => tail(P, corners(P), x, z, dvx, dvz, 0.002);

/** One shared push at the point of contact, with the real mass and yaw inertia of both cars. Returns the closing speed. */
export function bump(A, B) {
  if (Math.abs(A.p.y - B.p.y) > 1.8 || Math.hypot(A.p.x - B.p.x, A.p.z - B.p.z) > 6.4 && !B.big) return 0; const a = corners(A), b = corners(B), h = overlap(a, b); if (!h) return 0; const { nx, nz, pen, x, z } = h, k = B.m / (A.m + B.m), q = Math.min(pen, 0.35) * 0.9;
  A.p.x += nx * q * k; A.p.z += nz * q * k; B.p.x -= nx * q * (1 - k); B.p.z -= nz * q * (1 - k);
  const ax = x - A.p.x, az = z - A.p.z, bx = x - B.p.x, bz = z - B.p.z, vx = A.v.x + A.w.y * az - B.v.x - B.w.y * bz, vz = A.v.z - A.w.y * ax - B.v.z + B.w.y * bx, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
  const inv = (X, Z) => { const p = az * X - ax * Z, r = bz * X - bx * Z; return 1 / A.m + 1 / B.m + (p * p) / A.I.y + (r * r) / B.I.y; }, e = vn < -1 ? 0.28 : 0.05, j = (-vn * (1 + e)) / inv(nx, nz), tx = -nz, tz = nx, jt = clamp(-(vx * tx + vz * tz) / inv(tx, tz), -j * 0.32, j * 0.32), ix = nx * j + tx * jt, iz = nz * j + tz * jt; // steel on steel: a little bounce, scraping along the side
  A.v.x += ix / A.m; A.v.z += iz / A.m; A.w.y += (az * ix - ax * iz) / A.I.y; B.v.x -= ix / B.m; B.v.z -= iz / B.m; B.w.y -= (bz * ix - bx * iz) / B.I.y; A.w.y = clamp(A.w.y, -5, 5); B.w.y = clamp(B.w.y, -5, 5);
  tail(A, a, x, z, ix / A.m, iz / A.m); tail(B, b, x, z, ix / B.m, iz / B.m); A.hitX = B.hitX = x; A.hitZ = B.hitZ = z; return -vn;
}

/** Time heals: call once a frame for every car that can be shoved. */
export function settle(P, dt) { P.shove = Math.max(0, (P.shove || 0) - dt * 0.9); if (P.upset > 0) P.upset -= dt; else { P.upset = 0; P.pit = false; } }
