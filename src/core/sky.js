import * as THREE from 'three';
import { mulberry32 } from '../util/math.js';
import { GB } from '../props/builder.js';
import { propMaterial, shared } from './materials.js';

const V = (e, a) => new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
// Colours are linear-ish hex picked against ACES; `night` drives windows and lamps.
export const TIMES = {
  swit: { name: { pl: 'Świt', en: 'Dawn' }, top: 0x5b7fae, mid: 0xb9b4bd, hor: 0xf3c79c, sun: 0xffd2a0, dir: V(0.2, 1.1), si: 2.6, hs: 0xa9bddb, hg: 0x6e6048, hi: 1.0, fog: 0xd8c3b2, fd: 0.0019, night: 0.75, stars: 0.05, exp: 1.0 },
  dzien: { name: { pl: 'Dzień', en: 'Day' }, top: 0x5a9ad8, mid: 0x9cc9ec, hor: 0xe2f0f7, sun: 0xfff0d2, dir: V(0.72, 2.4), si: 3.4, hs: 0xb4d4f4, hg: 0x7f8054, hi: 1.15, fog: 0xc6dcea, fd: 0.00085, night: 0.0, stars: 0, exp: 0.95 },
  zlota: { name: { pl: 'Złota godzina', en: 'Golden hour' }, top: 0x8ba0bd, mid: 0xe6c2a0, hor: 0xffdcaa, sun: 0xffc27a, dir: V(0.3, -0.95), si: 3.6, hs: 0xcbb2a6, hg: 0x84592e, hi: 0.95, fog: 0xecc9a2, fd: 0.0014, night: 0.8, stars: 0, exp: 0.98 },
  noc: { name: { pl: 'Noc', en: 'Night' }, top: 0x050b1e, mid: 0x0e1c40, hor: 0x2b3a66, sun: 0x9db8f0, dir: V(0.62, 2.2), si: 1.15, hs: 0x3c568e, hg: 0x1b2238, hi: 1.0, fog: 0x1c2a4c, fd: 0.0013, night: 1.0, stars: 1, exp: 1.18 },
};
export const WEATHERS = { czysto: { name: { pl: 'Czysto', en: 'Clear' } }, mgla: { name: { pl: 'Mgła', en: 'Fog' } }, opad: { name: { pl: 'Opady', en: 'Snow / rain' } } };

