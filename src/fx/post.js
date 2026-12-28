import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1600, 900) },
    uGrain: { value: 0.032 },
    uVignette: { value: 0.42 },
    uSat: { value: 1.045 },
    uContrast: { value: 1.055 },
    uWarm: { value: 0.0 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float uTime, uGrain, uVignette, uSat, uContrast, uWarm;
    uniform vec2 uRes;
    varying vec2 vUv;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);

      // very subtle lateral chromatic aberration toward the edges
      float ca = 0.5 * r2;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + c * 0.0028 * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - c * 0.0028 * ca).b;

      // grade: cool the shadows a touch, keep the warm lights warm
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col += vec3(0.0030, 0.0060, 0.0135) * (1.0 - smoothstep(0.0, 0.45, l));
      col -= vec3(0.004, 0.002, 0.0) * smoothstep(0.55, 1.0, l);
      col = mix(vec3(l), col, uSat);

      // gentle S-curve
      col = clamp(col, 0.0, 1.2);
      col = pow(col, vec3(1.0 / uContrast));
      col = col * 0.90 + 0.045;
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.10);

      // vignette
      float vig = smoothstep(0.95, 0.20, length(c) * 1.18);
      col *= mix(1.0, vig, uVignette);

      // film grain, finer in the highlights
      vec2 gp = uv * uRes + vec2(uTime * 37.0, uTime * 23.0);
      float g = hash(floor(gp)) - 0.5;
      float g2 = hash(floor(gp * 0.5) + 17.0) - 0.5;
      float grain = (g * 0.65 + g2 * 0.35) * uGrain * (1.0 - smoothstep(0.2, 0.95, l) * 0.55);
      col += grain;

      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, quality = 'high') {
    this.renderer = renderer;
    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    const size = new THREE.Vector2();
    renderer.getSize(size);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.42, 0.65, 0.95);
    this.bloom.threshold = 0.95;
    this.bloom.strength = 0.34;
    this.bloom.radius = 0.65;
    this.composer.addPass(this.bloom);

    this.output = new OutputPass();
    this.composer.addPass(this.output);

    this.smaa = new SMAAPass();
    this.composer.addPass(this.smaa);

    this.final = new ShaderPass(FinalShader);
    this.final.renderToScreen = true;
    this.composer.addPass(this.final);

    this.setSize(size.x, size.y, renderer.getPixelRatio());
  }

  setQuality(q) {
    this.quality = q;
    this.smaa.enabled = q === 'high';
    this.bloom.enabled = true;
    this.bloom.strength = q === 'high' ? 0.55 : 0.45;
  }

  setSize(w, h, dpr) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.final.uniforms.uRes.value.set(w * dpr, h * dpr);
    this.bloom.resolution.set(w * dpr, h * dpr);
  }

  render(time) {
    this.final.uniforms.uTime.value = time;
    this.composer.render();
  }
}
