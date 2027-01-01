// People from the Microsoft Rocketbox library (MIT, see ASSETS.md), prepared by tools/people/build_people.mjs.
// One instanced mesh for each person and level of detail; the poses of everybody on screen lie in one small
// texture, so a crowd costs a few draw calls and no work on the vertices for the processor.
import * as THREE from 'three';
import { Doll } from './doll.js';
import { clamp } from '../util/math.js';

const WARM = ['f01', 'm06', 'f05', 'm08', 'f15', 'm20', 'mc7', 'f11', 'm02', 'f14', 'm13', 'f07', 'm14', 'm05'], COLD = ['f04', 'm10', 'f07', 'm05', 'f05', 'md1', 'mc7', 'f09', 'm07', 'f14', 'm17', 'm03', 'f15', 'm13'];
/** Who stands by the road in this season. */
export const castOf = (map, few) => (/zim|jesie/.test(map.season.pl) ? COLD : WARM).slice(0, few ? 7 : 14);
const BASE = import.meta.env?.BASE_URL || '/', NB = 22, WIDE = NB * 3 + 1;
const _ = { pelvis: 0, sp: 1, sp1: 2, sp2: 3, neck: 4, head: 5, arm: [7, 12], fore: [8, 13], hand: [9, 14], grip: [10, 15], thigh: [16, 19], calf: [17, 20], foot: [18, 21] };
export const BONE = _;

async function bytes(f) { const e = window.__PPL?.[f]; if (e) { const s = atob(e), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; } const q = await fetch(`${BASE}people/${f}`); if (!q.ok) throw new Error(`people/${f}: ${q.status}`); return q.arrayBuffer(); }
const head = (b) => { const n = new DataView(b).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), 4 + n]; };
let clips = null; const kept = new Map();
const loadClips = () => (clips ||= bytes('clips.bin').then((b) => { const [h, o] = head(b), i = new Int16Array(b, o), f = new Float32Array(i.length); for (let k = 0; k < i.length; k++) f[k] = i[k] / 32767; return { ...h, f }; }));