export class Sky {
  constructor(renderer, scene, map) {
    this.scene = scene; this.map = map; this.renderer = renderer;
    this.group = new THREE.Group(); scene.add(this.group);
    this.u = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, fogc: { value: new THREE.Color() }, sunc: { value: new THREE.Color() }, dir: { value: new THREE.Vector3() }, stars: { value: 0 }, over: { value: 0 }, uTime: shared.uTime };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 top, mid, hor, sunc, dir, fogc; uniform float stars, over, uTime;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.);
          vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, y)); c = mix(c, top, smoothstep(0.16, 0.75, y));
          float s = max(dot(d, dir), 0.);
          c += sunc * (pow(s, 6.) * 0.12 + pow(s, 48.) * 0.28) * (1. - over);
          if (stars < 0.5) c += sunc * smoothstep(0.9990, 0.9994, s) * 3. * (1. - over);
          else { float m = smoothstep(0.99955, 0.99965, s); vec3 r = normalize(cross(dir, vec3(0,1,0))); float cut = smoothstep(0.99962, 0.99952, dot(d, normalize(dir + r * 0.017)));
            c += vec3(1., .96, .86) * m * cut * 2.4 * (1. - over); }
          if (stars > 0.) { vec3 q = floor(d * 190.); float r = h3(q); vec3 f = fract(d * 190.) - .5; c += vec3(.85,.92,1.) * step(.9972, r) * smoothstep(.32, .0, length(f)) * stars * (.55 + .45 * sin(uTime * 2. + r * 900.)) * smoothstep(.02, .25, d.y) * (1. - over); }
          if (d.y > 0.02) { vec2 p = d.xz / (d.y + .16) * 1.5 + uTime * .003; float n = vn(p) * .55 + vn(p * 2.3) * .28 + vn(p * 5.1) * .17;
            float k = smoothstep(.56 - over * .5, .86 - over * .3, n) * smoothstep(.02, .2, d.y); c = mix(c, mix(hor, fogc, .5) * (1. + .15 * n), k * (.42 + over * .5)); }
          c = mix(c, fogc, smoothstep(.10 + over * .16, -.02, d.y) * .92);
          gl_FragColor = vec4(c, 1.); }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10; this.group.add(this.dome);

    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06;
    const c = this.sun.shadow.camera; c.left = c.bottom = -62; c.right = c.top = 62; c.near = 1; c.far = 420;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
    this.group.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.FogExp2(0xffffff, 0.001);
    this._clouds(map); this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  _clouds(map) { // faceted clouds, as on the reference sheets
    const r = mulberry32(9), g = new GB();
    for (let i = 0; i < 6; i++) g.blob([9, 14, 19, 16, 11, 7][i], 1, [-24, -13, 1, 15, 27, 36][i], [2, 5, 9, 6, 2, 0][i], (r() - 0.5) * 9, 0xffffff, { sy: 0.68, jitter: 0.1, seed: i + 3 });
    const geo = g.build(); this.cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true, fog: false, transparent: true });
    const m = (this.clouds = new THREE.InstancedMesh(geo, this.cloudMat, 16)), o = new THREE.Object3D();
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28 + r(), R = 900 + r() * 1100; o.position.set(Math.cos(a) * R, 230 + r() * 190, Math.sin(a) * R); o.rotation.y = r() * 6; o.scale.setScalar(1.6 + r() * 2.2); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
    m.frustumCulled = false; this.group.add(m);
  }

  apply(time, weather) {
    const T = TIMES[time], u = this.u, fogW = weather === 'mgla', fall = weather === 'opad', over = fogW ? 0.75 : fall ? 0.62 : 0;
    this.time = time; this.weather = weather;
    const grey = (hex, k) => { const c = new THREE.Color(hex), l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; return c.lerp(new THREE.Color(l, l, l * 1.05), k); };
    u.top.value.copy(grey(T.top, over * 0.5)); u.mid.value.copy(grey(T.mid, over * 0.5)); u.hor.value.copy(grey(T.hor, over * 0.4)); u.sunc.value.set(T.sun); u.dir.value.copy(T.dir); u.stars.value = T.stars; u.over.value = over;
    const fog = grey(T.fog, over * 0.4); u.fogc.value.copy(fog); this.scene.fog.color.copy(fog); this.scene.fog.density = T.fd * (fogW ? 5.6 : fall ? 2.1 : 1);
    this.sun.color.set(T.sun); this.sun.intensity = T.si * (1 - over * (time === 'noc' ? 0.25 : 0.55)); this.dir = T.dir;
    this.hemi.color.set(T.hs); this.hemi.groundColor.set(T.hg); this.hemi.intensity = T.hi * (1 + over * 0.35) * (this.map.winter && time === 'noc' ? 1.15 : 1);
    this.renderer.toneMappingExposure = T.exp;
    shared.uNight.value = Math.max(T.night, fogW ? 0.7 : fall ? 0.6 : 0); shared.uWet.value = fall && !this.map.winter ? 1 : this.map.road === 'brukMokry' ? 0.45 : 0;
    shared.uCloud.value = T.stars > 0.5 || over ? 0 : time === 'dzien' ? 0.34 : 0.2; shared.uWind.value = fall ? 1.7 : fogW ? 0.5 : 1;
    this.clouds.visible = T.stars === 0 && !over; this.cloudMat.color.set(time === 'dzien' ? 0xffffff : 0xffe2c4); this.cloudMat.emissive = new THREE.Color(T.hor).multiplyScalar(0.25);
    // reflections come from the sky itself
    const s = new THREE.Scene(), d = new THREE.Mesh(this.dome.geometry, this.dome.material); s.add(d);
    const gr = new THREE.Mesh(new THREE.CircleGeometry(9, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.map.ground.base).multiplyScalar(0.12 + T.si * 0.09) })); gr.position.y = -1.2; s.add(gr);
    if (this.env) this.env.dispose(); this.env = this.pmrem.fromScene(s, 0.02, 0.1, 50); this.scene.environment = this.env.texture; this.scene.environmentIntensity = time === 'noc' ? 0.7 : 0.55;
  }

  update(focus, cam) {
    const k = 62 / 1024; // snap to shadow texels, no shimmering edges
    const x = Math.round(focus.x / k / 8) * k * 8, z = Math.round(focus.z / k / 8) * k * 8;
    this.sun.target.position.set(x, focus.y, z); this.sun.position.set(x, focus.y, z).addScaledVector(this.dir, 200); this.sun.target.updateMatrixWorld();
    this.clouds.position.set(cam.x, 0, cam.z); this.clouds.rotation.y = shared.uTime.value * 0.0012;
  }
}
