import * as THREE from 'three';

const VS = 'varying vec2 vu; void main(){ vu = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
const quad = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vu;\n' + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });

const _v = new THREE.Vector3();
/** HDR scene -> small bloom chain -> tone map, grade, vignette. */
export class PostFX {
  constructor(renderer) {
    this.r = renderer; const HF = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.ao = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })); this.ray = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.a = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, HF));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false; this.sc.add(this.q);
    this.down = quad('uniform sampler2D t; uniform vec2 px; uniform float th; void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i += 2) for (int j = -1; j <= 1; j += 2) c += min(texture2D(t, vu + vec2(i, j) * px).rgb, vec3(24.)); c *= .25; if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(th, th * 2.2 + .001, l); gl_FragColor = vec4(c, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 1 } });
    this.up = quad('uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, vu).rgb * 4.; for (int i = -1; i <= 1; i += 2) { c += texture2D(t, vu + vec2(i, 0) * px * 2.).rgb * 2. + texture2D(t, vu + vec2(0, i) * px * 2.).rgb * 2.; for (int j = -1; j <= 1; j += 2) c += texture2D(t, vu + vec2(i, j) * px * 1.5).rgb; } gl_FragColor = vec4(c / 16. * .8, 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } }); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    const DEP = 'uniform sampler2D d; uniform mat4 ip; vec3 pos(vec2 u){ vec4 p = ip * vec4(vec3(u, texture2D(d, u).r) * 2. - 1., 1.); return p.xyz / p.w; } ';
    // contact shade in corners, under eaves and in the grass: 10 taps on a spiral, half resolution
    this.occ = quad(DEP + `uniform float pj; uniform vec2 px; void main(){ float z = texture2D(d, vu).r; vec3 p = pos(vu); if (z > .99999 || -p.z > 75.) { gl_FragColor = vec4(1.); return; }
      vec3 r = pos(vu + vec2(px.x, 0.)) - p, l = p - pos(vu - vec2(px.x, 0.)), t = pos(vu + vec2(0., px.y)) - p, b = p - pos(vu - vec2(0., px.y)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float R = clamp(-p.z * .055, .32, 1.3), s = R * pj / -p.z, a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283, o = 0.;
      for (int i = 0; i < 10; i++) { float k = (float(i) + .5) / 10., g = a + float(i) * 2.4; vec3 v = pos(vu + vec2(cos(g) * px.x / px.y, sin(g)) * s * k * .5) - p; float q = dot(v, v); o += max(0., dot(v, n) - .02 + p.z * .0006) / (q + .02 * R) * smoothstep(R * R * 1.6, 0., q); }
      gl_FragColor = vec4(vec3(clamp(1. - o * R * .3, 0., 1.)), 1.); }`, { d: { value: null }, ip: { value: new THREE.Matrix4() }, pj: { value: 1 }, px: { value: new THREE.Vector2() } });
    this.blur = quad('uniform sampler2D t; uniform vec2 px; void main(){ float s = 0.; for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) s += texture2D(t, vu + (vec2(i, j) + .5) * px).r; gl_FragColor = vec4(vec3(s / 16.), 1.); }', { t: { value: null }, px: { value: new THREE.Vector2() } });
    // light shafts: how much open sky lies between a pixel and the sun
    this.rays = quad('uniform sampler2D d; uniform vec3 s; void main(){ vec2 v = (s.xy - vu) / 26.; float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), o = 0., w = 1., q = 0.; vec2 u = vu + v * a; for (int i = 0; i < 26; i++) { vec2 e = step(abs(u - .5), vec2(.5)); o += w * step(.99999, texture2D(d, u).r) * e.x * e.y; q += w; w *= .96; u += v; } vec2 r = (vu - s.xy) * vec2(1.6, 1.); gl_FragColor = vec4(vec3(o / q * exp(-dot(r, r) * 2.2) * s.z), 1.); }', { d: { value: null }, s: { value: new THREE.Vector3() } });
    this.out = quad(DEP + `uniform sampler2D ao, ry; uniform vec4 mist; uniform mat4 iv; uniform vec3 cp, sd, fc, sc; uniform float con, raya;
      uniform sampler2D t, b; uniform float exp1, bloom, sat, vig, time; uniform vec3 lift, gain;
      vec3 fit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537, b = v * (.983729 * v + .4329510) + .238081; return a / b; }
      vec3 aces(vec3 c){ mat3 I = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), O = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); return clamp(O * fit(I * c / .6), 0., 1.); }
      void main(){ vec3 c = texture2D(t, vu).rgb; if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.); float z = texture2D(d, vu).r; vec3 vp = pos(vu), w = (iv * vec4(vp, 1.)).xyz - cp; float D = length(w); w /= D; float sg = pow(max(dot(w, sd), 0.), 5.);
        if (z < .99999) { c *= mix(1., texture2D(ao, vu).r, .85 * smoothstep(75., 45., D)); // mist lies in the valleys and glows towards the sun
          float hy = max(cp.y + w.y * D * .5 - mist.y, 0.), m = (1. - exp(-max(D - 18., 0.) * mist.x * exp(-hy * mist.z))) * .72; c = mix(c, fc * (1. + sg * .5) + sc * sg * .35, m); }
        c += sc * texture2D(ry, vu).r * raya; c += texture2D(b, vu).rgb * bloom; c = aces(c * exp1 * .82); c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, sat); c = c * gain + lift * (1. - c); { vec3 e = sqrt(max(c, 0.)); e = mix(e, e * e * (3. - 2. * e), con); float l = dot(e, vec3(.3, .59, .11)); e *= mix(vec3(.955, 1., 1.045), vec3(1.025, 1., .965), smoothstep(.12, .72, l)); c = e * e; } // film curve, cool shadows and warm lights
        vec2 d = vu - .5; c *= 1. - vig * smoothstep(.25, .95, length(d * vec2(1.05, 1.)) * 1.35); c = mix(12.92 * c, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255.; gl_FragColor = vec4(c, 1.); }`, { d: { value: null }, ip: { value: new THREE.Matrix4() }, iv: { value: new THREE.Matrix4() }, ao: { value: null }, ry: { value: null }, mist: { value: new THREE.Vector4(0.002, 0, 0.05, 0) }, cp: { value: new THREE.Vector3() }, sd: { value: new THREE.Vector3(0, 1, 0) }, fc: { value: new THREE.Color() }, sc: { value: new THREE.Color() }, con: { value: 0.35 }, raya: { value: 0.3 }, t: { value: null }, b: { value: null }, exp1: { value: 1 }, bloom: { value: 0.5 }, sat: { value: 1.0 }, vig: { value: 0.3 }, time: { value: 0 }, lift: { value: new THREE.Color(0, 0, 0) }, gain: { value: new THREE.Color(1, 1, 1) } });
  }
  size(w, h) { this.rt.setSize(w, h); for (const t of this.ao) t.setSize(w >> 1, h >> 1); this.ray.setSize(w >> 2, h >> 2); let a = w, b = h; for (const t of this.a) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); t.setSize(a, b); } }
  _p(m, to) { this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, cam, exposure) {
    const r = this.r, ac = r.autoClear; r.setRenderTarget(this.rt); r.render(scene, cam); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles }; let src = this.rt;
    this.a.forEach((t, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(0.5 / src.width, 0.5 / src.height); this.down.uniforms.th.value = i ? 0 : 0.95 / exposure; this._p(this.down, t); src = t; });
    r.autoClear = false; for (let i = this.a.length - 1; i > 0; i--) { this.up.uniforms.t.value = this.a[i].texture; this.up.uniforms.px.value.set(1 / this.a[i].width, 1 / this.a[i].height); this._p(this.up, this.a[i - 1]); } r.autoClear = ac;
    const D = this.rt.depthTexture, o = this.occ.uniforms, y = this.rays.uniforms, u = this.out.uniforms, S = this.ao[0]; o.d.value = y.d.value = u.d.value = D; o.ip.value.copy(cam.projectionMatrixInverse); o.pj.value = cam.projectionMatrix.elements[5]; o.px.value.set(1 / S.width, 1 / S.height); this._p(this.occ, S);
    this.blur.uniforms.t.value = S.texture; this.blur.uniforms.px.value.copy(o.px.value); this._p(this.blur, this.ao[1]); const v = _v.copy(u.sd.value).transformDirection(cam.matrixWorldInverse), f = -v.z; v.multiplyScalar(500).applyMatrix4(cam.projectionMatrix); y.s.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5, u.raya.value > 0 ? Math.max(0, Math.min(1, f * 2.4 - 0.5)) : 0); this._p(this.rays, this.ray);
    u.ao.value = this.ao[1].texture; u.ry.value = this.ray.texture; u.ip.value.copy(cam.projectionMatrixInverse); u.iv.value.copy(cam.matrixWorld); u.cp.value.setFromMatrixPosition(cam.matrixWorld); u.t.value = this.rt.texture; u.b.value = this.a[0].texture; u.exp1.value = exposure; u.time.value = (u.time.value + 1.7) % 100; this._p(this.out, null);
  }
}
