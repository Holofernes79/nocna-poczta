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
const _tn = new Map(); // the large ones serve every road
function tileNoise(S, cells, seed) {
  const key = `${S}:${cells}:${seed}`; if (_tn.has(key)) return _tn.get(key);
  const r = mulberry32(seed), g = new Float32Array(cells * cells).map(() => r()), out = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = (x / S) * cells, fy = (y / S) * cells, ix = fx | 0, iy = fy | 0, u = smoothstep(0, 1, fx - ix), v = smoothstep(0, 1, fy - iy);
    const a = g[iy * cells + ix], b = g[iy * cells + ((ix + 1) % cells)], c = g[((iy + 1) % cells) * cells + ix], d = g[((iy + 1) % cells) * cells + ((ix + 1) % cells)];
    out[y * S + x] = (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  }
  if (S === 1024) _tn.set(key, out); return out;
}

export function detailTexture() {
  const S = 256, a = tileNoise(S, 8, 1), b = tileNoise(S, 32, 2), d = tileNoise(S, 128, 3), c = canvas(S), x = c.getContext('2d'), im = x.createImageData(S, S);
  for (let i = 0; i < S * S; i++) { im.data[i * 4] = 255 * (a[i] * 0.5 + b[i] * 0.3 + d[i] * 0.2); im.data[i * 4 + 1] = 255 * b[i]; im.data[i * 4 + 2] = 255 * d[i]; im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0);
  const t = tex(c, false); t.generateMipmaps = true; return t;
}

/** Close-up ground: R = grass blades, G = soil with pebbles, both around 0.5 so that they only modulate the painted colours. */
let _soil;
export function soilTexture() {
  if (_soil) return _soil; const S = 1024, r = mulberry32(41), mk = (base) => { const c = canvas(S), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = base; x.fillRect(0, 0, S, S); return x; }, wrap = (px, py, m, f) => { for (const ox of [0, px < m ? S : px > S - m ? -S : 0]) for (const oy of [0, py < m ? S : py > S - m ? -S : 0]) { f(px + ox, py + oy); if (!oy) continue; } };
  const g = mk('#565656'), p = mk('#6c6c6c'); g.lineCap = 'round';
  for (let i = 0; i < 15000; i++) { const k = i / 15000, X = r() * S, Y = r() * S, a = r() * 6.28, l = 12 + r() * 26, v = (48 + k * 95 + r() * 75) | 0, b = (r() - 0.5) * 14; g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.6 + r() * 2.2; wrap(X, Y, 42, (x, y) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 - Math.sin(a) * b, y + Math.sin(a) * l * 0.5 + Math.cos(a) * b, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); }
  for (let i = 0; i < 9000; i++) { const big = r() ** 5, q = 1.5 + big * 17 + r() * 2.5, X = r() * S, Y = r() * S, v = (80 + r() * 110) | 0, a = r() * 3.1; wrap(X, Y, 30, (x, y) => { p.fillStyle = 'rgba(28,28,28,.55)'; p.beginPath(); p.ellipse(x + q * 0.18, y + q * 0.28, q * 1.08, q * 0.8, a, 0, 7); p.fill(); p.fillStyle = `rgb(${v},${v},${v})`; p.beginPath(); p.ellipse(x, y, q, q * 0.72, a, 0, 7); p.fill(); if (q > 5) { p.fillStyle = 'rgba(255,255,255,.16)'; p.beginPath(); p.ellipse(x - q * 0.2, y - q * 0.22, q * 0.6, q * 0.36, a, 0, 7); p.fill(); } }); }
  const A = g.getImageData(0, 0, S, S).data, B = p.getImageData(0, 0, S, S).data, n = tileNoise(S, 14, 42), d = new Uint8Array(S * S * 4); let ma = 0, mb = 0; for (let i = 0; i < S * S; i++) { ma += A[i * 4]; mb += B[i * 4]; } ma /= S * S; mb /= S * S;
  for (let i = 0; i < S * S; i++) { d[i * 4] = Math.min(255, (A[i * 4] / ma) * 118 * (0.86 + n[i] * 0.28)); d[i * 4 + 1] = Math.min(255, (B[i * 4] / mb) * 118 * (0.8 + n[i] * 0.4)); d[i * 4 + 2] = 128; d[i * 4 + 3] = 255; }
  _soil = new THREE.DataTexture(d, S, S); _soil.wrapS = _soil.wrapT = THREE.RepeatWrapping; _soil.generateMipmaps = true; _soil.minFilter = THREE.LinearMipmapLinearFilter; _soil.magFilter = THREE.LinearFilter; _soil.anisotropy = 8; _soil.needsUpdate = true; return _soil;
}

