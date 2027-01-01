import * as THREE from 'three';
import { mulberry32, clamp, smoothstep, wrap } from '../util/math.js';
import { NATURE } from '../props/nature.js';
import { STREET, LAMP_H } from '../props/street.js';
import { BUILDINGS } from '../props/buildings.js';
import { GB } from '../props/builder.js';
import { DS } from './track.js';
import { planEvents } from './events.js';

// cheap distant stand-ins: [w, d, wall h, roof h, wall, roof(summer), ridge along z?]
const FAR = {
  goralska: [9.4, 7.4, 3.6, 4.7, 0x5a3b25, 0x4a3a30], chata: [8, 5.6, 2.9, 3, 0x6a4a31, 0x4b4038], willa: [10, 8, 5.8, 4.4, 0x86694c, 0x6a3a2c], szopa: [6, 4.4, 2.4, 1.9, 0x5e4a38, 0x4a4038],
  ceglany: [9, 6.6, 3.1, 3.5, 0xae5633, 0xbc4f2b], dworek: [9.5, 7, 3.2, 4.1, 0xefe7d6, 0xb4502e], kamienica: [9, 10, 7, 4, 0xe4d2ae, 0xa56844, 1], spichlerz: [9, 11, 5, 6.4, 0xc9b48c, 0xa05537, 1],
  pruski: [9.4, 6.8, 3, 3.8, 0xefe6d2, 0xbf5230], stodola: [11, 7, 3.4, 3.7, 0x6b5038, 0x6a5a4c],
  gdanska: [6.4, 11, 11.5, 4.8, 0xb27a56, 0x9a5a3c, 1], checz: [8, 6, 2.6, 3.2, 0x74503b, 0x6a4334], bielona: [9.5, 5.8, 2.5, 3.5, 0xf1eee2, 0xa58c5a],
};
const GDA = [0x9c5340, 0xc9a878, 0x855a48, 0xb0744c, 0xd6c6a6, 0x7c4a3e, 0xa8764e, 0x8f9488];
function farHouse(kind, v, snow) {
  const f = FAR[kind]; if (!f) return null; let [w, d, h, r, wc, rc, z] = f; const g = new GB();
  if (kind === 'gdanska') { h = (4 + (v % 2)) * 2.75; wc = GDA[v]; }
  if (snow) rc = 0xdfe8f6;
  g.box(w, h, d, 0, h / 2, 0, wc); if (z) { g.push(0, 0, 0, Math.PI / 2);[w, d] = [d, w]; } g.gable(w, d, r, 0, h, 0, wc); g.roof(w, d, r, 0.4, 0, h, 0, rc); if (z) { g.pop();[w, d] = [d, w]; }
  if (kind === 'gdanska') for (const s of [-1, 1]) g.box(w, 2, 0.3, 0, h + 0.9, s * d / 2, wc).box(w * 0.5, 2.6, 0.3, 0, h + 3, s * d / 2, wc);
  const rows = Math.max(1, Math.round(h / 2.8)), n = Math.max(2, Math.round(w / 2.6));
  for (let y = 0; y < rows; y++) for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = (i - (n - 1) / 2) * (w / n), Y = (y + 0.58) * (h / rows), Z = s * (d / 2 + 0.03), q = 0.5; g.quad([x - q, Y - 0.6, Z], [x + q, Y - 0.6, Z], [x + q, Y + 0.6, Z], [x - q, Y + 0.6, Z], 0xffc873, 1); }
  return g.build();
}

// things that are longer than wide get a box around their drawn shape; the number cuts off thin parts sticking out (the shaft of a cart)
const LONG = { woz: 1.6, ule: 9, lawka: 9, drewno: 9, beczki: 9, sieci: 9, lodz: 9, stragan: 9, bale: 9 };
function boxOf(d, cut) { if (d.foot) return d.foot; const a = d.near.attributes.position, b = [1e9, -1e9, 1e9, -1e9, 0]; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i); b[4] = Math.max(b[4], y); if (y > 1.6) continue; b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], z); b[3] = Math.max(b[3], z); } b[2] = Math.max(b[2], -cut); b[3] = Math.min(b[3], cut); return (d.foot = b); }
/** Width of a rock where a car would meet it: cuts at bumper to window height above the ground. P: triangles, m: where the rock stands. Null when nothing worth stopping for sticks out. */
function rockAt(P, m, groundAt) {
  const n = P.length / 3, V = new Float32Array(P.length), e = m.elements; let cx = 0, cz = 0, top = -1e9; for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = (V[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]), b = (V[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]), c = (V[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]); cx += a / n; cz += c / n; top = Math.max(top, b); }
  const gy = groundAt(cx, cz); if (top - gy < LOW) return null; let best = null;
  for (const h of [0.25, 0.6, 1, 1.4]) { const y = gy + h, Q = []; for (let i = 0; i < n; i++) { const j = i % 3 === 2 ? i - 2 : i + 1, a = V[i * 3 + 1] - y, b = V[j * 3 + 1] - y; if (a * b >= 0) continue; const k = a / (a - b); Q.push([V[i * 3] + (V[j * 3] - V[i * 3]) * k, V[i * 3 + 2] + (V[j * 3 + 2] - V[i * 3 + 2]) * k]); } if (Q.length < 3) continue; let x = 0, z = 0, r = 0; for (const q of Q) { x += q[0] / Q.length; z += q[1] / Q.length; } for (const q of Q) r += Math.hypot(q[0] - x, q[1] - z) / Q.length; if (!best || r > best.r) best = { x, z, r, y: gy, h: top - gy }; }
  return best && best.r > 0.15 ? best : null;
}
const LOW = 0.45; // a stone lower than this hides in the grass: cars roll over it

