import { clamp, lerp, wrap } from '../util/math.js';

export const DS = 2; // metres between road samples

function catmull(p, i, t) {
  const n = p.length;
  const [a, b, c, d] = [p[wrap(i - 1, n)], p[i % n], p[(i + 1) % n], p[(i + 2) % n]];
  const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
    + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  return [f(0), f(1)];
}

function smoothLoop(arr, radius, passes = 2) {
  const n = arr.length;
  let a = Float64Array.from(arr);
  for (let k = 0; k < passes; k++) {
    const b = new Float64Array(n);
    let s = 0;
    for (let i = -radius; i <= radius; i++) s += a[wrap(i, n)];
    for (let i = 0; i < n; i++) {
      b[i] = s / (2 * radius + 1);
      s += a[wrap(i + radius + 1, n)] - a[wrap(i - radius, n)];
    }
    a = b;
  }
  return a;
}

export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export class Track {
  constructor(map) {
    this.map = map;
    // dense curve in sheet pixels -> total length -> scale
    const dense = [];
    for (let i = 0; i < map.pts.length; i++) for (let k = 0; k < 24; k++) dense.push(catmull(map.pts, i, k / 24));
    let px = 0;
    const cum = [0];
    for (let i = 0; i < dense.length; i++) {
      const b = dense[(i + 1) % dense.length];
      px += Math.hypot(b[0] - dense[i][0], b[1] - dense[i][1]);
      cum.push(px);
    }
    this.scale = map.len / px;
    const n = (this.n = Math.round(map.len / DS));
    this.length = n * DS;
    const X = new Float64Array(n), Z = new Float64Array(n);
    let j = 0;
    for (let i = 0; i < n; i++) {
      const s = (i / n) * px;
      while (cum[j + 1] < s) j++;
      const t = (s - cum[j]) / (cum[j + 1] - cum[j]);
      const a = dense[j], b = dense[(j + 1) % dense.length];
      X[i] = this.wx(lerp(a[0], b[0], t)); Z[i] = this.wz(lerp(a[1], b[1], t));
    }
    this.x = smoothLoop(X, 2, 2); this.z = smoothLoop(Z, 2, 2);
    this.water = (map.water || []).map((p) => p.map(([a, b]) => [this.wx(a), this.wz(b)]));
    this.land = map.land ? map.land.map(([a, b]) => [this.wx(a), this.wz(b)]) : null;
    this.rivers = (map.rivers || []).map((r) => ({ w: r.w, pts: r.pts.map(([a, b]) => [this.wx(a), this.wz(b)]) }));

    // elevation from the printed profile, scaled so the steepest bit fits maxGrade
    const base = Math.min(...map.prof.map((p) => p[1]));
    this.baseAlt = base;
    const km = map.prof[map.prof.length - 1][0];
    const raw = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const s = (i / n) * km;
      let k = 0;
      while (k < map.prof.length - 2 && map.prof[k + 1][0] < s) k++;
      const [s0, h0] = map.prof[k], [s1, h1] = map.prof[k + 1];
      const t = clamp((s - s0) / (s1 - s0), 0, 1);
      raw[i] = lerp(h0, h1, t * t * (3 - 2 * t)) - base;
    }
    let h = smoothLoop(raw, 48, 3);
    let g = 0;
    for (let i = 0; i < n; i++) g = Math.max(g, Math.abs(h[(i + 1) % n] - h[i]) / DS);
    this.hScale = Math.min(map.relief || 1, map.maxGrade / g);
    this.base = 3.0;
    for (let i = 0; i < n; i++) h[i] = this.base + h[i] * this.hScale;

    // lake country: the road comes down to the shore, so the water lies right beside it
    if (map.lakeside) { const w = new Float64Array(n); for (let i = 0; i < n; i++) { const d = Math.max(0, this.waterDist(this.x[i], this.z[i])), q = clamp(d / 110, 0, 1); w[i] = 0.1 + 0.9 * q * q * (3 - 2 * q); } const ws = smoothLoop(w, 22, 2); for (let i = 0; i < n; i++) h[i] = this.base - 0.4 + (h[i] - this.base) * ws[i]; }

    // bridges: road samples over water
    this.bridge = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (this.waterDist(this.x[i], this.z[i]) < 0) this.bridge[i] = 1;
    for (let pass = 0; pass < 2; pass++) {
      const b = Uint8Array.from(this.bridge);
      for (let i = 0; i < n; i++) if (b[wrap(i - 1, n)] || b[(i + 1) % n]) this.bridge[i] = 1;
    }
    // hump over the bridges
    const lift = new Float64Array(n);
    for (let i = 0; i < n; i++) lift[i] = this.bridge[i] ? 1.0 : 0;
    const l2 = smoothLoop(lift, 9, 2);
    for (let i = 0; i < n; i++) h[i] += l2[i] * 0.9;
    this.h = smoothLoop(h, 3, 1);

    this.tx = new Float64Array(n); this.tz = new Float64Array(n);
    this.curv = new Float64Array(n); this.grade = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = wrap(i - 1, n), b = (i + 1) % n;
      const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz);
      this.tx[i] = dx / l; this.tz[i] = dz / l;
      this.grade[i] = (this.h[b] - this.h[a]) / (2 * DS);
    }
    for (let i = 0; i < n; i++) {
      const a = wrap(i - 3, n), b = (i + 3) % n;
      this.curv[i] = (this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]) / (6 * DS); // + = turning right
    }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, this.x[i]); x1 = Math.max(x1, this.x[i]); z0 = Math.min(z0, this.z[i]); z1 = Math.max(z1, this.z[i]); }
    this.bounds = { x0, x1, z0, z1 };
    this.minH = Math.min(...this.h); this.maxH = Math.max(...this.h);
  }

  wx(px) { return (px - 500) * this.scale; }
  wz(py) { return (py - 270) * this.scale; }
  altitude(y) { return this.baseAlt + (y - this.base) / this.hScale; }

  // signed distance to water (negative inside)
  waterDist(x, z) {
    let best = 1e9;
    const seg = (poly, closed) => {
      let d = 1e18;
      for (let i = 0; i < poly.length - (closed ? 0 : 1); i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const ex = b[0] - a[0], ez = b[1] - a[1];
        const t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez), 0, 1);
        const qx = a[0] + ex * t - x, qz = a[1] + ez * t - z;
        d = Math.min(d, qx * qx + qz * qz);
      }
      return Math.sqrt(d);
    };
    for (const p of this.water) best = Math.min(best, seg(p, true) * (pointInPoly(x, z, p) ? -1 : 1));
    if (this.land) best = Math.min(best, seg(this.land, true) * (pointInPoly(x, z, this.land) ? 1 : -1));
    for (const r of this.rivers) best = Math.min(best, seg(r.pts, false) - r.w * 0.5);
    return best;
  }

  at(s) { // s in metres
    const n = this.n, f = wrap(s / DS, n), i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f);
    const tx = lerp(this.tx[i], this.tx[j], t), tz = lerp(this.tz[i], this.tz[j], t), l = Math.hypot(tx, tz);
    return {
      x: lerp(this.x[i], this.x[j], t), z: lerp(this.z[i], this.z[j], t), y: lerp(this.h[i], this.h[j], t),
      tx: tx / l, tz: tz / l, i, yaw: Math.atan2(tx, tz), bridge: this.bridge[i], curv: this.curv[i],
    };
  }

  // nearest point starting from a hint index; returns s, lateral (+ = left of travel), index
  project(x, z, hint = -1, span = 6) {
    const n = this.n;
    let bi = hint, bd = 1e18;
    if (hint < 0) { for (let i = 0; i < n; i++) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } } } else {
      for (let k = -span; k <= span; k++) { const i = wrap(hint + k, n); const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
    }
    const dx = x - this.x[bi], dz = z - this.z[bi];
    const along = dx * this.tx[bi] + dz * this.tz[bi];
    return { i: bi, s: wrap(bi * DS + along, this.length), lat: dx * this.tz[bi] - dz * this.tx[bi], d: Math.sqrt(bd) };
  }
}
