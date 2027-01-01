import * as THREE from 'three';

const N = 64, K = 5, R = Math.random;
function splats() { // two stains side by side: one thrown about in drops, one smeared
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), dot = (a, b, r, al) => { x.globalAlpha = al; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }; x.fillStyle = '#fff'; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, d = rnd() * 42; dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 14 + rnd() * 20, 0.8); } for (let i = 0; i < 120; i++) { const a = rnd() * 6.28, d = 50 + rnd() ** 2 * 68; dot(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1.2 + rnd() * 5.5 * (1.3 - d / 118), 0.9); }
  for (let i = 0; i < 46; i++) { const a = 384 + (rnd() - 0.5) * 120, b = 24 + rnd() * 40, l = 60 + rnd() * 125; x.globalAlpha = 0.28 + rnd() * 0.4; x.fillRect(a, b, 1.5 + rnd() * 9, Math.min(l, 236 - b)); } const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}

/** Blood: drops in the air, stains that lie on the ground as it is, and marks on the paint and glass of the car. */
export class Blood {
  constructor(scene, terrain) {
    this.T = terrain; this.i = 0; this.L = []; const n = K * K, g = new THREE.BufferGeometry(), A = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(N * n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.A = { p: A('position', 3), n: A('normal', 3), u: A('uv', 2), c: A('color', 4) }; const I = []; for (let k = 0; k < N; k++) for (let a = 0; a < K - 1; a++) for (let b = 0; b < K - 1; b++) { const q = k * n + a * K + b; I.push(q, q + 1, q + K, q + 1, q + K + 1, q + K); } g.setIndex(I);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: splats(), vertexColors: true, transparent: true, depthWrite: false, roughness: 0.4, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 3; this.mesh.visible = false; this.mesh.name = 'krew'; scene.add(this.mesh);
  }
  reset() { this.A.c.array.fill(0); this.A.p.array.fill(0); this.A.c.needsUpdate = this.A.p.needsUpdate = true; this.mesh.visible = false; this.i = 0; }
  /** w, l: size in metres, yaw: the way it was smeared. k: which slot to draw again, when a pool grows */
  stain(x, z, w, l, yaw, smear = false, al = 0.9, k = this.i++ % N) {
    const { A, T } = this, n = K * K, s = Math.sin(yaw), c = Math.cos(yaw), nn = new THREE.Vector3(); this.mesh.visible = true; for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) { const q = k * n + a * K + b, u = a / (K - 1), v = b / (K - 1), dx = (u - 0.5) * w, dz = (v - 0.5) * l, X = x + dx * c + dz * s, Z = z - dx * s + dz * c; A.p.setXYZ(q, X, T.groundAt(X, Z) + 0.022, Z); T.normalAt(X, Z, nn); A.n.setXYZ(q, nn.x, nn.y, nn.z); A.u.setXY(q, (smear ? 0.5 : 0) + 0.01 + u * 0.48, v); A.c.setXYZW(q, 0.2, 0.006, 0.006, al); } for (const q in A) A[q].needsUpdate = true; return k;
  }
  /** n drops from a point, carried along with u (m/s) */
  spray(P, at, u, n, wide = 3) { for (let i = 0; i < n; i++) { const k = 0.25 + R() * 0.75; P.emit('blood', at.x + (R() - 0.5) * 0.5, at.y + (R() - 0.5) * 0.4, at.z + (R() - 0.5) * 0.5, u.x * k + (R() - 0.5) * wide, 0.6 + R() * wide * 0.9, u.z * k + (R() - 0.5) * wide, 0.6 + R() * 1.1); if (i % 7 === 0) P.emit('gore', at.x, at.y, at.z, u.x * k * 0.7 + (R() - 0.5) * wide, 0.5 + R(), u.z * k * 0.7 + (R() - 0.5) * wide, 0.8 + R() * 0.5); } }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.map.dispose(); this.mesh.material.dispose(); }
}
