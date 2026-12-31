// Lost parcels must always end up where a car can take them: node tools/cargo_test.mjs [maps|all]
import * as THREE from 'three';
import { MAPS } from '../src/maps/index.js'; import { Track } from '../src/core/track.js'; import { Terrain } from '../src/core/terrain.js'; import { Scatter, Colliders } from '../src/core/scatter.js'; import { placeAll } from '../src/core/placement.js'; import { Cargo } from '../src/game/cargo.js'; import { carById } from '../src/vehicles/specs.js';
const only = process.argv[2] || 'all'; let fail = 0; const r = (a, b) => a + Math.random() * (b - a);
for (const map of MAPS.filter((m) => only === 'all' || only.split(',').includes(m.id))) {
  const w = { map, scene: new THREE.Scene(), floats: [] }; w.track = new Track(map); w.terrain = new Terrain(map, w.track); w.scatter = new Scatter(w.scene); w.colliders = new Colliders(); placeAll(w);
  const spec = carById('kombi'), car = { spec, body: new THREE.Group(), rack: { y: 1.5, z0: 0.4, z1: -1, w: 0.5 } }, t = w.track, T = w.terrain, N = 1500, bridges = [...t.bridge.keys()].filter((i) => t.bridge[i]); let back = 0, bad = 0, taken = 0, onBridge = 0, tmax = 0; const B = {};
  const ph = { v: new THREE.Vector3(), lf: new THREE.Vector3(1, 0, 0), g: new THREE.Vector3(), impact: 0, flip: 0 };
  for (let k = 0; k < N; k++) {
    const c = new Cargo(w.scene, car, 1, T, w.colliders), p = c.items[0], i = bridges.length && k % 3 === 0 ? bridges[(Math.random() * bridges.length) | 0] : (Math.random() * t.n) | 0, lat = r(-14, 14), x = t.x[i] + t.tz[i] * lat * (k % 2 ? 1 : 0.4), z = t.z[i] - t.tx[i] * lat * (k % 2 ? 1 : 0.4);
    car.body.position.set(x, t.h[i], z); car.body.updateMatrixWorld(true); ph.v.set(r(-22, 22), 0, r(-22, 22)); c._drop(p, ph); let s = 0; while (p.state !== 'ground' && s < 12) { c.update(1 / 60, ph, false); s += 1 / 60; if (p.state === 'back') p.wasBack = 1; } tmax = Math.max(tmax, s); if (p.wasBack) back++; const q = p.m.position; if (t.bridge[t.project(q.x, q.z).i]) onBridge++;
    const ok = p.state === 'ground' && c.reachable(q) && q.y > -0.05 && Math.abs(q.y - T.groundAt(q.x, q.z)) < 0.1; if (!ok) { bad++; fail++; B[p.state] = (B[p.state] || 0) + 1; } if (c.pickup(new THREE.Vector3(q.x + 2, q.y, q.z), 3)) taken++; c.dispose();
  }
  console.log(map.id.padEnd(11), `zgubione ${N}`, `na moście ${onBridge}`, `wróciło na drogę ${back}`, `podniesione ${taken}`, `nieosiągalne ${bad}`, `najdłużej ${tmax.toFixed(1)} s`, bad ? JSON.stringify(B) : '');
}
process.exit(fail ? 1 : 0);
