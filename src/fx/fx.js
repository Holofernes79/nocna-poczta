import * as THREE from 'three';
import { mulberry32 } from '../util/math.js';

/* ------------------------- falling snow ------------------------- */
export class Snowfall {
  constructor(flakeTex, count = 7000, box = 56, sizeScale = 900) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const speed = new Float32Array(count);
    const phase = new Float32Array(count);
    const rng = mulberry32(2024);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rng() * box;
      pos[i * 3 + 1] = rng() * box;
      pos[i * 3 + 2] = rng() * box;
      size[i] = 0.012 + Math.pow(rng(), 2.6) * 0.055;
      speed[i] = 0.9 + rng() * 1.6;
      phase[i] = rng() * 6.283;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speed, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));

    this.uniforms = {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uCar: { value: new THREE.Vector3() },
      uCarDir: { value: new THREE.Vector3(0, 0, 1) },
      uBox: { value: box },
      uSizeScale: { value: sizeScale },
      uPixelRatio: { value: 1 },
      uMap: { value: flakeTex },
      uWind: { value: new THREE.Vector2(0.8, 0.25) },
      uOpacity: { value: 1.0 },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aSpeed;
        attribute float aPhase;
        uniform float uTime;
        uniform float uBox;
        uniform float uSizeScale;
        uniform float uPixelRatio;
        uniform vec3 uCam;
        uniform vec3 uCar;
        uniform vec3 uCarDir;
        uniform vec2 uWind;
        varying float vAlpha;
        varying float vBright;
        void main() {
          vec3 p = position;
          p.y -= uTime * aSpeed;
          p.x += uTime * uWind.x + sin(uTime * 0.5 + aPhase) * 1.2;
          p.z += uTime * uWind.y + cos(uTime * 0.42 + aPhase * 1.7) * 0.9;
          vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
          vec3 wp = uCam + rel;

          vec4 mv = viewMatrix * vec4(wp, 1.0);
          float dist = -mv.z;
          gl_PointSize = aSize * uSizeScale * uPixelRatio / max(dist, 0.1);
          gl_Position = projectionMatrix * mv;

          float nearFade = smoothstep(0.25, 1.6, dist);
          float edge = 1.0 - smoothstep(uBox * 0.36, uBox * 0.5, length(rel));
          vAlpha = nearFade * edge;

          // brighter inside the headlight fan
          vec3 toCar = wp - uCar;
          float ahead = dot(toCar, uCarDir);
          vec3 sideV = toCar - uCarDir * ahead;
          float cone = 1.0 - smoothstep(0.0, 7.0 + ahead * 0.20, length(sideV) + max(0.0, -ahead) * 2.0);
          float beam = smoothstep(-1.0, 2.0, ahead) * (1.0 - smoothstep(14.0, 34.0, ahead)) * cone;
          vBright = 1.0 + beam * 5.0;
          vAlpha *= 0.55 + beam * 0.45;
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vAlpha;
        varying float vBright;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          if (t.a < 0.01) discard;
          vec3 col = vec3(0.72, 0.80, 0.94) * vBright;
          gl_FragColor = vec4(col, t.a * vAlpha * uOpacity);
        }`,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      fog: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
  }

  update(time, camPos, carPos, carDir, pixelRatio, sizeScale) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCam.value.copy(camPos);
    this.uniforms.uCar.value.copy(carPos);
    this.uniforms.uCarDir.value.copy(carDir);
    this.uniforms.uPixelRatio.value = pixelRatio;
    if (sizeScale) this.uniforms.uSizeScale.value = sizeScale;
  }
}

/* ------------------------- ground spindrift ------------------------- */
export class Spindrift {
  constructor(flakeTex, count = 260, box = 46, sizeScale = 900) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const phase = new Float32Array(count);
    const rng = mulberry32(771);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = rng() * box;
      pos[i * 3 + 1] = 0.05 + Math.pow(rng(), 2) * 1.4;
      pos[i * 3 + 2] = rng() * box;
      size[i] = 0.35 + rng() * 1.15;
      phase[i] = rng() * 6.283;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    this.uniforms = {
      uTime: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uBox: { value: box },
      uSizeScale: { value: sizeScale },
      uPixelRatio: { value: 1 },
      uMap: { value: flakeTex },
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime, uBox, uSizeScale, uPixelRatio;
        uniform vec3 uCam;
        varying float vA;
        void main() {
          vec3 p = position;
          p.x += uTime * (2.2 + fract(aPhase) * 1.4);
          p.z += sin(uTime * 0.3 + aPhase) * 1.2;
          p.y += sin(uTime * 0.7 + aPhase * 2.0) * 0.18;
          vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
          vec3 wp = uCam + rel;
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          float dist = -mv.z;
          gl_PointSize = aSize * uSizeScale * uPixelRatio / max(dist, 0.1);
          gl_Position = projectionMatrix * mv;
          vA = smoothstep(1.0, 5.0, dist) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, length(rel)))
             * (0.5 + 0.5 * sin(uTime * 1.7 + aPhase));
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap;
        varying float vA;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vec3(0.80,0.86,0.95), t.a * vA * 0.075);
        }`,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.NormalBlending, fog: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
  }
  update(time, camPos, pixelRatio, sizeScale) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCam.value.copy(camPos);
    this.uniforms.uPixelRatio.value = pixelRatio;
    if (sizeScale) this.uniforms.uSizeScale.value = sizeScale;
  }
}

