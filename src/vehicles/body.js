import * as THREE from 'three';
import { toCreasedNormals, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildSeated } from './models/driver.js';
import { GB } from '../props/builder.js';
import { frame, axles, RIMS } from './specs.js';
import { PB, rect, dense } from './panel.js';
import { buildPolonez } from './models/polonez.js';
import { buildMaluch } from './models/maluch.js';
import { buildKombi } from './models/kombi.js';
import { buildWarszawa } from './models/warszawa.js';
import { buildNysa, buildZuk } from './models/vans.js';
import { buildTarpan, buildHonker } from './models/offroad.js';
import { buildSyrena } from './models/syrena.js';

const MODELS = { polonez: buildPolonez, maluch: buildMaluch, syrena: buildSyrena, bosto: buildSyrena, kombi: buildKombi, fiat125p: buildKombi, warszawa: buildWarszawa, nysa: buildNysa, zuk: buildZuk, tarpan: buildTarpan, honker: buildHonker }; // cars traced panel by panel

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const poly = (pts, z) => { // pts sorted by falling z
  if (z >= pts[0][0]) return pts[0][1]; for (let i = 0; i < pts.length - 1; i++) if (z >= pts[i + 1][0]) { const [a, b] = [pts[i], pts[i + 1]]; return lerp(a[1], b[1], (a[0] - z) / (a[0] - b[0] || 1)); } return pts[pts.length - 1][1];
};

/** Triangle soup with a colour per face, smoothed later up to a crease angle. */
class Skin {
  constructor() { this.P = []; this.C = []; this.c = new THREE.Color(); }
  tri(a, b, d, col) { this.c.set(col); for (const p of [a, b, d]) { this.P.push(...p); this.C.push(this.c.r, this.c.g, this.c.b); } }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  both(a, b, c, d, col) { this.quad(d, c, b, a, col); const m = (p) => [-p[0], p[1], p[2]]; this.quad(m(a), m(b), m(c), m(d), col); } // left side as given, mirrored to the right
  build(angle) { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g = toCreasedNormals(g, angle); return g; }
}

const TRIM = 0x15171a, CHROME = 0xd8dde2, RUB = 0x1c1d20, SEAT = 0x4a3a30;

