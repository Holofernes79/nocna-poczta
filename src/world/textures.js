import * as THREE from 'three';
import { hash2i, mulberry32 } from '../util/math.js';

function canvas(size, h = size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

function tex(c, { srgb = true, repeat = [1, 1], aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function grain(ctx, w, h, amount = 10, alpha = 1) {
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const rnd = mulberry32(1337);
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * amount * alpha;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

/* ---------------- road ---------------- */
export function makeRoadTextures() {
  const W = 512, H = 1024;
  const [c, ctx] = canvas(W, H);
  // asphalt base, slightly blue
  ctx.fillStyle = '#2f3742'; ctx.fillRect(0, 0, W, H);
  // broad tonal patches
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * W, y = Math.random() * H, r = 30 + Math.random() * 130;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const l = Math.random() > 0.5 ? 255 : 0;
    g.addColorStop(0, `rgba(${l},${l},${l},${0.02 + Math.random() * 0.035})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // packed-snow shoulder on both sides, irregular edge (periodic in y)
  for (const side of [0, 1]) {
    for (let y = 0; y < H; y++) {
      const wob = 0.045 + 0.02 * Math.sin(y / H * Math.PI * 2 * 3 + side * 1.7) + 0.012 * Math.sin(y / H * Math.PI * 2 * 7 + side);
      const wdt = W * (0.10 + wob);
      const x0 = side === 0 ? 0 : W - wdt;
      const g = ctx.createLinearGradient(side === 0 ? 0 : W, 0, side === 0 ? wdt : W - wdt, 0);
      g.addColorStop(0, 'rgba(203,217,232,0.92)');
      g.addColorStop(0.55, 'rgba(170,188,208,0.40)');
      g.addColorStop(1, 'rgba(150,170,195,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y, wdt, 1.2);
    }
    // snow crumbs scattered in from the edge
    ctx.fillStyle = 'rgba(205,220,236,0.5)';
    for (let i = 0; i < 500; i++) {
      const x = side === 0 ? Math.random() * W * 0.24 : W - Math.random() * W * 0.24;
      const y = Math.random() * H;
      const r = Math.random() * 5 + 0.7;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, 0, 0, 7); ctx.fill();
    }
  }
  // tyre ruts (two darker bands + slight sheen)
  for (const u of [0.30, 0.70]) {
    const x = W * u;
    const rw = W * 0.082;
    const g = ctx.createLinearGradient(x - rw, 0, x + rw, 0);
    g.addColorStop(0, 'rgba(14,19,26,0)');
    g.addColorStop(0.28, 'rgba(14,19,26,0.34)');
    g.addColorStop(0.5, 'rgba(20,26,34,0.46)');
    g.addColorStop(0.72, 'rgba(14,19,26,0.30)');
    g.addColorStop(1, 'rgba(14,19,26,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rw, 0, rw * 2, H);
    // wet highlight
    const hg = ctx.createLinearGradient(x - rw * 0.5, 0, x + rw * 0.5, 0);
    hg.addColorStop(0, 'rgba(150,175,205,0)');
    hg.addColorStop(0.5, 'rgba(150,175,205,0.10)');
    hg.addColorStop(1, 'rgba(150,175,205,0)');
    ctx.fillStyle = hg; ctx.fillRect(x - rw * 0.5, 0, rw, H);
  }
  // slush smears / faint tyre texture strands
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * W, y = Math.random() * H;
    const len = 8 + Math.random() * 80;
    const a = (Math.random() - 0.5) * 0.25;
    ctx.strokeStyle = `rgba(${Math.random() > 0.5 ? '190,205,222' : '16,22,30'},${0.03 + Math.random() * 0.07})`;
    ctx.lineWidth = 0.6 + Math.random() * 2.4;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(a) * len, y + len); ctx.stroke();
  }
  grain(ctx, W, H, 13);

  // roughness: ruts smoother (wetter), shoulders rough
  const [rc, rctx] = canvas(W, H);
  rctx.fillStyle = '#c8c8c8'; rctx.fillRect(0, 0, W, H);
  for (const u of [0.3, 0.7]) {
    const x = W * u, rw = W * 0.1;
    const g = rctx.createLinearGradient(x - rw, 0, x + rw, 0);
    g.addColorStop(0, 'rgba(120,120,120,0)');
    g.addColorStop(0.5, 'rgba(96,96,96,0.85)');
    g.addColorStop(1, 'rgba(120,120,120,0)');
    rctx.fillStyle = g; rctx.fillRect(x - rw, 0, rw * 2, H);
  }
  for (const side of [0, 1]) {
    const wdt = W * 0.13;
    const g = rctx.createLinearGradient(side === 0 ? 0 : W, 0, side === 0 ? wdt : W - wdt, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    rctx.fillStyle = g; rctx.fillRect(side === 0 ? 0 : W - wdt, 0, wdt, H);
  }
  grain(rctx, W, H, 22);

  const map = tex(c, { repeat: [1, 1] });
  const rough = tex(rc, { srgb: false });
  return { map, rough };
}

/* ---------------- snow ---------------- */
// Tileable normal map from summed periodic waves + bumps
export function makeSnowNormal(size = 256, strength = 1.0) {
  const h = new Float32Array(size * size);
  const bumps = [];
  const rnd = mulberry32(77);
  for (let i = 0; i < 260; i++) {
    bumps.push({
      x: rnd() * size, y: rnd() * size,
      r: 2 + rnd() * 16, a: (rnd() - 0.5) * 0.6,
    });
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size * Math.PI * 2, v = y / size * Math.PI * 2;
      let hh = Math.sin(u * 3 + Math.cos(v * 2) * 1.7) * 0.22
        + Math.sin(v * 5 + Math.sin(u * 3) * 1.2) * 0.12
        + Math.sin(u * 9 + v * 7) * 0.05;
      for (const b of bumps) {
        let dx = x - b.x, dy = y - b.y;
        if (dx > size / 2) dx -= size; if (dx < -size / 2) dx += size;
        if (dy > size / 2) dy -= size; if (dy < -size / 2) dy += size;
        const d2 = dx * dx + dy * dy;
        if (d2 < b.r * b.r) hh += b.a * (1 - d2 / (b.r * b.r)) ** 2;
      }
      h[y * size + x] = hh;
    }
  }
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const l = h[y * size + ((x - 1 + size) % size)];
      const r = h[y * size + ((x + 1) % size)];
      const d = h[((y - 1 + size) % size) * size + x];
      const u = h[((y + 1) % size) * size + x];
      let nx = (l - r) * strength, ny = (d - u) * strength, nz = 1;
      const len = Math.hypot(nx, ny, nz);
      nx /= len; ny /= len; nz /= len;
      const i = (y * size + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, { srgb: false, repeat: [1, 1] });
}

/* ---------------- wood ---------------- */
export function makeWoodTexture() {
  const W = 512, H = 512;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#5c4833'; ctx.fillRect(0, 0, W, H);
  const rows = 7;
  const rh = H / rows;
  const rnd = mulberry32(21);
  for (let row = 0; row < rows; row++) {
    const y = row * rh;
    const tone = 0.9 + rnd() * 0.3;
    const g = ctx.createLinearGradient(0, y, 0, y + rh);
    g.addColorStop(0, `rgb(${118 * tone | 0},${92 * tone | 0},${64 * tone | 0})`);
    g.addColorStop(0.35, `rgb(${136 * tone | 0},${106 * tone | 0},${74 * tone | 0})`);
    g.addColorStop(0.85, `rgb(${104 * tone | 0},${80 * tone | 0},${55 * tone | 0})`);
    g.addColorStop(1, `rgb(${66 * tone | 0},${50 * tone | 0},${35 * tone | 0})`);
    ctx.fillStyle = g; ctx.fillRect(0, y, W, rh);
    // seam
    ctx.fillStyle = 'rgba(16,10,7,0.75)'; ctx.fillRect(0, y + rh - 2, W, 2);
    ctx.fillStyle = 'rgba(255,220,180,0.05)'; ctx.fillRect(0, y, W, 1);
    // grain strands
    for (let i = 0; i < 42; i++) {
      const yy = y + 3 + rnd() * (rh - 6);
      const amp = 1 + rnd() * 2.4;
      ctx.strokeStyle = `rgba(${rnd() > 0.55 ? '30,20,13' : '150,120,88'},${0.05 + rnd() * 0.10})`;
      ctx.lineWidth = 0.6 + rnd() * 1.1;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const yv = yy + Math.sin(x / 47 + rnd() * 0.2) * amp;
        x === 0 ? ctx.moveTo(x, yv) : ctx.lineTo(x, yv);
      }
      ctx.stroke();
    }
    // knots
    if (rnd() > 0.45) {
      const kx = rnd() * W, ky = y + rh * (0.3 + rnd() * 0.4);
      for (let r = 7; r > 0; r -= 1.6) {
        ctx.strokeStyle = `rgba(35,22,14,${0.20 + (7 - r) * 0.02})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(kx, ky, r, r * 0.6, 0, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30,19,12,0.5)';
      ctx.beginPath(); ctx.ellipse(kx, ky, 2.4, 1.6, 0, 0, 7); ctx.fill();
    }
  }
  // weather streaks
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * W;
    ctx.strokeStyle = `rgba(20,16,12,${0.03 + Math.random() * 0.05})`;
    ctx.lineWidth = 2 + Math.random() * 10;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (Math.random() - 0.5) * 10, H); ctx.stroke();
  }
  grain(ctx, W, H, 16);
  return tex(c, { repeat: [2, 1] });
}

export function makePlankTexture() {
  const W = 256, H = 256;
  const [c, ctx] = canvas(W, H);
  ctx.fillStyle = '#4b3a29'; ctx.fillRect(0, 0, W, H);
  const n = 5, pw = W / n;
  const rnd = mulberry32(4);
  for (let i = 0; i < n; i++) {
    const t = 0.75 + rnd() * 0.4;
    ctx.fillStyle = `rgb(${88 * t | 0},${70 * t | 0},${50 * t | 0})`;
    ctx.fillRect(i * pw + 1, 0, pw - 2, H);
    ctx.fillStyle = 'rgba(20,13,8,0.6)'; ctx.fillRect(i * pw, 0, 1.5, H);
    for (let j = 0; j < 30; j++) {
      ctx.strokeStyle = `rgba(${20 + rnd() * 40},${14 + rnd() * 30},${8 + rnd() * 20},${0.06 + rnd() * 0.12})`;
      ctx.lineWidth = 0.5 + rnd() * 1.3;
      const x = i * pw + rnd() * pw;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (rnd() - 0.5) * 6, H); ctx.stroke();
    }
  }
  grain(ctx, W, H, 14);
  return tex(c, { repeat: [1, 1] });
}

