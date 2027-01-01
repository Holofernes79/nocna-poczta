import * as THREE from 'three';
import { propMaterial, leafDepthMaterial } from './materials.js';

const CELL = 48;
const _s = new THREE.Sphere(), _f = new THREE.Frustum(), _m = new THREE.Matrix4();

/**
 * All static props. One InstancedMesh per kind and LOD; buffers are refilled
 * from cell-sorted source arrays only when the camera has moved or turned.
 */
export class Scatter {
  constructor(scene) { this.kinds = new Map(); this.group = new THREE.Group(); this.group.name = 'props'; scene.add(this.group); this.last = new THREE.Vector4(1e9, 0, 0, 0); this.quality = 1; this.range = 1; }

  define(name, d) { if (!this.kinds.has(name)) this.kinds.set(name, { ...d, name, M: [], C: [] }); return this.kinds.get(name); }

  add(name, matrix, tint) { const k = this.kinds.get(name); k.M.push(...matrix.elements); k.C.push(tint[0], tint[1], tint[2]); }

  finish() {
    for (const k of this.kinds.values()) {
      const n = (k.n = k.M.length / 16); if (!n) { this.kinds.delete(k.name); continue; }
      const order = [...Array(n).keys()], key = (i) => Math.floor(k.M[i * 16 + 12] / CELL) * 4096 + Math.floor(k.M[i * 16 + 14] / CELL);
      const keys = order.map(key); order.sort((a, b) => keys[a] - keys[b]);
      const M = new Float32Array(n * 16), C = new Float32Array(n * 3); k.cells = [];
      let cur = null, cr = 0;
      order.forEach((i, o) => {
        for (let q = 0; q < 16; q++) M[o * 16 + q] = k.M[i * 16 + q];
        for (let q = 0; q < 3; q++) C[o * 3 + q] = k.C[i * 3 + q];
        if (keys[i] !== cr || !cur) { cr = keys[i]; cur = { start: o, count: 0, x: 0, y: 0, z: 0, x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 }; k.cells.push(cur); }
        cur.count++; const x = M[o * 16 + 12], y = M[o * 16 + 13], z = M[o * 16 + 14];
        cur.x0 = Math.min(cur.x0, x); cur.x1 = Math.max(cur.x1, x); cur.y0 = Math.min(cur.y0, y); cur.y1 = Math.max(cur.y1, y); cur.z0 = Math.min(cur.z0, z); cur.z1 = Math.max(cur.z1, z);
      });
      const br = k.near.boundingSphere.center.length() + k.near.boundingSphere.radius;
      for (const c of k.cells) { c.x = (c.x0 + c.x1) / 2; c.y = (c.y0 + c.y1) / 2; c.z = (c.z0 + c.z1) / 2; c.r = Math.hypot(c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0) / 2 + br * 1.4; }
      k.M = M; k.C = C;
      k.br = br; k.top = (k.near.boundingBox || (k.near.computeBoundingBox(), k.near.boundingBox)).max.y * 1.35 + 1;
      const mk = (geo, cap = n) => {
        const lf = !!geo.attributes.uv, m = new THREE.InstancedMesh(geo, propMaterial(lf), cap); if (lf) { m.customDepthMaterial = leafDepthMaterial(); m.renderOrder = 1; } m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = k.name; this.group.add(m); return m;
      };
      k.meshNear = mk(k.near); if (k.far) k.meshFar = mk(k.far); if (k.tiny) k.meshTiny = mk(k.tiny);
      if (k.shadow) { // casters have their own list: what throws a shadow is not what the camera sees
        const m = (k.meshCast = mk(k.cast || k.near, Math.min(n, 3000))); m.castShadow = true; m.receiveShadow = false; m.name = k.name + ':cien';
        m.onBeforeRender = () => { m.userData.n = m.count; m.count = 0; }; m.onAfterRender = () => { m.count = m.userData.n; };
      }
    }
  }

