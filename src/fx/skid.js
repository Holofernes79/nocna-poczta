import * as THREE from 'three';

// Tyre tracks pressed into the snow. A ring buffer of quads drawn with a
// standard MeshBasicMaterial: the canvas map feathers the side edges, while
// per-vertex colours darken the fresh track and fade it back towards the snow
// colour over ~26 s. Built-in attributes/material keep the transparent pass
// predictable (a custom ShaderMaterial with extra attributes rendered blank
// on this renderer).
function makeTrackTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const x = c.getContext('2d');
  x.clearRect(0, 0, 64, 64);
  for (let px = 0; px < 64; px++) {
    const t = px / 63;
    const edge = THREE.MathUtils.smoothstep(t, 0.0, 0.24) * (1.0 - THREE.MathUtils.smoothstep(t, 0.76, 1.0));
    x.fillStyle = `rgba(255,255,255,${edge})`;
    x.fillRect(px, 0, 1, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

const DARK = [0.012, 0.020, 0.042];
const SNOW = [0.50, 0.57, 0.67];

export class SkidMarks {
  constructor(scene, max = 900) {
    this.max = max;
    this.cursor = 0;
    this.last = null;
    this.time = 0;
    this.lastColor = -10;

    const pos = new Float32Array(max * 18);
    const uv = new Float32Array(max * 12);
    const col = new Float32Array(max * 18);
    for (let i = 0; i < max * 6; i++) {
      col[i * 3] = SNOW[0];
      col[i * 3 + 1] = SNOW[1];
      col[i * 3 + 2] = SNOW[2];
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));

    const mat = new THREE.MeshBasicMaterial({
      map: makeTrackTexture(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexColors: true,
      color: 0xffffff,
      alphaTest: 0.01,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false,
      fog: false,
    });

    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    scene.add(this.mesh);

    this.geo = geo;
    this.mat = mat;
    this.pos = pos;
    this.uv = uv;
    this.col = col;
    this.birth = new Float32Array(max * 6).fill(-1e6);
    this.strength = new Float32Array(max * 6);
  }

  clear() {
    this.birth.fill(-1e6);
    this.last = null;
    this.refreshColors(this.time);
  }

  refreshColors(time) {
    const dark = DARK, snow = SNOW;
    for (let i = 0; i < this.max; i++) {
      const b = this.birth[i * 6];
      const s = this.strength[i * 6];
      const age = Math.max(0, Math.min(1, (time - b) / 26.0));
      const k = s * (1.0 - age);
      const r = snow[0] + (dark[0] - snow[0]) * k;
      const g = snow[1] + (dark[1] - snow[1]) * k;
      const bl = snow[2] + (dark[2] - snow[2]) * k;
      const o = i * 18;
      for (let v = 0; v < 6; v++) {
        this.col[o + v * 3] = r;
        this.col[o + v * 3 + 1] = g;
        this.col[o + v * 3 + 2] = bl;
      }
    }
    this.geo.attributes.color.needsUpdate = true;
    this.lastColor = time;
  }

  update(dt, time, car, groundAt, handbrake) {
    this.time = time;
    const speed = Math.hypot(car.forwardVel, car.lateralVel);
    const sliding = Math.abs(car.lateralVel) > 0.30 && speed > 2.2;
    const active = (car.offroad > 0.30 && speed > 0.8) || (handbrake && speed > 1.0) || sliding;
    if (!active) {
      this.last = null;
      if (time - this.lastColor > 0.3) this.refreshColors(time);
      return;
    }

    const fwd = { x: Math.sin(car.yaw), z: Math.cos(car.yaw) };
    const right = { x: Math.cos(car.yaw), z: -Math.sin(car.yaw) };
    const rear = { x: car.pos.x - fwd.x * 1.13, z: car.pos.z - fwd.z * 1.13 };
    const pts = [
      { x: rear.x + right.x * 0.62, z: rear.z + right.z * 0.62 },
      { x: rear.x - right.x * 0.62, z: rear.z - right.z * 0.62 },
    ];
    if (!this.last) { this.last = pts; return; }

    const dist = Math.hypot(pts[0].x - this.last[0].x, pts[0].z - this.last[0].z);
    if (dist < 0.22) {
      if (time - this.lastColor > 0.3) this.refreshColors(time);
      return;
    }
    if (dist > 3.0) { this.last = pts; return; }

    const w = 0.19;
    const st = car.offroad > 0.3 ? 0.95 : 0.75;
    for (let side = 0; side < 2; side++) {
      const a = this.last[side];
      const b = pts[side];
      const al = { x: a.x + right.x * w, z: a.z + right.z * w };
      const ar = { x: a.x - right.x * w, z: a.z - right.z * w };
      const bl = { x: b.x + right.x * w, z: b.z + right.z * w };
      const br = { x: b.x - right.x * w, z: b.z - right.z * w };
      const y = (p) => groundAt(p.x, p.z) + 0.12;
      this.push([
        [al.x, y(al), al.z, 0, 0, 1],
        [ar.x, y(ar), ar.z, 1, 0, 1],
        [bl.x, y(bl), bl.z, 0, 1, 1],
        [ar.x, y(ar), ar.z, 1, 0, 1],
        [br.x, y(br), br.z, 1, 1, 1],
        [bl.x, y(bl), bl.z, 0, 1, 1],
      ], time, st);
    }
    this.last = pts;
    this.refreshColors(time);
  }

  push(verts, time, strength) {
    const slot = this.cursor;
    const p0 = slot * 18;
    const u0 = slot * 12;
    const a0 = slot * 6;
    for (let i = 0; i < 6; i++) {
      this.pos[p0 + i * 3] = verts[i][0];
      this.pos[p0 + i * 3 + 1] = verts[i][1];
      this.pos[p0 + i * 3 + 2] = verts[i][2];
      this.uv[u0 + i * 2] = verts[i][3];
      this.uv[u0 + i * 2 + 1] = verts[i][4];
      this.birth[a0 + i] = time;
      this.strength[a0 + i] = strength;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.uv.needsUpdate = true;
    this.cursor = (slot + 1) % this.max;
  }
}
