import * as THREE from 'three';
import { shared } from './materials.js';
import { WATER_Y } from './terrain.js';

export function buildWater(terrain, sky) {
  if (!terrain.hasWater) return null;
  const { W, H } = terrain, data = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) data[i] = Math.max(0, Math.min(255, (WATER_Y - terrain.h[i]) * 60 + 60));
  const depth = new THREE.DataTexture(data, W, H, THREE.RedFormat); depth.minFilter = depth.magFilter = THREE.LinearFilter; depth.needsUpdate = true;
  const m = terrain.map, sea = !!m.land, winter = !!m.winter;
  const mat = new THREE.ShaderMaterial({
    transparent: true, fog: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquationAlpha: THREE.ReverseSubtractEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor, // alpha = -opacity: marks the surface for reflections
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      depth: { value: null }, o: { value: new THREE.Vector4(terrain.x0, terrain.z0, 1 / (terrain.x1 - terrain.x0), 1 / (terrain.z1 - terrain.z0)) },
      deep: { value: new THREE.Color(winter ? 0x1c3550 : m.city ? 0x182a33 : sea ? 0x14608a : 0x1f5f8a) }, shal: { value: new THREE.Color(winter ? 0x4d6f8c : m.city ? 0x2f4a4e : sea ? 0x58bdb4 : 0x3f8fa0) }, amp: { value: sea ? 1.4 : m.city ? 0.6 : 0.8 },
    }]),
    vertexShader: `varying vec3 vW; #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition; #include <fog_vertex>
      }`.replace(/; #include/g, ';\n#include'),
    fragmentShader: `varying vec3 vW; uniform sampler2D depth; uniform vec4 o; uniform vec3 deep, shal, top, mid, hor, sunc, dir; uniform float uTime, amp, uNight, uWet;
      #include <fog_pars_fragment>
      float h2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      float wv(vec2 p){ return vn(p * .22 + uTime * .35) * .5 + vn(p * .61 - uTime * .5) * .3 + vn(p * 1.7 + uTime * .8) * .2; }
      void main(){ vec2 uv = (vW.xz - o.xy) * o.zw; float inb = step(0., uv.x) * step(uv.x, 1.) * step(0., uv.y) * step(uv.y, 1.);
        float dp = mix(4., (texture2D(depth, uv).r * 255. - 60.) / 60., inb);
        vec3 V = cameraPosition - vW; float dist = length(V); V /= dist; float e = .22, a = amp / (1. + dist * .012);
        float h = wv(vW.xz), hx = wv(vW.xz + vec2(e, 0.)), hz = wv(vW.xz + vec2(0., e));
        vec3 N = normalize(vec3((h - hx) * a * 1.5, 1., (h - hz) * a * 1.5));
        float F = .03 + .97 * pow(clamp(1. - dot(N, V), 0., 1.), 5.);
        vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 sk = mix(hor, mid, smoothstep(0., .25, R.y)); sk = mix(sk, top, smoothstep(.2, .8, R.y));
        float lum = dot(mid, vec3(.33)) + .12; vec3 body = mix(shal, deep, smoothstep(0., 2.6, dp)) * (lum * 1.15 + .06);
        vec3 c = mix(body, sk, F); float sp = pow(max(dot(R, dir), 0.), 340.); c += sunc * sp * 6.;
        float foam = smoothstep(.42 + .1 * sin(uTime * .9 + vW.x * .2), .0, dp) * smoothstep(.35, .7, vn(vW.xz * 1.3 + uTime * .3) + .25); c = mix(c, vec3(.92,.96,1.) * (lum + .25), foam * .75 * inb);
        gl_FragColor = vec4(c, clamp(smoothstep(-.02, .5, dp) * .55 + .42 + F, 0., 1.));
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.depth.value = depth;
  for (const k of ['top', 'mid', 'hor', 'sunc', 'dir']) mat.uniforms[k] = sky.u[k];
  mat.uniforms.uTime = shared.uTime; mat.uniforms.uNight = shared.uNight; mat.uniforms.uWet = shared.uWet;
  const s = sea || m.city ? 6000 : 3600, mesh = new THREE.Mesh(new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2), mat);
  mesh.position.set((terrain.x0 + terrain.x1) / 2, WATER_Y, (terrain.z0 + terrain.z1) / 2); mesh.renderOrder = 1; mesh.frustumCulled = false;
  return mesh;
}
