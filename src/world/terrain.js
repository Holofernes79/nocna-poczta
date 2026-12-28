import * as THREE from 'three';
import { Simplex2, clamp, smoothstep, lerp } from '../util/math.js';

export const POND = { x: 0, z: -10, rx: 104, rz: 84, y: 0.0 };

// Height of the visible ice surface (matches buildIce): a shallow dish whose
// edge sits at -0.03 and whose middle sinks 6 cm lower.
export function iceYAt(base, x, z) {
  const pr = base.pondPR(x, z);
  const rr = Math.min(1, pr / 1.045);
  return POND.y - 0.03 - (1 - rr) * 0.06;
}

export class BaseTerrain {
  constructor(seed = 20261224) {
    this.noise = new Simplex2(seed);
    this.noiseB = new Simplex2(seed + 991);
  }

  pondPR(x, z) {
    const px = (x - POND.x) / POND.rx;
    const pz = (z - POND.z) / POND.rz;
    return Math.hypot(px, pz);
  }

  bump(x, z, cx, cz, r) {
    const d = Math.hypot(x - cx, z - cz);
    return 1 - smoothstep(0, r, d);
  }

  height(x, z) {
    const pr = this.pondPR(x, z);
    const n = this.noise;

    const shore = smoothstep(0.95, 1.10, pr);
    let h = -1.55 + 2.15 * shore + 8.6 * smoothstep(1.06, 2.05, pr);
    h += 5.2 * this.bump(x, z, 0, 215, 300);        // village shelf
    h += 24 * this.bump(x, z, 0, -240, 195);        // northern forest ridge
    h += 21 * this.bump(x, z, 300, 20, 235);        // eastern hill
    h += 24 * this.bump(x, z, -300, -70, 245);      // western hill
    h += 6.5 * this.bump(x, z, -12, 210, 78);       // church knoll
    h += 4.0 * this.bump(x, z, 175, 165, 150);      // south-east shoulder
    h += 3.5 * n.fbm(x * 0.011 + 40, z * 0.011 - 17, 4) * smoothstep(0.90, 1.35, pr);
    h += 0.55 * n.fbm(x * 0.045 - 9, z * 0.045 + 33, 2) * smoothstep(0.95, 1.12, pr);
    return h;
  }

  // shore line wobble used to build an irregular ice edge
  shoreR(x, z, ang) {
    return this.noiseB.fbm(Math.cos(ang) * 2.4 + 10, Math.sin(ang) * 2.4 + 10, 3) * 0.035;
  }
}

export class Terrain {
  constructor(road, base) {
    this.road = road;
    this.base = base;
    this.pads = [];
    this.size = 1200;
    this.seg = 420;
  }

  addPad(x, z, r, y) {
    this.pads.push({ x, z, r, y });
  }

  heightAt(x, z) {
    let h = this.base.height(x, z);

    // flatten under buildings
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      const d = Math.hypot(x - p.x, z - p.z);
      if (d < p.r) {
        const w = 1 - smoothstep(p.r * 0.55, p.r, d);
        h = lerp(h, p.y, w);
      }
    }

