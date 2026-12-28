import * as THREE from 'three';

// Strings of triangular pennants across the lane. The cloth is a tiny custom
// shader: the top edge is pinned to the sagging rope, the point swings in the
// wind. One draw call for every flag in the village.
export function buildPennants(road, groundAt, materials) {
  const group = new THREE.Group();
  group.name = 'pennants';
  const uniforms = { uTime: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec3 aColor;
      attribute float aPhase;
      attribute float aHang;
      varying vec3 vColor;
      uniform float uTime;
      void main() {
        vColor = aColor;
        vec3 p = position;
        float hang = aHang;
        p.z += sin(uTime * 2.4 + aPhase + p.x * 1.4) * 0.17 * hang;
        p.x += sin(uTime * 1.7 + aPhase * 1.7) * 0.055 * hang;
        p.y += sin(uTime * 3.1 + aPhase * 0.6) * 0.032 * hang;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      void main() { gl_FragColor = vec4(vColor, 1.0); }
    `,
    side: THREE.DoubleSide,
  });

  const palette = [
    new THREE.Color(0xc8402f),
    new THREE.Color(0xeee1c4),
    new THREE.Color(0x3d7351),
    new THREE.Color(0xd3a243),
    new THREE.Color(0x9c3b5a),
  ];

  const positions = [];
  const colors = [];
  const phases = [];
  const hangs = [];
  const indices = [];
  const ropePoints = [];
  let phase = 0;

  const strings = [0.982, 0.028, 0.078, 0.128];
  for (const t of strings) {
    const s = road.atT(t);
    const c = s.p;
    const r = s.right;
    const yTop = c.y + 5.15;
    const half = 4.15;

    for (const side of [-1, 1]) {
      const px = c.x + r.x * side * half;
      const pz = c.z + r.z * side * half;
      const gy = groundAt(px, pz);
      const hgt = yTop + 0.22 - gy;
      if (hgt > 0.5) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, hgt, 7), materials.woodDark);
        pole.position.set(px, gy + hgt / 2, pz);
        group.add(pole);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), materials.roofSnow);
        cap.position.set(px, gy + hgt + 0.02, pz);
        group.add(cap);
      }
    }

    const n = 17;
    for (let i = 0; i < n; i++) {
      const u0 = -1 + (2 * i) / n;
      const u1 = -1 + (2 * (i + 1)) / n;
      const ax = c.x + r.x * u0 * half;
      const az = c.z + r.z * u0 * half;
      const bx = c.x + r.x * u1 * half;
      const bz = c.z + r.z * u1 * half;
      const y0 = yTop - Math.sin(((u0 + 1) / 2) * Math.PI) * 0.34;
      const y1 = yTop - Math.sin(((u1 + 1) / 2) * Math.PI) * 0.34;
      const base = positions.length / 3;
      positions.push(
        ax, y0, az,
        bx, y1, bz,
        (ax + bx) / 2, (y0 + y1) / 2 - 0.44, (az + bz) / 2,
      );
      const col = palette[(i + (t * 100)) % palette.length | 0];
      for (let k = 0; k < 3; k++) colors.push(col.r, col.g, col.b);
      const ph = phase + i * 0.63;
      phases.push(ph, ph + 0.18, ph + 0.4);
      hangs.push(0, 0, 1);
      indices.push(base, base + 1, base + 2);
    }

    // the rope, sampled with the same sag
    for (let i = 0; i <= 18; i++) {
      const u = -1 + (2 * i) / 18;
      ropePoints.push(
        c.x + r.x * u * half,
        yTop - Math.sin(((u + 1) / 2) * Math.PI) * 0.34,
        c.z + r.z * u * half,
      );
    }
    phase += 7.3;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geo.setAttribute('aHang', new THREE.Float32BufferAttribute(hangs, 1));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  group.add(mesh);

  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropePoints, 3));
  const line = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0x241a12 }));
  group.add(line);

  return {
    group,
    update(time) { uniforms.uTime.value = time; },
  };
}
