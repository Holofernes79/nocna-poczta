// Is every address and stretch of road built up? node tools/world_test.mjs
import * as THREE from 'three';
import { MAPS } from '../src/maps/index.js'; import { Track } from '../src/core/track.js'; import { Terrain } from '../src/core/terrain.js'; import { Scatter, Colliders } from '../src/core/scatter.js'; import { placeAll } from '../src/core/placement.js';
const only = process.argv[2] || 'all'; let bad = 0;
for (const map of MAPS.filter((m) => only === 'all' || only.split(',').includes(m.id))) {
  const w = { map, scene: new THREE.Scene(), floats: [] }; w.track = new Track(map); w.terrain = new Terrain(map, w.track); w.scatter = new Scatter(w.scene); w.colliders = new Colliders(); const t0 = Date.now(); placeAll(w); const t = w.track, H = w.houses, D = (x, z) => Math.min(...H.map((h) => Math.hypot(h[0] - x, h[1] - z)));
  const st = w.stops.map((s) => D(s.x, s.z)); let gap = 0, g = 0, near = 0; for (let k = 0; k < 2 * t.n; k++) { const i = k % t.n; if (D(t.x[i], t.z[i]) > 45) g += 2; else { g = 0; if (k < t.n) near++; } gap = Math.max(gap, g); }
  let block = 0; for (let i = 0; i < t.n; i++) for (const o of w.colliders.near(t.x[i], t.z[i])) { const dx = t.x[i] - o.x, dz = t.z[i] - o.z, d = o.t === 0 ? Math.hypot(dx, dz) - o.r : Math.hypot(Math.max(Math.abs(dx * o.c - dz * o.s) - o.hw, 0), Math.max(Math.abs(dx * o.s + dz * o.c) - o.hd, 0)); if (d < map.width / 2 - 0.4 && Math.abs(o.y - t.h[i]) < 5) block++; }
  const inst = [...w.scatter.kinds.values()].reduce((s, k) => s + k.M.length / 16, 0), far = st.filter((d) => d > 32).length; if (far || block) bad++;
  console.log(map.id.padEnd(11), `woda przy drodze ${(100 * (w.waterView || 0)).toFixed(0)}%`, `domy ${H.length}`, `najdalszy dom od adresu ${Math.max(...st).toFixed(0)} m`, `adresy bez domu ${far}`, `trasa z zabudową ${(100 * near / t.n).toFixed(0)}%`, `najdłuższa przerwa ${gap} m`, `przeszkody na jezdni ${block}`, `obiekty ${inst}`, `${Date.now() - t0} ms`);
}
process.exit(bad ? 1 : 0);