/** One person: vertices, three levels of detail, resting bones, picture. */
export function person(id) {
  if (kept.has(id)) return kept.get(id); const job = Promise.all([bytes(id + '.bin'), bytes(id + '.webp'), loadClips()]).then(async ([b, w, C]) => {
    const [h, o] = head(b), n = h.nv, I = new Int16Array(b, o), S = new Int8Array(b, o), U = new Uint8Array(b, o), T = new Uint16Array(b, o), p = new Float32Array(n * 3), q = new Float32Array(n * 3), uv = new Float32Array(n * 2), c = new Float32Array(n), j = new Uint8Array(n * 4), k = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { for (let a = 0; a < 3; a++) { p[i * 3 + a] = (I[i * 12 + a] / 32767) * 2; q[i * 3 + a] = S[i * 24 + 8 + a] / 127; } c[i] = U[i * 24 + 11] / 255; uv[i * 2] = T[i * 12 + 6] / 65535; uv[i * 2 + 1] = T[i * 12 + 7] / 65535; for (let a = 0; a < 4; a++) { j[i * 4 + a] = U[i * 24 + 16 + a]; k[i * 4 + a] = U[i * 24 + 20 + a]; } }
    const A = { position: new THREE.BufferAttribute(p, 3), normal: new THREE.BufferAttribute(q, 3), uv: new THREE.BufferAttribute(uv, 2), cloth: new THREE.BufferAttribute(c, 1), jn: new THREE.BufferAttribute(j, 4), jw: new THREE.BufferAttribute(k, 4, true) }; const ix = new Uint16Array(b, o + n * 24), idx = []; let s = 0; for (const l of h.lod) { idx.push(ix.slice(s, s + l)); s += l; }
    const img = await createImageBitmap(new Blob([w], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), map = new THREE.Texture(img); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.premultiplyAlpha = false; map.needsUpdate = true;
    const t = h.rest.map((r) => new THREE.Vector3(...r)), r = h.rest.map((v) => new THREE.Quaternion(v[3], v[4], v[5], v[6])), G = [], X = [], par = C.parent; for (let i = 0; i < NB; i++) { const a = par[i]; G.push(a < 0 ? r[i].clone() : G[a].clone().multiply(r[i])); X.push(a < 0 ? t[i].clone() : t[i].clone().applyQuaternion(G[a]).add(X[a])); }
    const inv = G.map((g, i) => new THREE.Matrix4().compose(X[i], g, new THREE.Vector3(1, 1, 1)).invert()); return { id, sex: h.sex, A, idx, neck: h.neck, map, t, r, G, X, par, inv, clips: C.clips[h.sex], f: C.f, hip: t[0].y / (h.sex === 'f' ? 0.9194 : 0.8952) };
  }); job.catch(() => kept.delete(id)); kept.set(id, job); return job;
}
/** Everybody for a route, pictures already on the card. Those who are not needed any more leave the card. */
export async function gather(ids, r, pause) { const L = await Promise.all(ids.map(person)); for (const a of L) { if (!r.properties.get(a.map).__webglInit) { r.initTexture(a.map); await pause?.(); } } for (const [id, job] of kept) if (!ids.includes(id)) job.then((a) => { if (!a.held) a.map.dispose(); }, () => {}); return L; }

const SKIN = `attribute vec4 jn, jw; attribute float cloth; uniform highp sampler2D pal; varying vec3 vTint;
#ifdef USE_INSTANCING
attribute float slot;
#endif
mat4 pb(float j, int r){ int x = int(j + .5) * 3; vec4 a = texelFetch(pal, ivec2(x, r), 0), b = texelFetch(pal, ivec2(x + 1, r), 0), c = texelFetch(pal, ivec2(x + 2, r), 0); return mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); }
void main() {
#ifdef USE_INSTANCING
  int prw = int(slot + .5);
#else
  int prw = 0;
#endif
  mat4 PM = pb(jn.x, prw) * jw.x + pb(jn.y, prw) * jw.y + pb(jn.z, prw) * jw.z + pb(jn.w, prw) * jw.w; vTint = mix(vec3(1.), texelFetch(pal, ivec2(${NB * 3}, prw), 0).rgb, cloth);`;
const hook = (m, pal, lit) => { m.onBeforeCompile = (s) => { s.uniforms.pal = { value: pal }; s.vertexShader = s.vertexShader.replace('void main() {', SKIN).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = mat3(PM) * objectNormal;').replace('#include <begin_vertex>', 'vec3 transformed = (PM * vec4(position, 1.)).xyz;'); if (lit) s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying vec3 vTint;\nvoid main() {').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= vTint;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 1.45;'); }; m.customProgramCacheKey = () => (lit ? 'people' : 'peopleD'); return m; };
const matOf = (a, pal) => hook(new THREE.MeshStandardMaterial({ map: a.map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.78, envMapIntensity: 0.45 }), pal, true), depthOf = (a, pal) => hook(new THREE.MeshDepthMaterial({ map: a.map, alphaTest: 0.45, side: THREE.DoubleSide }), pal, false);
const palette = (n) => { const t = new THREE.DataTexture(new Float32Array(WIDE * n * 4).fill(1), WIDE, n, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
const geoOf = (a, ix) => { const g = new THREE.BufferGeometry(); for (const k in a.A) g.setAttribute(k, a.A[k]); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.3); return g; };

const Q = (n) => Array.from({ length: n }, () => new THREE.Quaternion()), V = (n) => Array.from({ length: n }, () => new THREE.Vector3()), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), m1 = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
/** A skeleton being posed: clip, blend, look, arms and legs by their targets. One is enough for everybody. */
export class Pose {
  constructor() { this.q = Q(NB); this.p = new THREE.Vector3(); this.G = Q(NB); this.X = V(NB); }
  rest(a) { for (let i = 0; i < NB; i++) this.q[i].copy(a.r[i]); this.p.copy(a.t[0]); return this; }
  /** Clip c at time t; k < 1 mixes it over what is already there. */
  clip(a, c, t, k = 1) {
    const C = a.clips[c], f = a.f, x = (((t * C.fps) % C.n) + C.n) % C.n, i = Math.floor(x), u = x - i, w = (NB + 1) * 4, A = C.at + i * w, B = C.at + ((i + 1) % C.n) * w; for (let b = 0; b < NB; b++) { const o = b * 4; qa.set(f[A + o], f[A + o + 1], f[A + o + 2], f[A + o + 3]); qb.set(f[B + o], f[B + o + 1], f[B + o + 2], f[B + o + 3]); let s = qa.dot(qb) < 0 ? -u : u; qa.set(qa.x * (1 - u) + qb.x * s, qa.y * (1 - u) + qb.y * s, qa.z * (1 - u) + qb.z * s, qa.w * (1 - u) + qb.w * s).normalize(); if (k >= 1) this.q[b].copy(qa); else this.q[b].slerp(qa, k); }
    const o = NB * 4; v1.set(f[A + o] * (1 - u) + f[B + o] * u, f[A + o + 1] * (1 - u) + f[B + o + 1] * u, f[A + o + 2] * (1 - u) + f[B + o + 2] * u).multiplyScalar(2 * a.hip); if (k >= 1) this.p.copy(v1); else this.p.lerp(v1, k); return this;
  }
  /** Bones in the person's own space. look: turn of the upper body and head about the vertical axis. */
  fk(a, look = 0) { const { q, G, X } = this; for (let i = 0; i < NB; i++) { const p = a.par[i]; if (p < 0) { G[i].copy(q[i]); X[i].copy(this.p); } else { G[i].multiplyQuaternions(G[p], q[i]); X[i].copy(a.t[i]).applyQuaternion(G[p]).add(X[p]); } if (look && (i === 2 || i === 4 || i === 5)) G[i].premultiply(qa.setFromAxisAngle(UP, look * (i === 2 ? 0.25 : i === 4 ? 0.3 : 0.45))); } return this; }
  _aim(a, i, j, to) { v3.subVectors(this.X[j], this.X[i]).normalize(); v4.subVectors(to, this.X[i]).normalize(); this.G[i].premultiply(qa.setFromUnitVectors(v3, v4)); this.X[j].copy(a.t[j]).applyQuaternion(this.G[i]).add(this.X[i]); }
  /** Two bones reach for a point; the pole says where the elbow or knee points. Call after fk. end: rotation of the hand or foot in the person's space. */
  reach(a, leg, s, to, pole, end) {
    const U = (leg ? _.thigh : _.arm)[s], F = (leg ? _.calf : _.fore)[s], E = (leg ? _.foot : _.hand)[s], { G, X, q } = this, l1 = a.t[F].length(), l2 = a.t[E].length(), d = v1.subVectors(to, X[U]), D = clamp(d.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002); d.normalize(); const x = (l1 * l1 - l2 * l2 + D * D) / (2 * D), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), k = v2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize().multiplyScalar(h).addScaledVector(d, x).add(X[U]).clone(), e = d.clone().multiplyScalar(D).add(X[U]);
    qb.copy(G[F]).invert().multiply(G[E]); this._aim(a, U, F, k); G[F].multiplyQuaternions(G[U], q[F]); X[E].copy(a.t[E]).applyQuaternion(G[F]).add(X[F]); this._aim(a, F, E, e); if (end) G[E].copy(end); else G[E].multiplyQuaternions(G[F], qb); if (!leg) { const g = _.grip[s]; G[g].multiplyQuaternions(G[E], q[g]); X[g].copy(a.t[g]).applyQuaternion(G[E]).add(X[E]); } return this;
  }
  write(a, D, row, tint) { let o = row * WIDE * 4; for (let i = 0; i < NB; i++) { const e = m1.compose(this.X[i], this.G[i], ONE).multiply(a.inv[i]).elements; for (let r = 0; r < 3; r++) { D[o++] = e[r]; D[o++] = e[4 + r]; D[o++] = e[8 + r]; D[o++] = e[12 + r]; } } if (tint) { D[o] = tint[0]; D[o + 1] = tint[1]; D[o + 2] = tint[2]; } }
}

const TINT = [[1, 1, 1], [0.72, 0.84, 1.12], [1.1, 0.78, 0.7], [0.78, 1, 0.76], [1.15, 1.02, 0.7], [0.95, 0.72, 0.82], [0.66, 0.66, 0.72]], FADE = 0.28, fr = new THREE.Vector3(), WING = [new THREE.Vector3(1, -0.5, -0.3), new THREE.Vector3(-1, -0.5, -0.3)];
/** A group of people that is drawn together. cast: who they are made of. */
export class Figures {
  constructor(scene, cast, count) {
    this.n = count; this.scene = scene; this.S = []; this.pal = palette(count); this.pose = new Pose(); this.fr = new THREE.Frustum(); this.o = new THREE.Object3D(); this.visible = true; this.sph = new THREE.Sphere(new THREE.Vector3(), 2.6); this.K = cast.map((a, c) => { const cap = Math.ceil(count / cast.length) + 1, mat = matOf(a, this.pal), dep = depthOf(a, this.pal), L = a.idx.map((ix, l) => { const g = geoOf(a, ix), s = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); s.setUsage(THREE.DynamicDrawUsage); g.setAttribute('slot', s); const m = new THREE.InstancedMesh(g, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = dep; m.castShadow = l < 2; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.slot = s; m.visible = false; scene.add(m); return m; }); return { a, mat, dep, L }; });
    for (let i = 0; i < count; i++) this.S.push({ k: this.K[i % cast.length], a: cast[i % cast.length], x: 0, y: 0, z: 0, yaw: 0, h: 0.97 + ((i * 7) % 5) * 0.015, on: false, look: 0, now: 'idle', t: i * 1.37, was: null, tw: 0, mix: 1, rate: 1, tint: TINT[Math.floor(i / cast.length) ? (i * 5 + 3) % TINT.length : 0] });
  }
  play(i, c, rate = 1) { const s = this.S[i]; s.rate = rate; if (s.now === c) return; if (s.mix < 0.5) { s.now = c; } else { s.was = s.now; s.tw = s.t; s.now = c; s.mix = 0; } s.t = c === 'run' || c === 'walk' ? 0 : i * 0.83; }
  /** Fright: hands thrown up while they run, held out in front while they stare (s.guard). */
  _scared(pose, s) { const k = s.scare * s.scare * (3 - 2 * s.scare), g = s.guard || 0, t = s.t * 11 + s.x; for (const q of [0, 1]) { const n = q ? -1 : 1, A = pose.X[_.arm[q]], W = pose.X[_.hand[q]], f = Math.sin(t + q * 2.4); fr.set(A.x + n * (0.2 - 0.16 * g + 0.07 * f * (1 - g)), A.y + 0.36 - 0.24 * g + 0.1 * f * (1 - g), A.z + 0.16 + 0.2 * g).lerp(W, 1 - k); pose.reach(s.a, 0, q, fr, WING[q]); } }
  /** Turns a figure into a limp body, starting from how it stands in this moment. */
  limp(i, extra) { const s = this.S[i], { o, pose } = this; pose.clip(s.a, s.now, s.t).fk(s.a, s.look); if (s.scare > 0.02) this._scared(pose, s); o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.yaw, 0); o.scale.setScalar(s.h); o.updateMatrix(); extra?.(i, pose, s, o.matrix); s.row = -1; return new Doll(s.a, pose, o.matrix, s.h); }
  /** extra(i, pose, s): called with the finished pose, for things held in the hands. */
  draw(dt, cam, extra) {
    for (const k of this.K) for (const m of k.L) m.count = 0; if (!this.visible) { for (const k of this.K) for (const m of k.L) m.visible = false; return; } cam.updateMatrixWorld(); this.fr.setFromProjectionMatrix(m1.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const D = this.pal.image.data, { o, pose } = this, zoom = cam.fov / 50; let any = false; this.drawn = 0;
    for (let i = 0; i < this.n; i++) { const s = this.S[i]; if (!s.on) continue; s.t += dt * s.rate; if (s.mix < 1) { s.mix = Math.min(1, s.mix + dt / FADE); s.tw += dt; } this.sph.center.set(s.x, s.y + 1, s.z); if (!this.fr.intersectsSphere(this.sph)) { extra?.(i, null, s); continue; }
      const d = Math.hypot(s.x - cam.position.x, s.y + 1 - cam.position.y, s.z - cam.position.z) * zoom; if (d > 240) { extra?.(i, null, s); continue; } const l = d < 11 ? 0 : d < 32 ? 1 : 2, m = s.k.L[l], a = s.a; if (m.count >= m.instanceMatrix.count) continue;
      if (s.rag) { if (!s.rag.still || s.row !== i) { s.rag.pose(pose, o.position); pose.write(a, D, i, s.tint); s.row = i; s.at = (s.at || new THREE.Vector3()).copy(o.position); any = true; } o.position.copy(s.at); o.rotation.set(0, 0, 0); o.scale.setScalar(s.h); o.updateMatrix(); extra?.(i, null, s); m.setMatrixAt(m.count, o.matrix); m.slot.array[m.count] = i; m.count++; this.drawn++; continue; }
      // far away every other picture of the movement is enough
      if (l < 2 || s.row !== i || (this.fi + i) % 3 === 0 || s.mix < 1) { if (s.mix < 1 && s.was) { const k = s.mix * s.mix * (3 - 2 * s.mix); pose.clip(a, s.was, s.tw).clip(a, s.now, s.t, k); } else pose.clip(a, s.now, s.t); pose.fk(a, s.look); if (s.scare > 0.02) this._scared(pose, s); o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.yaw, 0); o.scale.setScalar(s.h); o.updateMatrix(); extra?.(i, pose, s, o.matrix); pose.write(a, D, i, s.tint); s.row = i; any = true; } else { o.position.set(s.x, s.y, s.z); o.rotation.set(0, s.yaw, 0); o.scale.setScalar(s.h); o.updateMatrix(); }
      m.setMatrixAt(m.count, o.matrix); m.slot.array[m.count] = i; m.count++; this.drawn++; }
    this.fi = (this.fi || 0) + 1; if (any) this.pal.needsUpdate = true; for (const k of this.K) for (const m of k.L) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.slot.needsUpdate = true; } }
  }
  dispose() { for (const k of this.K) { for (const m of k.L) { m.removeFromParent(); m.geometry.dispose(); m.dispose(); } k.mat.dispose(); k.dep.dispose(); } this.pal.dispose(); }
}