export function plateTexture(text) { const c = document.createElement('canvas'); c.width = 256; c.height = 56; const x = c.getContext('2d'); x.fillStyle = '#14161a'; x.fillRect(0, 0, 256, 56); x.strokeStyle = '#d9dce0'; x.lineWidth = 3; x.strokeRect(3, 3, 250, 50); x.fillStyle = '#eceef0'; x.font = '600 38px Inter, Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 30); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

export function buildBody(s, color, color2) {
  if (MODELS[s.id]) return MODELS[s.id](s, color, color2);
  const F = frame(s), { Z, Y } = F, hw = s.W / 2, [zf, zr] = axles(s), sill = Y(s.sill), Rr = !!s.round;
  const deck = s.deck.map(([x, y]) => [Z(x), Y(y)]), zN = deck[0][0], zT = deck[deck.length - 1][0], C = s.cab, zA = Z(C.a[0]), zB = Z(C.b[0]), zC = Z(C.c[0]), zD = Z(C.d[0]), yA = Y(C.a[1]), yD = Y(C.d[1]), yR = Y((C.b[1] + C.c[1]) / 2), yTop = Y(C.top), bw = hw * (s.van ? 0.965 : 0.93), rw = hw * C.w;
  const paint = new Skin(), matte = new GB(), chrome = new GB(), glass = new GB(), L = { head: new GB(), tail: new GB(), amber: new GB(), rev: new GB(), fog: new GB() };
  const two = s.two ? Y(s.two) : -1, col = (y, z) => (two > 0 && (y < two) ? color2 : color);
  const top = (z) => poly(deck, z), belt = (z) => (z > zA ? yA : z < zD ? yD : lerp(yA, yD, (zA - z) / (zA - zD)));
  const taper = (z) => { const a = (zN - z) / (s.van ? 0.34 : 0.7), b = (z - zT) / (s.van ? 0.2 : 0.55), q = (t, k) => (t < 1 ? 1 - k * (1 - t) ** 2 : 1); return q(a, s.van ? 0.1 : Rr ? 0.17 : 0.09) * q(b, Rr ? 0.13 : 0.06); };
  const ra = s.wr * s.arch, archY = (z) => { let y = sill; for (const w of [zf, zr]) { const d = Math.abs(z - w); if (d < ra) y = Math.max(y, s.wr + Math.sqrt(ra * ra - d * d)); } return y; };

  // --- lower body: lofted sections, clipped by the wheel arches
  const zs = new Set(); for (const d of deck) zs.add(d[0]); for (let i = 0; i <= 44; i++) zs.add(lerp(zN, zT, i / 44)); for (const w of [zf, zr]) { for (let i = 0; i <= 18; i++) zs.add(w + ra * Math.cos((i / 18) * Math.PI)); zs.add(w + ra * 1.004); zs.add(w - ra * 1.004); } zs.add(zA); zs.add(zD);
  const Zs = [...zs].filter((z) => z <= zN + 1e-6 && z >= zT - 1e-6).sort((a, b) => b - a).filter((z, i, a) => !i || a[i - 1] - z > 0.0015);
  const sec = Rr ? [[0.86, 0], [0.95, 0.1], [0.995, 0.34], [1, 0.58], [0.975, 0.8], [0.9, 0.94], [0.76, 1]] : [[0.91, 0], [0.975, 0.07], [0.998, 0.3], [1, 0.56], [0.985, 0.8], [0.955, 0.94], [0.88, 1]];
  const ring = (z) => { const yb = archY(z), yt = Math.max(top(z), sill + 0.1), w = hw * taper(z), H = yt - sill, open = z < zA - 0.001 && z > zD + 0.001, h0 = (y) => Math.max(y, yb); const r = sec.map(([a, b]) => [w * a, h0(Math.min(sill + H * b, yt)), z]); // fenders stand proud of the bonnet on the round cars
    const cr = open ? 0 : Rr ? 0.05 : 0.018, f = s.fenders && !open && z > zA ? 0.1 * ss(zA - 0.1, zf + 0.1, z) : 0; if (f) { r[5][1] -= f * 0.35; r[6][1] -= f * 0.9; } r.push([w * 0.42, yt + cr * 0.75, z], [0, yt + cr, z]); r.open = open; return r; };
  const rings = Zs.map(ring);
  for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1], n = a.open || b.open ? 6 : 8; for (let k = 0; k < n; k++) { const p = [a[k], a[k + 1], b[k + 1], b[k]]; if (Math.abs(p[0][1] - p[1][1]) + Math.abs(p[2][1] - p[3][1]) < 1e-5 && k < 6) continue; paint.both(p[0], p[1], p[2], p[3], col((p[0][1] + p[1][1] + p[2][1]) / 3, p[0][2])); } }
  for (const [r, f] of [[rings[0], 1], [rings[rings.length - 1], 0]]) for (let k = 0; k < 8; k++) { const a = r[k], b = r[k + 1], a0 = [0, a[1], a[2]], b0 = [0, b[1], b[2]], c = col((a[1] + b[1]) / 2); if (f) paint.both(a0, b0, b, a, c); else paint.both(a, b, b0, a0, c); }
  // arch lips + liners, floor pan
  for (const w of [zf, zr]) for (let i = 0; i < 18; i++) { const p = (k, r) => { const a = (k / 18) * Math.PI; return [w + r * Math.cos(a), s.wr + r * Math.sin(a)]; }; const [z0, y0] = p(i, ra), [z1, y1] = p(i + 1, ra), x = hw * taper(w); if (y0 < sill - 0.02 && y1 < sill - 0.02) continue; for (const q of [-1, 1]) { matte.quad([q * (x - 0.008), y0, z0], [q * (x - 0.008), y1, z1], [q * hw * 0.42, y1, z1], [q * hw * 0.42, y0, z0], 0x0b0c0e); const [z2, y2] = p(i, ra + 0.028), [z3, y3] = p(i + 1, ra + 0.028); paint[q > 0 ? 'quad' : 'quad'](...(q > 0 ? [[x + 0.012, y0, z0], [x + 0.012, y1, z1], [x + 0.004, y3, z3], [x + 0.004, y2, z2]] : [[-x - 0.004, y2, z2], [-x - 0.004, y3, z3], [-x - 0.012, y1, z1], [-x - 0.012, y0, z0]]), s.band || s.id === 'honker' ? TRIM : col(y0)); } }
  matte.box(hw * 1.6, 0.05, (zf - ra) - (zr + ra), 0, sill + 0.02, (zf + zr) / 2, 0x101114).box(hw * 0.8, 0.06, zN - zT - 0.25, 0, sill + 0.05, (zN + zT) / 2, 0x101114);
  for (const w of [zf, zr]) matte.beam([-s.tr / 2, s.wr, w], [s.tr / 2, s.wr, w], 0.07, 0x16171a); matte.beam([-0.3, sill - 0.03, zr + 0.6], [-0.36, sill - 0.05, zT - 0.03], 0.055, 0x3a3a3c);

  // --- cabin: roof, pillars, glass
  const at = (z, t) => { const z0 = lerp(zA, zB, t), z1 = lerp(zD, zC, t), zz = clamp(z, z1, z0), y = lerp(belt(clamp(zz, zD, zA)), yR, t), bulge = Math.sin(t * Math.PI) * 0.018; return [lerp(bw, rw, Math.pow(t, Rr ? 1.5 : 1.15)) + bulge - 0.0, y, zz]; };
  const wins = s.win.map(([a, b]) => [Z(a), Z(b)].sort((p, q) => q - p)), T0 = 0.05, T1 = s.van ? 0.86 : 0.93, cols = [...new Set([zA, zD, ...wins.flat()])].sort((p, q) => q - p), inWin = (z) => wins.some(([a, b]) => z < a && z > b);
  const strip = (z0, z1, t0, t1, c) => { const n = t1 - t0 > 0.5 ? 5 : 1; for (let i = 0; i < n; i++) { const u = lerp(t0, t1, i / n), v = lerp(t0, t1, (i + 1) / n); const a = at(z0, u), b = at(z0, v), d = at(z1, v), e = at(z1, u); if (a[2] - e[2] < 1e-4 && b[2] - d[2] < 1e-4) continue; paint.both(a, b, d, e, c); } };
  for (let i = 0; i < cols.length - 1; i++) {
    const [z0, z1] = [cols[i], cols[i + 1]]; if (!inWin((z0 + z1) / 2)) { strip(z0, z1, 0, 1, color); continue; } strip(z0, z1, 0, T0, color); strip(z0, z1, T1, 1, color);
    const n = 5, IN = 0.014, g = (z, t) => { const p = at(z, t); return [p[0] - IN, p[1], p[2]]; };
    // slanted front/rear edges leave a pillar of constant width
    const zf0 = (t) => Math.min(z0, lerp(zA, zB, t) - 0.055), zr0 = (t) => Math.max(z1, lerp(zD, zC, t) + (s.van ? 0.05 : 0.07));
    for (let k = 0; k < n; k++) { const u = lerp(T0, T1, k / n), v = lerp(T0, T1, (k + 1) / n), A = zf0(u), B = zf0(v), D = zr0(v), E = zr0(u); if (A <= E && B <= D) continue;
      for (const q of [1, -1]) { const m = (p) => [p[0] * q, p[1], p[2]], a = m(g(A, u)), b = m(g(B, v)), d = m(g(Math.min(D, B), v)), e = m(g(Math.min(E, A), u)); if (q > 0) glass.quad(a, b, d, e, 0xffffff); else glass.quad(e, d, b, a, 0xffffff); }
      paint.both(at(z0, u), at(z0, v), at(B, v), at(A, u), color); paint.both(at(E, u), at(D, v), at(z1, v), at(z1, u), color); }
    for (const q of [1, -1]) { const e = 0.008, m = (z, t) => { const p = at(z, t); return [(p[0] + 0.004) * q, p[1], p[2]]; }, fr = [m(zf0(T0), T0 - e), m(zf0(T1), T1 + e), m(Math.min(zr0(T1), zf0(T1)), T1 + e), m(zr0(T0), T0 - e)]; for (let k = 0; k < 4; k++) (s.bumper === 'chrome' && !s.van ? chrome : matte).beam(fr[k], fr[(k + 1) % 4], 0.017, s.bumper === 'chrome' && !s.van ? CHROME : RUB); }
  }
  // roof
  const rz = [zB + 0.05, zB, lerp(zB, zC, 0.06), lerp(zB, zC, 0.2), lerp(zB, zC, 0.5), lerp(zB, zC, 0.8), lerp(zB, zC, 0.94), zC, zC - 0.05], ry = (z) => { const u = clamp((zB - z) / (zB - zC), 0, 1); return yR + (yTop - yR) * Math.pow(Math.sin(Math.PI * lerp(0.13, 0.87, u)), 0.55); };
  const rs = rz.map((z, i) => { const e = i === 0 || i === rz.length - 1, y = e ? yR - 0.012 : ry(z), w = rw * (i <= 1 || i >= rz.length - 2 ? 0.985 : 1); return [[w, yR - 0.004, z], [w * 0.985, lerp(yR, y, 0.45), z], [w * 0.92, lerp(yR, y, 0.78), z], [w * 0.6, lerp(yR, y, 0.95), z], [0, y, z]]; });
  for (let i = 0; i < rs.length - 1; i++) for (let k = 0; k < 4; k++) paint.both(rs[i][k], rs[i][k + 1], rs[i + 1][k + 1], rs[i + 1][k], color);
  if (s.van) for (const q of [-1, 1]) matte.beam([q * (rw + 0.012), yR, zB], [q * (rw + 0.012), yR, zC], 0.022, color === 0 ? RUB : 0x55585a);
  // windscreen and tailgate: frame + glass, slightly curved in plan
  const screen = (z0, y0, z1, y1, w0, w1, dir, k, kw = 1) => { // from belt to roof
    const cv = 0.055 * dir, P = (u, t) => { const x = u * lerp(w0, w1, t); return [x, lerp(y0, y1, t), lerp(z0, z1, t) + cv * (1 - u * u)]; }, N = 6, m = 0.075, uu = 1 - m * 1.1, tb = 0.07 + (1 - k) * 0.42, tt = 0.92, uk = uu * kw;
    const q = (u0, u1, t0, t1, G, c) => { const p = [P(u0, t0), P(u1, t0), P(u1, t1), P(u0, t1)]; if (dir < 0) p.reverse(); G.quad(...p, c); };
    for (let i = 0; i < N; i++) { const a = lerp(-uk, uk, i / N), b = lerp(-uk, uk, (i + 1) / N); q(a, b, tb, tt, glass, 0xffffff); q(a, b, 0, tb, paint, color); q(a, b, tt, 1.0, paint, color); }
    for (const sg of [[-1, -uk], [uk, 1]]) q(sg[0], sg[1], 0, 1, paint, color);
    const f = [P(-uk, tb), P(uk, tb), P(uk, tt), P(-uk, tt)].map((p) => [p[0], p[1], p[2] + dir * 0.006]); for (let i = 0; i < 4; i++) { const a = f[i], b = f[(i + 1) % 4], M = i % 2 ? null : [0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + cv * 0.9], G = s.bumper === 'chrome' && !s.van ? chrome : matte, c = G === chrome ? CHROME : RUB; if (M) { G.beam(a, M, 0.02, c); G.beam(M, b, 0.02, c); } else G.beam(a, b, 0.02, c); }
    return P; };
  const ws = screen(zA, yA, zB, yR, bw * 0.985, rw * 0.985, 1, 1);
  if (s.id === 'nysa') matte.beam(ws(0, 0.08), ws(0, 0.92), 0.035, RUB);
  for (const x of [-0.42, 0.12]) { const a = ws(x, 0.03), b = ws(x + 0.44, 0.2); a[2] += 0.02; b[2] += 0.025; matte.beam(a, b, 0.013, RUB); }
  const rg = s.rearGlass; if (rg) screen(zD, yD, zC, yR, bw * 0.985, rw * 0.985, -1, rg, s.id === 'warszawa' ? 0.62 : 1); else paint.quad([-bw, yD, zD], [-rw, yR, zC], [rw, yR, zC], [bw, yD, zD], color);

  paint.both([bw * 1.005, yD - 0.012, zD + 0.12], [0, yD - 0.004, zD + 0.12], [0, yD - 0.004, Math.max(zT, zD - 0.12)], [bw * 0.99, yD - 0.012, Math.max(zT, zD - 0.12)], color);

  // --- interior and driver seat
  const fl = sill + 0.12, zs0 = Z(s.seat), sy = Math.min(yA - 0.36, yR - 0.98);
  const ia = [zA + 0.0, zD], IW = hw * 0.86; matte.box(IW * 2, 0.04, ia[0] - ia[1], 0, fl, (ia[0] + ia[1]) / 2, 0x1d1a18); for (const q of [-1, 1]) matte.quad([q * IW, fl, ia[0]], [q * IW, yA, ia[0]], [q * IW, yD, ia[1]], [q * IW, fl, ia[1]], 0x3a322c); matte.box(IW * 2, yA - fl, 0.05, 0, (yA + fl) / 2, zA - 0.02, 0x24211f).box(IW * 2, yD - fl, 0.05, 0, (yD + fl) / 2, zD + 0.04, 0x24211f);
  matte.box(IW * 1.96, 0.17, 0.3, 0, yA - 0.08, zA - 0.2, 0x1e1f22); // dashboard
  const sx = Math.min(0.36, hw * 0.47), seats = [[sx, zs0], [-sx, zs0]]; if (!s.box && !s.canvas) for (let z = zs0 - 0.85; z > zD + 0.45; z -= 0.85) seats.push([0.33, z], [-0.33, z]);
  for (const [x, z] of seats) matte.box(0.5, 0.14, 0.48, x, sy, z, SEAT).box(0.5, 0.56, 0.12, x, sy + 0.32, z - 0.27, SEAT, { rx: -0.16 });
  // --- outside details
  const side = (z, y) => { const yt = top(z), H = yt - sill, t = (y - sill) / H, w = hw * taper(z); let i = 0; while (i < 5 && sec[i + 1][1] < t) i++; return w * lerp(sec[i][0], sec[i + 1][0], clamp((t - sec[i][1]) / (sec[i + 1][1] - sec[i][1]), 0, 1)); };
  const doorLine = (z, y0, y1) => { for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { const a = lerp(y0, y1, i / 4), b = lerp(y0, y1, (i + 1) / 4); matte.beam([q * (side(z, a) + 0.001), a, z], [q * (side(z, b) + 0.001), b, z], 0.008, 0x0c0d0f); } };
  const doors = s.van ? [Z(s.win[0][0]) , Z(s.win[0][1])] : [Z(s.win[0][0] + 8), ...s.win.slice(0, s.win.length - (s.win.length > 2 ? 1 : 0)).map((w) => Z(w[1] + 6))];
  for (const z of doors) if (Math.abs(z - zf) > ra && Math.abs(z - zr) > ra * 0.98) doorLine(z, sill + 0.06, belt(z) - 0.01); else doorLine(z, archY(z) + 0.02, belt(z) - 0.01);
  for (const h of s.handles || []) for (const q of [-1, 1]) { const z = Z(h) + (Z(s.win[0][0]) > Z(s.win[0][1]) ? 0.1 : 0.1), y = belt(z) - 0.11; (s.bumper === 'chrome' ? chrome : matte).box(0.03, 0.028, 0.14, q * (side(z, y) + 0.016), y, z, s.bumper === 'chrome' ? CHROME : RUB); }
  if (s.line) for (const q of [-1, 1]) for (let i = 0; i < 26; i++) { const a = lerp(zN - 0.12, zT + 0.12, i / 26), b = lerp(zN - 0.12, zT + 0.12, (i + 1) / 26), y = Y(s.line); if (archY(a) > y || archY(b) > y || top(a) < y + 0.02 || top(b) < y + 0.02) continue; (s.bumper === 'chrome' ? chrome : matte).beam([q * (side(a, y) + 0.003), y, a], [q * (side(b, y) + 0.003), y, b], 0.014, s.bumper === 'chrome' ? CHROME : 0x22252a); }
  if (s.band) for (const q of [-1, 1]) for (let i = 0; i < 40; i++) { const a = lerp(zN - 0.04, zT + 0.04, i / 40), b = lerp(zN - 0.04, zT + 0.04, (i + 1) / 40), y0 = Y(s.band[1]), y1 = Y(s.band[0]); if (archY((a + b) / 2) > y0 + 0.02) continue; const p = [[q * (side(a, y0) + 0.012), y0, a], [q * (side(a, y1) + 0.012), y1, a], [q * (side(b, y1) + 0.012), y1, b], [q * (side(b, y0) + 0.012), y0, b]]; if (q < 0) p.reverse(); matte.quad(...p, TRIM); }
  for (const q of [-1, 1]) { const z = zA - (s.van || s.id === 'tarpan' ? -0.02 : 0.2), y = yA + (s.van || s.id === 'tarpan' ? 0.2 : 0.07), x = q * (bw + (s.van ? 0.13 : 0.1)), big = s.van || s.id === 'tarpan'; matte.beam([q * bw * 0.98, y - 0.05, z - 0.02], [x, y, z], 0.018, RUB); const G = s.round && !big ? chrome : matte; G.box(big ? 0.13 : 0.15, big ? 0.24 : 0.1, 0.055, x + q * 0.05, y + 0.02, z, G === chrome ? CHROME : RUB); chrome.box(big ? 0.11 : 0.13, big ? 0.2 : 0.08, 0.006, x + q * 0.05, y + 0.02, z - 0.031, 0x9fb0bd); }

  // --- faces: [x, y] in metres on the front, read off the front views
  const zF = (y) => { let z = zN; for (let i = 0; i < deck.length - 1; i++) if (deck[i][1] <= y && deck[i + 1][1] >= y && deck[i][0] > zA) { z = lerp(deck[i][0], deck[i + 1][0], (y - deck[i][1]) / (deck[i + 1][1] - deck[i][1] || 1)); break; } return z; };
  const curveF = (x, y) => { const z = zF(y); let zz = z; for (let i = 0; i < 24; i++) { if (hw * taper(zz) * 0.97 >= Math.abs(x)) break; zz -= 0.02; } return zz; };
  const round = (G, x, y, r, c, rim = CHROME, z = curveF(x, y)) => { chrome.cyl(r * 1.16, r * 1.24, 0.07, 18, x, y, z - 0.005, rim, { rx: Math.PI / 2 }); G.cyl(r * 0.8, r, 0.03, 18, x, y, z + 0.043, c, { rx: Math.PI / 2 }); };
  const rect = (G, x, y, w, h, c, z = curveF(x, y), d = 0.05, rim = TRIM) => { if (rim !== null) matte.box(w + 0.025, h + 0.025, d, x, y, z - 0.004, rim); G.box(w, h, d, x, y, z + 0.008, c); };
  const WHITE = 0xf4f0e2, AMB = 0xff8a1a, RED = 0xb8140c, pair = (f) => { f(1); f(-1); };
  const bump = (y, z, f, w = hw * 0.99, h = 0.1, black) => { const G = black ? matte : chrome, c = black === 2 ? color : black ? TRIM : CHROME, n = 8; for (let i = 0; i < n; i++) { const u0 = -1 + (2 * i) / n, u1 = -1 + (2 * (i + 1)) / n, q = (u) => [u * w, y, z + f * (0.075 - 0.13 * u ** 4)]; if (black === 2) { const a = q(u0), b = q(u1); const p = (v, dy, dz) => [v[0], v[1] + dy, v[2] + f * dz]; const A = [p(a, -h / 2, 0.02), p(b, -h / 2, 0.02), p(b, h / 2, 0.02), p(a, h / 2, 0.02)]; if (f < 0) A.reverse(); paint.quad(...A, c); const B = [p(a, h / 2, 0.02), p(b, h / 2, 0.02), p(b, h / 2, -0.09), p(a, h / 2, -0.09)]; if (f < 0) B.reverse(); paint.quad(...B, c); } else G.beam(q(u0), q(u1), 0.05, c, { rh: h }); } if (black !== 2) pair((q) => G.beam([q * w, y, z - f * 0.055], [q * (w + 0.004), y, z - f * 0.34], 0.05, c, { rh: h })); };
  const overr = (y, z, f, x, r = 1) => pair((q) => { chrome.box(0.055, 0.2, 0.06, q * x, y + 0.01, z + f * 0.115, CHROME); if (r) matte.box(0.035, 0.18, 0.03, q * x, y + 0.01, z + f * 0.15, RUB); });
  const slats = (x0, x1, y0, y1, n, z, c, vert) => { matte.box(x1 - x0, y1 - y0, 0.03, (x0 + x1) / 2, (y0 + y1) / 2, z + 0.0, 0x0a0b0c); for (let i = 0; i <= n; i++) { const t = i / n; (c === CHROME ? chrome : matte).box(vert ? 0.012 : x1 - x0, vert ? y1 - y0 : 0.012, 0.03, vert ? lerp(x0, x1, t) : (x0 + x1) / 2, vert ? (y0 + y1) / 2 : lerp(y0, y1, t), z + 0.012, c); } };
  const plates = []; const plate = (y, z, f, x = 0) => plates.push([x, y, z, f]);
  const oval = (w, h, y, z, seg = 26) => { for (let i = 0; i < seg; i++) { const p = (k) => { const a = (k / seg) * 6.2832; return [Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.7) * w, y + Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 0.75) * h]; }; const a = p(i), b = p(i + 1); matte.tri([0, y, z + 0.03], [...a, z + 0.012 - 0.05 * (a[0] / w) ** 2], [...b, z + 0.012 - 0.05 * (b[0] / w) ** 2], 0x101214); chrome.beam([...a, z + 0.024 - 0.05 * (a[0] / w) ** 2], [...b, z + 0.024 - 0.05 * (b[0] / w) ** 2], 0.022, CHROME); } };
  const bars = (w, h, y, z, nx, ny) => { for (let i = -nx; i <= nx; i++) { const x = (i / (nx + 0.6)) * w, hh = h * Math.pow(1 - Math.pow(Math.abs(x / w), 2.6), 0.42); chrome.box(0.009, hh * 2, 0.02, x, y, z + 0.034 - 0.05 * (x / w) ** 2, 0xb9bfc5); } for (let k = -ny; k <= ny; k++) { const v = k / (ny + 1), ww = w * Math.pow(1 - Math.abs(v) ** 2.6, 0.42); for (const q of [-1, 1]) chrome.beam([0, y + v * h, z + 0.036], [q * ww, y + v * h, z + 0.036 - 0.05 * (ww / w) ** 2], 0.011, 0xc4cad0); } };

  switch (s.face) {
    case 'fiat125': { const y = 0.62, z = zF(y); matte.box(1.36, 0.19, 0.03, 0, y, z + 0.002, TRIM); slats(-0.29, 0.29, y - 0.085, y + 0.085, 7, z + 0.01, 0x3a3e44); pair((q) => { round(L.head, q * 0.555, y, 0.074, WHITE, CHROME, z + 0.012); round(L.head, q * 0.385, y, 0.074, WHITE, CHROME, z + 0.012); rect(L.amber, q * 0.71, y, 0.085, 0.16, AMB, z - 0.03, 0.1); }); chrome.box(0.05, 0.08, 0.02, 0, y, z + 0.04, 0xb8302a); bump(0.41, zN, 1); overr(0.41, zN, 1, 0.43); plate(0.3, zN + 0.09, 1); break; }
    case 'maluch': { const y = 0.63, z = zF(y); pair((q) => { rect(L.head, q * 0.47, y, 0.2, 0.15, WHITE, z - 0.005, 0.06, 0x2a2c30); rect(L.amber, q * 0.47, 0.475, 0.16, 0.055, AMB, zF(0.475) - 0.012); }); chrome.box(0.05, 0.08, 0.02, 0, y - 0.01, z + 0.012, 0x9a2a24); bump(0.375, zN, 1, hw * 0.98, 0.08); break; }
    case 'polonez': { const y = 0.655, z = zF(y); matte.box(1.42, 0.24, 0.05, 0, y, z, TRIM); slats(-0.3, 0.3, y - 0.085, y + 0.085, 6, z + 0.03, 0x363a40); chrome.cyl(0.045, 0.045, 0.02, 14, 0, y, z + 0.06, CHROME, { rx: Math.PI / 2 }); pair((q) => { round(L.head, q * 0.59, y, 0.076, WHITE, 0x70757a, z + 0.02); round(L.head, q * 0.415, y, 0.076, WHITE, 0x70757a, z + 0.02); rect(L.amber, q * 0.735, y, 0.07, 0.13, AMB, z - 0.05, 0.12); rect(L.fog, q * 0.55, 0.325, 0.16, 0.085, 0xf6f0d8, zN + 0.02, 0.06); }); bump(0.48, zN, 1, hw, 0.2, 1); plate(0.32, zN + 0.075, 1); break; }
    case 'syrena': { const z = zF(0.49); pair((q) => { round(L.head, q * 0.58, 0.685, 0.105, WHITE, CHROME, curveF(q * 0.6, 0.68) + 0.03); round(L.amber, q * 0.575, 0.455, 0.045, AMB, CHROME, curveF(q * 0.6, 0.455) + 0.01); }); oval(0.44, 0.115, 0.49, z + 0.01); bars(0.42, 0.105, 0.49, z + 0.01, 10, 2); chrome.box(0.05, 0.05, 0.03, 0, 0.71, zF(0.71) + 0.01, CHROME); chrome.beam([0, 0.75, zF(0.75)], [0, yA + 0.01, zA + 0.05], 0.016, CHROME); bump(0.325, zN, 1, hw * 0.97, 0.08); overr(0.33, zN, 1, 0.4, 0); plate(0.29, zN + 0.12, 1); break; }
    case 'warszawa': { const z = zF(0.55); pair((q) => { round(L.head, q * 0.665, 0.78, 0.115, WHITE, CHROME, curveF(q * 0.69, 0.78) + 0.03); round(L.amber, q * 0.67, 0.555, 0.05, 0xf2e2b8, CHROME, curveF(q * 0.69, 0.55) + 0.01); }); oval(0.55, 0.125, 0.55, z + 0.02); bars(0.53, 0.11, 0.55, z + 0.02, 12, 1); chrome.beam([-0.6, 0.6, z - 0.03], [0, 0.625, z + 0.08], 0.04, CHROME).beam([0.6, 0.6, z - 0.03], [0, 0.625, z + 0.08], 0.04, CHROME).beam([-0.22, 0.83, zF(0.83) + 0.01], [0.22, 0.83, zF(0.83) + 0.01], 0.022, CHROME); chrome.box(0.06, 0.07, 0.03, 0, 0.92, zF(0.92) + 0.02, CHROME); bump(0.375, zN, 1, hw * 0.99, 0.1); overr(0.4, zN, 1, 0.3, 0); plate(0.37, zN + 0.14, 1); break; }
    case 'nysa': { const y = 0.8, z = zF(y); paint.quad([-0.44, 0.5, z + 0.004], [0.44, 0.5, z + 0.004], [0.44, 0.98, zF(0.98) + 0.006], [-0.44, 0.98, zF(0.98) + 0.006], color); pair((q) => { round(L.head, q * 0.64, y, 0.108, WHITE, CHROME, z + 0.0); round(L.amber, q * 0.64, 0.585, 0.045, AMB, CHROME, zF(0.585) - 0.01); }); oval(0.375, 0.13, y, z + 0.0); bars(0.36, 0.115, y, z + 0.0, 12, 3); bump(0.44, zN, 1, hw * 0.98, 0.08); plate(0.33, zN + 0.05, 1); break; }
    case 'zuk': { const y = 0.84, z = zF(y); pair((q) => { round(L.head, q * 0.575, y, 0.1, WHITE, 0xaab4ba, z + 0.0); round(L.amber, q * 0.62, 0.62, 0.04, AMB, 0x777c80, zF(0.62) - 0.01); }); for (let i = 0; i < 6; i++) matte.box(i < 2 ? 1.16 : 0.8, 0.026, 0.02, 0, 0.98 - i * 0.046, zF(0.98 - i * 0.046) + 0.004, 0x0d0e10); matte.box(0.36, 0.035, 0.02, 0, 1.03, zF(1.03) + 0.006, 0x20242a); chrome.beam([-0.05, 1.27, zF(1.2) - 0.03], [0, 1.17, zF(1.17) + 0.012], 0.018, CHROME).beam([0.05, 1.27, zF(1.2) - 0.03], [0, 1.17, zF(1.17) + 0.012], 0.018, CHROME); bump(0.5, zN, 1, hw * 0.98, 0.17, 2); plate(0.44, zN + 0.12, 1); break; }
    case 'tarpan': { const y = 0.905, z = zF(y); matte.box(1.12, 0.25, 0.03, 0, y, z, TRIM); slats(-0.45, 0.45, y - 0.1, y + 0.1, 8, z + 0.01, 0x33373b); pair((q) => { round(L.head, q * 0.62, y, 0.098, WHITE, 0x8a9094, z - 0.005); rect(L.amber, q * 0.66, 0.71, 0.16, 0.055, AMB, zF(0.71) - 0.012); }); bump(0.58, zN, 1, hw * 0.98, 0.14, 1); plate(0.58, zN + 0.115, 1); break; }
    case 'honker': { const y = 1.0, z = zF(y); slats(-0.42, 0.42, y - 0.12, y + 0.12, 8, z + 0.0, 0x4a5236, true); pair((q) => { round(L.head, q * 0.66, y, 0.095, WHITE, 0x33372c, z - 0.0); round(L.amber, q * 0.72, 0.8, 0.042, AMB, 0x33372c, zF(0.8) - 0.02); matte.beam([q * 0.36, 0.52, zN + 0.2], [q * 0.36, 1.14, zN + 0.22], 0.045, TRIM).beam([q * 0.36, 1.14, zN + 0.22], [q * 0.8, 1.06, zN + 0.06], 0.045, TRIM).beam([q * 0.8, 1.06, zN + 0.06], [q * 0.8, 0.86, zN + 0.06], 0.045, TRIM).beam([q * 0.8, 0.86, zN + 0.06], [q * 0.36, 0.84, zN + 0.21], 0.045, TRIM); rect(L.fog, q * 0.22, 0.79, 0.13, 0.09, 0xf6f0d8, zN + 0.2, 0.06); }); matte.beam([-0.36, 1.14, zN + 0.22], [0.36, 1.14, zN + 0.22], 0.045, TRIM); bump(0.6, zN + 0.04, 1, hw * 0.98, 0.16, 1); matte.cyl(0.055, 0.055, 0.34, 10, 0, 0.7, zN + 0.16, 0x4c4f52, { rz: Math.PI / 2 }); plate(0.5, zN + 0.12, 1); break; }
  }
  const zb = (y) => { let z = zT; for (let i = 0; i < deck.length - 1; i++) if (deck[i][1] >= y && deck[i + 1][1] <= y && deck[i][0] < zD + 0.3) { z = lerp(deck[i][0], deck[i + 1][0], (deck[i][1] - y) / (deck[i][1] - deck[i + 1][1] || 1)); break; } return z; };
  const tl = (x, y, w, h, z = zb(y), split = 1) => pair((q) => { rectR(L.tail, q * x, y - (split ? h * 0.17 : 0), w, h * (split ? 0.66 : 1), RED, z); if (split) { L.amber.box(w, h * 0.32, 0.06, q * x, y + h * 0.33, z - 0.016, AMB); } });
  const rectR = (G, x, y, w, h, c, z) => { matte.box(w + 0.025, h + 0.025, 0.05, x, y, z + 0.004, TRIM); G.box(w, h, 0.06, x, y, z - 0.016, c); };
  const flipZ = (z) => z - 0.016;
  switch (s.tail) {
    case 'kombi': tl(0.68, 0.69, 0.1, 0.25, flipZ(zb(0.69))); pair((q) => L.rev.box(0.07, 0.045, 0.03, q * 0.2, 0.33, zT - 0.05, WHITE)); bump(0.42, zT, -1); overr(0.42, zT, -1, 0.5); plate(0.68, zb(0.68) - 0.02, -1); break;
    case 'maluch': tl(0.575, 0.575, 0.105, 0.22, flipZ(zb(0.575))); pair((q) => { for (let i = 0; i < 9; i++) matte.box(0.012, 0.1, 0.02, q * (0.12 + i * 0.034), 0.735, zb(0.735) - 0.004, 0x0c0d0f, { rx: 0.2 }); L.rev.box(0.08, 0.035, 0.03, q * 0.3, 0.29, zT - 0.03, WHITE); }); bump(0.375, zT, -1, hw * 0.98, 0.08); plate(0.6, zb(0.6) - 0.015, -1); break;
    case 'polonez': pair((q) => { rectR(L.tail, q * 0.52, 0.7, 0.4, 0.09, RED, flipZ(zb(0.7))); L.amber.box(0.22, 0.075, 0.05, q * 0.61, 0.785, flipZ(zb(0.785)), AMB); L.rev.box(0.15, 0.075, 0.05, q * 0.41, 0.785, flipZ(zb(0.785)), WHITE); }); bump(0.48, zT, -1, hw, 0.22, 1); plate(0.73, zb(0.73) - 0.02, -1); break;
    case 'syrena': tl(0.62, 0.57, 0.08, 0.2, zb(0.57) + 0.075); L.rev.cyl(0.035, 0.035, 0.04, 12, -0.4, 0.5, zb(0.5) - 0.01, WHITE, { rx: Math.PI / 2 }); bump(0.325, zT, -1, hw * 0.95, 0.08); overr(0.34, zT, -1, 0.42, 0); plate(0.48, zb(0.48) - 0.02, -1); break;
    case 'warszawa': tl(0.66, 0.57, 0.14, 0.1, zb(0.57) + 0.07, 0); L.rev.cyl(0.03, 0.03, 0.04, 12, 0, 0.6, zb(0.6) - 0.01, WHITE, { rx: Math.PI / 2 }); chrome.beam([-0.16, 0.78, zb(0.78) - 0.02], [0.16, 0.78, zb(0.78) - 0.02], 0.03, CHROME); bump(0.375, zT, -1, hw * 0.96, 0.1); overr(0.4, zT, -1, 0.44, 0); plate(0.48, zb(0.48) - 0.03, -1); break;
    case 'van': tl(hw - 0.14, s.id === 'bosto' ? 0.62 : 0.8, 0.09, 0.25, flipZ(zb(0.7))); L.rev.box(0.1, 0.045, 0.03, -0.45, 0.53, zT - 0.02, WHITE); matte.beam([0, sill + 0.08, zT - 0.002], [0, yD, zb(yD - 0.02) - 0.004], 0.01, 0x0c0d0f); pair((q) => (s.bumper === 'chrome' ? chrome : paint.quad ? chrome : chrome).box(0.42, 0.08, 0.06, q * (hw - 0.26), sill + 0.02, zT - 0.03, CHROME)); plate(0.55, zT - 0.02, -1, s.id === 'bosto' ? 0.25 : 0); break;
    case 'pickup': tl(0.76, 0.92, 0.1, 0.3, flipZ(zb(0.9))); L.rev.box(0.1, 0.045, 0.03, -0.5, 0.58, zT - 0.1, WHITE); bump(0.6, zT, -1, hw * 0.96, 0.12, 1); plate(0.6, zT - 0.115, -1); matte.beam([-0.62, 0.78, zT - 0.012], [0.62, 0.78, zT - 0.012], 0.012, RUB).beam([-0.62, 1.03, zT - 0.012], [0.62, 1.03, zT - 0.012], 0.012, RUB); break;
    case 'honker': bump(0.6, zT, -1, hw * 0.97, 0.16, 1); pair((q) => { L.tail.box(0.14, 0.085, 0.04, q * 0.7, 0.6, zT - 0.115 + 0.05, RED); L.amber.box(0.09, 0.085, 0.04, q * 0.56, 0.6, zT - 0.12, AMB); L.rev.box(0.08, 0.085, 0.04, q * 0.46, 0.6, zT - 0.12, WHITE); }); plate(0.78, zT - 0.02, -1, 0.68); matte.box(0.26, 0.34, 0.14, 0.68, 1.03, zT - 0.05, 0x4c5438); break;
  }
  // --- superstructures
  const shell = (z0, z1, y0, y1, w, crown, c, G) => { const e = 0.05, R = [[0, 0.93], [e, 1], [z0 - z1 - e, 1], [z0 - z1, 0.96]].map(([d, k]) => { const z = z0 - d, W = w * (0.985 + 0.015 * k), yt = y1 - (1 - k) * 0.35; return [[W, y0, z], [W, lerp(y0, yt, 0.5), z], [W * 0.985, yt - 0.14, z], [W * 0.94, yt - 0.05, z], [W * 0.6, yt - crown * 0.2, z], [0, yt, z]]; }); for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) G.both(R[i][k], R[i][k + 1], R[i + 1][k + 1], R[i + 1][k], c); for (const [r, f] of [[R[0], 1], [R[3], 0]]) for (let k = 0; k < 5; k++) { const a = r[k], b = r[k + 1], a0 = [0, a[1], a[2]], b0 = [0, b[1], b[2]]; if (f) G.both(a0, b0, b, a, c); else G.both(a, b, b0, a0, c); } };
  if (s.box) { const b = s.box, z0 = Z(b.z0), z1 = Z(b.z1), y0 = Y(b.y0) - 0.02, y1 = Y(b.y1), w = hw * b.w; shell(z0, z1, y0, y1, w, 0.08, color, paint); for (let i = 0; i < b.ribs; i++) pair((q) => { const y = y0 + 0.12 + i * 0.075; paint.both([w + 0.009, y - 0.012, z0 - 0.15], [w + 0.009, y + 0.012, z0 - 0.15], [w + 0.009, y + 0.012, z1 + 0.15], [w + 0.009, y - 0.012, z1 + 0.15], color); }); pair((q) => { matte.box(0.4, 0.5, 0.02, q * 0.3, lerp(y0, y1, 0.55), z1 - 0.004, RUB); glass.box(0.36, 0.46, 0.012, q * 0.3, lerp(y0, y1, 0.55), z1 - 0.016, 0xffffff); }); matte.beam([0, y0, z1 - 0.004], [0, y1 - 0.12, z1 - 0.004], 0.012, 0x0c0d0f); }
  if (s.canvas) { const b = s.canvas, z0 = Z(b.z0), z1 = Z(b.z1), y0 = Y(b.y0), y1 = Y(b.y1), w = hw * 0.985, c = 0x7d7458; const SK = new Skin(), n = 13; const sect = (i) => { const z = lerp(z0, z1, i / n), rib = i % 4 === 0 ? 0 : -0.02 - 0.012 * Math.sin(i * 2.3), e = i === 0 || i === n ? -0.03 : 0; return [[w, y0 - 0.02, z], [w - 0.012 + rib, lerp(y0, y1, 0.4), z], [w * 0.985 + rib, y1 - 0.26, z], [w * 0.9 + rib, y1 - 0.12 + e, z], [w * 0.45, y1 - 0.03 + rib * 1.6 + e, z], [0, y1 + rib + e, z]]; }; for (let i = 0; i < n; i++) { const a = sect(i), d = sect(i + 1); for (let k = 0; k < 5; k++) SK.both(a[k], a[k + 1], d[k + 1], d[k], (i + k) % 3 ? c : 0x857c60); } for (const [r, f] of [[sect(0), 1], [sect(n), 0]]) for (let k = 0; k < 5; k++) { const a = r[k], b2 = r[k + 1], a0 = [0, a[1], a[2]], b0 = [0, b2[1], b2[2]]; if (f) SK.both(a0, b0, b2, a, c); else SK.both(a, b2, b0, a0, 0x776e53); } const g = SK.build(0.6); g.canvas = 1; matte.canvas = g; for (let i = 0; i <= 8; i++) pair((q) => matte.box(0.02, 0.05, 0.03, q * (w + 0.006), y0 - 0.0, lerp(z0 - 0.05, z1 + 0.05, i / 8), 0xb8a878)); }
  const rack = s.rack && { z0: Z(s.rack.z0), z1: Z(s.rack.z1), y: yTop + 0.07, w: rw * 0.86 };
  if (rack) { const { z0, z1, y, w } = rack, c = s.bumper === 'chrome' && !s.van ? 0x9aa0a6 : TRIM, G = matte; pair((q) => { G.beam([q * w, y, z0], [q * w, y, z1], 0.028, c).beam([q * w, y + 0.11, z0], [q * w, y + 0.11, z1], 0.02, c); for (const t of [0.08, 0.5, 0.92]) G.beam([q * w, y + 0.11, lerp(z0, z1, t)], [q * (rw * 0.97), yR, lerp(z0, z1, t)], 0.022, c); }); for (let i = 0; i <= 6; i++) G.beam([-w, y, lerp(z0, z1, i / 6)], [w, y, lerp(z0, z1, i / 6)], 0.024, i % 6 ? 0x7d5f40 : c); for (const z of [z0, z1]) G.beam([-w, y + 0.11, z], [w, y + 0.11, z], 0.02, c); }
  if (s.spare) { const y = 1.12, z = zT - 0.17; matte.add(new THREE.TorusGeometry(0.275, 0.1, 10, 22), 0, y, z, 0x17181a, { smooth: 1 }).cyl(0.2, 0.2, 0.1, 16, 0, y, z, 0x4e563c, { rx: Math.PI / 2 }).cyl(0.07, 0.07, 0.14, 10, 0, y, z - 0.02, 0x22241c, { rx: Math.PI / 2 }); }
  if (s.snorkel) matte.beam([-hw * 0.96, 1.2, zA + 0.35], [-hw * 1.0, 1.32, zA + 0.05], 0.085, TRIM).beam([-hw * 1.0, 1.3, zA + 0.05], [-hw * 0.93, yR + 0.08, zB + 0.04], 0.075, TRIM).box(0.13, 0.17, 0.17, -hw * 0.93, yR + 0.12, zB + 0.06, TRIM);
  if (s.hatch) paint.both([0.32, yTop + 0.03, 0.1], [0, yTop + 0.055, 0.1], [0, yTop + 0.055, -0.55], [0.32, yTop + 0.03, -0.55], color);
  if (s.id === 'polonez') matte.box(0.5, 0.03, 0.16, 0, top(zA + 0.32) + 0.028, zA + 0.32, TRIM);

  return { geo: { paint: paint.build(0.62), matte: matte.build(), canvas: matte.canvas, chrome: chrome.build(), glass: glass.build(), head: L.head.build(), tail: L.tail.build(), amber: L.amber.build(), rev: L.rev.build(), fog: L.fog.build() }, plates, rack, seat: [sx, sy, zs0, fl], dash: [zA, yA], eye: [sx, Math.min(sy + 0.72, yR - 0.13), zs0 + 0.02], zN, zT, bed: s.canvas ? { y: Y(s.canvas.y0) - 0.3, z0: Z(s.canvas.z0), z1: Z(s.canvas.z1) } : null };
}

