import * as THREE from 'three';
import { SURFACES } from '../vehicles/physics.js';

/** Tyre marks: one ring buffer of quads, dark on tarmac, pale-blue ruts on snow. */
export class SkidMarks {
  constructor(scene, n = 1800) {
    this.n = n; this.i = 0; const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(n * 12), 3).setUsage(THREE.DynamicDrawUsage); this.col = new THREE.BufferAttribute(new Float32Array(n * 16), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('color', this.col); const I = new Uint16Array(n * 6); for (let i = 0; i < n; i++) I.set([0, 2, 1, 1, 2, 3].map((k) => k + i * 4), i * 6); g.setIndex(new THREE.BufferAttribute(I, 1));
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; scene.add(this.mesh); this.last = [null, null, null, null];
  }
  reset() { this.last = [null, null, null, null]; this.pos.array.fill(0); this.pos.needsUpdate = true; }
  update(phys, terrain) {
    phys.wheels.forEach((w, i) => {
      const S = SURFACES[w.surf], soft = S.fx === 'snow' || S.fx === 'sand' || w.surf === 'grass', a = w.ground && w.load > 50 && Math.abs(phys.speed) + w.spin > 0.5 ? S.mark * (soft ? 0.3 + w.slip * 0.6 : Math.max(0, w.slip - 0.15) * 1.0) : 0; if (a < 0.02) { this.last[i] = null; return; }
      const L = this.last[i], x = w.gx, z = w.gz; if (L && Math.hypot(L.x - x, L.z - z) < 0.22) return; const hw = phys.spec.id === 'honker' ? 0.115 : 0.082, d = L ? [x - L.x, z - L.z] : [phys.fw.x, phys.fw.z], l = Math.hypot(...d) || 1, px = (d[1] / l) * hw, pz = (-d[0] / l) * hw, P = (sx) => [x + px * sx, terrain.groundAt(x + px * sx, z + pz * sx) + 0.018, z + pz * sx], c = { x, z, a: P(1), b: P(-1), al: a }; this.last[i] = c; if (!L || Math.hypot(L.x - x, L.z - z) > 3) return;
      const q = this.i, C = S.fx === 'snow' ? [0.5, 0.58, 0.74] : soft ? (w.surf === 'grass' ? [0.16, 0.12, 0.05] : [0.38, 0.29, 0.16]) : [0.015, 0.015, 0.017]; this.pos.array.set([...L.a, ...L.b, ...c.a, ...c.b], q * 12); const k = S.fx === 'snow' ? 0.8 : 1; this.col.array.set([...C, L.al * 0.75 * k, ...C, L.al * 0.75 * k, ...C, a * 0.75 * k, ...C, a * 0.75 * k], q * 16); this.pos.addUpdateRange(q * 12, 12); this.col.addUpdateRange(q * 16, 16); this.pos.needsUpdate = this.col.needsUpdate = true; this.i = (q + 1) % this.n;
    });
  }
}

const KIND = { snow: { c: [0.9, 0.94, 1], g: -1.6, l: 1.1, s: 0.24, gr: 1.5, a: 0.34 }, dust: { c: [0.62, 0.52, 0.38], g: 0.25, l: 1.5, s: 0.4, gr: 2.6, a: 0.26 }, sand: { c: [0.86, 0.74, 0.53], g: -1.4, l: 1.1, s: 0.32, gr: 1.8, a: 0.5 }, spray: { c: [0.72, 0.78, 0.84], g: -3.2, l: 0.6, s: 0.2, gr: 1.9, a: 0.18 }, smoke: { c: [0.82, 0.82, 0.84], g: 0.5, l: 1.5, s: 0.4, gr: 3, a: 0.3 }, splash: { c: [0.8, 0.8, 0.78], g: -8.5, l: 0.8, s: 0.045, gr: 0.9, a: 0.85 }, blood: { c: [0.3, 0.008, 0.008], g: -9.5, l: 0.9, s: 0.06, gr: 0.5, a: 0.95 }, gore: { c: [0.26, 0.012, 0.01], g: -3, l: 0.55, s: 0.3, gr: 2, a: 0.3 }, mist: { c: [0.74, 0.75, 0.75], g: -1.6, l: 0.8, s: 0.35, gr: 2.4, a: 0.16 }, exhaust: { c: [0.55, 0.58, 0.66], g: 0.35, l: 1.2, s: 0.09, gr: 3, a: 0.16 }, spark: { c: [6, 3, 0.8], g: -9, l: 0.4, s: 0.05, gr: -0.5, a: 1 } };

