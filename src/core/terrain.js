import * as THREE from 'three';
import { Simplex2, clamp, lerp, smoothstep, wrap } from '../util/math.js';
import { DS } from './track.js';

const CELL = 2;          // heightmap resolution, metres
const CHUNK = 64;        // cells per chunk side
const MARGIN = 230;
const SKIRT = 1.3;       // road ribbon skirt width
const KERB = 0.34;
export const WATER_Y = 0;

/**
 * One surface for everything: the mesh on screen, the wheels and the props all
 * read `groundAt`, which evaluates the very triangles that are drawn.
 */
export class Terrain {
  constructor(map, track, later = false) {
    this.map = map; this.track = track;
    this.noise = new Simplex2(map.id.length * 97 + map.len);
    this.hw = map.width / 2;
    const b = track.bounds;
    const nx = Math.ceil((b.x1 - b.x0 + 2 * MARGIN) / (CELL * CHUNK)) * CHUNK;
    const nz = Math.ceil((b.z1 - b.z0 + 2 * MARGIN) / (CELL * CHUNK)) * CHUNK;
    this.nx = nx; this.nz = nz; this.W = nx + 1; this.H = nz + 1;
    this.x0 = Math.round((b.x0 + b.x1) / 2 - (nx * CELL) / 2);
    this.z0 = Math.round((b.z0 + b.z1) / 2 - (nz * CELL) / 2);
    this.x1 = this.x0 + nx * CELL; this.z1 = this.z0 + nz * CELL;
    if (!later) for (const f of this.steps()) f();
  }
  steps() { return [() => this._roadField(), () => this._waterField(), () => { this._heights(); this.dirt = new Float32Array(this.W * this.H); this.shade = new Float32Array(this.W * this.H); }]; }

  _roadField() {
    const { W, H, track: t } = this, N = W * H;
    const sum = new Float32Array(N), wsum = new Float32Array(N);
    const dist = (this.roadDist = new Float32Array(N).fill(999));
    const near = (this.nearIdx = new Int16Array(N).fill(-1));
    const R = 56, rc = Math.ceil(R / CELL);
    for (let i = 0; i < t.n; i++) {
      const cx = Math.round((t.x[i] - this.x0) / CELL), cz = Math.round((t.z[i] - this.z0) / CELL);
      for (let dz = -rc; dz <= rc; dz++) for (let dx = -rc; dx <= rc; dx++) {
        const gx = cx + dx, gz = cz + dz;
        if (gx < 0 || gz < 0 || gx >= W || gz >= H) continue;
        const k = gz * W + gx;
        const ex = this.x0 + gx * CELL - t.x[i], ez = this.z0 + gz * CELL - t.z[i];
        const d2 = ex * ex + ez * ez;
        if (d2 > R * R) continue;
        const d = Math.sqrt(d2);
        if (d < dist[k]) { dist[k] = d; near[k] = i; }
        const f = 1 - d / R, w = (f * f) / (d2 * d2 + 40);
        sum[k] += w * t.h[i]; wsum[k] += w;
      }
    }
    this.roadBlend = new Float32Array(N);
    for (let k = 0; k < N; k++) this.roadBlend[k] = wsum[k] > 0 ? sum[k] / wsum[k] : 0;
    // coarse far field: inverse-distance weighted road height
    const C = (this.coarse = { step: 40 });
    C.w = Math.ceil((this.x1 - this.x0) / C.step) + 1; C.h = Math.ceil((this.z1 - this.z0) / C.step) + 1;
    C.v = new Float32Array(C.w * C.h);
    for (let z = 0; z < C.h; z++) for (let x = 0; x < C.w; x++) C.v[z * C.w + x] = this._idw(this.x0 + x * C.step, this.z0 + z * C.step);
  }

  _idw(x, z) {
    const t = this.track; let s = 0, w = 0;
    for (let i = 0; i < t.n; i += 12) {
      const d2 = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2 + 900, q = 1 / (d2 * d2);
      s += q * t.h[i]; w += q;
    }
    return s / w;
  }