  /** heights that can hide things: the ground, plus the walls of town houses. `boxes`: [x, z, hw, hd, ry, top] */
  occluders(T, boxes) {
    const h = Float32Array.from(T.h), W = T.W, H = T.H, C = (T.x1 - T.x0) / (W - 1); this.occ = { h, W, H, x0: T.x0, z0: T.z0, C };
    for (const [x, z, hw, hd, ry, top] of boxes) { const c = Math.cos(ry), s = Math.sin(ry), R = Math.hypot(hw, hd); for (let gz = Math.max(0, Math.ceil((z - R - T.z0) / C)); gz <= Math.min(H - 1, (z + R - T.z0) / C); gz++) for (let gx = Math.max(0, Math.ceil((x - R - T.x0) / C)); gx <= Math.min(W - 1, (x + R - T.x0) / C); gx++) { const dx = T.x0 + gx * C - x, dz = T.z0 + gz * C - z; if (Math.abs(dx * c - dz * s) < hw && Math.abs(dx * s + dz * c) < hd) h[gz * W + gx] = Math.max(h[gz * W + gx], top); } }
  }
  /** steepest line of sight still blocked on the way to (x, z) */
  _horizon(cx, cy, cz, x, z, stop) {
    const o = this.occ, D = Math.hypot(x - cx, z - cz), dx = (x - cx) / D, dz = (z - cz) / D; let m = -9;
    for (let s = 14; s < D - stop; s += Math.max(3, s * 0.02)) { const gx = Math.round((cx + dx * s - o.x0) / o.C), gz = Math.round((cz + dz * s - o.z0) / o.C); if (gx < 0 || gz < 0 || gx >= o.W || gz >= o.H) continue; const a = (o.h[gz * o.W + gx] - 1.2 - cy) / s; if (a > m) m = a; }
    return m;
  }
  _hidden(cx, cy, cz, c, top) {
    const key = Math.floor(c.x / CELL) * 4096 + Math.floor(c.z / CELL); let m = this.hz.get(key);
    if (m === undefined) { const x = (Math.floor(c.x / CELL) + 0.5) * CELL, z = (Math.floor(c.z / CELL) + 0.5) * CELL, D = Math.hypot(x - cx, z - cz), px = (-(z - cz) / D) * 34, pz = ((x - cx) / D) * 34; m = 9; for (const q of [0, -1, 1, -0.5, 0.5]) { m = Math.min(m, this._horizon(cx, cy, cz, x + px * q, z + pz * q, 36)); if (m < -0.5) break; } this.hz.set(key, m); }
    const D = Math.hypot(c.x - cx, c.z - cz), y = c.y1 + top - cy; return y / (y > 0 ? Math.max(D - 34, 1) : D + 34) < m;
  }

