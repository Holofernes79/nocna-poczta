import * as THREE from 'three';

/** Vertices of a mesh pulled together on a grid of `cell` metres; faces that collapse are left out. Keeps the hard colour borders. */
export function cluster(geo, cell) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, ix = geo.index, n = ix ? ix.count : P.count, map = new Map(), id = new Int32Array(P.count).fill(-1), p = [], q = [], c = [], w = [], out = [];
  const vert = (i) => { if (id[i] >= 0) return id[i]; const x = P.getX(i), y = P.getY(i), z = P.getZ(i), o = Math.round(N.getX(i)) * 9 + Math.round(N.getY(i)) * 3 + Math.round(N.getZ(i)) + 13, k = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)},${o}${C ? `,${Math.round(C.getX(i) * 12)},${Math.round(C.getY(i) * 12)}` : ''}`; let v = map.get(k); if (v === undefined) { v = w.length; map.set(k, v); w.push(0); p.push(0, 0, 0); q.push(0, 0, 0); if (C) c.push(C.getX(i), C.getY(i), C.getZ(i)); } w[v]++; p[v * 3] += x; p[v * 3 + 1] += y; p[v * 3 + 2] += z; q[v * 3] += N.getX(i); q[v * 3 + 1] += N.getY(i); q[v * 3 + 2] += N.getZ(i); return (id[i] = v); };
  const far = (a, b, d) => { const ux = p[b * 3] / w[b] - p[a * 3] / w[a], uy = p[b * 3 + 1] / w[b] - p[a * 3 + 1] / w[a], uz = p[b * 3 + 2] / w[b] - p[a * 3 + 2] / w[a], vx = p[d * 3] / w[d] - p[a * 3] / w[a], vy = p[d * 3 + 1] / w[d] - p[a * 3 + 1] / w[a], vz = p[d * 3 + 2] / w[d] - p[a * 3 + 2] / w[a]; return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > cell * cell * 0.02; };
  const T = new Int32Array(n); for (let i = 0; i < n; i++) T[i] = vert(ix ? ix.getX(i) : i); for (let i = 0; i < n; i += 3) if (T[i] !== T[i + 1] && T[i + 1] !== T[i + 2] && T[i] !== T[i + 2] && far(T[i], T[i + 1], T[i + 2])) out.push(T[i], T[i + 1], T[i + 2]);
  for (let v = 0; v < w.length; v++) { const l = Math.hypot(q[v * 3], q[v * 3 + 1], q[v * 3 + 2]) || 1; for (let k = 0; k < 3; k++) { p[v * 3 + k] /= w[v]; q[v * 3 + k] /= l; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(out); return g;
}

/** Two lighter copies of a finished car for the cars of others: `lod(d)` picks one by the distance to the camera. */
export function addLod(car) {
  const near = [], mid = [], far = []; car.group.traverse((o) => { if (o.isMesh && o.name !== 'driver' && o.geometry.attributes.normal) near.push(o); });
  for (const o of near) { if (o.name === 'inner' || o.name === 'doors' || !o.visible) { o.visible = false; o.dead = true; continue; } const n = (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; if (n < 150) continue; const wheel = o.parent.parent?.spin === o; for (const [L, cell] of [[mid, wheel ? 0.011 : 0.028], [far, wheel ? 0.036 : 0.075]]) { const g = cluster(o.geometry, cell); if (g.index.count / 3 > n * 0.85) { g.dispose(); continue; } const m = new THREE.Mesh(g, o.material); m.name = o.name; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.visible = false; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); o.parent.add(m); m.src = o; L.push(m); } }
  let cur = -1; const has = [new Set(), new Set(mid.map((m) => m.src)), new Set(far.map((m) => m.src))];
  car.lod = (d) => { const k = d < 20 ? 0 : d < 60 ? 1 : 2; for (const m of [mid, far][k - 1] || []) if (m.src.rotation.x) m.quaternion.copy(m.src.quaternion); if (k === cur) return; cur = k; car.driver?.man.lod(k); car.driver?.man.show(); for (const o of near) o.visible = !o.dead && !has[k].has(o); for (const m of mid) m.visible = k === 1; for (const m of far) m.visible = k === 2; };
  car.lod(0); return car;
}
