import * as THREE from 'three';
import { shared, radialTexture } from './materials.js';
import { mulberry32 } from '../util/math.js';
import { hull } from '../props/street.js';

// Everything here is animated on the GPU; the CPU only moves uniforms.
const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
const pts = (n, attrs, mat) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(attrs.position || new Float32Array(n * 3), 3)); for (const k in attrs) if (k !== 'position') g.setAttribute(k, new THREE.BufferAttribute(attrs[k], attrs[k].length / n)); const p = new THREE.Points(g, mat); p.frustumCulled = false; return p; };

export class Ambient {
  constructor(world, scene) {
    this.world = world; this.group = new THREE.Group(); scene.add(this.group); this.u = { cam: { value: new THREE.Vector3() }, px: { value: 800 }, fogc: world.sky.u.fogc, uTime: shared.uTime, uNight: shared.uNight, uWind: shared.uWind };
    this._lamps(); this._smoke(); this._fall(); this._grass(); this._birds(); this._wires(); this._garlands(); this._beacons(); this._float();
    this.lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xffb868, 0, 26, 1.6); this.group.add(l); return l; }); this.tick = 0;
  }

  _lamps() {
    const L = this.world.lamps, n = L.length; if (!n) return; const P = new Float32Array(n * 3), S = new Float32Array(n); L.forEach((l, i) => { P.set(l.p, i * 3); S[i] = l.big ? 3.4 : 1; });
    const glow = radialTexture([[0, 1], [0.12, 0.6], [0.35, 0.16], [1, 0]]);
    this.group.add(pts(n, { position: P, aS: S }, new THREE.ShaderMaterial({ ...ADD, uniforms: { ...this.u, map: { value: glow } }, vertexShader: 'attribute float aS; uniform float px; varying float vF; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(px * aS * 2.6 / -p.z, 320.); vF = exp(-length(p.xyz) * .0016); }', fragmentShader: 'uniform sampler2D map; uniform float uNight; varying float vF; void main(){ gl_FragColor = vec4(vec3(1., .66, .3) * texture2D(map, gl_PointCoord).a * uNight * vF * .85, 1.); }' })));
    // cones of light under the lamps
    const lamps = L.filter((l) => l.g), cg = new THREE.CylinderGeometry(0.2, 2.5, 3.8, 14, 1, true).translate(0, -1.9, 0), cm = new THREE.InstancedMesh(cg, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'varying float vy; varying vec3 vN, vV; void main(){ vy = uv.y; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float vy; varying vec3 vN, vV; uniform float uNight; void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); gl_FragColor = vec4(vec3(1., .72, .38) * pow(vy, 1.7) * f * .13 * uNight, 1.); }' }), Math.max(lamps.length, 1));
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...ADD, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { ...this.u, map: { value: radialTexture([[0, 0.8], [0.4, 0.35], [1, 0]]) } }, vertexShader: 'varying vec2 vu; varying float vD; void main(){ vu = uv; vec4 p = modelViewMatrix * instanceMatrix * vec4(position, 1.); vD = length(p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec2 vu; varying float vD; uniform sampler2D map; uniform float uNight; void main(){ gl_FragColor = vec4(vec3(1., .62, .28) * texture2D(map, vu).a * uNight * .2 * smoothstep(14., 46., vD) * exp(-vD * .002), 1.); }' }), Math.max(lamps.length, 1));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), nn = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    lamps.forEach((l, i) => { m.makeTranslation(...l.p); cm.setMatrixAt(i, m); this.world.terrain.normalAt(l.p[0], l.p[2], nn); m.compose(new THREE.Vector3(l.p[0], this.world.terrain.groundAt(l.p[0], l.p[2]) + 0.12, l.p[2]), q.setFromUnitVectors(up, nn), one); pool.setMatrixAt(i, m); });
    cm.frustumCulled = pool.frustumCulled = false; cm.renderOrder = pool.renderOrder = 3; if (lamps.length) this.group.add(cm, pool);
  }

  _smoke() {
    const S = this.world.smoke, K = 9, n = S.length * K; if (!n) return; const P = new Float32Array(n * 3), A = new Float32Array(n * 2), r = mulberry32(3); S.forEach((s, i) => { const o = r(); for (let k = 0; k < K; k++) { P.set(s, (i * K + k) * 3); A.set([(k + r() * 0.5) / K + o, r()], (i * K + k) * 2); } });
    this.group.add(pts(n, { position: P, aA: A }, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.u, map: { value: radialTexture([[0, 0.55], [0.5, 0.25], [1, 0]]) }, col: this.world.sky.u.mid }, vertexShader: 'attribute vec2 aA; uniform float uTime, px, uWind; varying float vA; void main(){ float t = fract(aA.x + uTime * .085); vec3 p = position + vec3(t * t * 5. * uWind + sin(t * 9. + aA.y * 6.) * .35 * t, t * 6.2, t * t * 2.2 * uWind + cos(t * 7. + aA.y * 9.) * .3 * t); vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(px * (.55 + t * 2.9) / -v.z, 220.); vA = smoothstep(0., .1, t) * (1. - t) * smoothstep(420., 200., -v.z); }', fragmentShader: 'uniform sampler2D map; uniform vec3 col; varying float vA; void main(){ gl_FragColor = vec4(col * .5 + .22, texture2D(map, gl_PointCoord).a * vA * .7); }' })));
  }

  _fall() { // snow, rain, leaves, petals, fireflies share one wrapped box around the camera
    const r = mulberry32(8), mk = (n, B, frag, vert, extra = {}) => { const P = new Float32Array(n * 3), A = new Float32Array(n * 2); for (let i = 0; i < n; i++) { P.set([r() * B[0], r() * B[1], r() * B[2]], i * 3); A.set([r(), r()], i * 2); } const m = pts(n, { position: P, aA: A }, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.u, box: { value: new THREE.Vector3(...B) }, col: { value: new THREE.Color(1, 1, 1) }, ...(extra.u || {}) }, vertexShader: `attribute vec2 aA; uniform vec3 cam, box; uniform float uTime, px, uWind; varying float vA, vR; void main(){ vec3 q = position; ${vert} vec3 p = cam + mod(q - cam, box) - box * .5; vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; vR = aA.x; ${extra.size} }`, fragmentShader: `uniform vec3 col; varying float vA, vR; void main(){ vec2 c = gl_PointCoord - .5; ${frag} }`, ...(extra.m || {}) })); this.group.add(m); m.visible = false; return m; };
    this.snow = mk(5200, [70, 34, 70], 'float a = smoothstep(.5, .1, length(c)); gl_FragColor = vec4(col, a * vA);', 'q += vec3(sin(uTime * .7 + aA.y * 20.) * .7 + uTime * uWind * 1.3, -uTime * (1.5 + aA.x * 1.3), cos(uTime * .6 + aA.x * 20.) * .7);', { size: 'gl_PointSize = clamp(px * (.045 + aA.x * .05) / -v.z, 1.2, 22.); vA = .9 * smoothstep(38., 20., -v.z) * smoothstep(.4, 1.6, -v.z);' });
    this.rain = mk(4200, [44, 26, 44], 'float a = smoothstep(.07, .0, abs(c.x)) * smoothstep(.5, .2, abs(c.y)); gl_FragColor = vec4(col, a * vA);', 'q += vec3(uTime * uWind * 1.2, -uTime * (15. + aA.x * 5.), 0.);', { size: 'gl_PointSize = clamp(px * .62 / -v.z, 4., 60.); vA = .34 * smoothstep(24., 12., -v.z) * smoothstep(1., 3., -v.z);' });
    const m = this.world.map; this.leaf = null;
    if (m.leaves || m.petals) { this.leaf = mk(m.petals ? 420 : 380, [70, 16, 70], 'float s = sin(vA * 40.) ; vec2 e = vec2(c.x + c.y * .5, c.y - c.x * .5) * vec2(1., 1.5 + .9 * s); if (length(e) > .42) discard; gl_FragColor = vec4(col * (.7 + vR * .5), 1.);', 'q += vec3(uTime * uWind * (1. + aA.x) + sin(uTime + aA.y * 9.) * .8, -uTime * (.55 + aA.y * .5), cos(uTime * .8 + aA.x * 9.));', { size: `gl_PointSize = clamp(px * ${m.petals ? '.11' : '.2'} / -v.z, 1., 30.); vA = aA.y + uTime * .1;` }); this.leaf.material.uniforms.col.value.set(m.leaves || m.petals).multiplyScalar(0.8); this.leaf.visible = true; }
    this.fly = mk(160, [60, 5, 60], 'float a = smoothstep(.5, .0, length(c)); gl_FragColor = vec4(vec3(.85, 1., .35) * a * a * vA, 1.);', 'q += vec3(sin(uTime * .4 + aA.x * 30.) * 2., sin(uTime * .6 + aA.y * 30.) * .8, cos(uTime * .35 + aA.y * 30.) * 2.);', { size: 'gl_PointSize = clamp(px * .16 / -v.z, 2., 26.); vA = smoothstep(.2, 1., sin(uTime * (1. + aA.x) + aA.y * 40.)) * 1.6;', m: { blending: THREE.AdditiveBlending } });
  }

  _grass() {
    const { map, terrain: T } = this.world; if (!map.grass) return; const G = 118, st = 0.72, n = G * G, r = mulberry32(6), W = T.W, H = T.H;
    const D = new Float32Array(W * H * 2); for (let i = 0; i < W * H; i++) { D[i * 2] = T.h[i]; D[i * 2 + 1] = Math.min(Math.max((T.roadDist[i] - T.hw - 1.4) / 1.6, 0), 1) * (T.waterDist[i] > 2.5 ? 1 : 0); }
    const tx = new THREE.DataTexture(D, W, H, THREE.RGFormat, THREE.FloatType); tx.needsUpdate = true;
    const g = new THREE.InstancedBufferGeometry(), P = [], K = []; for (let b = 0; b < 5; b++) { const a = b * 1.26 + r(), x = Math.cos(a) * 0.13 * b * 0.6, z = Math.sin(a) * 0.13 * b * 0.6, w = 0.035, h = 0.26 + r() * 0.22, l = 0.13; P.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + Math.cos(a) * l, h, z + Math.sin(a) * l); K.push(0, 0, 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(K, 1)); const O = new Float32Array(n * 4); for (let i = 0; i < n; i++) O.set([((i % G) + r()) * st, (((i / G) | 0) + r()) * st, r(), 0.7 + r() * 0.8], i * 4); g.setAttribute('aO', new THREE.InstancedBufferAttribute(O, 4)); g.instanceCount = n;
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), u = this.u, size = G * st;
    mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, { cam: u.cam, uTime: shared.uTime, uWind: shared.uWind, hm: { value: tx }, org: { value: new THREE.Vector3(T.x0, T.z0, 2) }, gc: { value: new THREE.Color(map.grass) }, gb: { value: new THREE.Color(map.ground.base).multiplyScalar(0.62) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 aO; attribute float aT; uniform vec3 cam, org, gc, gb; uniform float uTime, uWind; uniform highp sampler2D hm; varying vec3 vG;`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);').replace('#include <begin_vertex>', `
        vec2 c = cam.xz, wp = c + mod(aO.xy - c, ${size.toFixed(2)}) - ${(size / 2).toFixed(2)}; vec2 f = (wp - org.xy) / org.z; ivec2 I = ivec2(floor(f)); f -= vec2(I);
        vec2 a = texelFetch(hm, I, 0).rg, b = texelFetch(hm, I + ivec2(1, 0), 0).rg, e = texelFetch(hm, I + ivec2(0, 1), 0).rg, d = texelFetch(hm, I + ivec2(1, 1), 0).rg;
        vec2 hh = f.x + f.y <= 1. ? a + (b - a) * f.x + (e - a) * f.y : d + (e - d) * (1. - f.x) + (b - d) * (1. - f.y);
        float dist = distance(wp, c), k = aO.w * hh.y * (1. - smoothstep(${(size * 0.32).toFixed(1)}, ${(size * 0.49).toFixed(1)}, dist)); k *= step(.02, k);
        float an = aO.z * 6.28; vec3 q = position; q.xz = mat2(cos(an), -sin(an), sin(an), cos(an)) * q.xz; vec3 transformed = q * vec3(k, k, k) * 1.25;
        float g = sin(uTime * 1.6 + wp.x * .3 + wp.y * .22) * .6 + sin(uTime * 3.7 + wp.x * 1.1) * .3; transformed.xz += g * aT * .09 * uWind * k; transformed += vec3(wp.x, hh.x - .02, wp.y); vG = mix(gb, gc, aT * .85 + .1) * (.8 + aO.z * .4);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vG;').replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'); };
    this.grass = new THREE.Mesh(g, mat); this.grass.frustumCulled = false; this.grass.receiveShadow = true; this.group.add(this.grass);
  }

  _birds() {
    if (!this.world.map.birds) return; const n = 34, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.25, 1, 0, -0.1, 0, 0, -0.25, 0, 0, 0.35, -1, 0, -0.1, 0.0, 0.05, 0.5, 0.1, 0, -0.5, -0.1, 0, -0.5], 3)); const r = mulberry32(12), A = new Float32Array(n * 4), T = this.world.terrain, C = new Float32Array(n * 3); let c = [0, 0];
    for (let i = 0; i < n; i++) { if (i % 6 === 0) for (let q = 0; q < 300; q++) { c = [T.x0 + r() * (T.x1 - T.x0), T.z0 + r() * (T.z1 - T.z0)]; const w = T.field(T.waterDist, ...c), d = T.field(T.roadDist, ...c); if (w < 6 && d < 160) break; } C.set([c[0] + r() * 14, 9 + r() * 14, c[1] + r() * 14], i * 3); A.set([18 + r() * 22, r() * 6.28, 0.16 + r() * 0.1, r()], i * 4); }
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 3)); g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    this.birds = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.u, sunc: this.world.sky.u.hor }, vertexShader: 'attribute vec3 aC; attribute vec4 aA; uniform float uTime; varying float vF; void main(){ float a = aA.y + uTime * aA.z, fl = sin(uTime * 8. + aA.w * 9.) * smoothstep(-.2, .5, sin(uTime * .7 + aA.w * 20.)); vec3 p = position * .75; p.y += abs(position.x) * fl * .55; float h = -a; p.xz = mat2(cos(h), -sin(h), sin(h), cos(h)) * p.xz; p += aC + vec3(cos(a) * aA.x, sin(a * 2.) * 1.5, sin(a) * aA.x); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; vF = exp(-length(v.xyz) * .002); }', fragmentShader: 'uniform vec3 sunc, fogc; varying float vF; void main(){ gl_FragColor = vec4(mix(fogc, sunc * .55 + .28, vF), 1.); }' })); this.birds.frustumCulled = false; this.group.add(this.birds);
  }

  _line(list, sag, n, col, op = 1) { const P = []; for (const [a, b] of list) for (let i = 0; i < n; i++) for (const k of [i / n, (i + 1) / n]) P.push(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: col, transparent: op < 1, opacity: op })); this.group.add(l); }
  _wires() { if (this.world.wires.length) this._line(this.world.wires, 0.9, 8, 0x22262c, 0.7); }
  _garlands() {
    const w = this.world; if (!w.map.garlands) return; const t = w.track, L = [], B = []; for (const [a, b] of [[0.9, 1], [0, 0.08]]) for (let i = Math.round(a * t.n); i < b * t.n; i += 13) { const h = w.map.width / 2 + 1.7, s = (k) => [t.x[i % t.n] + t.tz[i % t.n] * k, t.h[i % t.n] + 6.4, t.z[i % t.n] - t.tx[i % t.n] * k], A = s(-h), C = s(h); L.push([A, C]); for (const e of [A, C]) L.push([[e[0], e[1] - 6.8, e[2]], [e[0], e[1] + 0.1, e[2]]]); for (let k = 1; k < 18; k++) { const q = k / 18; B.push(A[0] + (C[0] - A[0]) * q, A[1] - 3.2 * q * (1 - q), A[2] + (C[2] - A[2]) * q); } }
    this._line(L.filter((_, i) => i % 3 === 0), 0.8, 10, 0x1a2018); this._line(L.filter((_, i) => i % 3), 0, 1, 0x3a2a1e);
    const n = B.length / 3; this.group.add(pts(n, { position: new Float32Array(B), aA: new Float32Array(n).map((_, i) => i % 4) }, new THREE.ShaderMaterial({ ...ADD, uniforms: this.u, vertexShader: 'attribute float aA; uniform float px, uTime; varying vec3 vC; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp(px * .3 / -v.z, 2., 40.); vC = (aA < .5 ? vec3(1., .75, .35) : aA < 1.5 ? vec3(1., .35, .25) : aA < 2.5 ? vec3(1., .85, .5) : vec3(.4, .9, .5)) * (.75 + .25 * sin(uTime * 2. + aA * 2. + position.x)); }', fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * (smoothstep(.35, .15, d) * 1.6 + pow(max(1. - d, 0.), 2.) * .6), 1.); }' })));
  }
  _beacons() { this.beams = []; for (const b of this.world.beacons) { const g = new THREE.ConeGeometry(9, 130, 20, 1, true).translate(0, -65, 0).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'varying float d; varying vec3 vN, vV; void main(){ d = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float d; varying vec3 vN, vV; uniform float uNight; void main(){ gl_FragColor = vec4(vec3(1., .9, .65) * pow(d, 2.) * pow(abs(dot(vN, vV)), 1.5) * (.05 + uNight * .3), 1.); }' })); m.position.set(...b); m.frustumCulled = false; this.group.add(m); this.beams.push(m); } }

  _float() { // boats rock with the swell: small per-kind instanced meshes
    const by = new Map(); for (const f of this.world.floats) { if (!by.has(f[0])) by.set(f[0], []); by.get(f[0]).push(f); } this.boats = [];
    for (const [k, L] of by) { const d = this.world.scatter.kinds.get(k) || this.world.floatDefs[k], m = new THREE.InstancedMesh(d.near, this.world.mats.prop, L.length); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m); this.boats.push([m, L]); }
  }

  setWeather() { const s = this.world.sky, fall = s.weather === 'opad', w = !!this.world.map.winter; this.snow.visible = fall && w; this.rain.visible = fall && !w; const nt = s.time === 'noc'; this.snow.material.uniforms.col.value.set(nt ? 0xb9c8ea : 0xffffff); this.rain.material.uniforms.col.value.set(nt ? 0x8fa5cc : 0xd5e0ea); this.fly.visible = !w && !fall && !this.world.map.city && (nt || s.time === 'zlota'); }

  update(cam, focus, dt, h) {
    this.u.cam.value.copy(cam.position); this.u.px.value = h * 0.5 / Math.tan((cam.fov * Math.PI) / 360);
    if (this.fly.visible) this.fly.position.y = 0;
    const t = shared.uTime.value; this.beams.forEach((b) => (b.rotation.y = t * 0.55));
    const o = (this.o ||= new THREE.Object3D()); for (const [m, L] of this.boats) { L.forEach((f, i) => { o.position.set(f[1], 0.05 + Math.sin(t * 0.9 + f[3]) * 0.09, f[2]); o.rotation.set(Math.sin(t * 0.8 + f[3]) * 0.03, f[3], Math.sin(t * 0.7 + f[3] * 2) * 0.05); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }
    if (this.tick++ % 6 === 0) { this.near = this.world.lamps.map((l) => [(l.p[0] - focus.x) ** 2 + (l.p[2] - focus.z) ** 2, l]).sort((a, b) => a[0] - b[0]).slice(0, this.lights.length); }
    this.lights.forEach((l, i) => { const n = this.near[i]; if (!n) { l.intensity = 0; return; } l.position.set(n[1].p[0], n[1].p[1] - 0.25, n[1].p[2]); const d = Math.hypot(n[1].p[0] - focus.x, n[1].p[2] - focus.z); l.intensity = 46 * shared.uNight.value ** 2 * (1 - Math.min(1, Math.max(0, (d - 18) / 22))) * (n[1].big ? 1.6 : 1); });
  }
}
