import * as THREE from 'three';
import { mulberry32, smoothstep } from '../util/math.js';

// A hand-painted, procedurally generated panorama of snowy ridges. It is drawn
// on a cylinder far beyond the playable valley, which gives crisp rock and
// snow detail that a low-poly heightfield can't afford.
export function buildMountainPanorama(base, fogColor) {
  const W = 4096, H = 1024;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const rnd = mulberry32(20261225);
  const baseY = 992;

  const layers = [
    { n: 26, hMin: 520, hMax: 780, width: 300, haze: 0.72, top: '#a9bdd6', bottom: '#40526a', snow: 0.95, seed: 11 },
    { n: 30, hMin: 380, hMax: 640, width: 260, haze: 0.46, top: '#7e95b2', bottom: '#2c3d55', snow: 0.8, seed: 29 },
    { n: 34, hMin: 250, hMax: 470, width: 230, haze: 0.22, top: '#556c8a', bottom: '#18263a', snow: 0.62, seed: 53 },
  ];

  const profiles = [];
  for (const L of layers) {
    const peaks = [];
    for (let i = 0; i < L.n; i++) {
      peaks.push({
        x: rnd() * W,
        h: L.hMin + rnd() * (L.hMax - L.hMin),
        w: L.width * (0.55 + rnd() * 0.9) * 1.6,
      });
    }
    const ys = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      let y = baseY;
      for (const p of peaks) {
        let d = Math.abs(x - p.x);
        d = Math.min(d, W - d);
        const t = Math.max(0, 1 - d / p.w);
        y -= p.h * Math.pow(t, 1.55);
      }
      // ridge serration, periodic around the cylinder
      const a = (x / W) * Math.PI * 2;
      const ridged = 1 - Math.abs(base.noiseB.fbm(Math.cos(a) * 3.2 + L.seed, Math.sin(a) * 3.2 - L.seed, 4));
      y -= ridged * ridged * 55;
      const fine = base.noiseB.fbm(Math.cos(a) * 11 + 7, Math.sin(a) * 11 - 2, 3);
      y -= fine * 14;
      ys[x] = Math.min(baseY - 12, y);
    }
    // smooth the silhouette a touch so facets don't look polygonal
    profiles.push(ys);
  }

  // draw, far ridge first
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    const ys = profiles[li];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x < W; x += 2) ctx.lineTo(x, ys[x]);
    ctx.lineTo(W - 1, ys[W - 1]);
    ctx.lineTo(W, H);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 150, 0, baseY);
    g.addColorStop(0, L.top);
    g.addColorStop(0.55, L.bottom);
    g.addColorStop(1, `#${fogColor.getHexString()}`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.clip();

    // snow chutes: vertical streaks hanging from the ridge line
    const rngS = mulberry32(900 + li * 77);
    for (let x = 0; x < W; x += 2) {
      const yTop = ys[x];
      const depth = baseY - yTop;
      const n = 0.5 + 0.5 * base.noiseB.fbm(x * 0.012 + li * 10, li * 3.1, 4);
      const amount = Math.max(0, (n - (1 - L.snow) * 0.9)) * L.snow;
      if (amount > 0.08 && depth > 30) {
        const len = depth * (0.12 + amount * 0.45);
        const gr = ctx.createLinearGradient(0, yTop, 0, yTop + len);
        gr.addColorStop(0, `rgba(232,241,252,${0.08 + amount * 0.38})`);
        gr.addColorStop(0.5, `rgba(214,228,246,${0.03 + amount * 0.18})`);
        gr.addColorStop(1, 'rgba(214,228,246,0)');
        ctx.strokeStyle = gr;
        ctx.lineWidth = 1.0 + rngS() * 1.8;
        ctx.beginPath();
        ctx.moveTo(x, yTop - 2);
        ctx.lineTo(x + (rngS() - 0.5) * 7, yTop + len);
        ctx.stroke();
      }
    }
    // dark rock facets and gullies
    for (let i = 0; i < 700; i++) {
      const x = rngS() * W;
      const yTop = ys[Math.floor(x) % W];
      const depth = baseY - yTop;
      if (depth < 20) continue;
      const y0 = yTop + rngS() * depth * 0.75;
      const w = 8 + rngS() * 60, h = 20 + rngS() * 140;
      ctx.fillStyle = `rgba(10,18,28,${0.03 + rngS() * 0.10})`;
      ctx.beginPath();
      ctx.moveTo(x, y0);
      ctx.lineTo(x + w, y0 + h * (0.3 + rngS() * 0.4));
      ctx.lineTo(x - w * 0.3, y0 + h);
      ctx.closePath();
      ctx.fill();
    }
    // aerial haze
    ctx.fillStyle = `rgba(${fogColor.r * 255 | 0},${fogColor.g * 255 | 0},${fogColor.b * 255 | 0},${L.haze})`;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // distant forest line at the foot of the range
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x < W; x += 3) {
    const a = (x / W) * Math.PI * 2;
    const h = 980 - (base.noiseB.fbm(Math.cos(a) * 22, Math.sin(a) * 22, 3) + 0.5) * 26
      - Math.max(0, base.noiseB.fbm(Math.cos(a) * 70, Math.sin(a) * 70, 2)) * 18;
    ctx.lineTo(x, h);
  }
  ctx.lineTo(W, H); ctx.closePath();
  ctx.fillStyle = 'rgba(12,21,33,0.92)';
  ctx.fill();
  ctx.restore();

  // fade the very bottom into the valley fog
  const fg = ctx.createLinearGradient(0, 960, 0, H);
  fg.addColorStop(0, `rgba(${fogColor.r * 255 | 0},${fogColor.g * 255 | 0},${fogColor.b * 255 | 0},0)`);
  fg.addColorStop(1, `rgba(${fogColor.r * 255 | 0},${fogColor.g * 255 | 0},${fogColor.b * 255 | 0},0.95)`);
  ctx.fillStyle = fg;
  ctx.fillRect(0, 960, W, H - 960);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  tex.flipY = true;
  tex.needsUpdate = true;

  const H_CYL = 1000;
  const geo = new THREE.CylinderGeometry(2400, 2400, H_CYL, 128, 1, true);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, side: THREE.BackSide,
    depthWrite: false, fog: false, toneMapped: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = H_CYL / 2 - 10;
  mesh.renderOrder = -7;
  mesh.frustumCulled = false;
  const group = new THREE.Group();
  group.name = 'mountains';
  group.add(mesh);
  return group;
}