/** Pressed steel wheel with eight slots, five bolts and a real tyre profile. */
function slottedWheel(s) {
  const g = new PB(), r = s.wr, w = s.tw || 0.19, R = r * (s.rimR || 0.655), ST = 0x888c8e, ST2 = 0x6f7375, n = 48, p = (q, a) => [q[0], q[1] * Math.cos(a), q[1] * Math.sin(a)];
  const lathe = (prof, col, seg = n, hide) => { for (let k = 0; k < prof.length - 1; k++) { const a = prof[k], b = prof[k + 1], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, N = [-d[1] / l, d[0] / l]; for (let i = 0; i < seg; i++) { if (hide && hide(k, i)) continue; const t = (i / seg) * 6.28319, u = ((i + 1) / seg) * 6.28319, c = typeof col === 'function' ? col(k, i) : col, nn = (x) => { const v = [N[0], N[1] * Math.cos(x), N[1] * Math.sin(x)]; return v; }; g.quad(p(a, t), p(b, t), p(b, u), p(a, u), [nn(t), nn(t), nn(u), nn(u)], c); } } };
  // tyre, listed so that normals point outwards: inner side -> tread -> outer side
  const T = [[-w * 0.4, R * 0.98], [-w * 0.5, r * 0.82], [-w * 0.46, r * 0.95], [-w * 0.38, r * 0.99], [-w * 0.22, r], [-w * 0.2, r * 0.985], [-w * 0.16, r * 0.985], [-w * 0.14, r], [w * 0.14, r], [w * 0.16, r * 0.985], [w * 0.2, r * 0.985], [w * 0.22, r], [w * 0.38, r * 0.99], [w * 0.46, r * 0.95], [w * 0.505, r * 0.83], [w * 0.495, r * 0.76], [w * 0.45, R * 1.03], [w * 0.4, R]];
  lathe(T, (k, i) => (k >= 3 && k <= 11 ? (i % 2 ? 0x151617 : 0x1b1c1e) : k === 13 ? 0x222326 : 0x1c1d1f), 60);
  if (s.rim === 'steel5') { // plain pressed steel wheel, five nuts, open dark hub
    const m = (f) => new THREE.Color(s.disc || 0x9c968a).multiplyScalar(f).getHex(); lathe([[w * 0.38, R], [w * 0.46, R * 1.02], [w * 0.47, R * 0.985], [w * 0.42, R * 0.95], [w * 0.34, R * 0.91], [w * 0.2, R * 0.85], [w * 0.17, R * 0.79], [w * 0.27, R * 0.72], [w * 0.33, R * 0.63], [w * 0.32, R * 0.55], [w * 0.23, R * 0.49], [w * 0.215, R * 0.001]], (k) => m([0.95, 1.15, 1.1, 0.85, 0.7, 0.5, 0.62, 0.95, 1.12, 0.8, 0.98][k]), 40);
    const nh = s.slits || 12, hw = s.slits ? 0.3 : 0.07; for (let i = 0; i < nh; i++) { const a = (i * 6.2832) / nh; g.patch((x, y) => p([w * (s.slits ? 0.28 : 0.18 + (0.86 - y) * 0.5), y * R], a + x), dense(rect(-hw, s.slits ? 0.66 : 0.775, hw, s.slits ? 0.79 : 0.815, 0.02, 3), 0.1, true), 0x101110, { h: 0.004, eps: 0.002 }); }
    const b = new GB(); b.cyl(R * 0.155, R * 0.175, 0.05, 20, w * 0.215 + 0.02, 0, 0, 0x2b2c2c, { rz: -Math.PI / 2, smooth: 1 }).cyl(R * 0.07, R * 0.08, 0.02, 14, w * 0.215 + 0.052, 0, 0, 0x3a3b3b, { rz: -Math.PI / 2, smooth: 1 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28319 + (s.id === 'honker' ? 0.3 : 0); b.cyl(R * 0.055, R * 0.066, 0.03, 6, w * 0.215 + 0.012, Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33, 0x4a4843, { rz: -Math.PI / 2 }); } b.box(0.02, 0.018, 0.012, w * 0.45, R * 0.93, 0, 0x17181a); if (s.tread) for (let i = 0; i < 26; i++) for (const q of [-1, 1]) { const a = ((i + (q > 0 ? 0.5 : 0)) * 6.2832) / 26; b.box(w * 0.3, 0.02, 0.05, q * w * 0.2, Math.cos(a) * (s.wr - 0.006), Math.sin(a) * (s.wr - 0.006), 0x191a1b, { rx: a }); } return g.take(b).build();
  }
  if (s.rim === 'cap') { // painted disc with a bright hub cap
    const c1 = s.disc || 0xcfc6ad, c2 = new THREE.Color(c1).multiplyScalar(0.72).getHex(), c = s.capR || 0.56; lathe([[w * 0.38, R], [w * 0.46, R * 1.02], [w * 0.47, R * 0.985], [w * 0.42, R * 0.95], [w * 0.36, R * 0.9], [w * 0.2, R * 0.84], [w * 0.17, R * 0.76], [w * 0.24, R * 0.66], [w * 0.26, R * 0.5]], (k) => (k === 4 || k === 5 ? c2 : c1));
    const ns = s.slits ?? 4; for (let i = 0; i < ns; i++) { const a = (i * 6.2832) / ns + 0.5; g.patch((x, y) => p([w * (0.2 + (0.84 - y) * 0.2), y * R], a + x), rect(-0.2, 0.74, 0.2, 0.8, 0.03, 3), 0x17181a, { h: 0.004, eps: 0.002 }); }
    lathe([[w * 0.2, R * c * 1.02], [w * 0.3, R * c], [w * 0.4, R * c * 0.93], [w * 0.5, R * c * 0.72], [w * 0.55, R * c * 0.45], [w * 0.565, R * c * 0.3], [w * 0.535, R * c * 0.26], [w * 0.56, R * c * 0.001]], (k) => [0x74797d, 0x8f969a, 0xa9b0b4, 0xbcc3c7, 0xb0b7bb, 0x6e7478, 0xa4abaf][k], 32); return g.build();
  }
  // rim: rolled edge, barrel, disc with slots, dished hub
  lathe([[w * 0.38, R * 1.0], [w * 0.45, R * 1.02], [w * 0.47, R * 0.99], [w * 0.455, R * 0.955], [w * 0.36, R * 0.93], [w * 0.3, R * 0.88]].map((q) => q), (k) => (k === 1 || k === 2 ? 0xb9bcbc : k > 3 ? 0x77797a : ST));
  const D = [[w * 0.3, R * 0.89], [w * 0.335, R * 0.84], [w * 0.36, R * 0.72], [w * 0.385, R * 0.62], [w * 0.36, R * 0.54], [w * 0.24, R * 0.45], [w * 0.23, R * 0.001]]; lathe(D, (k) => (k === 0 ? 0x6d7072 : k < 3 ? ST : k === 3 ? 0xb4b7b7 : k === 4 ? 0x7c7f80 : ST2));
  const disc = (a, q) => { let i = 0; while (i < D.length - 2 && q < D[i + 1][1] / R) i++; const A = D[i], B = D[i + 1], t = (q - A[1] / R) / (B[1] / R - A[1] / R); return p([A[0] + (B[0] - A[0]) * t, q * R], a); };
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28319 + 0.2, sl = (x, y) => disc(a + x / 0.78, y); g.patch(sl, rect(-0.155, 0.715, 0.155, 0.845, 0.06, 3), 0xc2c5c5, { h: 0.0012, eps: 0.002 }); g.patch(sl, rect(-0.135, 0.73, 0.135, 0.832, 0.05, 3), 0x101112, { h: 0.0024, eps: 0.002 }); }
  const b = new GB(); b.cyl(R * 0.17, R * 0.2, 0.034, 20, w * 0.3, 0, 0, s.hub || 0x2b2d2f, { rz: -Math.PI / 2, smooth: 1 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28319 + 0.3; b.cyl(R * 0.062, R * 0.07, 0.026, 6, w * 0.27, Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33, s.hub ? 0x7b7f82 : 0x34373a, { rz: -Math.PI / 2 }); } b.box(0.02, 0.018, 0.012, w * 0.45, R * 0.93, 0, 0x17181a);
  return g.take(b).build();
}

export function wheelGeometry(s) { // axle along x, outer face +x
  if (s.rim === 'slots' || s.rim === 'cap' || s.rim === 'steel5') return slottedWheel(s);
  const g = new GB(), r = s.wr, w = s.id === 'honker' ? 0.235 : 0.165, tr = r * 0.66, c = RIMS[s.rim] || RIMS.steel, N = 26, prof = [[-w / 2, tr], [-w / 2, r * 0.93], [-w * 0.36, r], [w * 0.36, r], [w / 2, r * 0.93], [w / 2, tr * 1.02], [w * 0.3, tr * 0.96]];
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832, b = ((i + 1) / N) * 6.2832; for (let k = 0; k < prof.length - 1; k++) { const p = (q, t) => [q[0], q[1] * Math.cos(t), q[1] * Math.sin(t)]; g.quad(p(prof[k], a), p(prof[k + 1], a), p(prof[k + 1], b), p(prof[k], b), k === 2 ? (i % 2 ? 0x141517 : 0x1d1e21) : k === 5 ? c : 0x1a1b1d); } }
  if (s.id === 'honker') for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; g.box(w * 0.96, 0.02, 0.05, 0, Math.cos(a) * r, Math.sin(a) * r, 0x18191b, { rx: a }); }
  g.cyl(tr * 0.98, tr * 0.98, 0.02, 20, w * 0.12, 0, 0, c, { rz: Math.PI / 2 }).cyl(tr * 0.52, tr * 0.7, 0.05, 16, w * 0.24, 0, 0, c, { rz: -Math.PI / 2 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; g.box(0.012, 0.05, 0.035, w * 0.16, Math.cos(a) * tr * 0.82, Math.sin(a) * tr * 0.82, 0x25272a, { rx: a }); }
  g.cyl(tr * 0.36, tr * 0.42, 0.045, 14, w * 0.36, 0, 0, s.rim === 'steel' ? 0x2a2c30 : 0xdfe3e7, { rz: -Math.PI / 2 }); return g.build();
}

