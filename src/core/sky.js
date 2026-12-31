import * as THREE from 'three';
import { mulberry32 } from '../util/math.js';
import { GB } from '../props/builder.js';
import { propMaterial, shared } from './materials.js';

const V = (e, a) => new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
// Colours are linear-ish hex picked against ACES; `night` drives windows and lamps.
export const TIMES = {
  swit: { name: { pl: 'Świt', en: 'Dawn' }, top: 0x5b7fae, mid: 0xb9b4bd, hor: 0xf3c79c, sun: 0xffd2a0, dir: V(0.2, 1.1), si: 2.7, hs: 0xb9c6dc, hg: 0x86745a, hi: 1.25, fog: 0xd8c3b2, fd: 0.0019, night: 0.75, stars: 0.05, exp: 1.12 },
  dzien: { name: { pl: 'Dzień', en: 'Day' }, top: 0x2f7fd0, mid: 0x6fb2ea, hor: 0xcfe6f4, sun: 0xffe3b4, dir: V(0.62, 2.4), si: 3.7, hs: 0xd3d5cf, hg: 0xa08a58, hi: 1.3, fog: 0xbfd8ea, fd: 0.00085, night: 0.0, stars: 0, exp: 1.22 },
  zlota: { name: { pl: 'Złota godzina', en: 'Golden hour' }, top: 0x6c7da6, mid: 0xe2b28c, hor: 0xffd39a, sun: 0xffc27a, dir: V(0.3, -0.95), si: 3.7, hs: 0xd6bcae, hg: 0x9a6c3c, hi: 1.3, fog: 0xecc9a2, fd: 0.0014, night: 0.8, stars: 0, exp: 1.12 },
  noc: { name: { pl: 'Noc', en: 'Night' }, top: 0x0a1532, mid: 0x1a2c5a, hor: 0x40527f, sun: 0xa9c0f2, dir: V(0.62, 2.2), si: 1.9, hs: 0x6b86bd, hg: 0x3a4468, hi: 1.35, fog: 0x2a3b63, fd: 0.0013, night: 1.0, stars: 1, exp: 1.18 },
};
export const WEATHERS = { czysto: { name: { pl: 'Czysto', en: 'Clear' } }, mgla: { name: { pl: 'Mgła', en: 'Fog' } }, opad: { name: { pl: 'Opady', en: 'Snow / rain' } } };