/** Who sits behind the wheel. */
const AT_WHEEL = { zima: ['md1', 'm05', 'm10', 'f04', 'm03', 'm17'], jesien: ['m20', 'm05', 'f07', 'm03', 'm10', 'm13'], wiosna: ['m08', 'm20', 'm06', 'f15', 'm13', 'm02'], lato: ['m08', 'm06', 'f01', 'm14', 'm02', 'f15'] };
const pose = new Pose(), POLE = [new THREE.Vector3(0.75, -1, -0.35), new THREE.Vector3(-0.75, -1, -0.35)], KNEE = [new THREE.Vector3(0.22, 1, 0.4), new THREE.Vector3(-0.22, 1, 0.4)], FW = new THREE.Vector3(0, 0, 1);
/** The driver: hips on the seat, feet on the pedals, both hands on the wheel and turning with it. */
export class Driver {
  constructor(i = 0, season = 'zima') { const L = AT_WHEEL[season] || AT_WHEEL.zima; this.id = L[i % L.length]; this.group = new THREE.Group(); this.head = new THREE.Object3D(); this.turn = 9; this.look = 9; this.level = 0; }
  /** seat [x, y, z], wheel hub, its tilt and radius, height of the pedals, roof. */
  async sit(seat, hub, tilt, R, foot, roof) {
    const a = (this.a = await person(this.id)); if (this.gone) return; a.held = (a.held || 0) + 1; this.pal = palette(1); const mat = (this.mat = matOf(a, this.pal)), g = (ix, n) => { const m = new THREE.Mesh(geoOf(a, ix), mat); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; m.name = 'driver'; m.visible = n; this.group.add(m); return m; };
    const I = a.idx[0]; this.parts = [g(I.slice(0, a.neck), true), g(I.slice(a.neck), true), g(a.idx[1], false), g(a.idx[2], false)];
    const sit = a.X[_.head].y - a.X[_.pelvis].y + 0.235, room = roof - seat[1] - 0.1, k = clamp(room / sit, 0.84, 1); this.k = k; this.hub = hub; this.tilt = tilt; this.R = R; this.hip = new THREE.Vector3(seat[0], seat[1] + 0.1 * k, seat[2] - 0.06); this.lean = -0.16 - clamp(1 - room / sit, 0, 0.16) * 1.4; this.bend = 0.05; this.feet = foot; this.seat = seat; this.group.position.copy(this.hip); this.group.scale.setScalar(k); for (let n = 0; n < 14; n++) { this.turn = 9; this.set(0, 0, 0); if (this.far < 0.93) break; this.bend += 0.035; this.lean += 0.02; } /* leans forward until the elbows stay bent */
  }
  /** Turn of the steering wheel, of the head, and its tilt; nothing is worked out while they stay the same. */
  set(turn, look, roll) {
    if (!this.a || (Math.abs(turn - this.turn) < 0.01 && Math.abs(look - this.look) < 0.01 && Math.abs(roll - this.roll) < 0.01)) return; this.turn = turn; this.look = look; this.roll = roll; const a = this.a, P = pose.rest(a), k = this.k, at = (x, y, z) => new THREE.Vector3(x, y, z).sub(this.hip).divideScalar(k); P.p.set(0, 0, 0);
    P.fk(a); const tip = (i, rx, ry, rz) => { qa.setFromEuler(new THREE.Euler(rx, ry, rz)); const par = a.par[i]; qb.copy(par < 0 ? qa.identity() : P.G[par]); P.q[i].copy(qb.clone().invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)).multiply(P.G[i]))); P.fk(a); };
    tip(0, this.lean, 0, 0); tip(2, this.bend, 0, 0); tip(4, 0.1 - this.bend * 0.6, look * 0.35, roll * 0.5); tip(5, -this.lean * 0.55 - this.bend * 0.4, look * 0.6, roll * 0.6);
    this.far = 0; const w = clamp(turn * 0.7, -0.8, 0.8), ct = Math.cos(this.tilt), st = Math.sin(this.tilt); for (const s of [0, 1]) { const q = s ? -1 : 1, g = (s ? Math.PI - 0.22 : 0.22) + w, c = Math.cos(g) * this.R, u = Math.sin(g) * this.R, x = this.hub[0] + c, y = this.hub[1] + u * ct, z = this.hub[2] + u * st, out = new THREE.Vector3(Math.cos(g), Math.sin(g) * ct, Math.sin(g) * st), up = new THREE.Vector3(-Math.sin(g) * q, Math.cos(g) * q * ct, Math.cos(g) * q * st), fwd = new THREE.Vector3(0, -st, ct);
      this.hold(a, P, s, at(x, y, z), out, up, fwd); P.reach(a, 1, s, at(this.seat[0] + q * 0.11, this.feet + 0.09 * k, this.seat[2] + 0.56), KNEE[s]); }
    P.write(a, this.pal.image.data, 0, TINT[0]); this.pal.needsUpdate = true;
  }
  /** The palm lies on the rim from outside, the fingers go round it. */
  hold(a, P, s, rim, out, up, fwd) {
    const h = _.hand[s], g = _.grip[s], ax = a.X[g].clone().sub(a.X[h]).normalize(); // hand at rest: fingers along ax, palm towards the body
    const palm = new THREE.Vector3(s ? 1 : -1, 0, 0); palm.addScaledVector(ax, -palm.dot(ax)).normalize(); const side = new THREE.Vector3().crossVectors(ax, palm), A = new THREE.Matrix4().makeBasis(ax, palm, side);
    const f = fwd.clone().multiplyScalar(0.9).addScaledVector(up, 0.35).addScaledVector(out, -0.1).normalize(), p = out.clone().negate(); p.addScaledVector(f, -p.dot(f)).normalize(); const B = new THREE.Matrix4().makeBasis(f, p, new THREE.Vector3().crossVectors(f, p)), R = new THREE.Quaternion().setFromRotationMatrix(B.multiply(A.transpose())), end = R.clone().multiply(a.G[h]);
    const wrist = rim.clone().addScaledVector(f, -0.062).addScaledVector(p, -0.034), l = a.t[_.fore[s]].length() + a.t[_.hand[s]].length(); this.far = Math.max(this.far, wrist.distanceTo(P.X[_.arm[s]]) / l); P.reach(a, 0, s, wrist, POLE[s], end); const axis = new THREE.Vector3().crossVectors(f, p).normalize(); P.G[g].premultiply(new THREE.Quaternion().setFromAxisAngle(axis, 1.45));
  }
  /** 0: everything, 1 and 2: lighter shapes for the cars of others. */
  lod(k) { this.level = k; }
  show() { if (!this.parts) return; const k = this.level, H = this.head.visible; this.parts[0].visible = k === 0; this.parts[1].visible = k === 0 && H; this.parts[2].visible = k === 1; this.parts[3].visible = k === 2; }
  dispose() { this.gone = true; this.group.removeFromParent(); if (!this.parts) return; this.a.held--; for (const m of this.parts) m.geometry.dispose(); this.mat.dispose(); this.pal.dispose(); this.parts = this.a = null; }
}