/* ---------------- stone ---------------- */
export function makeStoneTexture() {
  const S = 256;
  const [c, ctx] = canvas(S, S);
  ctx.fillStyle = '#3a3d42'; ctx.fillRect(0, 0, S, S);
  const rnd = mulberry32(91);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S, r = 9 + rnd() * 22;
    const l = 52 + rnd() * 40;
    ctx.fillStyle = `rgb(${l},${l + 2},${l + 5})`;
    ctx.beginPath();
    const verts = 5 + Math.floor(rnd() * 3);
    for (let v = 0; v < verts; v++) {
      const a = v / verts * Math.PI * 2;
      const rr = r * (0.65 + rnd() * 0.5);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.72;
      v === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(15,17,20,0.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  grain(ctx, S, S, 18);
  return tex(c, { repeat: [2, 2] });
}

/* ---------------- window ---------------- */
export function makeWindowTextures() {
  const variants = [];
  const rnd = mulberry32(55);
  for (let v = 0; v < 3; v++) {
    const S = 256;
    const [c, ctx] = canvas(S);
    const warm = [
      ['#ffc47a', '#e8913f', '#b45f22'],
      ['#ffd39a', '#f0a656', '#a85a26'],
      ['#ffbd7a', '#dd8a3c', '#8f4a1c'],
    ][v];
    const g = ctx.createRadialGradient(S * 0.5, S * 0.68, S * 0.05, S * 0.5, S * 0.55, S * 0.8);
    g.addColorStop(0, warm[0]); g.addColorStop(0.45, warm[1]); g.addColorStop(1, warm[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    // light falloff top corners
    const vg = ctx.createLinearGradient(0, 0, 0, S);
    vg.addColorStop(0, 'rgba(40,20,5,0.55)'); vg.addColorStop(0.4, 'rgba(40,20,5,0)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, S, S);
    // curtains
    const curtain = (x, w, col, alpha) => {
      const cg = ctx.createLinearGradient(x, 0, x + w, 0);
      cg.addColorStop(0, `rgba(${col},${alpha})`);
      cg.addColorStop(0.5, `rgba(${col},${alpha * 0.7})`);
      cg.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = cg; ctx.fillRect(x, 0, w, S * 0.8);
      // folds
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = `rgba(60,25,8,${0.10 + rnd() * 0.08})`;
        ctx.fillRect(x + (i + 0.5) * w / 5, 0, 1.6, S * 0.8);
      }
    };
    if (v === 0) { curtain(0, S * 0.30, '150,60,25', 0.55); curtain(S * 0.72, S * 0.28, '150,60,25', 0.5); }
    if (v === 1) { curtain(0, S * 0.26, '120,70,35', 0.6); curtain(S * 0.7, S * 0.3, '90,60,40', 0.5); }
    if (v === 2) { curtain(0, S * 0.2, '170,90,40', 0.35); }
    // sill shadow at bottom, subtle
    const bg = ctx.createLinearGradient(0, S * 0.82, 0, S);
    bg.addColorStop(0, 'rgba(30,12,2,0)'); bg.addColorStop(1, 'rgba(25,10,2,0.5)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
    grain(ctx, S, S, 8);
    variants.push(tex(c, { repeat: [1, 1] }));
  }
  return variants;
}

export function makeDarkWindowTexture() {
  const S = 128;
  const [c, ctx] = canvas(S);
  const g = ctx.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, '#0d1826'); g.addColorStop(0.5, '#1b2c40'); g.addColorStop(1, '#0a121d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
  const hg = ctx.createLinearGradient(0, 0, S, S);
  hg.addColorStop(0, 'rgba(160,190,230,0.16)'); hg.addColorStop(0.5, 'rgba(160,190,230,0)');
  ctx.fillStyle = hg; ctx.fillRect(0, 0, S, S);
  return tex(c);
}

/* ---------------- sprites ---------------- */
export function makeGlowTexture(size = 128, inner = 0.0) {
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, size * inner, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,240,220,0.55)');
  g.addColorStop(0.55, 'rgba(255,210,160,0.16)');
  g.addColorStop(1, 'rgba(255,200,140,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const t = tex(c, { repeat: [1, 1], aniso: 1 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function makeFlakeTexture(size = 64) {
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(240,248,255,0.9)');
  g.addColorStop(0.7, 'rgba(220,235,255,0.25)');
  g.addColorStop(1, 'rgba(210,230,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const t = tex(c, { repeat: [1, 1], aniso: 1 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function makeSmokeTexture(size = 128) {
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  // wispy noise
  ctx.globalCompositeOperation = 'destination-out';
  const rnd = mulberry32(9);
  for (let i = 0; i < 25; i++) {
    const a = rnd() * Math.PI * 2, r = rnd() * size * 0.4;
    ctx.beginPath();
    ctx.ellipse(size / 2 + Math.cos(a) * r, size / 2 + Math.sin(a) * r, 6 + rnd() * 18, 4 + rnd() * 12, a, 0, 7);
    ctx.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.25})`; ctx.fill();
  }
  const t = tex(c, { repeat: [1, 1], aniso: 1 });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

export function makeIceTexture() {
  const S = 512;
  const [c, ctx] = canvas(S);
  ctx.fillStyle = '#172633'; ctx.fillRect(0, 0, S, S);
  // broad frozen patches
  const rnd = mulberry32(303);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 90;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(${40 + rnd() * 30},${65 + rnd() * 35},${85 + rnd() * 40},0.20)`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // wind-blown snow streaks
  for (let i = 0; i < 130; i++) {
    const y = rnd() * S, x = rnd() * S, len = 30 + rnd() * 160;
    ctx.strokeStyle = `rgba(190,208,228,${0.03 + rnd() * 0.16})`;
    ctx.lineWidth = 1 + rnd() * 5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.3, y - 8, x + len * 0.7, y + 6, x + len, y - 2);
    ctx.stroke();
  }
  // cracks
  for (let i = 0; i < 22; i++) {
    let x = rnd() * S, y = rnd() * S;
    ctx.strokeStyle = `rgba(190,215,240,${0.10 + rnd() * 0.14})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(x, y);
    const segs = 3 + Math.floor(rnd() * 5);
    for (let s = 0; s < segs; s++) {
      x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  grain(ctx, S, S, 10);
  return tex(c, { repeat: [3, 3] });
}
