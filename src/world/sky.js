import * as THREE from 'three';
import { mulberry32, smoothstep, clamp } from '../util/math.js';

export const MOON_DIR = new THREE.Vector3(0.56, 0.30, -0.77).normalize();

const skyVert = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}`;

const skyFrag = /* glsl */`
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uMoon;
uniform float uTime;
varying vec3 vDir;

float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHorizon, uZenith, smoothstep(-0.02, 0.62, h));
  col = mix(uGround, col, smoothstep(-0.16, 0.015, h));

  float md = max(dot(d, normalize(uMoon)), 0.0);
  col += vec3(0.30, 0.38, 0.58) * pow(md, 9.0) * 0.12;
  col += vec3(0.46, 0.54, 0.72) * pow(md, 90.0) * 0.34;
  float disc = smoothstep(0.99955, 0.99972, md);
  vec3 moonCol = mix(vec3(1.0, 0.965, 0.90), vec3(1.0, 0.99, 0.96), smoothstep(0.9998, 1.0, md));
  col = mix(col, moonCol, disc);

  float band = pow(max(0.0, 1.0 - abs(h - 0.20) * 5.5), 3.0);
  vec2 cp = vec2(atan(d.z, d.x) * 3.0, h * 9.0);
  float cl = vnoise(cp * 2.2 + uTime * 0.003) * vnoise(cp * 5.0);
  col += vec3(0.045, 0.055, 0.075) * band * (0.35 + cl * 0.8);

  gl_FragColor = vec4(col, 1.0);
}`;

export function buildSky(materialGlow) {
  const group = new THREE.Group();
  group.name = 'sky';

  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uZenith: { value: new THREE.Color(0x0c1828) },
      uHorizon: { value: new THREE.Color(0x35507a) },
      uGround: { value: new THREE.Color(0x101c2c) },
      uMoon: { value: MOON_DIR.clone() },
      uTime: { value: 0 },
    },
    vertexShader: skyVert,
    fragmentShader: skyFrag,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 40, 24), skyMat);
  dome.renderOrder = -20;
  dome.frustumCulled = false;
  group.add(dome);

  const N = 1800;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const phase = new Float32Array(N);
  const rng = mulberry32(31337);
  for (let i = 0; i < N; i++) {
    let x, y, z, len;
    do {
      x = rng() * 2 - 1; y = rng(); z = rng() * 2 - 1;
      len = Math.hypot(x, y, z);
    } while (len > 1 || len < 0.2 || y / len < 0.045);
    const r = 2600;
    x = x / len * r; y = y / len * r; z = z / len * r;
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const warm = rng();
    const b = 0.55 + rng() * 0.45;
    col[i * 3] = (warm > 0.8 ? 1.0 : 0.78) * b;
    col[i * 3 + 1] = (warm > 0.8 ? 0.92 : 0.86) * b;
    col[i * 3 + 2] = (warm > 0.8 ? 0.80 : 1.0) * b;
    size[i] = 0.8 + Math.pow(rng(), 3) * 2.4;
    phase[i] = rng() * 6.283;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sg.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  sg.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  sg.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uMap: { value: materialGlow },
    },
    vertexShader: /* glsl */`
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vColor = aColor;
        float tw = 0.72 + 0.28 * sin(uTime * (0.7 + fract(aPhase) * 1.4) + aPhase);
        float horizonFade = smoothstep(0.03, 0.28, normalize(position).y);
        vAlpha = tw * horizonFade;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * uPixelRatio;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec4 t = texture2D(uMap, gl_PointCoord);
        gl_FragColor = vec4(vColor * t.a, t.a * vAlpha);
      }`,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const stars = new THREE.Points(sg, starMat);
  stars.renderOrder = -19;
  stars.frustumCulled = false;
  group.add(stars);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: materialGlow, color: 0xbfd2f2, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false,
  }));
  halo.position.copy(MOON_DIR).multiplyScalar(2400);
  halo.scale.setScalar(620);
  halo.renderOrder = -18;
  group.add(halo);

  return { group, skyMat, starMat };
}

export function buildMountains(base, fogColor, moonDir) {
  // A painted backdrop of three ridge bands. Fog is disabled and the haze is
  // baked in, so the range stays readable however thick the valley fog gets.
  const group = new THREE.Group();
  group.name = 'mountains';
  const rng = mulberry32(8181);

  const bands = [
    { r0: 1250, r1: 2000, hMin: 240, hMax: 560, n: 30, haze: 0.18, snow: 0.55 },
    { r0: 2000, r1: 3100, hMin: 380, hMax: 820, n: 34, haze: 0.42, snow: 0.80 },
    { r0: 3100, r1: 4400, hMin: 260, hMax: 560, n: 28, haze: 0.68, snow: 1.0 },
  ];
  const peaks = [];
  for (const b of bands) {
    for (let i = 0; i < b.n; i++) {
      const a = (i / b.n) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      const r = b.r0 + (b.r1 - b.r0) * (0.15 + rng() * 0.7);
      peaks.push({
        x: Math.cos(a) * r, z: Math.sin(a) * r,
        h: b.hMin + rng() * (b.hMax - b.hMin),
        rad: 260 + rng() * 560,
        haze: b.haze, snow: b.snow,
      });
    }
  }

  const ang = 300, radN = 40;
  const rMin = 1350, rMax = 4800;
  const pos = [], col = [], idx = [];
  const horizon = fogColor.clone().lerp(new THREE.Color(0x22375a), 0.5);
  const rockLo = new THREE.Color(0x080d15);
  const rockHi = new THREE.Color(0x243247);
  const snowCol = new THREE.Color(0xe6effb);

  const vcol = [];
  for (let j = 0; j <= radN; j++) {
    const rt = j / radN;
    const r = rMin + rt * (rMax - rMin);
    for (let i = 0; i <= ang; i++) {
      const a = (i / ang) * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      let h = 30 + base.height(x, z) * 0.12;
      let haze = 0;
      let snowBias = 0;
      for (const p of peaks) {
        const d = Math.hypot(x - p.x, z - p.z);
        if (d < p.rad) {
          const f = 1 - smoothstep(0, p.rad, d);
          const add = p.h * Math.pow(f, 1.25);
          if (add > h - 30) { haze = p.haze; snowBias = p.snow; }
          h += add;
        }
      }
      const ridge = 1 - Math.abs(base.noiseB.fbm(x * 0.006 + 13, z * 0.006 - 8, 5));
      h += ridge * ridge * 150 * smoothstep(1100, 1500, r);
      h += base.noiseB.fbm(x * 0.02, z * 0.02, 3) * 18 * smoothstep(1300, 1800, r);
      const rise = smoothstep(rMin, rMin + 760, r);
      h = 26 * (1 - rise) + h * rise;
      pos.push(x, h, z);
      vcol.push({ h, haze, snowBias, r });
    }
  }
  for (let j = 0; j < radN; j++) {
    for (let i = 0; i < ang; i++) {
      const a = j * (ang + 1) + i;
      const b = a + 1;
      const c = (j + 1) * (ang + 1) + i;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  const p = geo.attributes.position;
  const c = new Float32Array(p.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const v = vcol[i];
    const h = p.getY(i);
    const ny = nrm.getY(i);
    const alt = smoothstep(60, 520, h);
    const slope = 1 - smoothstep(0.22, 0.85, ny);
    const stri = 0.5 + 0.5 * base.noiseB.fbm(p.getX(i) * 0.018 + 5, p.getZ(i) * 0.018 - 3, 3);
    const snowAmt = clamp((alt * 1.28 - 0.16) * (1 - slope * 0.8) * v.snowBias * (0.42 + stri * 0.95), 0, 1);
    const lit = smoothstep(-0.3, 0.9, nrm.getX(i) * moonDir.x + nrm.getY(i) * moonDir.y + nrm.getZ(i) * moonDir.z);
    tmp.copy(rockLo).lerp(rockHi, 0.16 + lit * 0.62);
    tmp.lerp(snowCol, snowAmt * (0.55 + lit * 0.5));
    const low = 1 - smoothstep(0, 0.55, alt);
    const hazeAmt = clamp(v.haze * (0.22 + low * 0.72), 0, 0.86);
    tmp.lerp(horizon, hazeAmt);
    c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -6;
  group.add(mesh);
  return group;
}
