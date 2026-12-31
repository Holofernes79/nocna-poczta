import * as THREE from 'three';
import { mulberry32, Simplex2, smoothstep, clamp } from '../util/math.js';

// uniforms shared by every patched material
export const shared = {
  uTime: { value: 0 }, uWind: { value: 1 }, uNight: { value: 1 }, uWet: { value: 0 }, uDetail: { value: null }, uCloud: { value: 0 },
};

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function tex(c, srgb, aniso = 8) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// tileable value noise lattice
function tileNoise(S, cells, seed) {
  const r = mulberry32(seed), g = new Float32Array(cells * cells).map(() => r()), out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = (x / S) * cells, fy = (y / S) * cells, ix = fx | 0, iy = fy | 0, u = smoothstep(0, 1, fx - ix), v = smoothstep(0, 1, fy - iy);
    const a = g[iy * cells + ix], b = g[iy * cells + ((ix + 1) % cells)], c = g[((iy + 1) % cells) * cells + ix], d = g[((iy + 1) % cells) * cells + ((ix + 1) % cells)];
    out[y * S + x] = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  return out;
}

export function detailTexture() {
  const S = 256, a = tileNoise(S, 8, 1), b = tileNoise(S, 32, 2), d = tileNoise(S, 128, 3), c = canvas(S), x = c.getContext('2d'), im = x.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { im.data[i * 4] = 255 * (a[i] * 0.5 + b[i] * 0.3 + d[i] * 0.2); im.data[i * 4 + 1] = 255 * b[i]; im.data[i * 4 + 2] = 255 * d[i]; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
  const t = tex(c, false); t.generateMipmaps = true; return t;
}

/* ------------------------------------------------------------ road surface */
// u across the ribbon (skirt 0..0.02), v along (8 m per tile)
export function roadTextures(kind, width) {
  const S = 1024, H = new Float32Array(S * S), R = new Float32Array(S * S), col = new Float32Array(S * S * 3);
  const n1 = tileNoise(S, 6, 11), n2 = tileNoise(S, 48, 12), n3 = tileNoise(S, 256, 13), rnd = mulberry32(5);
  const set = (i, r, g, b) => { col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; };
  const stones = kind === 'bruk' || kind === 'bruk2' || kind === 'brukMokry';
  if (stones) {
    // irregular setts: a jittered grid, each stone the cell nearest to its centre
    const rows = kind === 'bruk2' ? 26 : 30, cols = Math.round(width / (kind === 'bruk2' ? 0.33 : 0.29)), N = rows * cols, shade = new Float32Array(N).map(() => rnd()), jx = new Float32Array(N).map(() => (rnd() - 0.5) * 0.42), jy = new Float32Array(N).map(() => (rnd() - 0.5) * 0.3);
    const pal = kind === 'brukMokry' ? [70, 66, 66] : kind === 'bruk2' ? [176, 162, 140] : [152, 144, 130];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, u = x / S, fx = u * cols + (n2[i] - 0.5) * 0.22, fy = (y / S) * rows + (n2[(i + 7777) % (S * S)] - 0.5) * 0.18, r0 = Math.floor(fy);
      let d1 = 9, d2 = 9, id = 0;
      for (let b = -1; b <= 1; b++) { const rr = r0 + b, w = ((rr % rows) + rows) % rows, off = w % 2 ? 0.5 : 0, c0 = Math.floor(fx - off); for (let a = -1; a <= 1; a++) { const q = (((c0 + a) % cols) + cols) % cols, k = w * cols + q, dx = Math.abs(fx - (c0 + a + 0.5 + off + jx[k])), dy = Math.abs(fy - (rr + 0.5 + jy[k])), d = (dx ** 3 + dy ** 3) ** (1 / 3); if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d; } }
      const e = smoothstep(0.03, 0.24, d2 - d1);
      H[i] = e * (0.72 + shade[id] * 0.28) + n3[i] * 0.07;
      const s = (0.78 + shade[id] * 0.32) * (0.6 + 0.4 * e) * (0.86 + n3[i] * 0.24), wm = ((id * 7) % 5) / 5 - 0.4;
      let k = 0;
      if (kind === 'bruk') k = smoothstep(0.42, 0.62, n1[i] * 0.5 + n2[i] * 0.2 + Math.exp(-(((u - 0.5) / 0.09) ** 2)) * 0.42 + smoothstep(0.36, 0.47, Math.abs(u - 0.5)) * 0.75); // dirt over setts
      set(i, (pal[0] * s + wm * 9) * (1 - k) + 168 * k * (0.85 + n2[i] * 0.25), pal[1] * s * (1 - k) + 134 * k * (0.85 + n2[i] * 0.25), (pal[2] * s - wm * 9) * (1 - k) + 90 * k * (0.85 + n2[i] * 0.25));
      H[i] = H[i] * (1 - k) + (0.7 + n2[i] * 0.2) * k;
      R[i] = kind === 'brukMokry' ? 0.16 + (1 - e) * 0.12 + n1[i] * 0.34 : 0.82;
    }
  } else if (kind === 'snow') {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, u = x / S, w = (n1[i] - 0.5) * 0.05 + Math.sin((y / S) * Math.PI * 2) * 0.008;
      let rut = 0;
      for (const c of [0.24, 0.40, 0.60, 0.76]) rut = Math.max(rut, Math.exp(-(((u - c + w) / 0.042) ** 2)));
      const lane = smoothstep(0.1, 0.2, Math.min(u, 1 - u)), streak = (n2[((x * 5) % S) + ((y >> 5) * S)] - 0.5) * lane; // many older tracks beside the main ones
      const tread = rut * (Math.sin((y / S) * Math.PI * 2 * 64) * 0.5 + 0.5);
      const ice = smoothstep(0.5, 1, rut) * smoothstep(0.35, 0.7, n1[i]);
      H[i] = 0.75 - rut * 0.4 + tread * 0.12 + n2[i] * 0.22 + n3[i] * 0.1;
      const s = 0.93 + n2[i] * 0.1 - rut * 0.17 - lane * 0.08 + streak * 0.16;
      set(i, 214 * s - ice * 52, 224 * s - ice * 40, 242 * s - ice * 20);
      R[i] = 0.78 - ice * 0.45;
    }
  } else { // asphalt / sand-dusted asphalt
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, u = x / S;
      let s = 68 + n3[i] * 30 + n1[i] * 14 + (n2[i] - 0.5) * 10;
      for (const c of [0.24, 0.40, 0.60, 0.76]) s -= 9 * Math.exp(-(((u - c) / 0.05) ** 2));
      const edge = smoothstep(0.045, 0.0, Math.min(u, 1 - u) + (n2[i] - 0.5) * 0.02);
      let r = s, g = s * 0.985, b = s * 0.97;
      const worn = 0.55 + n2[i] * 0.45, line = (a) => { r += (214 - r) * a; g += (212 - g) * a; b += (200 - b) * a; };
      if (Math.abs(u - 0.055) < 0.0085 || Math.abs(u - 0.945) < 0.0085) line(worn);
      if (Math.abs(u - 0.5) < 0.0085 && (y / S) % 1 < 0.42) line(worn);
      if (kind === 'piasek') { const k = clamp(smoothstep(0.24, 0.0, Math.min(u, 1 - u) + (n1[i] - 0.5) * 0.22) + smoothstep(0.68, 0.86, n1[i]) * 0.7, 0, 1) * (0.7 + n3[i] * 0.3); r += (219 - r) * k; g += (194 - g) * k; b += (143 - b) * k; }
      else { r += (120 - r) * edge * 0.7; g += (100 - g) * edge * 0.7; b += (70 - b) * edge * 0.7; }
      set(i, r, g, b); H[i] = 0.5 + n3[i] * 0.35; R[i] = 0.86;
    }
    // cracks
    for (let k = 0; k < 16; k++) {
      let x = rnd() * S, y = rnd() * S, a = rnd() * 6.28;
      for (let s = 0; s < 130; s++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 1.6; y += Math.sin(a) * 1.6; const i = (((y | 0) + S * 4) % S) * S + (((x | 0) + S * 4) % S); for (const j of [i, (i + 1) % (S * S)]) { col[j * 3] *= 0.55; col[j * 3 + 1] *= 0.55; col[j * 3 + 2] *= 0.55; H[j] -= 0.3; } }
    }
  }
  const mk = () => { const c = canvas(S), x = c.getContext('2d'); return [c, x, x.createImageData(S, S)]; };
  const [ca, xa, ia] = mk(), [cn, xn, inn] = mk();
  const str = stones ? 2.6 : kind === 'snow' ? 2.2 : 0.9;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, l = H[y * S + ((x + S - 1) % S)], r = H[y * S + ((x + 1) % S)], u = H[((y + S - 1) % S) * S + x], d = H[((y + 1) % S) * S + x];
    const nx = (l - r) * str, ny = (d - u) * str, q = 1 / Math.hypot(nx, ny, 1);
    ia.data[i * 4] = col[i * 3]; ia.data[i * 4 + 1] = col[i * 3 + 1]; ia.data[i * 4 + 2] = col[i * 3 + 2]; ia.data[i * 4 + 3] = 255;
    inn.data[i * 4] = (nx * q * 0.5 + 0.5) * 255; inn.data[i * 4 + 1] = (ny * q * 0.5 + 0.5) * 255; inn.data[i * 4 + 2] = (q * 0.5 + 0.5) * 255; inn.data[i * 4 + 3] = R[i] * 255;
  }
  xa.putImageData(ia, 0, 0);
  // roughness packed separately (canvas alpha would premultiply the normals)
  const [cr, xr, ir] = mk();
  for (let i = 0; i < S * S; i++) { ir.data[i * 4 + 1] = R[i] * 255; ir.data[i * 4 + 3] = 255; inn.data[i * 4 + 3] = 255; }
  xn.putImageData(inn, 0, 0); xr.putImageData(ir, 0, 0);
  return { map: tex(ca, true, 16), normalMap: tex(cn, false, 16), roughnessMap: tex(cr, false, 8) };
}