export class Sky {
  constructor(renderer, scene, map) {
    this.scene = scene; this.map = map; this.renderer = renderer;
    this.group = new THREE.Group(); scene.add(this.group);
    this.u = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, fogc: { value: new THREE.Color() }, sunc: { value: new THREE.Color() }, dir: { value: new THREE.Vector3() }, stars: { value: 0 }, over: { value: 0 }, uTime: shared.uTime };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 top, mid, hor, sunc, dir, fogc; uniform float stars, over, uTime;
        float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
        float cl(vec2 p){ float a = .5, o = 0.; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 5; i++) { o += a * vn(p); p = m * p + 3.1; a *= .5; } return o; }
        void main(){ vec3 d = normalize(vD); float y = max(d.y, 0.);
          vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, y)); c = mix(c, top, smoothstep(0.16, 0.75, y));
          float s = max(dot(d, dir), 0.);
          c += sunc * (pow(s, 6.) * 0.12 + pow(s, 48.) * 0.28) * (1. - over);
          if (stars < 0.5) c += sunc * smoothstep(0.9990, 0.9994, s) * 3. * (1. - over);
          else { float m = smoothstep(0.99955, 0.99965, s); vec3 r = normalize(cross(dir, vec3(0,1,0))); float cut = smoothstep(0.99962, 0.99952, dot(d, normalize(dir + r * 0.017)));
            c += vec3(1., .96, .86) * m * cut * 2.4 * (1. - over); }
          if (stars > 0.) { vec3 q = floor(d * 190.); float r = h3(q); vec3 f = fract(d * 190.) - .5; c += vec3(.85,.92,1.) * step(.9972, r) * smoothstep(.32, .0, length(f)) * stars * (.55 + .45 * sin(uTime * 2. + r * 900.)) * smoothstep(.02, .25, d.y) * (1. - over); }
          if (d.y > .015) { vec2 p = d.xz / (d.y + .13) * 1.15 + uTime * .0022, l = normalize(dir.xz + 1e-4) * .09; float n = cl(p), k = smoothstep(.53 - over * .42, .74 - over * .2, n) * smoothstep(.015, .13, d.y);
            float sh = clamp((n - cl(p + l)) * 3.4 + .62 - (n - .55) * .7, 0., 1.); vec3 lit = mix(mix(mid, fogc, .4) * .82, hor * .55 + sunc * .5, sh) * mix(1., .3, step(.5, stars)); lit += sunc * pow(s, 10.) * (1. - k) * .5; c = mix(c, lit, k * mix(.93, .97, over)); }
          c = mix(c, fogc, smoothstep(.10 + over * .16, -.02, d.y) * .92);
          gl_FragColor = vec4(c, 1.); }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), mat); this.dome.frustumCulled = false; this.dome.renderOrder = 9; /* last: only the pixels nothing else covers */ this.group.add(this.dome);

    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    { const k = matchMedia('(pointer: coarse)').matches ? 1024 : 2048; /* phones */ this.sun.shadow.mapSize.set(k, k); } this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.06;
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
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28 + r() * 0.5, R = 900 + r() * 900; o.position.set(Math.cos(a) * R, 190 + r() * 210, Math.sin(a) * R); o.rotation.y = -a + Math.PI / 2 + (r() - 0.5); o.scale.set(2.6 + r() * 2.6, 1.7 + r() * 1.3, 2.4); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }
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
    const dusk = this.map.city && time === 'zlota' ? 0.55 : 1; // the harbour sheet shows dusk: the street is lit by its lamps and windows
    if (dusk < 1) { this.sun.intensity *= dusk; this.hemi.intensity *= dusk; for (const k of ['top', 'mid', 'fogc']) u[k].value.multiplyScalar(0.6); u.hor.value.multiplyScalar(0.8); this.scene.fog.color.multiplyScalar(0.6); }
    this.renderer.toneMappingExposure = T.exp;
    shared.uNight.value = Math.max(T.night, fogW ? 0.7 : fall ? 0.6 : 0); shared.uWet.value = fall && !this.map.winter ? 1 : this.map.road === 'brukMokry' ? 0.45 : this.map.wet || 0;
    shared.uCloud.value = T.stars > 0.5 || over ? 0 : time === 'dzien' ? 0.34 : 0.2; shared.uWind.value = fall ? 1.7 : fogW ? 0.5 : 1;
    this.clouds.visible = false; this.cloudMat.color.set(time === 'dzien' ? 0xffffff : 0xffe2c4); this.cloudMat.emissive = new THREE.Color(T.hor).multiplyScalar(0.25);
    // reflections come from the sky itself
    const s = new THREE.Scene(), d = new THREE.Mesh(this.dome.geometry, this.dome.material); s.add(d);
    const gr = new THREE.Mesh(new THREE.CircleGeometry(9, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: grey(this.map.ground.base, 0.65).multiplyScalar(0.12 + T.si * 0.09) })); gr.position.y = -1.2; s.add(gr);
    if (this.env) this.env.dispose(); this.env = this.pmrem.fromScene(s, 0.02, 0.1, 50); this.scene.environment = this.env.texture; this.scene.environmentIntensity = time === 'noc' ? 0.7 : 0.55;
  }

  update(focus, cam) {
    const k = 62 / 1024; // snap to shadow texels, no shimmering edges
    const x = Math.round(focus.x / k / 8) * k * 8, z = Math.round(focus.z / k / 8) * k * 8;
    this.sun.target.position.set(x, focus.y, z); this.sun.position.set(x, focus.y, z).addScaledVector(this.dir, 200); this.sun.target.updateMatrixWorld();
    this.clouds.position.set(cam.x, 0, cam.z); this.clouds.rotation.y = shared.uTime.value * 0.0012;
  }
}
