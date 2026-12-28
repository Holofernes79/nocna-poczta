import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../util/math.js';

function paint(geo, r, g, b) {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = r; arr[i * 3 + 1] = g; arr[i * 3 + 2] = b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function jitterCone(geo, rng, amp = 0.12) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y < 0) {
      const s = 1 + (rng() - 0.5) * amp * 2;
      p.setX(i, p.getX(i) * s);
      p.setZ(i, p.getZ(i) * s);
      p.setY(i, y - rng() * 0.22 * Math.abs(y));
    }
  }
  p.needsUpdate = true;
  return geo;
}

function spruceGeometry(variant, rng) {
  const parts = [];
  const H = variant === 0 ? 12.5 : variant === 1 ? 9.2 : 5.6;
  const tiers = variant === 0 ? 11 : variant === 1 ? 9 : 6;
  const baseR = variant === 0 ? 2.15 : variant === 1 ? 2.35 : 1.5;

  // trunk
  const trunk = new THREE.CylinderGeometry(0.07, 0.16, H * 0.55, 5);
  trunk.translate(0, H * 0.275, 0);
  parts.push(paint(trunk, 0.15, 0.11, 0.08));

  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const y = H * (0.10 + f * 0.83);
    const r = baseR * (1 - f * 0.90) * (0.88 + rng() * 0.24);
    const th = H * 0.135 * (1 - f * 0.28);
    const cone = new THREE.ConeGeometry(r, th, 9, 1, true);
    jitterCone(cone, rng, 0.13);
    cone.translate(0, y, 0);
    const shade = 0.82 + rng() * 0.3;
    parts.push(paint(cone, 0.065 * shade, 0.125 * shade, 0.10 * shade));
    // snow lying on top of the branch tier
    const snow = new THREE.ConeGeometry(r * 0.66, th * 0.34, 9, 1, true);
    jitterCone(snow, rng, 0.16);
    snow.translate(0, y + th * 0.36, 0);
    const sb = 0.88 + rng() * 0.12;
    parts.push(paint(snow, 0.86 * sb, 0.91 * sb, 0.97 * sb));
  }
  // snow crown
  const crown = new THREE.ConeGeometry(baseR * 0.09, H * 0.07, 6, 1, true);
  crown.translate(0, H * 0.97, 0);
  parts.push(paint(crown, 0.88, 0.93, 0.99));

  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

function birchGeometry(rng) {
  // a bare, pale-trunked birch — strong silhouette near the village
  const parts = [];
  const H = 7.5;
  const trunk = new THREE.CylinderGeometry(0.05, 0.13, H * 0.7, 6);
  trunk.translate(0, H * 0.35, 0);
  parts.push(paint(trunk, 0.42, 0.41, 0.38));
  const branch = (x0, y0, z0, len, ang, tilt, thick) => {
    const g = new THREE.CylinderGeometry(0.02, thick, len, 4);
    g.translate(0, len / 2, 0);
    g.rotateZ(ang);
    g.rotateX(tilt);
    g.translate(x0, y0, z0);
    parts.push(paint(g, 0.30, 0.28, 0.25));
  };
  for (let i = 0; i < 9; i++) {
    const a = rng() * Math.PI * 2;
    const y = H * (0.35 + rng() * 0.42);
    branch(Math.cos(a) * 0.06, y, Math.sin(a) * 0.06, 1.1 + rng() * 1.5, 0.5 + rng() * 0.6, a, 0.045);
  }
  // fine twigs
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2;
    const y = H * (0.55 + rng() * 0.4);
    branch(Math.cos(a) * 0.9, y, Math.sin(a) * 0.9, 0.5 + rng() * 0.8, 0.8 + rng() * 0.5, a, 0.018);
  }
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

function bushGeometry(rng) {
  const parts = [];
  const main = new THREE.SphereGeometry(1, 7, 5);
  main.scale(1.0, 0.55, 1.0);
  main.translate(0, 0.42, 0);
  parts.push(paint(main, 0.84, 0.89, 0.96));
  for (let i = 0; i < 5; i++) {
    const tw = new THREE.CylinderGeometry(0.012, 0.02, 0.7 + rng() * 0.5, 3);
    tw.rotateZ((rng() - 0.5) * 0.6);
    tw.rotateX((rng() - 0.5) * 0.6);
    tw.translate((rng() - 0.5) * 0.8, 0.5, (rng() - 0.5) * 0.8);
    parts.push(paint(tw, 0.18, 0.15, 0.12));
  }
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

function reedGeometry(rng) {
  const parts = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const h = 0.8 + rng() * 0.9;
    const g = new THREE.CylinderGeometry(0.008, 0.015, h, 3);
    g.rotateZ((rng() - 0.5) * 0.35);
    g.rotateX((rng() - 0.5) * 0.35);
    g.translate((rng() - 0.5) * 0.16, h / 2, (rng() - 0.5) * 0.16);
    parts.push(paint(g, 0.20, 0.17, 0.13));
    const head = new THREE.CylinderGeometry(0.025, 0.025, 0.16, 4);
    head.translate((rng() - 0.5) * 0.16, h * 0.95, (rng() - 0.5) * 0.16);
    parts.push(paint(head, 0.16, 0.12, 0.09));
  }
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return g;
}

export function buildTrees(layout, materials) {
  const group = new THREE.Group();
  group.name = 'trees';
  const treeMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.94, metalness: 0.0,
    side: THREE.DoubleSide, dithering: true,
  });

  const rng = mulberry32(8801);
  const variants = [spruceGeometry(0, rng), spruceGeometry(1, rng), spruceGeometry(2, rng)];
  const buckets = [[], [], [], []];
  for (const t of layout.trees) {
    const v = t.v === 1 ? 3 : Math.floor(rng() * 3);
    buckets[v].push(t);
  }

  const dummy = new THREE.Object3D();
  buckets.forEach((list, i) => {
    if (!list.length) return;
    const geo = i === 3 ? birchGeometry(mulberry32(123)) : variants[i];
    const mesh = new THREE.InstancedMesh(geo, treeMat, list.length);
    for (let k = 0; k < list.length; k++) {
      const t = list[k];
      dummy.position.set(t.x, t.y - 0.15, t.z);
      dummy.rotation.set(0, t.rot, 0);
      const s = t.s ?? 1;
      dummy.scale.set(s, s * (0.92 + (k % 7) * 0.02), s);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
  });

  // bushes
  {
    const bgeo = bushGeometry(mulberry32(77));
    const mesh = new THREE.InstancedMesh(bgeo, treeMat, layout.bushes.length);
    for (let i = 0; i < layout.bushes.length; i++) {
      const b = layout.bushes[i];
      dummy.position.set(b.x, b.y - 0.1, b.z);
      dummy.rotation.set(0, b.rot, 0);
      dummy.scale.setScalar(b.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // reeds
  {
    const rgeo = reedGeometry(mulberry32(33));
    const mesh = new THREE.InstancedMesh(rgeo, treeMat, layout.reeds.length);
    for (let i = 0; i < layout.reeds.length; i++) {
      const r = layout.reeds[i];
      dummy.position.set(r.x, r.y - 0.05, r.z);
      dummy.rotation.set(0, r.rot, 0);
      dummy.scale.setScalar(r.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    group.add(mesh);
  }

  return group;
}