    // Carve a trench for the road bed. The road ribbon and its banks cover it,
    // so it can be deeper than the coarse terrain grid can follow.
    const near = this.road.nearest(x, z, 34);
    if (near) {
      const d = near.dist;
      const w = 1 - smoothstep(5.2, 30, d);
      h = lerp(h, near.y - 0.20, w);
    }
    return h;
  }

  // fast bilinear ground sampler for the car
  buildSampler(res = 768) {
    const S = this.size, half = S / 2, cell = S / (res - 1);
    const data = new Float32Array(res * res);
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const x = -half + i * cell;
        const z = -half + j * cell;
        data[j * res + i] = this.heightAt(x, z);
      }
    }
    this.sampler = { res, cell, half, data };
    this.sampleHeight = (x, z) => {
      const fx = (x + half) / cell, fz = (z + half) / cell;
      const i = clamp(Math.floor(fx), 0, res - 2), j = clamp(Math.floor(fz), 0, res - 2);
      const tx = clamp(fx - i, 0, 1), tz = clamp(fz - j, 0, 1);
      const d = data;
      const a = d[j * res + i], b = d[j * res + i + 1];
      const c = d[(j + 1) * res + i], e = d[(j + 1) * res + i + 1];
      return lerp(lerp(a, b, tx), lerp(c, e, tx), tz);
    };
    return this.sampleHeight;
  }

  buildMesh(materials, occluders = []) {
    const { seg, size } = this;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const base = this.base;

    // spatial hash of occluders for cheap baked contact shadow
    const CELL = 12;
    const grid = new Map();
    const key = (ix, iz) => ix * 10007 + iz;
    for (const o of occluders) {
      const ix = Math.floor(o.x / CELL), iz = Math.floor(o.z / CELL);
      // spread across neighbouring cells so lookups are simple
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const k = key(ix + dx, iz + dz);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(o);
      }
    }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      let h = this.heightAt(x, z);
      // micro relief (do not disturb the road bed)
      const near = this.road.nearest(x, z, 12);
      const flat = near ? smoothstep(3.0, 9.0, near.dist) : 1;
      h += (base.noise.fbm(x * 0.21, z * 0.21, 2)) * 0.12 * flat;
      pos.setY(i, h);
      // faint tonal variation in the snow
      let v = 0.93 + 0.07 * base.noise.noise(x * 0.05, z * 0.05);
      // baked contact shadow from trees and houses
      const bucket = grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (bucket) {
        let occ = 0;
        for (const o of bucket) {
          const d = Math.hypot(x - o.x, z - o.z);
          if (d < o.r) { const f = 1 - d / o.r; occ += f * f * o.s; }
        }
        v *= 1 - Math.min(0.55, occ);
      }
      colors[i * 3] = v; colors[i * 3 + 1] = v; colors[i * 3 + 2] = v * 1.02;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    // Cut a hole in the terrain along the road corridor. The road ribbon and
    // its banks fill it exactly, and the hole stops the coarse grid from
    // covering the asphalt with snow.
    const index = geo.index;
    const dists = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const near = this.road.nearest(pos.getX(i), pos.getZ(i), 9);
      dists[i] = near ? near.dist : 99;
    }
    const keep = [];
    for (let t = 0; t < index.count; t += 3) {
      const a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2);
      // Cut only as far as the road bank reaches; the old 6.4 m hole left a
      // 1.4 m strip of nothing where an off-road car could hover.
      if (Math.min(dists[a], dists[b], dists[c]) < 5.0) continue;
      keep.push(a, b, c);
    }
    geo.setIndex(keep);

    geo.computeVertexNormals();

    const mat = materials.snowGround;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  buildIce(materials) {
    // irregular ice disc, slightly below the shore line
    const segs = 180, rings = 46;
    const positions = [], uvs = [], indices = [];
    const cx = POND.x, cz = POND.z;
    for (let r = 0; r <= rings; r++) {
      const rr = r / rings;
      for (let a = 0; a < segs; a++) {
        const ang = a / segs * Math.PI * 2;
        const wob = 1 + this.base.shoreR(cx, cz, ang) * (rr * rr);
        const x = cx + Math.cos(ang) * POND.rx * 1.045 * rr * wob;
        const z = cz + Math.sin(ang) * POND.rz * 1.045 * rr * wob;
        const y = POND.y - 0.03 - (1 - rr) * 0.06;
        positions.push(x, y, z);
        uvs.push(x / 26, z / 26);
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let a = 0; a < segs; a++) {
        const a0 = r * segs + a, a1 = r * segs + (a + 1) % segs;
        const b0 = (r + 1) * segs + a, b1 = (r + 1) * segs + (a + 1) % segs;
        indices.push(a0, b0, b1, a0, b1, a1);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, materials.ice);
    mesh.receiveShadow = true;
    mesh.name = 'pond';
    return mesh;
  }

  buildShore(materials) {
    // a soft snow rim where the ice meets the bank, hides the mesh seam
    const segs = 220, ringsN = 6;
    const positions = [], uvs = [], indices = [];
    const cx = POND.x, cz = POND.z;
    for (let a = 0; a < segs; a++) {
      const ang = a / segs * Math.PI * 2;
      const wob = 1 + this.base.shoreR(cx, cz, ang) * 1.3;
      for (let r = 0; r <= ringsN; r++) {
        const t = r / ringsN;
        const rad = 0.94 + t * 0.24;
        const x = cx + Math.cos(ang) * POND.rx * rad * wob;
        const z = cz + Math.sin(ang) * POND.rz * rad * wob;
        const ground = this.heightAt(x, z);
        const inner = POND.y + 0.012 + (t * t) * 0.25;
        let y = inner + Math.max(0, ground - inner) * smoothstep(0.15, 1.0, t);
        if (t >= 0.999) y = ground + 0.02;
        y += (this.base.noiseB.fbm(x * 0.08, z * 0.08, 2)) * 0.10 * t;
        positions.push(x, y, z);
        uvs.push(a / segs * 8, t * 2);
      }
    }
    for (let a = 0; a < segs; a++) {
      const a2 = (a + 1) % segs;
      for (let r = 0; r < ringsN; r++) {
        const i0 = a * (ringsN + 1) + r;
        const i1 = a2 * (ringsN + 1) + r;
        const i2 = a * (ringsN + 1) + r + 1;
        const i3 = a2 * (ringsN + 1) + r + 1;
        indices.push(i0, i1, i2, i2, i1, i3);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, materials.snowBank);
    mesh.receiveShadow = true;
    mesh.name = 'shore';
    return mesh;
  }
}
