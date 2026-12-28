import * as THREE from 'three';
import { mulberry32 } from '../util/math.js';

// A ploughed mountain lane: packed snow, two deep wheel ruts, a soft centre
// ridge and snow spilling in from the banks. Drawn as a tile 6.2 m wide and
// 14 m long so the tread pattern repeats believably along the road.
export function makeRoadTrackTextures() {
  const W = 640, H = 1280;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const rnd = mulberry32(8123);

  // packed snow base with soft tonal drift
  ctx.fillStyle = '#d3deec';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const x = rnd() * W, y = rnd() * H, r = 30 + rnd() * 170;
    for (const oy of [-H, 0, H]) {
      const g = ctx.createRadialGradient(x, y + oy, 0, x, y + oy, r);
      const light = rnd() > 0.45;
      g.addColorStop(0, light ? 'rgba(238,245,253,0.18)' : 'rgba(96,112,134,0.09)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y + oy - r, r * 2, r * 2);
    }
  }

  // the two ruts: irregular dark compressed tracks
  for (const u of [0.305, 0.695]) {
    const cx = W * u;
    const rw = W * 0.092;
    for (let y = 0; y < H; y += 3) {
      const wob = Math.sin(y / H * Math.PI * 2 * 3 + u * 9) * W * 0.006 + Math.sin(y / H * Math.PI * 2 * 7 + u * 3) * W * 0.009;
      const g = ctx.createLinearGradient(cx - rw + wob, 0, cx + rw + wob, 0);
        g.addColorStop(0, 'rgba(58,74,96,0)');
        g.addColorStop(0.22, 'rgba(58,74,96,0.66)');
        g.addColorStop(0.5, 'rgba(40,54,74,0.85)');
        g.addColorStop(0.78, 'rgba(58,74,96,0.66)');
        g.addColorStop(1, 'rgba(58,74,96,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - rw + wob, y, rw * 2, 3.4);
    }
    // slush sheen down the middle of the rut
    const sg = ctx.createLinearGradient(cx - rw * 0.5, 0, cx + rw * 0.5, 0);
    sg.addColorStop(0, 'rgba(196,216,238,0)');
    sg.addColorStop(0.5, 'rgba(186,208,234,0.16)');
    sg.addColorStop(1, 'rgba(196,216,238,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(cx - rw * 0.5, 0, rw, H);
    // tread chevrons
    for (let y = 0; y < H; y += 26) {
      const a = Math.sin(y * 0.05) * 0.10;
      ctx.strokeStyle = `rgba(42,55,73,${0.10 + rnd() * 0.12})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - rw * 0.65, y);
      ctx.lineTo(cx, y + rw * 0.35);
      ctx.lineTo(cx + rw * 0.65, y);
      ctx.stroke();
      ctx.strokeStyle = `rgba(214,230,246,${0.05 + rnd() * 0.05})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(cx - rw * 0.5, y + 3); ctx.lineTo(cx + rw * 0.5, y + 3 + a); ctx.stroke();
    }
    // loose crumbs thrown up beside the rut
    for (let i = 0; i < 220; i++) {
      const x = cx + (rnd() - 0.5) * rw * 2.4;
      const y = rnd() * H;
      ctx.fillStyle = `rgba(${200 + rnd() * 35 | 0},${214 + rnd() * 30 | 0},${232 + rnd() * 22 | 0},${0.15 + rnd() * 0.4})`;
      ctx.beginPath(); ctx.ellipse(x, y, 1 + rnd() * 4, 0.8 + rnd() * 2.2, 0, 0, 7); ctx.fill();
    }
  }

  // raised centre ridge of cleaner snow
  const cg = ctx.createLinearGradient(W * 0.38, 0, W * 0.62, 0);
  cg.addColorStop(0, 'rgba(224,236,249,0)');
  cg.addColorStop(0.5, 'rgba(230,241,252,0.55)');
  cg.addColorStop(1, 'rgba(224,236,249,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(W * 0.38, 0, W * 0.24, H);
  for (let i = 0; i < 260; i++) {
    const x = W * 0.5 + (rnd() - 0.5) * W * 0.16;
    const y = rnd() * H;
    ctx.fillStyle = `rgba(238,246,255,${0.15 + rnd() * 0.35})`;
    ctx.beginPath(); ctx.ellipse(x, y, 1 + rnd() * 5, 0.8 + rnd() * 2.5, 0, 0, 7); ctx.fill();
  }

  // snow falling in from both shoulders
  for (const side of [0, 1]) {
    for (let y = 0; y < H; y++) {
      const wob = 0.055 + 0.018 * Math.sin(y / H * Math.PI * 2 * 4 + side * 2.3) + 0.010 * Math.sin(y / H * Math.PI * 2 * 11 + side);
      const wdt = W * wob;
      const x0 = side === 0 ? 0 : W - wdt;
      const g = ctx.createLinearGradient(side === 0 ? 0 : W, 0, side === 0 ? wdt : W - wdt, 0);
      g.addColorStop(0, 'rgba(228,239,251,0.95)');
      g.addColorStop(0.6, 'rgba(219,232,247,0.5)');
      g.addColorStop(1, 'rgba(210,225,242,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y, wdt, 1.4);
    }
  }

  // fine grain
  const img = ctx.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 12;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  // roughness: ruts glossier, powder rough
  const rc = document.createElement('canvas');
  rc.width = W; rc.height = H;
  const rx = rc.getContext('2d');
  rx.fillStyle = '#d2d2d2'; rx.fillRect(0, 0, W, H);
  for (const u of [0.305, 0.695]) {
    const cx0 = W * u, rw = W * 0.1;
    const g = rx.createLinearGradient(cx0 - rw, 0, cx0 + rw, 0);
    g.addColorStop(0, 'rgba(90,90,90,0)');
    g.addColorStop(0.5, 'rgba(78,78,78,0.9)');
    g.addColorStop(1, 'rgba(90,90,90,0)');
    rx.fillStyle = g; rx.fillRect(cx0 - rw, 0, rw * 2, H);
  }
  for (let i = 0; i < 900; i++) {
    rx.fillStyle = `rgba(${150 + rnd() * 80 | 0},${150 + rnd() * 80 | 0},${150 + rnd() * 80 | 0},0.25)`;
    rx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 7, 1 + rnd() * 4);
  }

  const mk = (canvas, srgb) => {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(c, true), rough: mk(rc, false) };
}