/* ------------------------- headlight volume ------------------------- */
export class HeadlightBeams {
  constructor() {
    this.uniforms = { uTime: { value: 0 }, uOpacity: { value: 0.05 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vW;
        void main() {
          vUv = uv;
          vN = normalize(mat3(modelMatrix) * normal);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vW = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uOpacity;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vW;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          float facing = 1.0 - abs(dot(normalize(vN), V));
          float glow = pow(facing, 2.2);
          float along = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.42, 1.0, vUv.y));
          float grain = 0.86 + 0.14 * sin(vUv.y * 60.0 - uTime * 3.0 + vUv.x * 26.0);
          gl_FragColor = vec4(vec3(1.0, 0.90, 0.74) * glow * along * grain * uOpacity, 1.0);
        }`,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    });
    this.material = mat;
    this.group = new THREE.Group();
    this.cones = [];
    for (const side of [-1, 1]) {
      // Each cone gets its own pivot at the lamp and is aimed outwards. The
      // old pair sat parallel and overlapped into one blob; now the inner
      // edges just meet at the centre line and the two cones separate.
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.42, 0.80, 2.0);
      pivot.rotation.y = side * 0.10;
      const cgeo = new THREE.ConeGeometry(2.1, 17, 18, 1, true);
      cgeo.scale(1.0, 1.0, 0.55);
      const cone = new THREE.Mesh(cgeo, mat);
      cone.rotation.x = -Math.PI / 2;
      cone.position.z = 8.5;
      cone.renderOrder = 10;
      cone.frustumCulled = false;
      pivot.add(cone);
      this.group.add(pivot);
      this.cones.push(cone);
    }
  }
  update(time) { this.uniforms.uTime.value = time; }
}

/* ------------------------- window / light halos ------------------------- */
export class GlowPoints {
  constructor(points, glowTex, color = 0xffb066, size = 2.4) {
    const n = Math.max(1, points.length);
    const pos = new Float32Array(n * 3);
    const sz = new Float32Array(n);
    for (let i = 0; i < points.length; i++) {
      pos[i * 3] = points[i].x; pos[i * 3 + 1] = points[i].y; pos[i * 3 + 2] = points[i].z;
      sz[i] = size * (points[i].scale || 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    this.uniforms = {
      uMap: { value: glowTex },
      uColor: { value: new THREE.Color(color) },
      uSizeScale: { value: 900 },
      uPixelRatio: { value: 1 },
      uOpacity: { value: 0.5 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute float aSize;
        uniform float uSizeScale, uPixelRatio;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = -mv.z;
          gl_PointSize = aSize * uSizeScale * uPixelRatio / max(d, 0.1);
          gl_Position = projectionMatrix * mv;
          vA = smoothstep(2.0, 8.0, d) * (1.0 - smoothstep(60.0, 170.0, d));
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity;
        varying float vA;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(uColor, t.a * vA * uOpacity);
        }`,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.AdditiveBlending, fog: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }
  update(pixelRatio, sizeScale) {
    this.uniforms.uPixelRatio.value = pixelRatio;
    if (sizeScale) this.uniforms.uSizeScale.value = sizeScale;
  }
}