/* ------------------------------------------------------------ road surface */
// u across the ribbon (skirt 0..0.02), v along (8 m per tile)
const _roads = new Map(); // the last three surfaces stay in memory: coming back to a route is quick
export function roadTextures(kind, width) {
  const key = /bruk/.test(kind) ? `${kind}:${width}` : kind, hit = _roads.get(key); if (hit) { _roads.delete(key); _roads.set(key, hit); return hit; }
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
  const out = { map: tex(ca, true, 16), normalMap: tex(cn, false, 16), roughnessMap: tex(cr, false, 8) }; _roads.set(key, out); if (_roads.size > 3) _roads.delete(_roads.keys().next().value); return out;
}

/* ------------------------------------------------------------ materials */
export function makeMaterials(map, puddles) {
  if (!shared.uDetail.value) shared.uDetail.value = detailTexture();
  const ground = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, envMapIntensity: 0.5 });
  const snow = !!map.winter;
  ground.onBeforeCompile = (s) => {
    s.uniforms.uDetail = shared.uDetail; s.uniforms.uTime = shared.uTime; s.uniforms.uCloud = shared.uCloud; s.uniforms.uSoil = { value: soilTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D uDetail, uSoil; uniform float uTime, uCloud; float soilAt(vec2 p, float b){ vec2 t = mix(texture2D(uSoil, p * .29).rg, texture2D(uSoil, mat2(.8, -.6, .6, .8) * p * .083).rg, .38); return mix(t.r, t.g, b) * 2.16; } float vBare;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 dA = texture2D(uDetail, vWP.xz * 0.055).rgb, dB = texture2D(uDetail, vWP.xz * 0.31).rgb;
        float dn = dA.r * 0.55 + dB.r * 0.45;
        diffuseColor.rgb *= ${snow ? '0.90 + dn * 0.19' : '0.74 + dn * 0.5'};
        vBare = clamp(vColor.a + (dB.g - .5) * .5 * step(.02, vColor.a), 0., 1.); ${snow ? '' : 'diffuseColor.rgb *= mix(1., soilAt(vWP.xz, vBare), .86);'}
        { vec2 cq = vWP.xz * 0.0011 + vec2(uTime * 0.0011, uTime * 0.0006); float cl = texture2D(uDetail, cq).r * 0.7 + texture2D(uDetail, cq * 2.7 + 0.3).r * 0.3; diffuseColor.rgb *= 1.0 - uCloud * smoothstep(0.48, 0.62, cl); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float e = 0.02; vec2 q = vWP.xz * 0.23;
          float h0 = texture2D(uDetail, q).r, hx = texture2D(uDetail, q + vec2(e, 0.)).r, hz = texture2D(uDetail, q + vec2(0., e)).r;
          float fade = 1.0 - smoothstep(20.0, 90.0, length(vViewPosition));
          normal = normalize(normal + (viewMatrix * vec4(h0 - hx, 0., h0 - hz, 0.)).xyz * ${snow ? '0.9' : '1.2'} * fade);
          ${snow ? '' : `if (length(vViewPosition) < 46.) { vec2 w = vWP.xz; float b = vBare, s0 = soilAt(w, b), sx = soilAt(w + vec2(.02, 0.), b), sz = soilAt(w + vec2(0., .02), b); normal = normalize(normal + (viewMatrix * vec4(s0 - sx, 0., s0 - sz, 0.)).xyz * .62 * (1. - smoothstep(18., 46., length(vViewPosition)))); }`} }`)
      .replace('#include <emissivemap_fragment>', snow ? `#include <emissivemap_fragment>
        { vec2 g = floor(vWP.xz * 26.0); float r = fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453);
          float v = fract(r * 7.0 + dot(normalize(vViewPosition), vec3(3.1, 5.3, 2.7)) * 3.0);
          totalEmissiveRadiance += vec3(0.8, 0.9, 1.0) * step(0.992, r) * smoothstep(0.86, 1.0, v) * 0.7 * (1.0 - smoothstep(6.0, 34.0, length(vViewPosition))); }` : '#include <emissivemap_fragment>');
  };
  const alp = map.mountains && map.mountains.sharp > 0.5;
  const far = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); far.onBeforeCompile = (s) => { s.uniforms.uDetail = shared.uDetail; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;'); // ridges and gullies on the distant slopes
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D uDetail; float fh(vec3 p){ vec2 q = p.xz * .0021 + p.y * .0009; return texture2D(uDetail, q).r * .5 + texture2D(uDetail, q * 2.7 + .3).r * .3 + texture2D(uDetail, q * 7.9 + .7).r * .2; }')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat f0 = fh(vWP); diffuseColor.rgb *= .62 + f0 * .78;' + (alp ? CRAG : ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float e = 9.; vec3 g = vec3(fh(vWP + vec3(e, 0., 0.)) - f0, 0., fh(vWP + vec3(0., 0., e)) - f0); normal = normalize(normal - (viewMatrix * vec4(g, 0.)).xyz * FARB); }'.replace('FARB', alp ? '3.' : map.mountains && map.mountains.sharp > 0.3 ? '7.' : '3.5'));
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= ' + (alp ? '3.; reflectedLight.directDiffuse *= 1.7;' : '1.9;')).replace('#include <fog_fragment>', 'float ff = 1.0 - exp(-pow(vFogDepth * fogDensity * FARFOG, 2.0)); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(ff, .93));'.replace('FARFOG', map.mountains && map.mountains.sharp > 0.3 ? '0.17' : '0.45')); };
  const rt = roadTextures(map.road, map.width), pud = { value: null }; if (puddles) { const n = puddles.length / 4; pud.value = new THREE.DataTexture(puddles, n, 1, THREE.RGBAFormat, THREE.FloatType); pud.value.needsUpdate = true; }
  const road = new THREE.MeshStandardMaterial({ ...rt, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1, 1).multiplyScalar(map.road === 'brukMokry' ? 0.5 : 0.9), envMapIntensity: map.road === 'brukMokry' ? 1.1 : 0.5 });
  road.onBeforeCompile = (s) => {
    s.uniforms.uPud = pud; s.uniforms.uSoil = { value: soilTexture() }; s.uniforms.uWet = shared.uWet; s.uniforms.uDetail = shared.uDetail; s.uniforms.uTime = shared.uTime; s.uniforms.uCloud = shared.uCloud;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uWet, uTime, uCloud; uniform sampler2D uDetail, uSoil; uniform highp sampler2D uPud; float vPud;')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        { float ag = texture2D(uSoil, vWP.xz * .62).g * 1.3 + texture2D(uSoil, vWP.zx * .17).g * .86; diffuseColor.rgb *= mix(1., ag, STONY); roughnessFactor *= mix(1., 1.25 - ag * .25, STONY); }
        { float pn = texture2D(uDetail, vWP.xz * 0.017).r * .74 + texture2D(uDetail, vWP.xz * 0.06).g * .22 + texture2D(uDetail, vWP.xz * .4).r * .04; vPud = step(.05, uWet) * smoothstep(.7 - .16 * uWet, .8 - .16 * uWet, pn) * .9; PLACED }
        roughnessFactor = mix(mix(roughnessFactor, roughnessFactor * 0.45, uWet), 0.03, vPud);
        diffuseColor.rgb *= mix(1.0, 0.62, max(uWet * 0.7, vPud));
        { vec2 cq = vWP.xz * 0.0011 + vec2(uTime * 0.0011, uTime * 0.0006); float cl = texture2D(uDetail, cq).r * 0.7 + texture2D(uDetail, cq * 2.7 + 0.3).r * 0.3; diffuseColor.rgb *= 1.0 - uCloud * smoothstep(0.48, 0.62, cl); }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, vPud * 0.92));').replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\nradiance *= 1. - vPud * .45;\n#endif').replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = -max(vPud, uWet * WETK);').replace('PLACED', puddles ? `float rs = vMapUv.y * 8., cl = floor(rs / 8.); int n = textureSize(uPud, 0).x; vec4 e = texelFetch(uPud, ivec2(int(cl) % n, 0), 0); if (e.w > .01) { vec2 q = vec2(rs - cl * 8. - 4. - e.x, (vMapUv.x - .5) * ${(map.width / 0.96).toFixed(3)} - e.y) / e.zw; float l = length(q) + (texture2D(uDetail, vWP.xz * .11).r - .5) * .9 + (texture2D(uDetail, vWP.xz * .5).g - .5) * .16; vPud = max(vPud, smoothstep(1.04, .9, l) * .97); diffuseColor.rgb *= mix(1., .66, smoothstep(1.42, 1., l) * (1. - vPud)); roughnessFactor *= mix(1., .6, smoothstep(1.42, 1., l)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.62, .52, .4) + vec3(.012, .009, .005), smoothstep(1.02, .7, l)); }` : '').replaceAll('WETK', map.road === 'brukMokry' ? '.62' : map.winter ? '0.' : '.34 * step(.6, uWet)').replaceAll('STONY', /asphalt|piasek/.test(map.road) ? '.6' : map.winter ? '.0' : '.3');
  };
  return { ground, far, road, prop: propMaterial() };
}

// Foliage atlas, 2 x 2 tiles: broad leaves, spruce branch, snowed-in spruce branch, fern. Mostly grey: the vertex colour does the rest.
export const TILE = { leaf: [0, 0], spruce: [1, 0], spruceSnow: [0, 1], fern: [1, 1] };
let _leafTex;
function leafTexture() {
  if (_leafTex) return _leafTex; const T = 512, S = T * 2, c = canvas(S), x = c.getContext('2d', { willReadFrequently: true }), r = mulberry32(17), grey = (g, a = 1) => `rgba(${g | 0},${g | 0},${g | 0},${a})`;
  const tile = ([a, b], f) => { x.save(); x.beginPath(); x.rect(a * T, b * T, T, T); x.clip(); x.translate(a * T, b * T); f(); x.restore(); };
  tile(TILE.leaf, () => { for (let i = 0; i < 62; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * T * 0.405, l = 28 + r() * 27, w = l * (0.42 + r() * 0.16), g = 135 + ((i / 62) * 0.65 + r() * 0.35) * 120; x.save(); x.translate(T / 2 + Math.cos(a) * q, T / 2 + Math.sin(a) * q); x.rotate(a + (r() - 0.5) * 2); const gr = x.createLinearGradient(0, -w, 0, w); gr.addColorStop(0, grey(g)); gr.addColorStop(0.5, grey(g * 0.86)); gr.addColorStop(0.52, grey(g * 0.98)); gr.addColorStop(1, grey(g * 0.8)); x.fillStyle = gr; x.beginPath(); x.moveTo(-l, 0); x.quadraticCurveTo(-l * 0.2, -w * 1.25, l, 0); x.quadraticCurveTo(-l * 0.2, w * 1.25, -l, 0); x.fill(); x.strokeStyle = grey(95, 0.6); x.lineWidth = 2; x.beginPath(); x.moveTo(-l, 0); x.lineTo(l * 0.8, 0); for (const k of [-0.4, -0.05, 0.3]) for (const sg of [-1, 1]) { x.moveTo(l * k, 0); x.lineTo(l * (k + 0.28), sg * w * 0.42); } x.stroke(); x.restore(); } });
  const branch = (snow) => { // axis along +x: twigs swept forward, needles all round them
    const needles = (x0, y0, a, L, w) => { const n = Math.ceil(L / 3.1); for (let i = 0; i < n; i++) { const t = i / n, px = x0 + Math.cos(a) * L * t, py = y0 + Math.sin(a) * L * t; for (const s of [-1, 1]) { const b = a + s * (0.62 + r() * 0.3), l = w * (1 - t * 0.45) * (0.75 + r() * 0.5), g = 96 + t * 75 + r() * 70; x.strokeStyle = snow ? `rgb(${(g * 0.2) | 0},${(g * 0.36) | 0},${(g * 0.33) | 0})` : grey(g); x.lineWidth = 2.6; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); x.stroke(); } } };
    const tw = []; for (let i = 0; i < 17; i++) { const t = i / 17, X = 18 + t * 420, L = (1 - t) ** 0.75 * 205 * (0.8 + r() * 0.35) + 26; for (const s of [-1, 1]) tw.push([X, T / 2, s * (0.72 - t * 0.2 + r() * 0.16), L]); } tw.push([30, T / 2, 0, 455]);
    for (const [X, Y, a, L] of tw) { x.strokeStyle = snow ? '#2b2a26' : grey(80); x.lineWidth = 4; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * L * 0.9, Y + Math.sin(a) * L * 0.9); x.stroke(); needles(X, Y, a, L, 21); }
    if (snow) for (const [X, Y, a, L] of tw) for (let i = 0; i < L / 9; i++) { const t = (i * 9) / L; if (r() < 0.42 + t * 0.12) continue; const q = 7 + r() * 8 * (1 - t * 0.4), g = 214 + r() * 33; x.fillStyle = `rgb(${(g * 0.95) | 0},${(g * 0.98) | 0},${g | 0})`; x.beginPath(); x.ellipse(X + Math.cos(a) * L * t, Y + Math.sin(a) * L * t, q * 1.2, q * 0.8, a, 0, 7); x.fill(); } };
  tile(TILE.spruce, () => branch(false)); tile(TILE.spruceSnow, () => branch(true));
  tile(TILE.fern, () => { for (let f = 0; f < 9; f++) { const a0 = -Math.PI / 2 + (f - 4) * 0.27 + (r() - 0.5) * 0.12, L = 330 + r() * 130; let px = T / 2 + (f - 4) * 5, py = T - 6, a = a0; const n = 34; for (let i = 0; i < n; i++) { const t = i / n; a += (f - 4) * 0.0065 + (a0 > -1.57 ? 0.004 : -0.004); px += (Math.cos(a) * L) / n; py += (Math.sin(a) * L) / n; const l = Math.sin(Math.min(1, t * 1.5 + 0.12) * 2.6) * 52 * (1 - t * 0.55) + 4; for (const s of [-1, 1]) { const b = a + s * 1.15, g = 110 + t * 60 + r() * 75; x.fillStyle = grey(g); x.save(); x.translate(px, py); x.rotate(b); x.beginPath(); x.ellipse(l / 2, 0, l / 2, 5.2, 0, 0, 7); x.fill(); x.restore(); } } } });
  const im = x.getImageData(0, 0, S, S), src = im.data; let d = new Uint8Array(src); const mean = (tx, ty) => { let q = [0, 0, 0], n = 0; for (let yy = 0; yy < T; yy += 3) for (let xx = 0; xx < T; xx += 3) { const i = ((ty * T + yy) * S + tx * T + xx) * 4; if (src[i + 3] > 128) { q = q.map((v, k) => v + src[i + k]); n++; } } return q.map((v) => v / n); };
  for (const k in TILE) { const [a, b] = TILE[k], m = mean(a, b); for (let yy = 0; yy < T; yy++) for (let xx = 0; xx < T; xx++) { const i = ((b * T + yy) * S + a * T + xx) * 4; if (d[i + 3] < 40) { d[i] = m[0]; d[i + 1] = m[1]; d[i + 2] = m[2]; } } } // no dark fringe once mipmapped
  const t = (_leafTex = new THREE.DataTexture(d, S, S)); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
// alpha is lifted with distance so that thin needles do not dissolve; edges go through MSAA coverage
const LEAF_CUT = 'if (vLUv.x > -.5) { vec4 lt = texture2D(uLeaf, vLUv); vec2 lw = fwidth(vLUv) * 1024.; float la = lt.a * (1. + .3 * max(0., log2(max(max(lw.x, lw.y), 1.)))); la = clamp((la - .42) / max(fwidth(la), .02) + .5, 0., 1.); if (la < .06) discard; diffuseColor.a = la; diffuseColor.rgb *= lt.rgb * lt.rgb * 1.3; }';
const LEAF_CUT_D = 'if (vLUv.x > -.5 && texture2D(uLeaf, vLUv).a < .4) discard;';

// Shadows of leafy props need the same cut-out.
let _leafDepth;
export function leafDepthMaterial() {
  if (_leafDepth) return _leafDepth; _leafDepth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  _leafDepth.onBeforeCompile = (s) => { s.uniforms.uLeaf = { value: leafTexture() }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vLUv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLUv = uv;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vLUv; uniform sampler2D uLeaf;').replace('#include <map_fragment>', LEAF_CUT_D); };
  return _leafDepth;
}

// Two materials for all instanced props (plain and with leaf cards): vertex colours, surface grain, window glow, wind sway.
const _prop = {};
// steep faces show dark, streaked rock; snow stays on ledges and in gullies
const CRAG = ' { vec3 gn = normalize(cross(dFdx(vWP), dFdy(vWP))); float st = texture2D(uDetail, vec2((vWP.x + vWP.z) * .011, vWP.y * .0035)).r, ld = texture2D(uDetail, vec2((vWP.x - vWP.z) * .004, vWP.y * .021)).g, rk = smoothstep(.7, .56, abs(gn.y) + (st - .5) * .5 + (ld - .5) * .42 + (f0 - .5) * .3) * smoothstep(30., 80., vWP.y); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .2, .26) * (.45 + st * 1.1), rk * .82); }';
export function propMaterial(leafy = false) {
  if (_prop[leafy]) return _prop[leafy];
  const m = (_prop[leafy] = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: leafy }));
  m.customProgramCacheKey = () => 'prop' + leafy;
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime; s.uniforms.uWind = shared.uWind; s.uniforms.uNight = shared.uNight; s.uniforms.uDetail = shared.uDetail; if (leafy) s.uniforms.uLeaf = { value: leafTexture() };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aFx; uniform float uTime, uWind, uNight; varying float vGlow, vLeaf, vAo, vSurf; varying vec3 vOP, vON;${leafy ? ' varying vec2 vLUv;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = step(0.0001, aFx.y); vOP = position; vON = normal; vSurf = aFx.x > .5 && aFx.x < 1.5 ? -1. : max(-aFx.x, 0.); ${leafy ? 'vLUv = uv;' : ''}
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
      varying float vGlow, vLeaf, vAo, vSurf; varying vec3 vOP, vON; uniform sampler2D uDetail; uniform float uNight; float hb;${leafy ? ' varying vec2 vLUv; uniform sampler2D uLeaf;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${leafy ? LEAF_CUT : ''}
        if (vSurf < -.5) { float sk = texture2D(uDetail, vec2(vOP.x + vOP.z, vOP.y * .6) * .13).r; float lit = smoothstep(.08, .4, vGlow), rm = texture2D(uDetail, vec2(vOP.x + vOP.z, vOP.y) * .31).r; diffuseColor.rgb = mix(mix(vec3(.035, .05, .06), vec3(.3, .4, .48), smoothstep(.42, .62, sk)) * mix(1., .35, uNight), diffuseColor.rgb * (.35 + rm * 1.05), lit); } // by day the panes mirror the sky
        { vec3 an = abs(vON); float side = an.x > an.z ? vOP.z : vOP.x, lum = dot(diffuseColor.rgb, vec3(.3, .59, .11)), sf = floor(vSurf + .5), k = 1.;
          if (vLeaf > .5) { ${leafy ? 'if (vLUv.x < -.5)' : ''} { float r = texture2D(uDetail, vec2(atan(vOP.z, vOP.x) * 1.9, vOP.y * .35)).b * .6 + texture2D(uDetail, vec2(atan(vOP.z, vOP.x) * 5., vOP.y * .9)).g * .4; k = .62 + r * .76; } } // needles hang down
          else if (sf > .5 && sf < 2.5) { // roof tiles and bricks: courses with staggered joints, faded before they shimmer
            vec2 sz = sf < 1.5 ? vec2(.34, .3 * an.y + .16) : vec2(.52, .17), p = vec2(side, vOP.y) / sz; float row = floor(p.y); p.x += mod(row, 2.) * .5; vec2 c = fract(p), id = vec2(floor(p.x), row);
            float h = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5), fw = max(fwidth(vOP.y / sz.y), fwidth(side / sz.x)), fade = 1. - smoothstep(.25, .75, fw);
            float line = sf < 1.5 ? smoothstep(.0, .3, c.y) * (.82 + .18 * smoothstep(.0, .12, min(c.x, 1. - c.x))) : smoothstep(.02, .16, min(c.y, 1. - c.y)) * smoothstep(.0, .07, min(c.x, 1. - c.x));
            k = mix(sf < 1.5 ? .84 : .93, (sf < 1.5 ? .52 + .48 * line : 1. + (1. - line) * .3) * (.8 + h * .38), fade) * (.86 + .28 * texture2D(uDetail, vec2(side, vOP.y) * .13).r); }
          else if (sf > 3.5) { vec3 bw = an * an; bw /= bw.x + bw.y + bw.z; vec3 P = vOP * .11; float a = texture2D(uDetail, P.zy * vec2(1., 1.7)).r * bw.x + texture2D(uDetail, P.xz).r * bw.y + texture2D(uDetail, P.xy * vec2(1., 1.7)).r * bw.z; P *= 5.3; float b = texture2D(uDetail, P.zy).r * bw.x + texture2D(uDetail, P.xz).r * bw.y + texture2D(uDetail, P.xy).r * bw.z; k = .5 + a * .62 + b * .42 - .3 * smoothstep(.06, .0, abs(a - .47)); } // limestone and granite with cracks
          else if (sf > 2.5) k = .82 + .2 * texture2D(uDetail, vec2(side, vOP.y) * .09).r + .16 * texture2D(uDetail, vec2(side, vOP.y) * .6).b; // weathered plaster
          else { vec2 q = an.y > .72 ? vOP.xz * .5 : vec2(side * .16, vOP.y * .85); float dt = texture2D(uDetail, q).r * .55 + texture2D(uDetail, q * 3.7 + .37).r * .45; k = 1. + (dt - .5) * mix(1.15, .16, smoothstep(.12, .5, lum)); } // wood grain, stone
          diffuseColor.rgb *= mix(vAo * k, 1., min(vGlow, 1.)); hb = (sf > 3.5 ? k * .16 : sf > .5 && sf < 2.5 ? k * .035 : k * .022) * (1. - vLeaf) * step(vGlow, .01); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vLeaf > .5) normal *= faceDirection; else if (length(vViewPosition) < 70.) { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1), lim = abs(dt); vec3 g = sign(dt) * (clamp(dFdx(hb), -.05, .05) * r1 + clamp(dFdy(hb), -.05, .05) * r2); normal = normalize(max(lim, 1e-9) * normal - g * (1. - smoothstep(35., 70., length(vViewPosition)))); }') // leaves keep their outward normal on both sides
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