const cache = new Map();
const lib = (key, fn) => { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const faceX = (dx, dz) => Math.atan2(-dz, dx), faceZ = (dx, dz) => Math.atan2(dx, dz);

export function placeAll(world) {
  const { map, track: t, terrain: T, scatter: sc, colliders: col } = world, r = mulberry32(map.len * 7 + 1), snow = !!map.winter, hw = map.width / 2, SC = t.scale;
  const occ = new Map();
  const ok = (x, z, R) => { const c = Math.ceil((R + 14) / 12); const cx = Math.floor(x / 12), cz = Math.floor(z / 12); for (let i = -c; i <= c; i++) for (let j = -c; j <= c; j++) { const a = occ.get((cx + i) * 65536 + cz + j); if (a) for (const o of a) if ((o[0] - x) ** 2 + (o[1] - z) ** 2 < (o[2] + R) ** 2) return false; } return true; };
  const take = (x, z, R) => { const k = Math.floor(x / 12) * 65536 + Math.floor(z / 12); if (!occ.has(k)) occ.set(k, []); occ.get(k).push([x, z, Math.min(R, 26)]); };
  const rd = (x, z) => T.field(T.roadDist, x, z), wd = (x, z) => T.field(T.waterDist, x, z);
  const tint = (k = 0.1) => { const b = 1 + (r() - 0.5) * k * 2; return [b * (1 + (r() - 0.5) * k * 0.6), b, b * (1 + (r() - 0.5) * k * 0.6)]; };
  const def = (name, key, make) => sc.kinds.get(name) || sc.define(name, lib(key, make));
  const street = (kind) => { const k = snow && STREET[kind + 'Snow'] ? kind + 'Snow' : kind; def(k, 's:' + k, STREET[k]); return k; };
  const nature = (kind) => { def(kind, 'n:' + kind, NATURE[kind]); return kind; };

  const note = (name, m, o = null) => (world.breaks ||= []).push({ name, m: m.toArray(), o }), WOOD = { zerdzie: 1, sztachety: 1, balustrada: 1, zerdzieSnow: 1, sztachetySnow: 1, plotek: 1 }, SIGN = { szewron: 1, 'pachołek': 1 };
  const put = (name, x, z, ry, s = 1, o = {}) => {
    const d = sc.kinds.get(name), y = (o.y ?? T.groundAt(x, z)) + (o.dy || 0);
    M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, ry), S.set(s * (o.sx || 1), s * (o.sy || 1), s * (o.sx || 1))); sc.add(name, M, tint(o.tint ?? d.tint ?? 0.04));
    const cut = LONG[name.replace('Snow', '')]; if (!d.r || o.collide === false); else if (d.blobs) { const C = d.blobs.map((b) => rockAt(b, M, (a, b2) => T.groundAt(a, b2))).filter(Boolean).sort((a, b) => b.r - a.r); C.forEach((c, i) => { if (!C.some((q, k) => k < i && Math.hypot(q.x - c.x, q.z - c.z) + c.r < q.r + 0.05 && q.h >= Math.min(c.h, 2))) col.circle(c.x, c.z, c.r, c.y, c.h); }); }
    else if (cut) { const [x0, x1, z0, z1, top] = boxOf(d, cut), a = ((x0 + x1) / 2) * s, b = ((z0 + z1) / 2) * s, c = Math.cos(ry), q = Math.sin(ry); col.box(x + c * a + q * b, z - q * a + c * b, ((x1 - x0) / 2) * s, ((z1 - z0) / 2) * s, ry, y, top * s); }
    else col.circle(x, z, d.r * s, y, 4); if (SIGN[name]) note(name, M, d.r ? col.list.at(-1) : null); return y;
  };
  const seg = (name, x0, z0, y0, x1, z1, y1, L, h) => { // sheared so that posts stay upright on slopes
    const dx = (x1 - x0) / L, dz = (z1 - z0) / L, l = Math.hypot(dx, dz); M.set(dz / l, 0, dx, (x0 + x1) / 2, 0, 1, (y1 - y0) / L, (y0 + y1) / 2, -dx / l, 0, dz, (z0 + z1) / 2, 0, 0, 0, 1); sc.add(name, M, tint(0.08));
    if (h) col.box((x0 + x1) / 2, (z0 + z1) / 2, 0.14, L * l / 2, Math.atan2(dx, dz), (y0 + y1) / 2, h); if (WOOD[name]) note(name, M, col.list.at(-1));
  };
  const side = (i, lat) => [t.x[i] + t.tz[i] * lat, t.z[i] - t.tx[i] * lat];
  const smoke = [], lampList = [], beacons = []; world.houses = [];

  const building = (kind, x, z, ry, scale = 1, o = {}) => {
    const vs = BUILDINGS[kind], v = (r() * vs.length) | 0, name = kind + v, d = def(name, `b:${name}:${snow}`, () => { const b = vs[v](snow); return { ...b, far: farHouse(kind, v, snow), lod: kind === 'gdanska' ? 75 : 105, tint: 0.05 }; });
    const [w, dp] = d.box || [0, 0], R = Math.hypot(w, dp) / 2 * scale;
    let y; if (d.noFlat) y = o.y; else if (map.city) y = T.groundAt(x, z); else y = T.flatten(x, z, (d.pad || R) * (d.pad ? scale : 0.92));
    put(name, x, z, ry, scale, { y, collide: false });
    if (w && !d.noFlat) T.shadeAt(x, z, R + 0.6, snow ? 0.24 : 0.38); if (w && d.h && !d.noFlat && !d.columns) world.solids?.push([x, z, (w / 2) * scale, (dp / 2) * scale, ry, y + d.h * 0.5 * scale]); if (w) { col.box(x, z, (w / 2) * scale, (dp / 2) * scale, ry, y, d.h || 8); take(x, z, R + (o.gap ?? 1.5)); }
    const loc = (p) => [x + (Math.cos(ry) * p[0] + Math.sin(ry) * p[2]) * scale, y + p[1] * scale, z + (-Math.sin(ry) * p[0] + Math.cos(ry) * p[2]) * scale];
    if (d.smoke && (snow || r() < 0.55)) smoke.push(loc(d.smoke)); if (d.beacon) beacons.push(loc(d.beacon)); if (d.glow) lampList.push({ p: loc(d.glow), big: 1 });
    if (d.columns) for (let i = 0; i <= d.columns.n; i++) { const c = loc([(i - d.columns.n / 2) * d.columns.sp, 0, 0]); col.circle(c[0], c[2], d.columns.r, y - 40, 60); take(c[0], c[2], 4); }
    if (w && w < 15 && !['szopa', 'stodola', 'hangar', 'studnia'].includes(kind)) world.houses.push([x, z]); return d;
  };
  const roadDir = (x, z) => { const p = t.project(x, z); return [t.x[p.i] - x, t.z[p.i] - z, p]; };

  // the start line is also the title picture: keep the right verge there free for its own scenery
  const stage = !map.city && !map.rows; if (stage) for (let i = -12; i < 34; i += 3) { const j = wrap(i, t.n); for (const l of [5, 11, 17]) { const [x, z] = side(j, -(hw + l)); take(x, z, 3.4); } }

  // ---- landmarks
  for (const L of map.landmarks || []) {
    let x = t.wx(L.x), z = t.wz(L.y); const vs = BUILDINGS[L.kind][0](snow), sc0 = L.scale || 1;
    if (L.kind === 'wiadukt') { let y = 0; for (let k = -40; k <= 40; k += 10) y = Math.max(y, T.terrainAt(x + Math.cos(L.rot) * k, z - Math.sin(L.rot) * k)); building('wiadukt', x, z, L.rot, 1, { y: Math.min(y + 13, T.terrainAt(x, z) + 24) }); continue; }
    const R = Math.hypot(...(vs.box || [4, 4])) / 2 * sc0; const small = R < 4;
    for (let k = 0; k < 40; k++) { const p = t.project(x, z), need = hw + 3.5 + (small ? R : Math.min(R, 0.62 * R + 4)); if (p.d >= need && wd(x, z) > (map.city ? R * 0.3 : R * 0.5)) break; const dx = x - t.x[p.i], dz = z - t.z[p.i], l = Math.hypot(dx, dz) || 1; if (p.d < need) { x += dx / l * 3; z += dz / l * 3; } else { x += (r() - 0.5) * 10; z += (r() - 0.5) * 10; } }
    const [dx, dz] = roadDir(x, z), ew = ['kosciolDrewniany', 'cerkiew', 'wang', 'fara', 'mariacka'].includes(L.kind);
    building(L.kind, x, z, L.rot ?? (ew ? (L.kind === 'mariacka' ? 0 : Math.round(faceX(-dx, -dz) / 0.4) * 0.4) : L.kind === 'zuraw' ? 0 : faceZ(dx, dz)), sc0);
  }

  // ---- villages: houses line the road first, then fill in behind
  const tryHouse = (kinds, x, z, ry, gap = 2, near = 3.2) => {
    const kind = kinds[(r() * kinds.length) | 0], b = FAR[kind], R = Math.hypot(b[0], b[1]) / 2 + 0.8;
    if (!T.inside(x, z, 12) || rd(x, z) < hw + near + b[1] / 2 || wd(x, z) < (map.city ? 6 : R + 4) || !ok(x, z, R)) return false;
    building(kind, x, z, ry, 1, { gap }); return true;
  };
  for (const c of map.clusters || []) {
    const cx = t.wx(c.x), cz = t.wz(c.y), R = c.r * SC; let n = 0; const S0 = []; for (let i = 0; i < t.n; i += 2) if ((t.x[i] - cx) ** 2 + (t.z[i] - cz) ** 2 < (R * 1.15) ** 2) S0.push(i);
    for (let k = 0; k < c.n * 14 && n < c.n * 0.7 && S0.length; k++) { const i = S0[(r() * S0.length) | 0], s = r() < 0.5 ? 1 : -1, [x, z] = side(i, s * (hw + 9 + r() * r() * 22)); if (tryHouse(c.kinds, x, z, faceZ(-t.tz[i] * s, t.tx[i] * s) + (r() - 0.5) * 0.24, 2.5)) n++; }
    for (let k = 0; k < c.n * 20 && n < c.n; k++) { const a = r() * 6.28, q = Math.sqrt(r()) * R, x = cx + Math.cos(a) * q, z = cz + Math.sin(a) * q; const [dx, dz] = roadDir(x, z); if (tryHouse(c.kinds, x, z, faceZ(dx, dz) + (r() - 0.5) * 0.5, 3)) n++; }
  }
  if (map.facades) for (const s of [-1, 1]) { let acc = 0; for (let i = 0; i < t.n; i++) { acc += DS * (1 - Math.max(-0.6, Math.min(0.6, t.curv[i] * (s > 0 ? -1 : 1) * -14))) ; if (acc < 6.45) continue; const [x, z] = side(i, s * (hw + 11.2)); const [fx, fz] = side(i, s * (hw + 4)); if (t.bridge[i] || wd(x, z) < 9 || wd(fx, fz) < 3 || !ok(x, z, 2.2)) continue; if (rd(x, z) < hw + 9.6) continue; building('gdanska', x, z, faceZ(-t.tz[i] * s, t.tx[i] * s), 1, { gap: -4.4 }); acc = 0; } }
  if (map.grid) {
    const g = map.grid, x0 = t.wx(g.x0), x1 = t.wx(g.x1), z0 = t.wz(g.y0), z1 = t.wz(g.y1), city = map.city;
    if (city) for (let z = T.z0 + 14, row = 0; z < T.z1 - 14; row++, z += (z > z0 && z < z1) ? 31 : 43) for (let x = T.x0 + 10; x < T.x1 - 10; x += 6.45) { if ((Math.floor((x - x0 + 6450) / 6.45) % 15) > 12 || rd(x, z) < hw + 11 || wd(x, z) < 11 || !ok(x, z, 2.2)) continue; building('gdanska', x, z, 0, 1, { gap: -4.4 }); }
    else for (let z = z0; z < z1; z += g.step) for (let x = x0; x < x1; x += g.step * 0.82) { const X = x + (r() - 0.5) * 4, Z = z + (r() - 0.5) * 4; if (r() < 0.2) continue; const [dx, dz] = roadDir(X, Z); tryHouse(g.kinds, X, Z, Math.round(faceZ(dx, dz) / (Math.PI / 2)) * (Math.PI / 2) + 0.14, 1.2); }
  }

  // ---- streets: gapless rows of townhouses on both sides
  for (const [a, b] of map.rows || []) for (const s of [-1, 1]) { let acc = 9; for (let i = Math.round(a * t.n); i < b * t.n; i++) { acc += DS; if (acc < 9.4) continue; const [x, z] = side(i, s * (hw + 9.6)); if (t.bridge[i] || wd(x, z) < 12 || rd(x, z) < hw + 8.4 || !ok(x, z, 4.6) || Math.abs(t.curv[i]) > 0.03) continue; building(r() < 0.72 ? 'kamienica' : r() < 0.6 ? 'dworek' : 'spichlerz', x, z, faceZ(-t.tz[i] * s, t.tx[i] * s), 1, { gap: -2.2 }); acc = r() < 0.12 ? -7 : 0; } }

  planEvents(world, { side, ok, take, rd, wd });

  // ---- homesteads all along the route: a house facing the road, a drive, a yard with its clutter
  const yards = [];
  const homestead = (i, s, kinds = map.farm, tries = 7) => {
    for (let q = 0; q < tries; q++) {
      const j = wrap(i + (((r() - 0.5) * 6 * q) | 0), t.n), kind = kinds[(r() * kinds.length) | 0], b = FAR[kind], lat = s * (hw + b[1] / 2 + 5.2 + r() * 4.5 + q * 0.9), [x, z] = side(j, lat), R = Math.hypot(b[0], b[1]) / 2 + 0.8;
      if (t.bridge[j] || !T.inside(x, z, 16) || rd(x, z) < hw + 3.4 + b[1] / 2 || wd(x, z) < R + 3 || !ok(x, z, R)) continue; { let a = 1e9, c = -1e9; for (const [dx, dz] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { const h = T.terrainAt(x + dx, z + dz); a = Math.min(a, h); c = Math.max(c, h); } if (c - a > 5.5) continue; }
      const ry = faceZ(-t.tz[j] * s, t.tx[j] * s) + (r() - 0.5) * 0.16; building(kind, x, z, ry, 1, { gap: 1.2 }); const [gx, gz] = side(j, s * (hw + 0.6)); T.tread(gx, gz, x + (gx - x) * 0.45, z + (gz - z) * 0.45, 1.5); T.tread(x, z, x, z, R * 0.86, 0.8); yards.push({ i: j, s, x, z, ry, w: b[0], d: b[1] }); take(gx, gz, 1.7);
      if (map.shed && r() < 0.72) for (let k = 0; k < 6; k++) { const S = map.shed[(r() * map.shed.length) | 0], f = FAR[S], o = (r() < 0.5 ? 1 : -1) * (b[0] / 2 + f[0] / 2 + 2 + r() * 3), e = -(1 + r() * 6), X = x + Math.cos(ry) * o + Math.sin(ry) * e, Z = z - Math.sin(ry) * o + Math.cos(ry) * e, RR = Math.hypot(f[0], f[1]) / 2 + 0.6; if (rd(X, Z) < hw + 3.5 + RR * 0.8 || wd(X, Z) < RR + 2 || !ok(X, Z, RR)) continue; building(S, X, Z, ry + (r() < 0.4 ? Math.PI / 2 * (o > 0 ? -1 : 1) : 0), 1, { gap: 0.8 }); break; }
      return true;
    }
    return false;
  };
  const gapTo = (i) => { let b = 1e9; for (const h of world.houses) b = Math.min(b, (h[0] - t.x[i]) ** 2 + (h[1] - t.z[i]) ** 2); return Math.sqrt(b); };
  if (map.yards) { let s = 1; for (let i = 8; i < t.n; i += Math.round((map.yards * (0.75 + r() * 0.5)) / DS)) { s = r() < 0.7 ? -s : s; if (gapTo(i) < 24) continue; if (!homestead(i, s) && !homestead(i, -s)) continue; if (r() < 0.45) homestead(wrap(i + 9, t.n), -s, map.farm, 4); } }

  // ---- delivery stops: next to houses when there are any
  const stops = (world.stops = []), nStops = 8, H = world.houses;
  const score = (i) => { let b = 1e9; for (const h of H) b = Math.min(b, (h[0] - t.x[i]) ** 2 + (h[1] - t.z[i]) ** 2); return Math.sqrt(b); };
  for (let k = 0; k < nStops; k++) {
    const a = Math.round(((k + 0.62) / nStops) * t.n), w = Math.round(t.n / nStops * 0.38); let best = a, bs = 1e9;
    for (let i = a - w; i <= a + w; i += 3) { const j = wrap(i, t.n); if (t.bridge[j] || Math.abs(t.curv[j]) > 0.02) continue; const q = Math.min(score(j), 90) + Math.abs(t.curv[j]) * 900 + Math.abs(t.grade[j]) * 160; if (q < bs) { bs = q; best = j; } }
    let s = -1; { const d = (sg) => { const [x, z] = side(best, sg * 14); let b = 1e9; for (const h of H) b = Math.min(b, Math.hypot(h[0] - x, h[1] - z)); return b; }; if (d(1) + 8 < d(-1)) s = 1; } // right-hand side unless the house is across the road
    if (map.farm && score(best) > 30) { if (homestead(best, s, map.farm, 14) || (s = -s, homestead(best, s, map.farm, 14))) best = yards.at(-1).i; } // every address gets its house
    const [x, z] = side(best, s * (hw + 1.7)), [px, pz] = side(best, s * (hw * 0.45));
    put(street('skrzynka'), x, z, faceX(-t.tz[best] * s, t.tx[best] * s), 1.15, { collide: false }); take(x, z, 2); stops.push({ i: best, s: best * DS, side: s, x: px, z: pz, bx: x, bz: z, y: T.groundAt(px, pz) });
  }
  stops.sort((a, b) => a.i - b.i);

  if (stage) {
    const at = (kind, i, l, ry, s = 1, o) => { const j = wrap(i, t.n), [x, z] = side(j, -(hw + l)); if (t.bridge[j] || wd(x, z) < 1 || rd(x, z) < hw + 0.8) return null; return [put(kind, x, z, ry ?? faceX(t.tz[j], -t.tx[j]), s, o), x, z]; };
    const k = street('lampaDrewniana'), d = sc.kinds.get(k), ry = faceX(t.tz[6], -t.tx[6]), L = at(k, 1, 3.6, ry, 1.15); if (L) lampList.push({ p: [L[1] + Math.cos(ry) * d.lamp[0] * 1.15, L[0] + d.lamp[1] * 1.15, L[2] - Math.sin(ry) * d.lamp[0] * 1.15], g: [L[1], L[0], L[2]] });
    at(street('skrzynkaDrewniana'), 4, 2.2); for (let i = -12; i < 32; i += 2) { const a = wrap(i, t.n), b = wrap(i + 2, t.n), [x0, z0] = side(a, -(hw + 2.9)), [x1, z1] = side(b, -(hw + 2.9)); if (!t.bridge[a] && !t.bridge[b] && wd(x0, z0) > 1) seg(street('zerdzie'), x0, z0, T.groundAt(x0, z0) - 0.04, x1, z1, T.groundAt(x1, z1) - 0.04, 4, 1); }
    const slim = snow ? 'spruceSnow' : map.dune ? 'pine' : map.leaves ? 'birchGold' : 'birch', dark = snow ? 'spruceSnow' : map.dune ? 'pine' : 'spruce', low = map.leaves ? 'larchGold' : dark;
    for (const [kd, i, l, s] of [[slim, 3, 7.5, 1.05], [dark, 11, 6.2, 0.62], [dark, 16, 9.5, 1.1], [low, 13, 12, 0.8], [slim, 7.5, 13, 0.9], [dark, -4, 10, 0.95], [low, 0, 16, 0.75], [slim, -9, 12, 0.8], [dark, 22, 7, 1.15], [low, 19, 14, 0.9], [slim, 26, 11, 1], [dark, -10, 18, 0.9]]) at(nature(kd), Math.round(i), l, i * 2.1, s, { dy: -0.12 });
  }

  // ---- lamps
  if (map.lamps) {
    const kind = street(map.lamps === 'miejska' ? 'lampaMiejska' : 'lampaDrewniana'), def0 = sc.kinds.get(kind), inR = (f) => (map.lampRanges || [[0, 1]]).some(([a, b]) => (a < b ? f >= a && f <= b : f >= a || f <= b)); let s = 1;
    for (let i = 4; i < t.n; i += map.lamps === 'miejska' ? 11 : 13) { if (!inR(i / t.n) || t.bridge[i]) { if (!(map.city && t.bridge[i])) continue; } s = -s; const [x, z] = side(i, s * (hw + (t.bridge[i] ? 0.35 : 1.5))); if (!t.bridge[i] && !ok(x, z, 0.6)) continue; const ry = faceX(-t.tz[i] * s, t.tx[i] * s), y = put(kind, x, z, ry, 1.05, { y: t.bridge[i] ? t.h[i] - 0.1 : undefined }); take(x, z, 1); const L = def0.lamp; lampList.push({ p: [x + Math.cos(ry) * L[0] * 1.05, y + L[1] * 1.05, z - Math.sin(ry) * L[0] * 1.05], g: [x, y, z] }); }
  }
  // a lamp at every delivery stop, so the postbox can be found at night
  for (const st of stops) if (!map.city) { const [x, z] = side(wrap(st.i + 3, t.n), st.side * (hw + 2)); if (!ok(x, z, 0.5)) continue; const k = street(map.lamps === 'miejska' || map.dune ? 'lampaMiejska' : 'lampaDrewniana'), d = sc.kinds.get(k), ry = faceX(-t.tz[st.i] * st.side, t.tx[st.i] * st.side), y = put(k, x, z, ry, 1.05); take(x, z, 1); lampList.push({ p: [x + Math.cos(ry) * d.lamp[0] * 1.05, y + d.lamp[1] * 1.05, z - Math.sin(ry) * d.lamp[0] * 1.05], g: [x, y, z] }); }

  // ---- bridges
  const rail = street(map.city ? 'poreczMiasto' : 'porecz'); street('filar');
  for (let i = 0; i < t.n; i += 2) { const j = (i + 2) % t.n; if (!(t.bridge[i] || t.bridge[j] || t.bridge[wrap(i - 2, t.n)])) continue; for (const s of [-1, 1]) { const [x0, z0] = side(i, s * (hw + 0.25)), [x1, z1] = side(j, s * (hw + 0.25)); seg(rail, x0, z0, t.h[i], x1, z1, t.h[j], 4, 1.2); } if (i % 6 === 0 && t.bridge[i]) { M.compose(P.set(t.x[i], t.h[i], t.z[i]), Q.setFromAxisAngle(UP, faceZ(t.tx[i], t.tz[i])), S.set(1, 1, 1)); sc.add('filar', M, [1, 1, 1]); } }

  // ---- sharp bends: chevrons (asphalt) or wooden rail on the drop side
  for (let i = 0; i < t.n; i += 2) {
    const c = t.curv[i], out = c > 0 ? 1 : -1; if (t.bridge[i]) continue; // curv + = right-hander, outside is left (+lat)
    const [ox, oz] = side(i, out * (hw + 9)), drop = t.h[i] - T.terrainAt(ox, oz);
    if (Math.abs(c) > 0.022 && !map.city && i % 6 === 0) { const [x, z] = side(i, out * (hw + 2.6)); if (ok(x, z, 1)) { put(street('szewron'), x, z, faceX(-t.tz[i] * out, t.tx[i] * out), 0.9); take(x, z, 1.6); } }
    else if ((Math.abs(c) > 0.009 || drop > 2.2) && map.rail && drop > 0.8) { const j = (i + 2) % t.n, [x0, z0] = side(i, out * (hw + 1.2)), [x1, z1] = side(j, out * (hw + 1.2)); if (ok(x0, z0, 0.4) && ok(x1, z1, 0.4)) { seg(street('balustrada'), x0, z0, T.groundAt(x0, z0), x1, z1, T.groundAt(x1, z1), 4, 0.9); take((x0 + x1) / 2, (z0 + z1) / 2, 0.8); } }
  }

  // ---- fences and stone walls in long runs
  const inRow = (i) => (map.rows || []).some(([a, b]) => i > a * t.n && i < b * t.n);
  for (let i = 0; i < t.n; i += 2) if (inRow(i) && !t.bridge[i]) for (const s of [-1, 1]) { const [x, z] = side(i, s * (hw + 2.4)), [X, Z] = side(wrap(i + 2, t.n), s * (hw + 2.4)); T.tread(x, z, X, Z, 2.2); }
  if (map.fence) for (const s of [-1, 1]) {
    let run = 0, gap = 6, kind = null, off = 3;
    for (let i = 0; i < t.n - 2; i += 2) {
      if (run <= 0) { if (gap-- > 0) continue; run = 8 + ((r() * 22) | 0); gap = 4 + ((r() * 14) | 0); const vil = score(i) < 45; kind = street(map.wall && r() < 0.35 ? 'mur' : map.dune ? 'plotek' : vil && r() < 0.4 ? 'sztachety' : 'zerdzie'); off = 2.5 + r() * 1.6; }
      run--; const [x0, z0] = side(i, s * (hw + off)), [x1, z1] = side(i + 2, s * (hw + off)); if (t.bridge[i] || t.bridge[i + 2] || !ok(x0, z0, 0.9) || !ok(x1, z1, 0.9) || wd(x0, z0) < 2 || inRow(i)) continue; const len = Math.hypot(x1 - x0, z1 - z0); if (len > 5.4 || len < 2.6) continue;
      seg(kind, x0, z0, T.groundAt(x0, z0) - 0.04, x1, z1, T.groundAt(x1, z1) - 0.04, 4, 1); take((x0 + x1) / 2, (z0 + z1) / 2, 0.85);
    }
  }
  // ---- power line with sagging wires
  const wires = [];
  if (map.poles) { const k = street('slup'); let prev = null; const s = r() < 0.5 ? 1 : -1; for (let i = 0; i < t.n; i += 20) { const [x, z] = side(i, s * (hw + 6.5)); if (t.bridge[i] || wd(x, z) < 3 || rd(x, z) < hw + 5 || !ok(x, z, 0.8)) { prev = null; continue; } const ry = faceZ(t.tz[i], -t.tx[i]), y = put(k, x, z, ry, 1); take(x, z, 1.6); const cur = [-0.95, 0.95].map((o) => [x + Math.sin(ry) * o, y + 7.62, z + Math.cos(ry) * o]); if (prev && Math.hypot(prev[0][0] - x, prev[0][2] - z) < 60) cur.forEach((c, q) => wires.push([prev[q], c])); prev = cur; } }
  if (map.posts || map.tyczki) { const k = street(map.tyczki ? 'tyczka' : 'pachołek'); for (let i = 6; i < t.n; i += map.tyczki ? 12 : 20) for (const s of [-1, 1]) { const [x, z] = side(i, s * (hw + 0.95)); if (t.bridge[i] || !ok(x, z, 0.3)) continue; put(k, x, z, faceZ(t.tx[i], t.tz[i]) + (s < 0 ? Math.PI : 0)); take(x, z, 0.4); } }
  if (map.bollards) { const k = street('polerek'); for (let i = 0; i < t.n; i += 2) for (const s of [-1, 1]) { const [x, z] = side(i, s * (hw + 0.6)); if (!t.bridge[i] && ok(x, z, 0.3)) put(k, x, z, 0); } }

  // ---- small street furniture around houses and stops
  const near = (kind, i, s, lat, ry0 = 0, R = 1) => { const [x, z] = side(wrap(i, t.n), s * (hw + lat)); if (t.bridge[wrap(i, t.n)] || wd(x, z) < 1.5 || !ok(x, z, R)) return false; put(street(kind), x, z, faceX(-t.tz[wrap(i, t.n)] * s, t.tx[wrap(i, t.n)] * s) + ry0); take(x, z, R + 0.3); return true; };
  for (const st of stops) { near('lawka', st.i - 3, st.side, 2.6); near(map.city ? 'beczki' : snow ? 'drewno' : 'beczki', st.i - 6, st.side, 3.6, 0, 1.4); near('drogowskaz', st.i + 6, -st.side, 2.4); }
  const yard = (name, Y, o, e, a = 0, R = 1) => { const x = Y.x + Math.cos(Y.ry) * o + Math.sin(Y.ry) * e, z = Y.z - Math.sin(Y.ry) * o + Math.cos(Y.ry) * e; if (rd(x, z) < hw + 2.2 + R * 0.5 || wd(x, z) < 2 || !ok(x, z, R)) return false; put(street(name), x, z, Y.ry + a); take(x, z, R); return true; };
  const CL = snow ? [['balwan', 0.8], ['sanki', 0.7], ['drewno', 1.4], ['wozSnow', 1.8], ['drewno', 1.4]] : map.dune ? [['sieci', 1.9], ['lodz', 1.7], ['beczki', 1.2], ['pranie', 2.7], ['lodz', 1.7]] : [['woz', 2], ['ule', 2.2], ['pranie', 2.8], ['grzadki', 3], ['drewno', 1.4], ['beczki', 1.2], ['kopka', 1.4], ['grzadki', 3]];
  for (const Y of yards) { let n = 0; for (let q = 0; q < 16 && n < 4; q++) { const [k, R] = CL[(r() * CL.length) | 0], s = r() < 0.5 ? 1 : -1; if (yard(k, Y, s * (Y.w / 2 + 1 + R + r() * 3.5), (r() - 0.35) * Y.d * 1.2, (r() - 0.5) * 0.6, R)) n++; } yard('lawka', Y, Y.w * 0.3 * (r() < 0.5 ? 1 : -1), Y.d / 2 + 1.7, -Math.PI / 2, 0.7); }
  near('tablica', 14, -1, 2.4, Math.PI / 2); // town sign facing the traffic
  for (let i = 0; i < t.n; i += 9) { const sc1 = score(i), s = r() < 0.5 ? 1 : -1; if (sc1 < 40) { const q = r(); if (q < 0.25) near('lawka', i, s, 2.4 + r()); else if (q < 0.45 && !map.dune) near('drewno', i, s, 4 + r() * 3, r(), 1.5); else if (q < 0.6 && !snow) near('beczki', i, s, 3.5 + r() * 2, r() * 6, 1.3); else if (q < 0.72 && (map.city || map.id === 'kazimierz')) near('parasol', i, s, 4.2, r(), 1.7); } else if (r() < 0.03) near('lawka', i, s, 2.8); }

  // ---- shoreline: jetties, boats, reeds, groynes
  if (map.piers) { const k = street('pomost'); for (const [px, py, deg] of map.piers) { let x = t.wx(px), z = t.wz(py), a = -deg * Math.PI / 180, dx = Math.cos(a), dz = -Math.sin(a); for (let q = 0; q < 60 && T.terrainAt(x, z) < 0.35; q++) { x -= dx; z -= dz; } for (let q = 0; q < 60 && T.terrainAt(x, z) > 0.55; q++) { x += dx; z += dz; } if (Math.abs(wd(x, z)) > 14) continue; put(k, x, z, faceX(dx, dz), 1, { y: 0 }); const b = street('lodka'); for (const o of [-2.4, 2.6]) { const bx = x + dx * (6 + o) + dz * o * 0.8, bz = z + dz * (6 + o) - dx * o * 0.8; if (T.terrainAt(bx, bz) < -0.3) world.floats.push([b, bx, bz, r() * 6]); } } }
  if (map.boats) { const k = street({ zagle: 'zaglowka', barki: 'barka', kutry: 'kuter' }[map.boats]); let n = 0; for (let q = 0; q < 900 && n < 15; q++) { const x = T.x0 + r() * (T.x1 - T.x0), z = T.z0 + r() * (T.z1 - T.z0), w = wd(x, z); if (w > -9 || w < -160 || rd(x, z) < 16) continue; if (world.floats.some((f) => Math.hypot(f[1] - x, f[2] - z) < 30)) continue; world.floats.push([k, x, z, r() * 6]); n++; } }
  if (map.boathouse) { let n = 0; for (let q = 0; q < 6000 && n < 16; q++) { const x = T.x0 + r() * (T.x1 - T.x0), z = T.z0 + r() * (T.z1 - T.z0), w = wd(x, z), d = rd(x, z); if (w > -3 || w < -5.5 || d > 75 || d < hw + 12 || !ok(x, z, 8)) continue; const e = 2, gx = wd(x - e, z) - wd(x + e, z), gz = wd(x, z - e) - wd(x, z + e), l = Math.hypot(gx, gz); if (l < 1) continue; building('hangar', x, z, faceZ(gx / l, gz / l), 1, { y: 0, gap: 14 }); n++; } }
  if (map.groynes) { const k = street('ostroga'); for (let x = T.x0 + 60; x < T.x1 - 60; x += 46) for (const d of [-1, 1]) { let z = d < 0 ? T.z0 + 30 : T.z1 - 30, hit = 0; for (let q = 0; q < 400; q++) { z -= d; if (T.terrainAt(x, z) > 0.4) { hit = 1; break; } } if (hit && rd(x, z) > 12) put(k, x, z, faceX(0, d), 1, { y: 0, collide: false }); } }
  if (T.hasWater && !map.city) for (let q = 0; q < 9000; q++) { const x = T.x0 + r() * (T.x1 - T.x0), z = T.z0 + r() * (T.z1 - T.z0), w = wd(x, z); if (map.reeds && w < 0.5 && w > -3.5 && rd(x, z) > hw + 2) put(nature('reeds'), x, z, r() * 6, 0.8 + r() * 0.6, { y: Math.max(T.terrainAt(x, z), -0.6) }); else if (!map.dune && w > -2.5 && w < 3 && r() < 0.35 && rd(x, z) > hw + 2.5) put(nature(snow ? 'rockSnow' : 'rock1'), x, z, r() * 6, 0.3 + r() * 0.7, { dy: -0.2 }); }

  // ---- limestone crags, bales
  if (map.limestone) { nature('crag1'); nature('crag2'); let n = 0; for (let q = 0; q < 2500 && n < 85; q++) { const x = T.x0 + 20 + r() * (T.x1 - T.x0 - 40), z = T.z0 + 20 + r() * (T.z1 - T.z0 - 40), d = rd(x, z), s = 0.55 + r() * 0.8; if (d < hw + 7 * s + 2 || (d > 60 && r() < 0.75) || !ok(x, z, 7 * s)) continue; put(r() < 0.5 ? 'crag1' : 'crag2', x, z, r() * 6, s, { dy: -0.6 }); take(x, z, 6.5 * s); n++; } }
  if (map.bales) { nature('bale'); for (let q = 0, n = 0; q < 900 && n < 70; q++) { const x = T.x0 + r() * (T.x1 - T.x0), z = T.z0 + r() * (T.z1 - T.z0), d = rd(x, z); if (d < hw + 9 || d > 80 || wd(x, z) < 12 || !ok(x, z, 1.5)) continue; put('bale', x, z, r() * 6); take(x, z, 1.5); n++; } }

  // ---- crags standing right over the road
  if (map.limestone) for (let i = 20; i < t.n; i += 22 + ((r() * 26) | 0)) { const s = r() < 0.5 ? 1 : -1; for (let k = 0, m = 2 + ((r() * 3) | 0); k < m; k++) { const S = (k ? 0.5 : 0.95) + r() * 0.7, [x, z] = side(wrap(i + k * 5, t.n), s * (hw + 5 + 7 * S + r() * 14)); if (!T.inside(x, z, 20) || rd(x, z) < hw + 3 + 6.5 * S || !ok(x, z, 5.5 * S)) continue; put(r() < 0.5 ? 'crag1' : 'crag2', x, z, r() * 6, S, { dy: -0.6, sy: 0.95 + r() * 0.5 }); take(x, z, 6 * S); } }

  // ---- vegetation: jittered grid with clearings
  const kinds = map.trees, pick = () => { let q = r(), i = 0; while (i < kinds.length - 1 && q > kinds[i][1]) { q -= kinds[i][1]; i++; } return kinds[i][0]; }; kinds.forEach((k) => nature(k[0]));
  const wr = Float32Array.from(t.x, (x, i) => wd(x, t.z[i])); world.waterView = wr.filter((d) => d < 75).length / t.n; // keep the view of the water open
  const STEP = 6.2, bush = map.dune ? 'bushSand' : map.leaves ? 'bushRed' : 'bushGreen', rocks = snow ? ['rockSnow'] : ['rock1', 'rock2'];
  for (let z = T.z0 + 6; z < T.z1 - 6; z += STEP) for (let x = T.x0 + 6; x < T.x1 - 6; x += STEP) {
    const X = x + (r() - 0.5) * STEP * 0.95, Z = z + (r() - 0.5) * STEP * 0.95, d = rd(X, Z), view = d < 56 && wr[Math.max(0, T.field(T.nearIdx, X, Z))] < 75 && wd(X, Z) < wr[Math.max(0, T.field(T.nearIdx, X, Z))] - 3; const q = r(); if (d < hw + 2.6 || wd(X, Z) < 3 || T.field(T.dirt, X, Z) > 0.35) continue;
    const n = T.noise.fbm(X * 0.009 + 5, Z * 0.009, 3) * 0.5 + 0.5, f = 1.35 * map.treeDensity * (smoothstep(0.34, 0.62, n) * 0.85 + 0.07) * (d < 60 ? 1 : d < 140 ? 0.62 : 0.4) * (d < hw + 5 ? 0.35 : 1) * (view ? 0.12 : 1);
    if (q < f) { if (!ok(X, Z, 1.6)) continue; const sl = Math.abs(T.terrainAt(X + 2, Z) - T.terrainAt(X - 2, Z)) + Math.abs(T.terrainAt(X, Z + 2) - T.terrainAt(X, Z - 2)); if (sl > 6.5) continue; const s = 0.72 + r() * 0.62; put(pick(), X, Z, r() * 6.28, s, { dy: -0.12, sy: 0.88 + r() * 0.3 }); T.shadeAt(X, Z, 2.3 * s, snow ? 0.16 : 0.3); if (d < 48 && !snow && !map.city) for (let u = 0; u < 3; u++) { const a = r() * 6.28, q = 0.9 + r() * 2.1, fx = X + Math.cos(a) * q, fz = Z + Math.sin(a) * q; if (rd(fx, fz) > hw + 1.6 && wd(fx, fz) > 1.5 && T.field(T.dirt, fx, fz) < 0.3) put(nature(map.dune ? 'paprocWydma' : map.leaves ? 'paprocSucha' : 'paproc'), fx, fz, r() * 6, 0.55 + r() * 0.5, { collide: false }); } take(X, Z, d < 40 ? 1.7 : 1.3); }
    else if (d < 65 && !map.city) { const e = r(); if (e < 0.035) { if (ok(X, Z, 1)) put(nature(rocks[(r() * rocks.length) | 0]), X, Z, r() * 6, 0.35 + r() * r() * 1.3, { dy: -0.18, collide: r() < 2 }); } else if (e < (snow ? 0.09 : d < 26 ? 0.2 : 0.13)) { if (ok(X, Z, 0.9)) put(nature(snow ? (r() < 0.5 ? 'twig' : 'snowdrift') : bush), X, Z, r() * 6, 0.6 + r() * 0.7, { dy: -0.08 }); } else if (map.flowers && e < (d < 26 ? 0.55 : 0.34) && ok(X, Z, 0.4)) put(nature('flowersMix'), X, Z, r() * 6, 1); }
  }
  // ---- road edge: tall grass on the verge, fallen leaves or petals on the carriageway, sand drifts
  const flat = (name, x, z, y, s) => { M.compose(P.set(x, y, z), Q.setFromUnitVectors(UP, T.normalAt(x, z, S)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.28)), S.set(s, s, s)); sc.add(name, M, tint(0.1)); };
  if (map.leaves || map.petals) { const k = nature(map.leaves ? 'liscie' : 'platki'); for (let i = 0; i < t.n; i++) for (let q = 0; q < 3; q++) { const u = 1 - r() * r() * 0.55, l = (r() < 0.5 ? 1 : -1) * (hw + 1.4) * u; if (t.bridge[i] || (map.petals && r() < 0.45)) continue; const [x, z] = side(i, l); flat(k, x, z, T.groundAt(x, z) + 0.012, 0.8 + r() * 0.5); } }
  if (!snow && !map.city) { const k = nature(map.dune ? 'trawaWydma' : map.leaves ? 'trawaSucha' : 'trawa'); for (let i = 0; i < t.n; i++) for (const s of [-1, 1]) for (let q = 0; q < (map.dune ? 2 : 3); q++) { const l = s * (hw + 1.7 + r() * r() * 9), [x, z] = side(i, l); if (t.bridge[i] || wd(x, z) < 1.5 || rd(x, z) < hw + 1.4 || T.field(T.dirt, x, z) > 0.3 || T.noise.noise(x * 0.045, z * 0.045) < (map.leaves ? -0.35 : -0.05)) continue; put(k, x, z, r() * 6, 0.42 + r() * 0.42); } }
  if (map.city) for (let i = 0; i < t.n; i += 8) for (const s of [-1, 1]) { const [x, z] = side(i, s * (hw + 2.6)); if (t.bridge[i] || r() < 0.55 || wd(x, z) < 2 || !ok(x, z, 1.2)) continue; put(pick(), x, z, r() * 6, 0.62 + r() * 0.2); take(x, z, 1.8); }

  world.smoke = smoke; world.lamps = lampList; world.beacons = beacons; world.wires = wires; world.streetDef = street;
}