  _waterField() {
    const { W, H } = this, t = this.track;
    this.waterDist = new Float32Array(W * H).fill(999);
    this.hasWater = t.water.length || t.rivers.length || t.land;
    if (!this.hasWater) return;
    const st = 2, cw = Math.floor((W - 1) / st) + 1, ch = Math.floor((H - 1) / st) + 1;
    const c = new Float32Array(cw * ch);
    for (let z = 0; z < ch; z++) for (let x = 0; x < cw; x++) c[z * cw + x] = t.waterDist(this.x0 + x * st * CELL, this.z0 + z * st * CELL);
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const fx = Math.min(x / st, cw - 1.001), fz = Math.min(z / st, ch - 1.001), ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz;
      this.waterDist[z * W + x] = lerp(lerp(c[iz * cw + ix], c[iz * cw + ix + 1], u), lerp(c[(iz + 1) * cw + ix], c[(iz + 1) * cw + ix + 1], u), v); this.waterDist[z * W + x] = this._wd(this.waterDist[z * W + x], this.roadDist[z * W + x]);
    }
  }

  _hills(x, z) {
    const m = this.map, n = this.noise;
    if (m.city) return 0;
    if (m.dune) return Math.abs(n.fbm(x * 0.012, z * 0.02, 3)) * 5.5 + n.noise(x * 0.05, z * 0.07) * 0.5;
    const amp = m.mountains ? clamp(m.mountains.h * 0.11, 9, 34) : 8;
    return n.fbm(x * 0.0042, z * 0.0042, 4) * amp + n.noise(x * 0.03, z * 0.03) * 0.9;
  }

  // height outside the detailed grid; continuous with it at the rim
  farHeight(x, z) {
    const m = this.map;
    const dx = Math.max(this.x0 - x, 0, x - this.x1), dz = Math.max(this.z0 - z, 0, z - this.z1), out = Math.hypot(dx, dz);
    let h = this._idw(x, z) + this._hills(x, z);
    if (m.mountains) {
      const k = smoothstep(m.mountains.sharp > 0.3 ? 60 : 0, m.mountains.sharp > 0.3 ? 900 : 1000, out), n = this.noise;
      if (m.mountains.sharp > 0.5) { // ridged multifractal: arêtes, couloirs and separate summits
        const wx = x + n.noise(x * 0.002, z * 0.002 + 5) * 90, wz = z + n.noise(x * 0.002 + 9, z * 0.002) * 90; let f = 0.0014, a = 0.62, w = 1, s = 0;
        for (let i = 0; i < 6; i++) { let r = 1 - Math.abs(n.noise(wx * f + i * 17.3, wz * f - i * 9.1)); r *= r * w; w = clamp(r * 1.7, 0, 1); s += r * a; f *= 2.17; a *= 0.5; }
        const kk = smoothstep(70, 780, out); return (this.hasWater ? this._shore(h, this._wd(this.track.waterDist(x, z), 999)) : h) + kk * m.mountains.peak * (s ** 1.7 * 1.55 + 0.1);
      }
      const r = 1 - Math.abs(n.fbm(x * 0.0011 + 7, z * 0.0011, 4));
      h += k * m.mountains.h * (m.mountains.sharp > 0.5 ? r * r * 1.7 + 0.12 : 0.35 + 0.75 * r * r);
    }
    if (this.hasWater) h = this._shore(h, this._wd(this.track.waterDist(x, z), 999));
    return h;
  }

  // the sheets show water right by the road: pull the shoreline in, but keep a strip of land along the route
  _wd(wd, d) { const s = this.map.shore; return s ? Math.min(wd, Math.max(wd - s, (this.map.strip || 26) - d)) : wd; }

  _shore(h, wd) {
    if (wd < 0) return -Math.min(5, 0.35 - wd * 0.28);
    const soft = this.map.dune ? 34 : this.track.rivers.length ? 62 : 26;
    if (this.map.city) return Math.max(h, 2.1);
    return lerp(0.12 + wd * 0.06, Math.max(h, 0.9), smoothstep(0, soft, wd));
  }

  _heights() {
    const { W, H, hw, track: t, coarse: C } = this;
    const h = (this.h = new Float32Array(W * H));
    for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
      const k = z * W + x, wx = this.x0 + x * CELL, wz = this.z0 + z * CELL;
      const fx = (x * CELL) / C.step, fz = (z * CELL) / C.step, ix = Math.min(fx | 0, C.w - 2), iz = Math.min(fz | 0, C.h - 2), u = fx - ix, v = fz - iz;
      const cv = C.v, far = lerp(lerp(cv[iz * C.w + ix], cv[iz * C.w + ix + 1], u), lerp(cv[(iz + 1) * C.w + ix], cv[(iz + 1) * C.w + ix + 1], u), v);
      const d = this.roadDist[k];
      let y = far + this._hills(wx, wz) * smoothstep(hw + 3, 90, d);
      if (d < 56) y = lerp(this.roadBlend[k], y, smoothstep(hw + 6, 54, d));
      if (this.map.winter && d < 14) y += 0.55 * smoothstep(hw + 1.0, hw + 2.6, d) * (1 - smoothstep(hw + 3, hw + 9, d)); // ploughed bank
      if (this.hasWater) y = this._shore(y, this.waterDist[k]);
      if (d < hw + 4.5) {
        const i = this.nearIdx[k];
        if (!t.bridge[i]) {
          const p = t.project(wx, wz, i, 2), r = this._roadHeight(p);
          y = lerp(d < hw + 0.7 ? r - 0.4 : r - 0.12, y, smoothstep(hw + 1.6, hw + 4.5, d));
        } else y = Math.min(y, t.h[i] - 0.7);
      }
      h[k] = y;
    }
  }

  _roadHeight(p) {
    const t = this.track, f = p.s / DS, i = Math.floor(f) % t.n;
    return lerp(t.h[i], t.h[(i + 1) % t.n], f - Math.floor(f));
  }

  /** Trodden ground: a yard or a drive from a to b, `r` metres wide each side. */
  tread(ax, az, bx, bz, r, k = 1) {
    const { W, H } = this, x0 = Math.floor((Math.min(ax, bx) - r - 3 - this.x0) / CELL), x1 = Math.ceil((Math.max(ax, bx) + r + 3 - this.x0) / CELL), z0 = Math.floor((Math.min(az, bz) - r - 3 - this.z0) / CELL), z1 = Math.ceil((Math.max(az, bz) + r + 3 - this.z0) / CELL), ex = bx - ax, ez = bz - az, L = ex * ex + ez * ez || 1;
    for (let z = Math.max(z0, 0); z <= Math.min(z1, H - 1); z++) for (let x = Math.max(x0, 0); x <= Math.min(x1, W - 1); x++) { const wx = this.x0 + x * CELL, wz = this.z0 + z * CELL, t = clamp(((wx - ax) * ex + (wz - az) * ez) / L, 0, 1), d = Math.hypot(wx - ax - ex * t, wz - az - ez * t), i = z * W + x; this.dirt[i] = Math.max(this.dirt[i], k * (1 - smoothstep(r - 0.6, r + 2.2, d))); }
  }

  /** soft contact shade under a crown or around a house */
  shadeAt(x, z, r, k) { const { W, H } = this, rc = Math.ceil((r + 2) / CELL), cx = Math.round((x - this.x0) / CELL), cz = Math.round((z - this.z0) / CELL); for (let dz = -rc; dz <= rc; dz++) for (let dx = -rc; dx <= rc; dx++) { const gx = cx + dx, gz = cz + dz; if (gx < 0 || gz < 0 || gx >= W || gz >= H) continue; const i = gz * W + gx, d = Math.hypot(this.x0 + gx * CELL - x, this.z0 + gz * CELL - z), v = k * (1 - smoothstep(r * 0.55, r + 1.6, d)); this.shade[i] = Math.min(0.55, this.shade[i] + v * (1 - this.shade[i])); } }

  // flatten a pad for a building
  flatten(x, z, r) {
    const { W, H, h } = this, rc = Math.ceil((r + 5) / CELL), cx = Math.round((x - this.x0) / CELL), cz = Math.round((z - this.z0) / CELL);
    const y = this.terrainAt(x, z);
    for (let dz = -rc; dz <= rc; dz++) for (let dx = -rc; dx <= rc; dx++) {
      const gx = cx + dx, gz = cz + dz;
      if (gx < 0 || gz < 0 || gx >= W || gz >= H) continue;
      const k = gz * W + gx; if (this.roadDist[k] < this.hw + 2.5) continue;
      const d = Math.hypot(this.x0 + gx * CELL - x, this.z0 + gz * CELL - z);
      h[k] = lerp(y, h[k], smoothstep(r, r + 5, d));
    }
    return y;
  }

  field(arr, x, z) {
    const gx = clamp(Math.round((x - this.x0) / CELL), 0, this.nx), gz = clamp(Math.round((z - this.z0) / CELL), 0, this.nz);
    return arr[gz * this.W + gx];
  }

  inside(x, z, m = 0) { return x > this.x0 + m && x < this.x1 - m && z > this.z0 + m && z < this.z1 - m; }

  // exact LOD0 triangle interpolation
  terrainAt(x, z) {
    const fx = clamp((x - this.x0) / CELL, 0, this.nx - 1e-4), fz = clamp((z - this.z0) / CELL, 0, this.nz - 1e-4);
    const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, W = this.W, k = iz * W + ix, h = this.h;
    const a = h[k], b = h[k + 1], c = h[k + W], d = h[k + W + 1];
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }

  // road info under a point or null
  roadAt(x, z) {
    const i = this.field(this.nearIdx, x, z);
    if (i < 0) return null;
    const p = this.track.project(x, z, i, 3);
    return Math.abs(p.lat) < this.hw + SKIRT ? p : null;
  }

  // `y` = height of whoever asks: under a bridge the deck is a ceiling, not the ground
  groundAt(x, z, y = 1e9) {
    const T = this.terrainAt(x, z), p = this.roadAt(x, z);
    if (!p || (this.track.bridge[p.i] && y < this._roadHeight(p) - 1.2)) return T;
    const over = Math.abs(p.lat) - this.hw; if (this.map.kerb && over > 0 && over < KERB && !this.track.bridge[p.i]) return Math.max(T, this._roadHeight(p) + 0.09);
    const R = this._roadHeight(p) - (over > 0 ? over / SKIRT * 0.5 : 0);
    if (over > 0.25 && this.track.bridge[p.i]) return T;
    return Math.max(T, R);
  }

  normalAt(x, z, out, y) {
    const e = 0.5;
    out.set(this.groundAt(x - e, z, y) - this.groundAt(x + e, z, y), 2 * e, this.groundAt(x, z - e, y) - this.groundAt(x, z + e, y));
    return out.normalize();
  }

  surfaceAt(x, z) {
    const p = this.roadAt(x, z);
    if (p && this.puddle && this.puddle(p.s, p.lat) > 0.12) return 'kaluza';
    if (p && Math.abs(p.lat) < this.hw + 0.15) return this.track.bridge[p.i] && this.map.off !== 'snow' && !this.map.city ? 'deski' : this.map.road;
    if (this.hasWater && this.terrainAt(x, z) < WATER_Y - 0.05) return 'water';
    return this.map.off;
  }

  // ------------------------------------------------------------------ meshes
  build(mats) {
    const g = (this.group = new THREE.Group());
    g.name = 'terrain';
    const { W, h } = this, m = this.map, G = m.ground;
    const cBase = new THREE.Color(G.base), cAlt = new THREE.Color(G.alt), cSteep = new THREE.Color(G.steep), cShoulder = new THREE.Color(G.shoulder);
    const cSand = new THREE.Color(m.winter ? 0x8fa0b5 : 0xcdb482), cYard = new THREE.Color(m.winter ? 0xbfcbdd : m.dune ? 0xcdb079 : m.yardCol || 0xa58a5c), cBed = new THREE.Color(m.winter ? 0x33475c : 0x4d6a5a), c = new THREE.Color();
    this.color = (x, z, y, ny, d, wd, out, dirt = 0, shade = 0) => {
      const n = this.noise.fbm(x * 0.021, z * 0.021, 3) * 0.5 + 0.5, n2 = this.noise.noise(x * 0.16, z * 0.16);
      out.copy(cBase).lerp(cAlt, clamp(n * 1.3 - 0.15 + n2 * 0.18, 0, 1));
      out.lerp(cSteep, smoothstep(m.winter ? 0.74 : 0.8, m.winter ? 0.6 : 0.62, ny + n2 * 0.03));
      if (dirt > 0) out.lerp(cYard, dirt * (0.72 + n2 * 0.2)); if (d < 14) out.lerp(cShoulder, (1 - smoothstep(this.hw + 0.6, this.hw + 2.5 + n2 * 0.9, d)) * 0.9);
      if (this.hasWater && !m.city) { out.lerp(cSand, 1 - smoothstep(1, 7 + n2 * 2, wd)); if (y < 0) out.lerp(cBed, smoothstep(0, -2.4, y)); }
      out.multiplyScalar((0.95 + n2 * 0.05) * (1 - shade));
      return out;
    };
    // LOD index buffers (with skirts)
    const V = CHUNK + 1;
    const lodIndex = (step) => {
      const idx = [], q = (x, z) => z * V + x;
      for (let z = 0; z < CHUNK; z += step) for (let x = 0; x < CHUNK; x += step) {
        const a = q(x, z), b = q(x + step, z), cc = q(x, z + step), d = q(x + step, z + step);
        idx.push(a, cc, b, b, cc, d);
      }
      const sk = V * V, edge = (f, base, flip) => {
        for (let i = 0; i < CHUNK; i += step) {
          const a = f(i), b = f(i + step), a2 = sk + base * V + i, b2 = sk + base * V + i + step;
          if (flip) idx.push(a, b, a2, b, b2, a2); else idx.push(a, a2, b, b, a2, b2);
        }
      };
      edge((i) => q(i, 0), 0, true); edge((i) => q(i, CHUNK), 1, false); edge((i) => q(0, i), 2, false); edge((i) => q(CHUNK, i), 3, true);
      return new THREE.BufferAttribute(new Uint16Array(idx), 1);
    };
    const LODS = [1, 2, 4, 8].map(lodIndex);
    this.chunks = [];
    const total = V * V + 4 * V;
    for (let cz = 0; cz < this.nz / CHUNK; cz++) for (let cx = 0; cx < this.nx / CHUNK; cx++) {
      const P = new Float32Array(total * 3), N = new Float32Array(total * 3), C = new Float32Array(total * 4);
      let ymin = 1e9, ymax = -1e9;
      const put = (o, gx, gz, drop) => {
        const k = gz * W + gx, x = this.x0 + gx * CELL, z = this.z0 + gz * CELL, y = h[k];
        const xl = h[gz * W + Math.max(gx - 1, 0)], xr = h[gz * W + Math.min(gx + 1, this.nx)], zl = h[Math.max(gz - 1, 0) * W + gx], zr = h[Math.min(gz + 1, this.nz) * W + gx];
        let ax = (xl - xr) / (2 * CELL), az = (zl - zr) / (2 * CELL); const l = 1 / Math.hypot(ax, 1, az);
        P[o * 3] = x; P[o * 3 + 1] = y - drop; P[o * 3 + 2] = z; N[o * 3] = ax * l; N[o * 3 + 1] = l; N[o * 3 + 2] = az * l;
        this.color(x, z, y, l, this.roadDist[k], this.waterDist[k], c, this.dirt[k], this.shade[k]); C[o * 4] = c.r; C[o * 4 + 1] = c.g; C[o * 4 + 2] = c.b; C[o * 4 + 3] = Math.min(1, Math.max(this.dirt[k] * 1.3, (1 - smoothstep(this.hw + 0.8, this.hw + 2.7, this.roadDist[k])), this.map.dune || this.map.city ? 1 : 0, this.hasWater ? 1 - smoothstep(2, 7, this.waterDist[k]) : 0, 1 - smoothstep(0.62, 0.8, l)));
        ymin = Math.min(ymin, y - drop); ymax = Math.max(ymax, y);
      };
      const ox = cx * CHUNK, oz = cz * CHUNK;
      for (let z = 0; z < V; z++) for (let x = 0; x < V; x++) put(z * V + x, ox + x, oz + z, 0);
      for (let i = 0; i < V; i++) {
        put(V * V + i, ox + i, oz, 4); put(V * V + V + i, ox + i, oz + CHUNK, 4);
        put(V * V + 2 * V + i, ox, oz + i, 4); put(V * V + 3 * V + i, ox + CHUNK, oz + i, 4);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 4));
      geo.setIndex(LODS[2]);
      const S = CHUNK * CELL, mx = this.x0 + (ox + CHUNK / 2) * CELL, mz = this.z0 + (oz + CHUNK / 2) * CELL;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(mx, (ymin + ymax) / 2, mz), Math.hypot(S * 0.71, (ymax - ymin) / 2));
      const mesh = new THREE.Mesh(geo, mats.ground);
      mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 4;
      g.add(mesh); this.chunks.push({ mesh, mx, mz, lod: 2 });
    }
    this.LODS = LODS;
    this._buildFar(g, mats); this._buildRoad(g, mats); if (m.kerb) this._buildKerb(g, mats);
    return g;
  }

  updateLOD(x, z) {
    const R = (CHUNK * CELL) / 2;
    for (const c of this.chunks) {
      const d = Math.hypot(Math.max(Math.abs(c.mx - x) - R, 0), Math.max(Math.abs(c.mz - z) - R, 0));
      const l = d < 70 ? 0 : d < 210 ? 1 : d < 520 ? 2 : 3;
      if (l !== c.lod) { c.lod = l; c.mesh.geometry.setIndex(this.LODS[l]); }
    }
  }

  // surrounding hills / mountains: faceted rings around the detailed grid
  _buildFar(g, mats) {
    const m = this.map, P = [], C = [], c = new THREE.Color();
    const cx = (this.x0 + this.x1) / 2, cz = (this.z0 + this.z1) / 2, hx = (this.x1 - this.x0) / 2, hz = (this.z1 - this.z0) / 2;
    const alp = m.mountains && m.mountains.sharp > 0.5, rings = alp ? Array.from({ length: 44 }, (_, i) => i * 14 + i ** 2 * 1.02) : [0, 60, 150, 270, 420, 600, 820, 1100, 1450, 1900, 2500], SEG = alp ? 400 : 168;
    const ring = (o, k) => { // point on a rounded rectangle offset by o
      const per = 4 * (hx + hz); let s = (k / SEG) * per; let x, z, nx = 0, nz = 0;
      if (s < 2 * hx) { x = -hx + s; z = -hz; nz = -1; } else if ((s -= 2 * hx) < 2 * hz) { x = hx; z = -hz + s; nx = 1; } else if ((s -= 2 * hz) < 2 * hx) { x = hx - s; z = hz; nz = 1; } else { s -= 2 * hx; x = -hx; z = hz - s; nx = -1; }
      const l = Math.hypot(x / hx, z / hz), ax = x / hx / l, az = z / hz / l, t = Math.min(1, o / 500);
      let dx = lerp(nx, ax, t), dz = lerp(nz, az, t); const q = Math.hypot(dx, dz) || 1;
      return [cx + x + (dx / q) * o, cz + z + (dz / q) * o];
    };
    const pts = rings.map((o, r) => Array.from({ length: SEG }, (_, k) => {
      const [x, z] = ring(o, k);
      if (r === 0) return [x, this.terrainAt(x, z) - 0.5, z];
      const j = alp ? (r > 1 ? 7 : 0) : r > 2 && m.mountains ? 26 : 0;
      const X = x + this.noise.noise(x * 0.01, z * 0.01) * j, Z = z + this.noise.noise(z * 0.01, x * 0.01) * j;
      return [X, this.farHeight(X, Z), Z];
    }));
    const far = new THREE.Color(m.ground.far), rock = new THREE.Color(m.mountains ? m.mountains.rock : m.ground.steep), cap = new THREE.Color(m.mountains ? m.mountains.cap : m.ground.far), bed = new THREE.Color(m.winter ? 0x33475c : 0x4d6a5a);
    const forest = new THREE.Color(m.winter ? 0x6f8296 : m.id === 'bieszczady' ? 0xb0622a : m.id === 'beskid' ? 0x6d6a34 : 0x3f6a38);
    const tri = (a, b, d) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = Math.abs(ny) / Math.hypot(nx, ny, nz), y = (a[1] + b[1] + d[1]) / 3;
      c.copy(far);
      if (!m.city && !m.dune) c.lerp(forest, clamp(this.noise.fbm(a[0] * 0.004, a[2] * 0.004, 2) + 0.55, 0, 0.9) * (m.mountains && m.mountains.sharp > 0.5 ? 1 - smoothstep(60, 190, y) : 1));
      if (m.mountains) { c.lerp(cap, smoothstep(m.mountains.h * 0.3, m.mountains.h * 0.8, y)); c.lerp(rock, smoothstep(0.86, 0.6, s) * (m.mountains.sharp > 0.2 ? 0.9 : 0.35)); }
      if (y < 0) c.copy(bed);
      c.multiplyScalar(0.93 + 0.14 * Math.abs((Math.sin(a[0] * 12.9 + a[2] * 78.2) * 43758.5) % 1));
      if (ny > 0) P.push(...a, ...b, ...d); else P.push(...a, ...d, ...b);
      for (let i = 0; i < 3; i++) C.push(c.r, c.g, c.b);
    };
    for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < SEG; k++) {
      const a = pts[r][k], b = pts[r][(k + 1) % SEG], d = pts[r + 1][k], e = pts[r + 1][(k + 1) % SEG];
      tri(a, b, d); tri(b, e, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mats.far); mesh.matrixAutoUpdate = false; g.add(mesh);
  }

  _buildKerb(g, mats) { // granite kerbstones, one instance-free ribbon with a joint every two metres
    const t = this.track, P = [], C = [], c = new THREE.Color(), base = [0x9a9486, 0xa8a294, 0x8d877a]; let S = 1; const tri = (a, b, d, col) => { if (S > 0) P.push(...a, ...d, ...b); else P.push(...a, ...b, ...d); c.set(col); for (let i = 0; i < 3; i++) C.push(c.r, c.g, c.b); }, quad = (a, b, d, e, col) => { tri(a, b, d, col); tri(a, d, e, col); };
    for (const s of [-1, 1]) for (let i = 0; i < t.n; i++) { S = s; const j = (i + 1) % t.n; if (t.bridge[i] || t.bridge[j]) continue; const p = (k, l, y, f) => { const x = t.x[k] + t.tz[k] * l * s, z = t.z[k] - t.tx[k] * l * s; const x2 = t.x[k === i ? j : i] + t.tz[k === i ? j : i] * l * s, z2 = t.z[k === i ? j : i] - t.tx[k === i ? j : i] * l * s; return [x + (x2 - x) * f, t.h[k] + y, z + (z2 - z) * f]; }, a = this.hw - 0.02, b = this.hw + KERB, col = this.map.city ? [0x6f6a62, 0x7a746a, 0x655f57][(i * 7) % 3] : base[(i * 7) % 3], f = 0.012;
      const A = p(i, a, 0.0, f), B = p(j, a, 0.0, f), Au = p(i, a + 0.03, 0.09, f), Bu = p(j, a + 0.03, 0.09, f), D = p(i, b, 0.09, f), E = p(j, b, 0.09, f), Dl = p(i, b, -0.3, f), El = p(j, b, -0.3, f); quad(A, B, Bu, Au, col); quad(Au, Bu, E, D, col); quad(D, E, El, Dl, col); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: this.map.city ? 0.45 : 0.85, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, envMapIntensity: 0.5 })); m.receiveShadow = true; m.matrixAutoUpdate = false; g.add(m);
  }

  _buildRoad(g, mats) {
    const t = this.track, hw = this.hw, SEGS = 120; // samples per draw chunk
    const prof = [[-hw - SKIRT, -0.5, 0], [-hw, 0, 0.02], [-hw * 0.5, 0, 0.26], [0, 0, 0.5], [hw * 0.5, 0, 0.74], [hw, 0, 0.98], [hw + SKIRT, -0.5, 1]];
    for (let s0 = 0; s0 < t.n; s0 += SEGS) {
      const cnt = Math.min(SEGS, t.n - s0), P = [], N = [], U = [], I = [];
      for (let k = 0; k <= cnt; k++) {
        const i = (s0 + k) % t.n, lx = t.tz[i], lz = -t.tx[i], gr = t.grade[i], nl = 1 / Math.hypot(1, gr);
        for (const [l, dy, u] of prof) {
          P.push(t.x[i] + lx * l, t.h[i] + dy, t.z[i] + lz * l);
          N.push(-t.tx[i] * gr * nl, nl, -t.tz[i] * gr * nl); U.push(u, ((s0 + k) * DS) / 8);
        }
        if (k < cnt) for (let q = 0; q < 6; q++) { const a = k * 7 + q, b = a + 7; I.push(a, b, a + 1, a + 1, b, b + 1); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
      const mesh = new THREE.Mesh(geo, mats.road); mesh.renderOrder = 3; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; g.add(mesh);
    }
  }
}
