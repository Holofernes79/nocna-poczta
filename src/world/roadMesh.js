import * as THREE from 'three';
import { ROAD_HALF } from './road.js';

// Ribbon road with crown, plus sculpted plough banks on both shoulders.
export function buildRoad(road, terrain, materials) {
  const group = new THREE.Group();
  group.name = 'road';

  const step = 2;
  const N = road.N;
  const across = 16;
  const pos = [], uv = [], idx = [];

  for (let i = 0; i < N; i += step) {
    const s = road.samples[i];
    for (let j = 0; j <= across; j++) {
      const u = j / across;
      const lateral = (u * 2 - 1) * ROAD_HALF;
      const rut = Math.exp(-(((u - 0.305) / 0.075) ** 2)) + Math.exp(-(((u - 0.695) / 0.075) ** 2));
      const ridge = Math.exp(-(((u - 0.5) / 0.10) ** 2));
      const bump = (Math.sin(s.d * 0.9 + u * 7.0) + Math.sin(s.d * 2.3 + u * 3.0)) * 0.006;
      const y = s.p.y + 0.02 + ridge * 0.035 - rut * 0.075 + bump;
      pos.push(s.p.x + s.right.x * lateral, y, s.p.z + s.right.z * lateral);
      uv.push(u, s.d / 14);
    }
  }
  const rows = Math.ceil(N / step);
  for (let r = 0; r < rows; r++) {
    const r2 = (r + 1) % rows;
    for (let j = 0; j < across; j++) {
      const a = r * (across + 1) + j;
      const b = r * (across + 1) + j + 1;
      const c = r2 * (across + 1) + j;
      const d = r2 * (across + 1) + j + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, materials.road);
  mesh.receiveShadow = true;
  group.add(mesh);

  // ---- banks ----
  const profileT = [0, 0.05, 0.14, 0.30, 0.55, 0.80, 1.0];
  const profileH = [0.03, 0.16, 0.25, 0.19, 0.10, 0.04, 0.0];
  const bankWidth = 6.4;
  const bpos = [], buv = [], bcol = [], bidx = [];
  for (let side = -1; side <= 1; side += 2) {
    const startIndex = bpos.length / 3;
    for (let i = 0; i < N; i += step) {
      const s = road.samples[i];
      const wob = 0.72 + 0.55 * (0.5 + 0.5 * Math.sin(s.d * 0.33 + side * 2.1))
        * (0.7 + 0.3 * Math.sin(s.d * 1.7 + 1.3));
      for (let j = 0; j < profileT.length; j++) {
        const t = profileT[j];
        const lateral = side * (ROAD_HALF - 0.14 + t * bankWidth);
        const x = s.p.x + s.right.x * lateral;
        const z = s.p.z + s.right.z * lateral;
        let y = s.p.y + profileH[j] * wob;
        if (j === profileT.length - 1) {
          y = terrain.heightAt(x, z) + 0.02;
        } else if (j > 2) {
          const ground = terrain.heightAt(x, z);
          y = Math.max(y * 0.9, ground + 0.06);
        }
        bpos.push(x, y, z);
        buv.push(t * 2, s.d / 10);
        const shade = 0.92 + 0.08 * Math.sin(s.d * 0.9 + j * 1.7 + side);
        bcol.push(shade, shade, shade * 1.01);
      }
    }
    const rowsB = Math.ceil(N / step);
    const cols = profileT.length;
    for (let r = 0; r < rowsB; r++) {
      const r2 = (r + 1) % rowsB;
      for (let j = 0; j < cols - 1; j++) {
        const a = startIndex + r * cols + j;
        const b = startIndex + r * cols + j + 1;
        const c = startIndex + r2 * cols + j;
        const d = startIndex + r2 * cols + j + 1;
        if (side > 0) bidx.push(a, b, c, b, d, c);
        else bidx.push(a, c, b, b, c, d);
      }
    }
  }
  const bgeo = new THREE.BufferGeometry();
  bgeo.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3));
  bgeo.setAttribute('uv', new THREE.Float32BufferAttribute(buv, 2));
  bgeo.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3));
  bgeo.setIndex(bidx);
  bgeo.computeVertexNormals();
  const banks = new THREE.Mesh(bgeo, materials.snowBank);
  banks.receiveShadow = true;
  banks.name = 'banks';
  group.add(banks);

  return group;
}