/* ------------------------------------------------------------ materials */
export function makeMaterials(map) {
  if (!shared.uDetail.value) shared.uDetail.value = detailTexture();
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.5 });
  const snow = !!map.winter;
  ground.onBeforeCompile = (s) => {
    s.uniforms.uDetail = shared.uDetail; s.uniforms.uTime = shared.uTime; s.uniforms.uCloud = shared.uCloud;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D uDetail; uniform float uTime, uCloud;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 dA = texture2D(uDetail, vWP.xz * 0.055).rgb, dB = texture2D(uDetail, vWP.xz * 0.31).rgb;
        float dn = dA.r * 0.55 + dB.r * 0.45;
        diffuseColor.rgb *= ${snow ? '0.90 + dn * 0.19' : '0.68 + dn * 0.62'};
        { vec2 cq = vWP.xz * 0.0011 + vec2(uTime * 0.0011, uTime * 0.0006); float cl = texture2D(uDetail, cq).r * 0.7 + texture2D(uDetail, cq * 2.7 + 0.3).r * 0.3; diffuseColor.rgb *= 1.0 - uCloud * smoothstep(0.48, 0.62, cl); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = 0.02; vec2 q = vWP.xz * 0.23;
          float h0 = texture2D(uDetail, q).r, hx = texture2D(uDetail, q + vec2(e, 0.)).r, hz = texture2D(uDetail, q + vec2(0., e)).r;
          float fade = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition));
          normal = normalize(normal + (viewMatrix * vec4(h0 - hx, 0., h0 - hz, 0.)).xyz * ${snow ? '0.9' : '1.5'} * fade); }`)
      .replace('#include <emissivemap_fragment>', snow ? `#include <emissivemap_fragment>
        { vec2 g = floor(vWP.xz * 26.0); float r = fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453);
          float v = fract(r * 7.0 + dot(normalize(vViewPosition), vec3(3.1, 5.3, 2.7)) * 3.0);
          totalEmissiveRadiance += vec3(0.8, 0.9, 1.0) * step(0.992, r) * smoothstep(0.86, 1.0, v) * 0.7 * (1.0 - smoothstep(6.0, 34.0, length(vViewPosition))); }` : '#include <emissivemap_fragment>');
  };
  const far = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); far.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.9;').replace('#include <fog_fragment>', 'float ff = 1.0 - exp(-pow(vFogDepth * fogDensity * FARFOG, 2.0)); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(ff, .93));'.replace('FARFOG', map.mountains && map.mountains.sharp > 0.3 ? '0.24' : '0.45')); };
  const rt = roadTextures(map.road, map.width);
  const road = new THREE.MeshStandardMaterial({ ...rt, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1, 1).multiplyScalar(map.road === 'brukMokry' ? 0.5 : 0.9), envMapIntensity: map.road === 'brukMokry' ? 1.1 : 0.5 });
  road.onBeforeCompile = (s) => {
    s.uniforms.uWet = shared.uWet; s.uniforms.uDetail = shared.uDetail; s.uniforms.uTime = shared.uTime; s.uniforms.uCloud = shared.uCloud;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uWet, uTime, uCloud; uniform sampler2D uDetail; float vPud;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vPud = uWet * smoothstep(0.52, 0.66, texture2D(uDetail, vWP.xz * 0.021).r * 0.75 + texture2D(uDetail, vWP.xz * 0.09).g * 0.25);
        roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * 0.45, uWet), 0.03, vPud);
        diffuseColor.rgb *= mix(1.0, 0.62, max(uWet * 0.7, vPud));
        { vec2 cq = vWP.xz * 0.0011 + vec2(uTime * 0.0011, uTime * 0.0006); float cl = texture2D(uDetail, cq).r * 0.7 + texture2D(uDetail, cq * 2.7 + 0.3).r * 0.3; diffuseColor.rgb *= 1.0 - uCloud * smoothstep(0.48, 0.62, cl); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, vPud * 0.92));');
  };
  return { ground, far, road, prop: propMaterial() };
}

// A spray of leaves, white on transparent: the vertex colour does the rest.
let _leafTex;
function leafTexture() {
  if (_leafTex) return _leafTex; const S = 256, c = canvas(S), x = c.getContext('2d', { willReadFrequently: true }), r = mulberry32(17);
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * S * 0.4, l = 17 + r() * 15, w = l * (0.42 + r() * 0.16), g = 150 + ((i / 46) * 0.6 + r() * 0.4) * 105; x.save(); x.translate(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q); x.rotate(a + (r() - 0.5) * 2); x.fillStyle = `rgb(${g | 0},${g | 0},${g | 0})`; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(-l * 0.2, -w * 1.25, l, 0); x.quadraticCurveTo(-l * 0.2, w * 1.25, -l, 0); x.fill(); x.strokeStyle = `rgba(90,90,90,.5)`; x.lineWidth = 1.4; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l * 0.8, 0); x.stroke(); x.restore(); }
  const d = new Uint8Array(x.getImageData(0, 0, S, S).data); for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 20) d[i] = d[i + 1] = d[i + 2] = 200; // no dark fringe once mipmapped
  const t = (_leafTex = new THREE.DataTexture(d, S, S)); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const LEAF_CUT = 'vec4 lt = texture2D(uLeaf, vLUv); if (vLUv.x > -.5) { if (lt.a < .45) discard; diffuseColor.rgb *= lt.rgb * lt.rgb * 1.25; }';

// Shadows of leafy props need the same cut-out.
let _leafDepth;
export function leafDepthMaterial() {
  if (_leafDepth) return _leafDepth; _leafDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  _leafDepth.onBeforeCompile = (s) => { s.uniforms.uLeaf = { value: leafTexture() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLUv = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLUv; uniform sampler2D uLeaf;').replace('#include <map_fragment>', LEAF_CUT); };
  return _leafDepth;
}

// Two materials for all instanced props (plain and with leaf cards): vertex colours, surface grain, window glow, wind sway.
const _prop = {};
export function propMaterial(leafy = false) {
  if (_prop[leafy]) return _prop[leafy];
  const m = (_prop[leafy] = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  m.customProgramCacheKey = () => 'prop' + leafy;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime; s.uniforms.uWind = shared.uWind; s.uniforms.uNight = shared.uNight; s.uniforms.uDetail = shared.uDetail; if (leafy) s.uniforms.uLeaf = { value: leafTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aFx; uniform float uTime, uWind, uNight; varying float vGlow, vLeaf, vAo, vSurf; varying vec3 vOP, vON;${leafy ? ' varying vec2 vLUv;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = step(0.0001, aFx.y); vOP = position; vON = normal; vSurf = max(-aFx.x, 0.); ${leafy ? 'vLUv = uv;' : ''}
        vAo = 1. - .34 * exp(-max(position.y, 0.) * 1.5) * step(abs(normal.y), .7) * (1. - vLeaf); // things get darker where they meet the ground
        #ifdef USE_INSTANCING
          vec3 ip = instanceMatrix[3].xyz;
        #else
          vec3 ip = vec3(0.);
        #endif
        { float ph = ip.x * 0.13 + ip.z * 0.17;
          float g = sin(uTime * 1.1 + ph) * 0.6 + sin(uTime * 2.7 + ph * 2.3 + position.y) * 0.4;
          transformed.xz += vec2(g, g * 0.6 + sin(uTime * 3.1 + position.x * 3. + ph) * 0.25) * aFx.y * uWind;
          float w = fract(sin(dot(floor(ip.xz * 3.) + floor(position.xz * .7), vec2(12.99, 78.23))) * 43758.5);
          float fl = w > 0.86 ? 0.75 + 0.25 * sin(uTime * (5. + w * 6.) + w * 40.) : 1.0;
          vGlow = max(aFx.x, 0.) * uNight * uNight * fl * (w < mix(0.62, 0.2, smoothstep(0.65, 1.0, uNight)) && aFx.x < 1.5 ? 0.05 : 1.0); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vGlow, vLeaf, vAo, vSurf; varying vec3 vOP, vON; uniform sampler2D uDetail;${leafy ? ' varying vec2 vLUv; uniform sampler2D uLeaf;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${leafy ? LEAF_CUT : ''}
        { vec3 an = abs(vON); float side = an.x > an.z ? vOP.z : vOP.x, lum = dot(diffuseColor.rgb, vec3(.3, .59, .11)), sf = floor(vSurf + .5), k = 1.;
          if (vLeaf > .5) { ${leafy ? 'if (vLUv.x < -.5)' : ''} { float r = texture2D(uDetail, vec2(atan(vOP.z, vOP.x) * 1.9, vOP.y * .35)).b * .6 + texture2D(uDetail, vec2(atan(vOP.z, vOP.x) * 5., vOP.y * .9)).g * .4; k = .62 + r * .76; } } // needles hang down
          else if (sf > .5 && sf < 2.5) { // roof tiles and bricks: courses with staggered joints, faded before they shimmer
            vec2 sz = sf < 1.5 ? vec2(.34, .3 * an.y + .16) : vec2(.52, .17), p = vec2(side, vOP.y) / sz; float row = floor(p.y); p.x += mod(row, 2.) * .5; vec2 c = fract(p), id = vec2(floor(p.x), row);
            float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), fw = max(fwidth(vOP.y / sz.y), fwidth(side / sz.x)), fade = 1. - smoothstep(.25, .75, fw);
            float line = sf < 1.5 ? smoothstep(.0, .3, c.y) * (.82 + .18 * smoothstep(.0, .12, min(c.x, 1. - c.x))) : smoothstep(.02, .16, min(c.y, 1. - c.y)) * smoothstep(.0, .07, min(c.x, 1. - c.x));
            k = mix(sf < 1.5 ? .84 : .93, (sf < 1.5 ? .52 + .48 * line : 1. + (1. - line) * .3) * (.8 + h * .38), fade) * (.86 + .28 * texture2D(uDetail, vec2(side, vOP.y) * .13).r); }
          else if (sf > 2.5) k = .82 + .2 * texture2D(uDetail, vec2(side, vOP.y) * .09).r + .16 * texture2D(uDetail, vec2(side, vOP.y) * .6).b; // weathered plaster
          else { vec2 q = an.y > .72 ? vOP.xz * .5 : vec2(side * .16, vOP.y * .85); float dt = texture2D(uDetail, q).r * .55 + texture2D(uDetail, q * 3.7 + .37).r * .45; k = 1. + (dt - .5) * mix(1.15, .16, smoothstep(.12, .5, lum)); } // wood grain, stone
          diffuseColor.rgb *= mix(vAo * k, 1., min(vGlow, 1.)); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vLeaf > .5) normal *= faceDirection;') // leaves keep their outward normal on both sides
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.65 + vLeaf * .1;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 2.1;');
  };
  return m;
}

export function radialTexture(stops) {
  const c = canvas(128), x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, a] of stops) g.addColorStop(o, `rgba(255,255,255,${a})`);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return tex(c, true, 1);
}