/** The postman (models/driver.js) on the seat, hands on a left-hand steering wheel. */
export function buildDriver(seat, dash, roof = 1.4, season = 'zima') {
  const grp = new THREE.Group(), [x, y, z] = seat, foot = Math.max(y - 0.25, (seat[3] ?? y - 0.3) + 0.06), wz = dash[0] - 0.36, wy = Math.min(dash[1] + 0.02, y + 0.46), wh = [x, wy, Math.min(wz, z + 0.62)], tiltA = 0.42;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.4 }), d = buildSeated(seat, wh, tiltA, 0.185, foot, roof - 0.05 - y, mat, season);
  const w = new GB(); w.add(new THREE.TorusGeometry(0.185, 0.014, 8, 28), 0, 0, 0, 0x17181a, { smooth: 1 }); for (const a of [0.4, 2.74, 4.71]) w.beam([0, 0, 0], [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0], 0.018, 0x24262a); w.cyl(0.035, 0.035, 0.03, 12, 0, 0, 0, 0x24262a, { rx: Math.PI / 2 });
  const steer = new THREE.Mesh(w.build(), mat), tilt = new THREE.Group(); tilt.position.set(...wh); tilt.rotation.x = tiltA; tilt.add(steer); grp.add(d.group, tilt); return { group: grp, head: d.head, body: d.body, steer, mat };
}