export class Particles {
  constructor(scene, n = 1100) {
    this.n = n; this.p = Array.from({ length: n }, () => ({ t: 1, l: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, k: KIND.dust })); this.i = 0; const g = new THREE.BufferGeometry(), at = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.A = { p: at('position', 3), c: at('aC', 4), s: at('aS', 1) }; this.px = { value: 800 }; const u = { px: this.px, amb: { value: new THREE.Color(1, 1, 1) } }; this.amb = u.amb.value;
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: 'attribute vec4 aC; attribute float aS; uniform float px; uniform vec3 amb; varying vec4 vC; void main(){ vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(px * aS / max(-v.z, .5), 360.); vC = vec4(aC.rgb * amb, aC.a * smoothstep(.4, 1.6, -v.z)); }', fragmentShader: 'varying vec4 vC; void main(){ vec2 c = gl_PointCoord - .5; float d = length(c) * 2.; float a = smoothstep(1., .1, d); gl_FragColor = vec4(vC.rgb * (1.06 - c.y * .3), vC.a * a); }' })); this.m.frustumCulled = false; this.m.renderOrder = 5; scene.add(this.m);
  }
  emit(kind, x, y, z, vx, vy, vz, s = 1) { if (this.off) return; const p = this.p[this.i]; this.i = (this.i + 1) % this.n; const k = KIND[kind], r = Math.random; Object.assign(p, { k, t: 0, l: k.l * (0.7 + r() * 0.6), x, y, z, vx: vx + (r() - 0.5) * 0.9, vy: vy + r() * 0.6, vz: vz + (r() - 0.5) * 0.9, s: s * k.s * (0.7 + r() * 0.6) }); }
  update(dt, px) {
    this.px.value = px; const { p, c, s } = this.A; let live = 0;
    for (let i = 0; i < this.n; i++) { const q = this.p[i]; if (q.t >= q.l) { s.array[i] = 0; c.array[i * 4 + 3] = 0; continue; } live++; q.t += dt; q.vy += q.k.g * dt; const d = Math.exp(-dt * 1.8); q.vx *= d; q.vz *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; const f = Math.min(q.t / q.l, 1); p.array.set([q.x, q.y, q.z], i * 3); c.array.set([q.k.c[0], q.k.c[1], q.k.c[2], q.k.a * (1 - f) * Math.min(1, f * 8)], i * 4); s.array[i] = q.s * (1 + q.k.gr * f); }
    this.m.visible = live > 0; if (live) p.needsUpdate = c.needsUpdate = s.needsUpdate = true;
  }
  wheels(ph, dt, wet) {
    const v = Math.abs(ph.speed); ph.wheels.forEach((w, i) => { if (!w.ground) return; const S = SURFACES[w.surf]; let k = S.fx; if (k === 'none') return; if (wet && (k === 'smoke' || k === 'dust')) k = 'spray'; const base = k === 'snow' || k === 'spray' || k === 'sand' ? Math.max(0, v - 4) * 0.55 : k === 'dust' ? Math.max(0, v - 9) * (w.surf === 'grass' ? 0.25 : 0.16) : 0, rate = base + w.slip * (k === 'smoke' ? (w.slip > 0.45 ? 26 : 0) : 34) * Math.min(1, v / 4 + w.spin); w.em = (w.em || 0) + rate * dt; while (w.em > 1) { w.em--; const b = -Math.sign(ph.speed) * (0.5 + v * 0.12 + w.spin * 3), r = Math.random(); this.emit(k, w.gx + (Math.random() - 0.5) * 0.2 - ph.fw.x * 0.2, w.gy + 0.06, w.gz + (Math.random() - 0.5) * 0.2 - ph.fw.z * 0.2, ph.fw.x * b + ph.v.x * 0.25, 0.4 + r * (k === 'snow' || k === 'spray' ? 0.9 + v * 0.06 : 0.6) + w.slip, ph.fw.z * b + ph.v.z * 0.25, 0.8 + Math.min(1.4, v * 0.03 + w.slip)); } });
  }
}
