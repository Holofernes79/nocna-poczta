import * as THREE from 'three';
import {
  makeSnowNormal, makeWoodTexture, makePlankTexture,
  makeStoneTexture, makeWindowTextures, makeDarkWindowTexture,
  makeGlowTexture, makeSmokeTexture, makeIceTexture, makeFlakeTexture,
} from './textures.js';
import { makeRoadTrackTextures } from './roadTextures.js';

function snowSparkle(mat, shared, strength = 1.0) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = shared.time;
    shader.uniforms.uSparkle = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSnowWorld;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSnowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime;
        uniform float uSparkle;
        varying vec3 vSnowWorld;
        float sh31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 cell = floor(vSnowWorld * 34.0);
          float h = sh31(cell);
          float tw = pow(0.5 + 0.5 * sin(uTime * 2.7 + h * 61.0), 12.0);
          float glint = step(0.994, h) * tw;
          float dist = length(cameraPosition - vSnowWorld);
          glint *= smoothstep(52.0, 3.0, dist);
          vec3 nrm = normalize(vNormal);
          float face = pow(max(dot(nrm, normalize(vec3(-0.32, 0.62, -0.45))), 0.0), 2.0);
          glint *= (0.30 + 0.70 * face) * uSparkle;
          totalEmissiveRadiance += vec3(0.50, 0.58, 0.70) * glint;
        }`);
  };
  mat.customProgramCacheKey = () => 'snow-sparkle-' + strength.toFixed(2);
}

export function createMaterials(aoTexture) {
  const shared = { time: { value: 0 } };
  const roadTex = makeRoadTrackTextures();
  const snowNormal = makeSnowNormal(256, 1.5);
  const woodTex = makeWoodTexture();
  const plankTex = makePlankTexture();
  const stoneTex = makeStoneTexture();
  const windowTex = makeWindowTextures();
  const darkWindowTex = makeDarkWindowTexture();
  const iceTex = makeIceTexture();
  const glowTex = makeGlowTexture();
  const flakeTex = makeFlakeTexture();
  const smokeTex = makeSmokeTexture();

  const cloneRepeat = (t, x, y) => { const c = t.clone(); c.needsUpdate = true; c.repeat.set(x, y); return c; };

  const road = new THREE.MeshStandardMaterial({
    map: roadTex.map,
    roughnessMap: roadTex.rough,
    roughness: 1.0,
    metalness: 0.0,
    normalMap: cloneRepeat(snowNormal, 5, 8),
    normalScale: new THREE.Vector2(0.16, 0.16),
    color: 0xffffff,
  });

  const snowGround = new THREE.MeshStandardMaterial({
    color: 0xe2ecfa,
    roughness: 0.84,
    metalness: 0.0,
    map: aoTexture || null,
    normalMap: cloneRepeat(snowNormal, 300, 300),
    normalScale: new THREE.Vector2(0.55, 0.55),
    vertexColors: true,
    dithering: true,
  });
  snowSparkle(snowGround, shared, 0.9);

  const snowBank = new THREE.MeshStandardMaterial({
    color: 0xe4eef9,
    roughness: 0.86,
    metalness: 0.0,
    normalMap: cloneRepeat(snowNormal, 12, 6),
    normalScale: new THREE.Vector2(0.55, 0.55),
    vertexColors: true,
  });
  snowSparkle(snowBank, shared, 1.35);

  const roofSnow = new THREE.MeshStandardMaterial({
    color: 0xe8f1fb, roughness: 0.88, metalness: 0.0,
    normalMap: cloneRepeat(snowNormal, 3, 3),
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  snowSparkle(roofSnow, shared, 0.55);

  const ice = new THREE.MeshStandardMaterial({
    map: cloneRepeat(iceTex, 3, 3),
    color: 0x9fb4c9,
    roughness: 0.36,
    metalness: 0.12,
    normalMap: cloneRepeat(snowNormal, 14, 14),
    normalScale: new THREE.Vector2(0.16, 0.16),
  });

  const wood = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0xe6d2b6, roughness: 0.88, metalness: 0.0,
  });
  const woodDark = new THREE.MeshStandardMaterial({
    map: woodTex, color: 0x6a5540, roughness: 0.92, metalness: 0.0,
  });
  const plank = new THREE.MeshStandardMaterial({
    map: plankTex, color: 0xb4a086, roughness: 0.9, metalness: 0.0,
  });
  const stone = new THREE.MeshStandardMaterial({
    map: stoneTex, color: 0x9aa0a8, roughness: 0.95, metalness: 0.0,
  });
  const bark = new THREE.MeshStandardMaterial({
    color: 0x3a2f26, roughness: 0.95, metalness: 0.0,
  });
  const metal = new THREE.MeshStandardMaterial({
    color: 0x3c444e, roughness: 0.5, metalness: 0.7,
  });
  const metalDark = new THREE.MeshStandardMaterial({
    color: 0x121821, roughness: 0.66, metalness: 0.4,
  });

  const windows = windowTex.map((t) => {
    const m = new THREE.MeshBasicMaterial({ map: t, toneMapped: true, fog: true });
    m.color.setRGB(1.35, 1.05, 0.78);
    return m;
  });
  const windowDark = new THREE.MeshStandardMaterial({
    map: darkWindowTex, color: 0x9fb4ca, roughness: 0.18, metalness: 0.1,
  });
  // warm glow cards behind each lit window
  const windowGlow = new THREE.MeshBasicMaterial({
    map: glowTex, color: 0xffa95c, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true,
  });
  const windowGlowSoft = new THREE.MeshBasicMaterial({
    map: glowTex, color: 0xff9d52, transparent: true, opacity: 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true,
  });

  const lampGlass = new THREE.MeshBasicMaterial({ toneMapped: true });
  lampGlass.color.setRGB(1.9, 1.35, 0.85);
  const clockFace = new THREE.MeshBasicMaterial({ color: 0xe9dcc0, toneMapped: true, side: THREE.DoubleSide });
  const lampGlow = new THREE.SpriteMaterial({
    map: glowTex, color: 0xffb36b, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true,
  });
  const headlightGlow = new THREE.SpriteMaterial({
    map: glowTex, color: 0xfff0d8, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true,
  });
  const fairy = new THREE.SpriteMaterial({
    map: glowTex, color: 0xffc98a, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true,
  });

  return {
    shared, roadTex, snowNormal, woodTex, stoneTex, windowTex, iceTex,
    glowTex, flakeTex, smokeTex,
    road, snowGround, snowBank, roofSnow, ice, wood, woodDark, plank, stone,
    bark, metal, metalDark, windows, windowDark, windowGlow, lampGlass, clockFace,
    windowGlowSoft,
    lampGlow, headlightGlow, fairy, aoTexture,
  };
}
