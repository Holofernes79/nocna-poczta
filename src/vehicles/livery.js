import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { draw, aspect, INK, SIZE } from './stickers.js';
import { clamp, lerp } from '../util/math.js';
import { Beacon } from './beacon.js';

export const LIMIT = 24, FINISH = ['gloss', 'mat', 'metal'], THEMES = ['none', 'fso', 'milicja', 'poczta', 'pogotowie', 'taxi'];
export const PALETTE = ['#f3efe2', '#d9cfae', '#e6b32c', '#e07a1c', '#c23a22', '#8e1f1c', '#5c1720', '#7fb0c9', '#2f6ea8', '#1f3560', '#2f7d74', '#3d7a4e', '#5b6b3a', '#8a7a55', '#8d9298', '#3a3f45', '#16181b'];
const NZ = 5, NB = 4, KEY = 'np2:mal:', col = (h) => new THREE.Color(h), UP = new THREE.Vector3(0, 1, 0);

/** Paint that knows which parts of the body carry the main colour, so the colour, two-tone bands and the finish change at once, without rebuilding the car. */
export function paintable(mat, geo, base, base2) {
  const C = geo.attributes.color, n = C.count, B = new Float32Array(n * 2), L = [base, base2].filter((v) => v !== undefined).map((v) => col(v)); for (let i = 0; i < n; i++) { const c = [C.getX(i), C.getY(i), C.getZ(i)]; for (let k = 0; k < L.length; k++) { const b = L[k], s = (c[0] + c[1] + c[2]) / (b.r + b.g + b.b); if (s > 0.55 && s < 1.25 && Math.abs(c[0] - b.r * s) + Math.abs(c[1] - b.g * s) + Math.abs(c[2] - b.b * s) < 0.012) { B[i * 2] = k + 1; B[i * 2 + 1] = s; break; } } } geo.setAttribute('aB', new THREE.BufferAttribute(B, 2));
  const u = { uC1: { value: L[0].clone() }, uC2: { value: (L[1] || L[0]).clone() }, uZ: { value: Array.from({ length: NZ }, () => new THREE.Vector4()) }, uZc: { value: Array.from({ length: NZ }, () => new THREE.Color()) }, uFl: { value: 0 }, uBl: { value: Array.from({ length: NB }, () => new THREE.Vector4()) } };
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('void main() {', 'attribute vec2 aB; varying vec2 vB; varying vec3 vLp, vLn; void main() { vB = aB; vLp = position; vLn = normal;'); s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec2 vB; varying vec3 vLp, vLn; uniform vec3 uC1, uC2; uniform vec4 uZ[${NZ}]; uniform vec3 uZc[${NZ}]; uniform float uFl; uniform vec4 uBl[${NB}];
      float inb(float v, float a, float b){ float w = max(fwidth(v), 1e-4); return clamp((v - a) / w + .5, 0., 1.) * clamp((b - v) / w + .5, 0., 1.); }
      float hs(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float bn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(hs(i), hs(i + e.yxx), f.x), mix(hs(i + e.xyx), hs(i + e.yyx), f.x), f.y), mix(mix(hs(i + e.xxy), hs(i + e.yxy), f.x), mix(hs(i + e.xyy), hs(i + e.yyy), f.x), f.y), f.z); }
      void main() {`).replace('#include <color_fragment>', `#include <color_fragment>
      if (vB.x > .5) { vec3 c = vB.x > 1.5 ? uC2 : uC1; vec3 N = normalize(vLn);
        for (int i = 0; i < ${NZ}; i++) { vec4 z = uZ[i]; if (z.z < .5) continue; float k; if (z.z < 1.5) k = inb(vLp.y - z.w * vLp.z, z.x, z.y) * smoothstep(.93, .8, N.y); else if (z.z < 2.5) k = inb(vLp.z, z.x, 9.) * inb(vLp.y, z.y, 9.) * smoothstep(.3, .45, N.y); else if (z.z < 3.5) k = inb(vLp.y, z.x, z.y); else k = inb(abs(vLp.x), z.x, z.y) * smoothstep(.25, .4, abs(N.y) + abs(N.z) * z.w); c = mix(c, uZc[i], k); }
        diffuseColor.rgb = c * vB.y; if (uFl > 0.) { float f = clamp(1. - length(fwidth(vLp)) * 420., 0., 1.); diffuseColor.rgb *= 1. + (hs(floor(vLp * 850.)) - .45) * .55 * f * uFl; } }
      for (int i = 0; i < ${NB}; i++) { vec4 b = uBl[i]; if (b.w < .01) continue; vec3 d = (vLp - b.xyz) / vec3(1., 1., 1.5); float l = length(d) / b.w; if (l > 1.25) continue; /* blood: a wet middle, drops around it */ vec3 q = vLp * vec3(30., 30., 17.); float n = bn(q * .45) * .6 + bn(q) * .4, k = smoothstep(.5, .6, n + .5 - l * .75), s = smoothstep(.69, .74, bn(q * 2.3 + 7.)) * smoothstep(1.25, .6, l); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.17, .004, .004), max(k * .93, s * .9)); }`); };
  mat.customProgramCacheKey = () => 'lakier'; return u;
}

const mem = new Map(), read = (id) => { try { return JSON.parse(localStorage.getItem(KEY + id) || 'null'); } catch { return mem.get(id) || null; } }, write = (id, s) => { mem.set(id, s); try { if (s) localStorage.setItem(KEY + id, JSON.stringify(s)); else localStorage.removeItem(KEY + id); } catch { /* private mode: kept until the page closes */ } };
const EMPTY = () => ({ c: null, fin: null, th: 'none', D: [] }), round = (v) => Math.round(v * 1e4) / 1e4;

/** Colour, finish, two-tone bands and stickers of one car. */
export class Livery {
  constructor(car, base, base2) {
    this.car = car; this.base = [base, base2 ?? base]; const P = (this.paint = car.body.children.find((o) => o.name === 'paint')), m = car.mats.paint; this.u = paintable(m, P.geometry, base, base2); this.own = { roughness: m.roughness, metalness: m.metalness, clearcoat: m.clearcoat, envMapIntensity: m.envMapIntensity }; this.meshes = []; this.S = EMPTY(); this.tex = new Map(); this.hot = -1;
    const b = P.geometry.boundingBox || (P.geometry.computeBoundingBox(), P.geometry.boundingBox), i = car.info; this.lo = Math.max(b.min.y, car.spec.wr * 0.95) + 0.02; this.belt = (i.trim?.y ?? i.dash[1]) - 0.02; this.top = b.max.y; this.zd = i.dash[0]; this.canvas = car.body.children.find((o) => o.name === 'canvas');
  }
  /** Blood on the paint around a point of the body, r metres wide; the oldest mark gives way. */
  stain(x, y, z, r) { this.bl = ((this.bl ?? -1) + 1) % NB; this.u.uBl.value[this.bl].set(x, y, z, r); }
  wash() { for (const v of this.u.uBl.value) v.set(0, 0, 0, 0); this.car.screen?.clean?.(); }
  load() { const s = read(this.car.spec.id); this.set(s ? { ...EMPTY(), ...s } : EMPTY(), false); }
  save() { const s = this.S; write(this.car.spec.id, s.c || s.fin || s.th !== 'none' || s.D.length ? s : null); }
  set(s, keep = true) { this.S = s; this._paint(); this._all(); this.sign(); if (keep) this.save(); }
  color(c) { this.S.c = c; this._paint(); this.save(); } finish(f) { this.S.fin = f; this._paint(); this._all(); this.save(); }

  /** Liveries with a beacon and a siren. */
  get alarm() { return this.S.th === 'milicja' || this.S.th === 'pogotowie'; }
  /** Is the paint dark, so that lettering has to be light? */
  get dark() { const c = this.u.uC1.value; return c.r * 0.3 + c.g * 0.59 + c.b * 0.11 < 0.22; }

  _zones(th) { // heights as a share of the panel between the sill and the waistline
    const y = (k) => lerp(this.lo, this.belt, k), R = '#c22a1e', W = '#f4f1e6'; return { fso: { c: W, z: [[-1, y(0.3), 3, 0, R], [y(0.36), y(0.45), 1, 0, '#1f3f86'], [this.zd + 0.1, this.lo + 0.25, 2, 0, R], [0, 0.2, 4, 0, W]] }, milicja: { c: '#3a6fa8', z: [[y(0.5), y(0.88), 1, 0, W]] }, poczta: { c: '#c0271c', z: [[y(0.3), y(0.4), 1, 0, '#f2b52a']] }, pogotowie: { c: '#f3efe2', z: [[y(0.3), y(0.44), 1, 0, '#c4281f']] }, taxi: { c: '#ece6d2', z: [[y(0.52), y(0.82), 1, 0, '#f0b428']] } }[th]; }
  _paint() {
    const { u, S } = this, m = this.car.mats.paint, T = this._zones(S.th); u.uC1.value.set(S.c || T?.c || this.base[0]); u.uC2.value.set(S.c || T?.c ? (S.th !== 'none' ? S.c || T.c : this.base[1] === this.base[0] ? S.c : this.base[1]) : this.base[1]); for (let i = 0; i < NZ; i++) { const z = T?.z[i]; u.uZ.value[i].set(z?.[0] || 0, z?.[1] || 0, z?.[2] || 0, z?.[3] || 0); if (z) u.uZc.value[i].set(z[4]); }
    const f = S.fin; Object.assign(m, !f ? this.own : f === 'mat' ? { roughness: 0.78, metalness: 0, clearcoat: 0, envMapIntensity: 0.55 } : f === 'metal' ? { roughness: 0.36, metalness: 0.62, clearcoat: 0.95, envMapIntensity: 1.25 } : { roughness: 0.32, metalness: 0.04, clearcoat: 1, envMapIntensity: 1 }); u.uFl.value = f === 'metal' ? 1 : 0;
  }
  /** Ready-made liveries put their own signs on; the ones the player added stay. */
  theme(th) {
    const S = this.S, keep = S.D.filter((d) => !d.th), t = (v, c, s, o = {}) => ({ k: 'txt', v, f: 1, c, s, ...o }), put = []; S.th = th; S.c = null; const bh = this.belt - this.lo, sz = this.car.info.seat[2], wide = this.car.spec.L, y = (k) => lerp(this.lo, this.belt, k), door = (d, k, z = sz + 0.02) => { const h = this._ray([3, y(k), z], [-1, 0, 0]); if (h) put.push({ ...d, ...h, m: 1 }); }, hood = (d, f = 0.5, x = 0) => { const h = this._ray([x, 4, lerp(this.zd + 0.35, this.car.info.zN - 0.1, f)], [0, -1, 0]); if (h && h.n[1] > 0.5) put.push({ ...d, ...h }); else { const q = this._ray([x, y(0.72), 5], [0, 0, -1]); if (q) put.push({ ...d, ...q, s: d.s * 0.7 }); } }, roof = (d) => { const h = this._ray([0, 4, sz - 0.25], [0, -1, 0]); if (h) put.push({ ...d, ...h }); }, back = (f) => lerp(sz, this.car.info.zT, f);
    const fit = (d, w) => { d.s = Math.min(d.s, w / aspect(d)); return d; };
    if (th === 'fso') { door({ k: 'num', v: '17', st: 0, c: INK[0], s: Math.min(0.42, bh * 0.72) }, 0.62); door(fit({ k: 'word', v: 'FSO', s: 0.14 }, 0.5), 0.72, this.zd + 0.12); door(fit(t('FSO SPORT', '#1f3f86', 0.13, { f: 0 }), 0.7), 0.72, back(0.44)); hood({ k: 'num', v: '17', st: 0, c: INK[0], s: 0.42 }, 0.45); roof({ k: 'flag', s: 0.3 }); }
    else if (th === 'milicja') { door(fit(t('MILICJA', '#1c3f78', bh * 0.26), wide * (this.canvas || wide < 3.3 ? 0.23 : 0.34)), 0.69, this.canvas || wide < 3.3 ? sz + 0.12 : sz - 0.18); hood(fit(t('MILICJA', '#f6f2e6', 0.2), 0.95), 0.45); }
    else if (th === 'poczta') { door({ k: 'icon', v: 'horn', c: '#f2b52a', s: Math.min(0.34, bh * 0.5) }, 0.7, sz + 0.12); door(fit(t('POCZTA', '#f2b52a', 0.17), 0.8), 0.7, back(0.42)); hood({ k: 'icon', v: 'horn', c: '#f2b52a', s: 0.36 }, 0.45); }
    else if (th === 'pogotowie') { door({ k: 'icon', v: 'cross', c: '#1f4f9a', s: Math.min(0.34, bh * 0.5) }, 0.72, sz + 0.14); door(fit(t('POGOTOWIE', '#c4281f', 0.15), 0.85), 0.72, back(0.42)); hood(fit(t('POGOTOWIE', '#c4281f', 0.16), 0.95), 0.4); roof({ k: 'icon', v: 'cross', c: '#1f4f9a', s: 0.5 }); }
    else if (th === 'taxi') { door(fit({ k: 'stripe', st: 2, c: INK[0], s: bh * 0.13 }, 1.3), 0.67, sz - 0.12); door(fit(t('TAXI', INK[0], 0.12), 0.5), 0.67, this.zd + 0.14); }
    for (const d of put) d.th = 1; S.D = [...put.map((d) => ({ r: 0, ...d })), ...keep].slice(0, LIMIT); this._paint(); this._all(); this.sign(); this.save();
  }
  /** Blue beacon or the TAXI sign on the roof. */
  sign() {
    if (this.lamp) { this.lamp.removeFromParent(); this.lamp.traverse((o) => { if (!o.isSprite) o.geometry?.dispose(); for (const m of [o.material].flat()) { if (!o.isSprite) m?.map?.dispose(); m?.dispose(); } }); this.lamp = this.beacon = null; } const th = this.S.th; if (!['milicja', 'pogotowie', 'taxi'].includes(th)) return; const h = this._ray([0, 4, this.car.info.seat[2] + 0.12], [0, -1, 0], true); if (!h) return; const G = (this.lamp = new THREE.Group()), M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, ...o }); G.position.fromArray(h.p); G.quaternion.setFromUnitVectors(UP, new THREE.Vector3(...h.n));
    if (th === 'taxi') { const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#ffd24a'; x.fillRect(0, 0, 256, 96); x.drawImage(draw({ k: 'txt', v: 'TAXI', f: 1, c: '#15171c' }, 72), 128 - (72 * aspect({ k: 'txt', v: 'TAXI', f: 1 })) / 2, 12); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = M('#ffd24a'), f = M('#ffffff', { map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 }), b = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.11), [s, s, s, s, f, f]); b.position.y = 0.08; b.castShadow = true; G.add(b, new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.15), M('#1a1b1d')).translateY(0.01)); }
    else { const p = [[0.062, 0], [0.066, 0.03], [0.062, 0.095], [0.045, 0.13], [0.02, 0.143], [0.001, 0.145]].map(([r, y]) => new THREE.Vector2(r, y)), d = new THREE.Mesh(new THREE.LatheGeometry(p, 24), M('#1746c8', { emissive: 0x1236ff, emissiveIntensity: 0.45, roughness: 0.12 })), b = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.085, 0.045, 24), M('#c9cdd0', { metalness: 0.8, roughness: 0.25 })); b.position.y = 0.022; d.position.y = 0.045; d.castShadow = true; G.add(b, d); this.beacon = new Beacon(G, d); }
    this.car.body.add(G);
  }

  // ---- stickers
  /** A ray in the space of the body: {p, n} on the paint, or null */
  _ray(o, d, any) { const rc = (this.rc ||= new THREE.Raycaster()), L = [this.paint, ...(this.canvas ? [this.canvas] : [])]; if (!this.probe) this.probe = L.map((m) => new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))); rc.set(new THREE.Vector3(...o), new THREE.Vector3(...d)); const h = rc.intersectObjects(this.probe, false)[0]; if (!h) return null; const n = h.face.normal.clone(); if (n.dot(rc.ray.direction) > 0) n.negate(); return { p: h.point.toArray().map(round), n: n.toArray().map(round), any }; }
  /** The same from a ray of the screen; glass and bumpers in front stop it. */
  pick(ray) {
    const B = this.car.body; B.updateMatrixWorld(true); const M = B.matrixWorld.clone().invert(), o = ray.origin.clone().applyMatrix4(M), d = ray.direction.clone().transformDirection(M), h = this._ray(o.toArray(), d.toArray()); if (!h) return null; const rc = this.rc, dist = o.distanceTo(new THREE.Vector3(...h.p)); if (!this.stop) this.stop = B.children.filter((k) => ['glass', 'matte', 'chrome'].includes(k.name)).map((k) => new THREE.Mesh(k.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))); const q = rc.intersectObjects(this.stop, false)[0]; if (q && q.distance < dist - 0.03) return null; return h;
  }
  /** Axes of a sticker on the body: right, up, normal */
  axes(d, side = 1) { const n = new THREE.Vector3(d.n[0] * side, d.n[1], d.n[2]).normalize(), flat = Math.abs(n.y) > 0.75, ref = flat ? new THREE.Vector3(0, 0, d.p[2] > this.car.info.seat[2] - 0.7 ? -1 : 1) : UP, x = new THREE.Vector3().crossVectors(ref, n).normalize(), y = new THREE.Vector3().crossVectors(n, x), r = d.r * side; const c = Math.cos(r), s = Math.sin(r), X = x.clone().multiplyScalar(c).addScaledVector(y, s), Y = y.multiplyScalar(c).addScaledVector(x, -s); return { X, Y, n, p: new THREE.Vector3(d.p[0] * side, d.p[1], d.p[2]) }; }
  /** Which sticker lies at this point of the body; the topmost first */
  at(p, n) { for (let i = this.S.D.length - 1; i >= 0; i--) { const d = this.S.D[i]; for (const s of d.m ? [1, -1] : [1]) { const A = this.axes(d, s), v = new THREE.Vector3(...p).sub(A.p); if (A.n.dot(new THREE.Vector3(...n)) > 0.2 && Math.abs(v.dot(A.X)) < Math.max(d.s * aspect(d) / 2, 0.05) && Math.abs(v.dot(A.Y)) < Math.max(d.s / 2, 0.05) && Math.abs(v.dot(A.n)) < 0.3) return { i, s }; } } return null; }
  add(d) { if (this.S.D.length >= LIMIT) return -1; this.S.D.push({ r: 0, s: SIZE[d.k], m: Math.abs(d.n[0]) > 0.6 ? 1 : 0, ...d, any: undefined }); this._one(this.S.D.length - 1); this.save(); return this.S.D.length - 1; }
  drop(i) { this.S.D.splice(i, 1); this._all(); this.save(); }
  front(i) { const [d] = this.S.D.splice(i, 1); this.S.D.push(d); this._all(); this.save(); return this.S.D.length - 1; }
  change(i, o, keep = true) { Object.assign(this.S.D[i], o); this._one(i); if (keep) this.save(); }
  _free(i) { for (const m of this.meshes[i] || []) { m.removeFromParent(); m.geometry.dispose(); } this.meshes[i] = null; }
  _all() { for (let i = 0; i < Math.max(this.meshes.length, this.S.D.length); i++) this._free(i); this.meshes.length = this.S.D.length; const used = new Set(this.S.D.map((d) => this._key(d))); for (const [k, m] of this.tex) if (!used.has(k)) { m.map.dispose(); m.dispose(); this.tex.delete(k); } for (let i = 0; i < this.S.D.length; i++) this._one(i); }
  _key(d) { return [d.k, d.v, d.st, d.f, d.c, d.c2, d.o, this.S.fin].join('|'); }
  _mat(d) { const k = this._key(d); let m = this.tex.get(k); if (m) return m; const t = new THREE.CanvasTexture(draw(d)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const mat = this.S.fin === 'mat'; m = new THREE.MeshPhysicalMaterial({ map: t, transparent: true, depthWrite: false, alphaTest: 0.03, roughness: mat ? 0.7 : 0.4, clearcoat: mat ? 0 : 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.8 }); m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -4; this.tex.set(k, m); return m; }
  _one(i) {
    this._free(i); const d = this.S.D[i], w = d.s * aspect(d), L = [], depth = clamp(Math.max(w, d.s) * 0.55, 0.12, 0.5); for (const s of d.m ? [1, -1] : [1]) { const A = this.axes(d, s), e = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(A.X, A.Y, A.n)), sub = this._near(A, Math.hypot(w, d.s, depth) / 2, i); if (!sub) continue; const g = new DecalGeometry(sub, A.p, e, new THREE.Vector3(w, d.s, depth)); sub.geometry.dispose(); if (!g.attributes.position?.count) { g.dispose(); continue; } const m = new THREE.Mesh(g, this._mat(d)); m.renderOrder = 1 + i * 0.01; m.name = 'naklejka'; m.receiveShadow = true; this.car.body.add(m); L.push(m); } this.meshes[i] = L;
  }
  /** Only the panels that the sticker can touch and that face it: cutting the whole body for each would take too long. Door gaps stay above it. */
  _near(A, R, i) {
    const P = [], N = [], lift = 0.0006 + i * 0.00008, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(); for (const M of [this.paint, this.canvas]) { if (!M) continue; const g = M.geometry, p = g.attributes.position, q = g.attributes.normal, C = g.attributes.color, ix = g.index, cnt = ix ? ix.count : p.count, x = A.p.x, y = A.p.y, z = A.p.z; for (let k = 0; k < cnt; k += 3) {
      const I = ix ? ix.getX(k) : k; if (Math.abs(p.getX(I) - x) > R + 0.7 || Math.abs(p.getY(I) - y) > R + 0.7 || Math.abs(p.getZ(I) - z) > R + 0.7) continue; const J = ix ? ix.getX(k + 1) : k + 1, K = ix ? ix.getX(k + 2) : k + 2; if (C && C.getX(I) + C.getY(I) + C.getZ(I) < 0.02) continue; a.fromBufferAttribute(p, I); b.fromBufferAttribute(p, J); c.fromBufferAttribute(p, K); if (Math.min(a.x, b.x, c.x) > x + R || Math.max(a.x, b.x, c.x) < x - R || Math.min(a.y, b.y, c.y) > y + R || Math.max(a.y, b.y, c.y) < y - R || Math.min(a.z, b.z, c.z) > z + R || Math.max(a.z, b.z, c.z) < z - R) continue; n.fromBufferAttribute(q, I); if (n.dot(A.n) < 0.25) continue;
      for (const v of [I, J, K]) { P.push(p.getX(v) + q.getX(v) * lift, p.getY(v) + q.getY(v) * lift, p.getZ(v) + q.getZ(v) * lift); N.push(q.getX(v), q.getY(v), q.getZ(v)); } } }
    if (!P.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return new THREE.Mesh(g);
  }
  dispose() { for (let i = 0; i < this.meshes.length; i++) this._free(i); for (const m of this.tex.values()) { m.map.dispose(); m.dispose(); } }
}
