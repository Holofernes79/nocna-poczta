import * as THREE from 'three';
import { propMaterial } from './materials.js';

const CELL = 48;
const _s = new THREE.Sphere(), _f = new THREE.Frustum(), _m = new THREE.Matrix4();

/**
 * All static props. One InstancedMesh per kind and LOD; buffers are refilled
 * from cell-sorted source arrays only when the camera has moved or turned.
 */
export class Scatter {
  constructor(scene) { this.kinds = new Map(); this.group = new THREE.Group(); this.group.name = 'props'; scene.add(this.group); this.last = new THREE.Vector4(1e9, 0, 0, 0); this.quality = 1; }

  define(name, d) { if (!this.kinds.has(name)) this.kinds.set(name, { ...d, name, M: [], C: [] }); return this.kinds.get(name); }

  add(name, matrix, tint) { const k = this.kinds.get(name); k.M.push(...matrix.elements); k.C.push(tint[0], tint[1], tint[2]); }

  finish() {
    const mat = propMaterial();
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
      const mk = (geo, shadow) => {
        const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = k.name; this.group.add(m); return m;
      };
      k.meshNear = mk(k.near, !!k.shadow); if (k.far) k.meshFar = mk(k.far, false);
    }
  }

  update(cam, force) {
    const e = cam.matrixWorld.elements, L = this.last;
    const dx = e[12] - L.x, dz = e[14] - L.y, turn = Math.abs(e[8] - L.z) + Math.abs(e[10] - L.w);
    if (!force && dx * dx + dz * dz < 9 && turn < 0.07) return;
    L.set(e[12], e[14], e[8], e[10]);
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const cx = e[12], cy = e[13], cz = e[14], q = this.quality;
    for (const k of this.kinds.values()) {
      let a = 0, b = 0; const lod = (k.lod || 95) * (0.6 + 0.4 * q), max = (k.max || 1100) * (0.7 + 0.3 * q), A = k.meshNear, B = k.meshFar;
      for (const c of k.cells) {
        const d = Math.hypot(c.x - cx, c.z - cz) - c.r; if (d > max) continue;
        if (d > 45) { _s.center.set(c.x, c.y, c.z); _s.radius = c.r + 10 + d * 0.06; if (!_f.intersectsSphere(_s)) continue; }
        if (!B || d + 2 * c.r < lod) { // whole cell near
          A.instanceMatrix.array.set(k.M.subarray(c.start * 16, (c.start + c.count) * 16), a * 16); A.instanceColor.array.set(k.C.subarray(c.start * 3, (c.start + c.count) * 3), a * 3); a += c.count;
        } else if (d > lod) {
          B.instanceMatrix.array.set(k.M.subarray(c.start * 16, (c.start + c.count) * 16), b * 16); B.instanceColor.array.set(k.C.subarray(c.start * 3, (c.start + c.count) * 3), b * 3); b += c.count;
        } else for (let i = c.start; i < c.start + c.count; i++) {
          const near = Math.hypot(k.M[i * 16 + 12] - cx, k.M[i * 16 + 13] - cy, k.M[i * 16 + 14] - cz) < lod, m = near ? A : B, o = near ? a++ : b++;
          m.instanceMatrix.array.set(k.M.subarray(i * 16, i * 16 + 16), o * 16); m.instanceColor.array.set(k.C.subarray(i * 3, i * 3 + 3), o * 3);
        }
      }
      for (const [m, n] of [[A, a], [B, b]]) { if (!m) continue; m.count = n; m.visible = n > 0; if (n) { for (const [at, s] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { at.clearUpdateRanges(); at.addUpdateRange(0, n * s); at.needsUpdate = true; } } }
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
