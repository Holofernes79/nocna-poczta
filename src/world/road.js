import * as THREE from 'three';

// Hand-carved loop around the frozen pond: long S-bends, two crests and a
// descent through the village. y is only a fallback; the road is laid on the
// heightfield when Road gets a sampler.
export const CTRL = [
  [0, 0, 140], [30, 0, 120], [55, 0, 145], [100, 0, 132], [130, 0, 100],
  [150, 0, 60], [150, 0, 15], [180, 0, -5], [160, 0, -30], [165, 0, -75],
  [145, 0, -110], [110, 0, -135], [95, 0, -165], [70, 0, -145], [30, 0, -140],
  [-10, 0, -130], [-50, 0, -138], [-90, 0, -145], [-125, 0, -125], [-150, 0, -90],
  [-165, 0, -50], [-195, 0, -20], [-170, 0, -10], [-165, 0, 30], [-150, 0, 70],
  [-125, 0, 100], [-90, 0, 125], [-45, 0, 138],
];

export const ROAD_HALF = 3.1;      // asphalt half width
export const BANK_OUT = 5.0;       // snow bank outer reach

export class Road {
  constructor(baseHeight) {
    const pts = CTRL.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    if (baseHeight) {
      // lay the road on the landscape, add a few crests and hollows, then
      // smooth the vertical profile so the grade changes flow into each other
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        p.y = baseHeight(p.x, p.z) + 0.30 + 5.2 * Math.sin((i / n) * Math.PI * 2 * 3 + 0.7)
          + 2.4 * Math.sin((i / n) * Math.PI * 2 * 5 + 2.1);
      }
      for (let pass = 0; pass < 5; pass++) {
        const ys = pts.map((p) => p.y);
        for (let i = 0; i < n; i++) {
          pts[i].y = (ys[(i - 1 + n) % n] + ys[i] * 2 + ys[(i + 1) % n]) / 4;
        }
      }
    }
    this.curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal', 0.5);
    this.length = this.curve.getLength();

    const N = Math.round(this.length / 0.7);
    this.samples = [];
    const raw = this.curve.getSpacedPoints(N);
    for (let i = 0; i < N; i++) {
      const p = raw[i];
      const prev = raw[(i - 1 + N) % N];
      const next = raw[(i + 1) % N];
      const t = new THREE.Vector3().subVectors(next, prev).normalize();
      const right = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
      this.samples.push({ p, t, right, d: (i / N) * this.length });
    }
    this.N = N;

    // spatial hash for nearest-road queries (cell size 8 m)
    this.cell = 8;
    this.bounds = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const s of this.samples) {
      this.bounds.minX = Math.min(this.bounds.minX, s.p.x);
      this.bounds.maxX = Math.max(this.bounds.maxX, s.p.x);
      this.bounds.minZ = Math.min(this.bounds.minZ, s.p.z);
      this.bounds.maxZ = Math.max(this.bounds.maxZ, s.p.z);
    }
    this.gw = Math.ceil((this.bounds.maxX - this.bounds.minX) / this.cell) + 3;
    this.gh = Math.ceil((this.bounds.maxZ - this.bounds.minZ) / this.cell) + 3;
    this.grid = Array.from({ length: this.gw * this.gh }, () => []);
    for (let i = 0; i < N; i++) {
      const s = this.samples[i];
      const cx = Math.floor((s.p.x - this.bounds.minX) / this.cell) + 1;
      const cz = Math.floor((s.p.z - this.bounds.minZ) / this.cell) + 1;
      this.grid[cz * this.gw + cx].push(i);
    }
  }

  // nearest road sample; maxR in metres. Returns null if nothing within maxR.
  nearest(x, z, maxR = 40) {
    const cx = Math.floor((x - this.bounds.minX) / this.cell) + 1;
    const cz = Math.floor((z - this.bounds.minZ) / this.cell) + 1;
    const rings = Math.ceil(maxR / this.cell);
    let best = -1, bestD2 = maxR * maxR;
    for (let dz = -rings; dz <= rings; dz++) {
      for (let dx = -rings; dx <= rings; dx++) {
        const gx = cx + dx, gz = cz + dz;
        if (gx < 0 || gz < 0 || gx >= this.gw || gz >= this.gh) continue;
        const bucket = this.grid[gz * this.gw + gx];
        for (let k = 0; k < bucket.length; k++) {
          const s = this.samples[bucket[k]];
          const ddx = s.p.x - x, ddz = s.p.z - z;
          const d2 = ddx * ddx + ddz * ddz;
          if (d2 < bestD2) { bestD2 = d2; best = bucket[k]; }
        }
      }
    }
    if (best < 0) return null;
    const s = this.samples[best];
    const dx = x - s.p.x, dz = z - s.p.z;
    // Interpolate the height along the local segment. Without this the car
    // snaps to the nearest 0.7 m sample and visibly micro-jumps as it speeds up.
    const step = this.length / this.N;
    const along = dx * s.t.x + dz * s.t.z;
    const frac = Math.max(-0.5, Math.min(0.5, along / step));
    const other = this.samples[(best + (frac >= 0 ? 1 : -1) + this.N) % this.N];
    const y = s.p.y + (other.p.y - s.p.y) * Math.abs(frac);
    const perpX = dx - s.t.x * along;
    const perpZ = dz - s.t.z * along;
    return {
      index: best,
      dist: Math.hypot(perpX, perpZ),
      signed: dx * s.right.x + dz * s.right.z,
      y,
      t: s.t,
      sample: s,
    };
  }

  atDistance(d) {
    const u = ((d / this.length) % 1 + 1) % 1;
    const i = Math.round(u * this.N) % this.N;
    return this.samples[i];
  }

  atT(t) {
    const u = ((t % 1) + 1) % 1;
    return this.samples[Math.round(u * this.N) % this.N];
  }

  // frame at a distance with lane offset (positive = inward/right of travel)
  frame(d, lateral = 0) {
    const s = this.atDistance(d);
    const p = s.p.clone().addScaledVector(s.right, lateral);
    return { p, t: s.t, right: s.right };
  }
}
