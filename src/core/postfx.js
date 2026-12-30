import * as THREE from 'three';

const VS = 'varying vec2 vu; void main(){ vu = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vu;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });

/** HDR scene -> small bloom chain -> tone map, grade, vignette. */
export class PostFX {
  constructor(renderer) {
    this.r = renderer; const HF = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.a = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, HF));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.sc.add(this.q);
    this.down = quad('uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) c += min(texture2D(t, vu + vec2(i, j) * px).rgb, vec3(24.)); c *= .25; float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th, th * 2.2 + .001, l); gl_FragColor = vec4(c, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 1 } });
    this.up = quad('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, vu).rgb * 4.; for (int i = -1; i <= 1; i += 2) { c += texture2D(t, vu + vec2(i, 0) * px * 2.).rgb * 2. + texture2D(t, vu + vec2(0, i) * px * 2.).rgb * 2.; for (int j = -1; j <= 1; j += 2) c += texture2D(t, vu + vec2(i, j) * px * 1.5).rgb; } gl_FragColor = vec4(c / 16. * .8, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } }); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.out = quad(`uniform sampler2D t, b; uniform float exp1, bloom, sat, vig, time; uniform vec3 lift, gain;
      vec3 fit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      vec3 aces(vec3 c){ mat3 I = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), O = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); return clamp(O * fit(I * c / .6), 0., 1.); }
      void main(){ vec3 c = texture2D(t, vu).rgb + texture2D(b, vu).rgb * bloom; c = aces(c * exp1 * .82); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, sat); c = c * gain + lift * (1. - c);
        vec2 d = vu - .5; c *= 1. - vig * smoothstep(.25, .95, length(d * vec2(1.05, 1.)) * 1.35); c = mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, b: { value: null }, exp1: { value: 1 }, bloom: { value: 0.5 }, sat: { value: 1.0 }, vig: { value: 0.3 }, time: { value: 0 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) } });
  }
  size(w, h) { this.rt.setSize(w, h); let a = w, b = h; for (const t of this.a) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); } }
  _p(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, cam, exposure) {
    const r = this.r, ac = r.autoClear; r.setRenderTarget(this.rt); r.render(scene, cam); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles }; let src = this.rt;
    this.a.forEach((t, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(0.5 / src.width, 0.5 / src.height); this.down.uniforms.th.value = i ? 0 : 0.95 / exposure; this._p(this.down, t); src = t; });
    r.autoClear = false; for (let i = this.a.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.a[i].texture; this.up.uniforms.px.value.set(1 / this.a[i].width, 1 / this.a[i].height); this._p(this.up, this.a[i - 1]); } r.autoClear = ac;
    const u = this.out.uniforms; u.t.value = this.rt.texture; u.b.value = this.a[0].texture; u.exp1.value = exposure; u.time.value = (u.time.value + 1.7) % 100; this._p(this.out, null);
  }
}
