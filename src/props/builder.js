import * as THREE from 'three';
import { mulberry32 } from '../util/math.js';
import { TILE } from '../core/materials.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();

/** Collects coloured flat-shaded primitives into a single geometry. */
export class GB {
  constructor() { this.P = []; this.N = []; this.C = []; this.F = []; this.Q = null; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  push(x, y, z, ry = 0, s = 1) { _e.set(0, ry, 0); this.stack.push(this.top.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(_e), new THREE.Vector3(s, s, s)))); return this; }
  pop() { this.stack.pop(); return this; }

  tri(a, b, c, col, glow = 0, sway = 0) {
    const A = [a, b, c].map((p) => _v.set(...p).applyMatrix4(this.top).toArray());
    const ux = A[1][0] - A[0][0], uy = A[1][1] - A[0][1], uz = A[1][2] - A[0][2], vx = A[2][0] - A[0][0], vy = A[2][1] - A[0][1], vz = A[2][2] - A[0][2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; _c.set(col);
    for (const p of A) { this.P.push(...p); this.N.push(nx / l, ny / l, nz / l); this.C.push(_c.r, _c.g, _c.b); this.F.push(glow, sway); }
    return this;
  }
  /** card with a spray of leaves cut from the leaf texture; `n` = shading normal of the crown */
  leaves(c, dir, size, spin, col, n, sway) {
    const N = new THREE.Vector3(...dir).normalize(), X = new THREE.Vector3(0.3, 1, 0.2).cross(N).normalize().applyAxisAngle(N, spin), Y = new THREE.Vector3().crossVectors(N, X), h = size / 2, p = (a, b) => [c[0] + (X.x * a + Y.x * b) * h, c[1] + (X.y * a + Y.y * b) * h, c[2] + (X.z * a + Y.z * b) * h], k = this.P.length; this.Q ||= [];
    this.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), col, 0, sway); const uv = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1].map((v) => 0.004 + v * 0.492); for (let i = 0; i < 6; i++) { this.N[k + i * 3] = n[0]; this.N[k + i * 3 + 1] = n[1]; this.N[k + i * 3 + 2] = n[2]; this.Q.push(k / 3 + i, uv[i * 2], uv[i * 2 + 1]); } return this;
  }
  /** upright card: the tile's bottom edge stands on `base` */
  cardUp(tile, base, up, side, c0, c1, n, sway) { this.Q ||= []; const [tx, ty] = TILE[tile], a = new THREE.Color(c0), b = new THREE.Color(c1), f = (v) => 0.004 + v * 0.492; for (const [t, s] of [[0, -1], [0, 1], [1, 1], [0, -1], [1, 1], [1, -1]]) { const k = this.P.length / 3, q = t ? b : a; for (let i = 0; i < 3; i++) this.P.push(base[i] + up[i] * t + side[i] * s); this.N.push(...n); this.C.push(q.r, q.g, q.b); this.F.push(0, t * sway + 0.0002); this.Q.push(k, tx * 0.5 + f(s * 0.5 + 0.5), ty * 0.5 + f(1 - t)); } return this; }
  /** bent card from `base` along `out`, `side` wide, drooping by `droop`; colour runs from c0 to c1, n = shading normal */
  card(tile, base, out, side, droop, c0, c1, n, sway, seg = 2) {
    this.Q ||= []; const [tx, ty] = TILE[tile], at = (t, s) => [base[0] + out[0] * t + side[0] * s, base[1] + out[1] * t + side[1] * s - droop * t * t, base[2] + out[2] * t + side[2] * s], a = new THREE.Color(c0), b = new THREE.Color(c1), q = new THREE.Color();
    for (let i = 0; i < seg; i++) { const t0 = i / seg, t1 = (i + 1) / seg; for (const [t, s] of [[t0, -1], [t1, -1], [t1, 1], [t0, -1], [t1, 1], [t0, 1]]) { const p = at(t, s), k = this.P.length / 3; this.P.push(...p); this.N.push(...n); q.copy(a).lerp(b, t); this.C.push(q.r, q.g, q.b); this.F.push(0, sway * (0.4 + t)); const f = (v) => 0.004 + v * 0.492; this.Q.push(k, tx * 0.5 + f(t), ty * 0.5 + f(s * 0.5 + 0.5)); } } return this;
  }
  quad(a, b, c, d, col, glow, sway) { return this.tri(a, b, c, col, glow, sway).tri(a, c, d, col, glow, sway); }

  /** add(geometry, x,y,z, colour, {rx,ry,rz,sx,sy,sz,glow,sway,smooth,shade}) ; colour may be fn(x,y,z)->hex */
  add(geo, x, y, z, col, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position;
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(o.sx || 1, o.sy || 1, o.sz || 1)).premultiply(this.top);
    const flip = _m.determinant() < 0, n = p.count, A = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { _v.fromBufferAttribute(p, i).applyMatrix4(_m); A[i * 3] = _v.x; A[i * 3 + 1] = _v.y; A[i * 3 + 2] = _v.z; }
    const nm = o.smooth && g.attributes.normal ? new THREE.Matrix3().getNormalMatrix(_m) : null;
    for (let i = 0; i < n; i += 3) {
      const t = flip ? [i, i + 2, i + 1] : [i, i + 1, i + 2], [a, b, c] = t.map((k) => k * 3);
      const ux = A[b] - A[a], uy = A[b + 1] - A[a + 1], uz = A[b + 2] - A[a + 2], vx = A[c] - A[a], vy = A[c + 1] - A[a + 1], vz = A[c + 2] - A[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; nx /= l; ny /= l; nz /= l;
      _c.set(typeof col === 'function' ? col((A[a] + A[b] + A[c]) / 3, (A[a + 1] + A[b + 1] + A[c + 1]) / 3, (A[a + 2] + A[b + 2] + A[c + 2]) / 3, ny) : col);
      for (const k of t) {
        this.P.push(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]);
        if (nm) { _v.fromBufferAttribute(g.attributes.normal, k).applyMatrix3(nm).normalize(); this.N.push(_v.x, _v.y, _v.z); } else this.N.push(nx, ny, nz);
        this.C.push(_c.r, _c.g, _c.b); this.F.push(o.glow || 0, typeof o.sway === 'function' ? o.sway(A[k * 3 + 1]) : o.sway || 0);
      }
    }
    return this;
  }
  box(w, h, d, x, y, z, col, o) { return this.add(new THREE.BoxGeometry(w, h, d), x, y, z, col, o); }
  cyl(r1, r2, h, seg, x, y, z, col, o) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), x, y, z, col, o); }
  cone(r, h, seg, x, y, z, col, o) { return this.add(new THREE.ConeGeometry(r, h, seg), x, y, z, col, o); }
  beam(a, b, r, col, o = {}) { // square bar between two points
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(), ry = Math.atan2(d.x, d.z), rx = -Math.asin(d.y / L);
    return this.add(new THREE.BoxGeometry(r, o.rh || r, L), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, col, { ...o, rx, ry });
  }
  blob(r, detail, x, y, z, col, o = {}) {
    const g = new THREE.IcosahedronGeometry(r, detail), p = g.attributes.position, seed = o.seed || 1, j = o.jitter ?? 0.18;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), q = Math.sin(a * 91.7 / r + b * 47.3 / r + c * 63.1 / r + seed * 17.7) * 43758.5, f = 1 + (q - Math.floor(q) - 0.5) * 2 * j; p.setXYZ(i, a * f, b * f * (o.sy || 1), c * f); }
    const k = this.P.length; this.add(g, x, y, z, col, { ...o, sy: 1 }); (this.blobs ||= []).push(this.P.slice(k)); return this; // kept apart as well: rocks take their colliders from these
  }
  // gable roof: ridge along x. Negative glow = surface kind for the shader: -1 roof tiles, -2 brick, -3 plaster
  roof(w, d, h, over, x, y, z, col, o = {}) {
    const W = w / 2 + over, D = d / 2 + over, k = h / (d / 2), t = o.t || 0.16, y0 = y - over * k;
    const A = [x - W, y0, z + D], B = [x + W, y0, z + D], R1 = [x - W, y + h, z], R2 = [x + W, y + h, z], E = [x - W, y0, z - D], F = [x + W, y0, z - D], up = (p) => [p[0], p[1] + t, p[2]];
    this.quad(up(A), up(B), up(R2), up(R1), col, o.surf ?? -1).quad(up(F), up(E), up(R1), up(R2), col, o.surf ?? -1);
    const e = o.edge || col; this.quad(A, B, up(B), up(A), e).quad(F, E, up(E), up(F), e);
    for (const [p, q] of [[A, R1], [R1, E], [R2, B], [F, R2]]) this.quad(p, up(p), up(q), q, e);
    this.quad(B, A, R1, R2, e).quad(E, F, R2, R1, e);
    return this;
  }
  gable(w, d, h, x, y, z, col, surf = 0) { for (const s of [-1, 1]) { const X = x + (s * w) / 2, a = [X, y, z - (s * -d) / 2], b = [X, y, z + (s * -d) / 2], c = [X, y + h, z]; this.tri(a, b, c, col, surf); } return this; }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.F, 2));
    if (this.Q) { const u = new Float32Array((this.P.length / 3) * 2).fill(-1); for (let i = 0; i < this.Q.length; i += 3) { u[this.Q[i] * 2] = this.Q[i + 1]; u[this.Q[i] * 2 + 1] = this.Q[i + 2]; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}
export const rng = mulberry32;