  /** Only what is in the picture gets drawn: cell and object frustum tests, then a horizon test for things behind hills and houses. */
  update(cam, force, light, focus) {
    const e = cam.matrixWorld.elements, L = this.last;
    const dx = e[12] - L.x, dz = e[14] - L.y, turn = Math.abs(e[8] - L.z) + Math.abs(e[10] - L.w); if (light) { this.light = light; this.focus = focus; }
    const F = this.focus, S = this.light, sx = S ? S.x : 0, sf = this.sf || (this.sf = [1e9, 0, 0]);
    if (!force && dx * dx + dz * dz < 9 && turn < 0.07 && Math.abs(e[9] - this.ly) < 0.06 && Math.abs(e[13] - this.cy) < 1.5 && cam.projectionMatrix.elements[0] > this.fov * 0.94 && (!F || (Math.hypot(F.x - sf[0], F.z - sf[1]) < 3 && sf[2] === sx))) return;
    L.set(e[12], e[14], e[8], e[10]); this.ly = e[9]; this.cy = e[13]; this.fov = cam.projectionMatrix.elements[0]; if (F) this.sf = [F.x, F.z, sx];
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); if (!this.hz || force || Math.hypot(e[12] - this.hx, e[13] - this.hy, e[14] - this.hzz) > 2.9) { this.hz = new Map(); this.hx = e[12]; this.hy = e[13]; this.hzz = e[14]; }
    const cx = e[12], cy = e[13], cz = e[14], q = this.quality, R = 66; let rx = 1, rz = 0; if (S) { const l = Math.hypot(S.x, S.z) || 1; rx = S.z / l; rz = -S.x / l; } // rx,rz: sideways in the light's view
    const ux = S ? -S.y * rz * -1 : 0, uy = S ? Math.hypot(S.x, S.z) : 1, uz = S ? -S.y * rx : 0;
    for (const k of this.kinds.values()) {
      let a = 0, b = 0, s = 0, u = 0; const U = k.meshTiny; const lod = (k.lod || 95) * (k.lod < 61 ? this.trim || 1 : 1) * (0.6 + 0.4 * q), max = (k.max || 1100) * (0.7 + 0.3 * q) * this.range, A = k.meshNear, B = k.meshFar, K = k.meshCast, V = (this.v ||= []); V.length = 0;
      const put = (m, o, i, n) => { m.instanceMatrix.array.set(k.M.subarray(i * 16, (i + n) * 16), o * 16); m.instanceColor.array.set(k.C.subarray(i * 3, (i + n) * 3), o * 3); };
      for (const c of k.cells) {
        const d = Math.hypot(c.x - cx, c.z - cz) - c.r;
        if (K && F && Math.hypot(c.x - F.x, c.z - F.z) < 150 + c.r) for (let i = c.start; i < c.start + c.count && s < K.instanceMatrix.count; i++) {
          const x = k.M[i * 16 + 12] - F.x, y = k.M[i * 16 + 13] - F.y, z = k.M[i * 16 + 14] - F.z, r = R + k.br * Math.hypot(k.M[i * 16], k.M[i * 16 + 2]); if (Math.abs(x * rx + z * rz) < r && Math.abs(x * ux + y * uy + z * uz) < r) put(K, s++, i, 1);
        }
        if (d > max) continue; _s.center.set(c.x, c.y, c.z); _s.radius = c.r + 3 + Math.max(d, 0) * 0.075; if (!_f.intersectsSphere(_s)) continue; if (d > 60 && this.occ && this._hidden(cx, cy, cz, c, k.top)) continue; c.d = d; V.push(c);
      }
      V.sort((p, r) => p.d - r.d); // front to back, so that near things hide the pixels of far ones
      for (const c of V) {
        const d = c.d; if (U && d > 175) { put(U, u, c.start, c.count); u += c.count; continue; } if (d > lod && B) { put(B, b, c.start, c.count); b += c.count; continue; } if (d > 110) { put(A, a, c.start, c.count); a += c.count; continue; }
        for (let i = c.start; i < c.start + c.count; i++) {
          const x = k.M[i * 16 + 12], y = k.M[i * 16 + 13], z = k.M[i * 16 + 14], w = Math.hypot(x - cx, y - cy, z - cz); _s.center.set(x, y, z); _s.radius = k.br * Math.max(Math.hypot(k.M[i * 16], k.M[i * 16 + 2]), k.M[i * 16 + 5]) + 3 + w * 0.075; if (!_f.intersectsSphere(_s)) continue;
          if (B && w > lod) put(B, b++, i, 1); else put(A, a++, i, 1);
        }
      }
      for (const [m, n] of [[A, a], [B, b], [U, u], [K, s]]) { if (!m) continue; m.count = n; m.visible = n > 0; if (n) { for (const [at, z] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * z); at.needsUpdate = true; } } }
    }
  }
}

/** Static colliders in a spatial hash: circles and oriented boxes. */
export class Colliders {
  constructor() { this.g = new Map(); this.list = []; }
  _put(o, x, z, r) { this.list.push(o); for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++) { const k = i * 65536 + j; let a = this.g.get(k); if (!a) this.g.set(k, (a = [])); a.push(o); } }
  circle(x, z, r, y, h = 3, soft = 0) { this._put({ t: 0, x, z, r, y, h, soft }, x, z, r); }
  box(x, z, hw, hd, ry, y, h = 6, soft = 0) { this._put({ t: 1, x, z, hw, hd, c: Math.cos(ry), s: Math.sin(ry), y, h, soft }, x, z, Math.hypot(hw, hd)); }
  near(x, z) { return this.g.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16)) || []; }
}