/* ------------------------- chimney smoke ------------------------- */
export class ChimneySmoke {
  constructor(origins, smokeTex, perChimney = 16) {
    const n = Math.max(1, origins.length * perChimney);
    const pos = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const seed = new Float32Array(n);
    const scale = new Float32Array(n);
    const rng = mulberry32(9001);
    let k = 0;
    for (const o of origins) {
      for (let i = 0; i < perChimney; i++) {
        pos[k * 3] = o.x; pos[k * 3 + 1] = o.y; pos[k * 3 + 2] = o.z;
        phase[k] = rng();
        seed[k] = rng();
        scale[k] = 0.8 + rng() * 0.9;
        k++;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    g.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
    this.uniforms = {
      uTime: { value: 0 }, uMap: { value: smokeTex },
      uSizeScale: { value: 900 }, uPixelRatio: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */`
        attribute float aPhase, aSeed, aScale;
        uniform float uTime, uSizeScale, uPixelRatio;
        varying float vA;
        void main() {
          float age = fract(uTime * 0.055 + aPhase);
          vec3 p = position;
          float rise = age * (5.5 + aSeed * 3.0) * aScale;
          p.y += rise;
          p.x += sin(age * 4.0 + aSeed * 20.0) * (0.35 + age * 1.6) + age * age * 2.6;
          p.z += cos(age * 3.0 + aSeed * 17.0) * (0.3 + age * 1.1) + age * age * 0.8;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z;
          gl_PointSize = (0.7 + age * 3.4) * aScale * uSizeScale * uPixelRatio / max(d, 0.1);
          gl_Position = projectionMatrix * mv;
          vA = smoothstep(0.0, 0.10, age) * (1.0 - smoothstep(0.52, 1.0, age));
          vA *= smoothstep(2.0, 9.0, d) * (0.75 + 0.25 * sin(aSeed * 40.0 + uTime));
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uMap; varying float vA;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vec3(0.56, 0.60, 0.68), t.a * vA * 0.16);
        }`,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.NormalBlending, fog: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }
  update(time, pixelRatio, sizeScale) {
    this.uniforms.uTime.value = time;
    this.uniforms.uPixelRatio.value = pixelRatio;
    if (sizeScale) this.uniforms.uSizeScale.value = sizeScale;
  }
}

/* ------------------------- wheel spray + exhaust + sparks ------------------------- */
export class ParticlePool {
  constructor(texture, count, size, color, opacity) {
    this.count = count;
    this.p = new Float32Array(count * 3);
    this.v = new Float32Array(count * 3);
    this.life = new Float32Array(count);
    this.maxLife = new Float32Array(count);
    this.aLife = new Float32Array(count);
    this.size = size;
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.aLife, 1));
    this.geo = g;
    this.uniforms = {
      uMap: { value: texture }, uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity }, uSize: { value: size },
      uSizeScale: { value: 900 }, uPixelRatio: { value: 1 },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: `
        attribute float aLife;
        uniform float uSize, uSizeScale, uPixelRatio;
        varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = uSize * (0.5 + (1.0 - aLife) * 0.9) * uSizeScale * uPixelRatio / max(-mv.z, 0.1);
          gl_Position = projectionMatrix * mv;
          vA = smoothstep(0.0, 0.2, aLife) * aLife;
        }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity;
        varying float vA;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(uColor, t.a * vA * uOpacity);
        }`,
      transparent: true, depthWrite: false, depthTest: true,
      blending: THREE.NormalBlending, fog: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
    for (let i = 0; i < count; i++) { this.p[i * 3 + 1] = -999; this.aLife[i] = 0; }
  }
  spawn(x, y, z, vx, vy, vz, life, spread = 0.4) {
    const i = this.cursor = (this.cursor + 1) % this.count;
    this.p[i * 3] = x + (Math.random() - 0.5) * spread;
    this.p[i * 3 + 1] = y + (Math.random() - 0.5) * spread;
    this.p[i * 3 + 2] = z + (Math.random() - 0.5) * spread;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = life; this.maxLife[i] = life;
    this.aLife[i] = 1;
  }
  update(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.p[i * 3] += this.v[i * 3] * dt;
      this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt;
      this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.v[i * 3 + 1] -= 0.8 * dt;
      this.v[i * 3] *= 0.97;
      this.v[i * 3 + 2] *= 0.97;
      this.aLife[i] = Math.max(0, this.life[i] / this.maxLife[i]);
      if (this.life[i] <= 0) this.p[i * 3 + 1] = -999;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aLife.needsUpdate = true;
  }
  setScale(pixelRatio, sizeScale) {
    this.uniforms.uPixelRatio.value = pixelRatio;
    if (sizeScale) this.uniforms.uSizeScale.value = sizeScale;
  }
}
