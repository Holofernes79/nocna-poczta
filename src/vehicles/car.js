import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildBody, wheelGeometry, buildDriver, plateTexture } from './body.js';
import { axles } from './specs.js';
import { Windscreen } from './windscreen.js';
import { GB } from '../props/builder.js';

/** Reversing lamps to add: x, y of the lamp, y of the bumper it hangs from (same y: set into the bumper). */
const REV = { maluch: [0.36, 0.292, 0.36], syrena: [0.3, 0.255, 0.33], bosto: [0.43, 0.322, 0.39], warszawa: [0.27, 0.325, 0.4], nysa: [0.48, 0.448, 0.52], zuk: [0.6, 0.436, 0.51], tarpan: [0.45, 0.6, 0.6, 0.12, 0.05] };
/** Visual car. Origin = ground level under the middle of the body, +Z ahead, +X left. */
export class Car {
  constructor(spec, colorIndex = 0, season = 'zima', who = 0) { this.who = who;
    this.season = season;
    this.spec = spec; this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body); this.wheels = []; this.lights = true; this.axles = axles(spec);
    const lamp = (hex, e) => new THREE.MeshStandardMaterial({ color: hex, emissive: e, emissiveIntensity: 0, roughness: 0.25, vertexColors: false });
    this.m = { head: lamp(0xf2efe6, 0xffe6bc), tail: lamp(0x9a100a, 0xff1a08), amber: lamp(0xe87a1a, 0xff8010), rev: lamp(0xe8e6de, 0xfff2dc), fog: lamp(0xf2ecd4, 0xffdf9a) };
    this.color = spec.colors[colorIndex % spec.colors.length]; this.ready = Promise.resolve(this._procedural(colorIndex)).then(async () => { await this.driver?.seated; return this; }); this._flares();
  }

  _procedural(ci) {
    const s = this.spec, b = (this.info = buildBody(s, this.color, s.color2 ? s.color2[ci % s.color2.length] : this.color)), wag = s.round || s.van;
    const mats = { paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: s.id === 'honker' ? 0.62 : 0.38, metalness: 0.05, clearcoat: s.id === 'honker' ? 0.15 : 0.75, clearcoatRoughness: 0.12, envMapIntensity: 0.9 }), matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.4 }), canvas: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMapIntensity: 0.35 }), chrome: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 1, envMapIntensity: 1.5 }), glass: new THREE.MeshPhysicalMaterial({ color: 0x18242c, transparent: true, opacity: b.glassOp || 0.32, roughness: 0.04, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6, specularIntensity: 1 }), ...this.m };
    for (const k in b.geo) { const g = b.geo[k]; if (!g || !g.attributes.position.count) continue; const m = new THREE.Mesh(g, mats[k]); m.castShadow = k === 'paint' || k === 'canvas'; m.receiveShadow = k !== 'glass'; if (k === 'glass') m.renderOrder = 4; m.name = k; this.body.add(m); }
    this.body.add(this._inner(b), this._doors(b, mats.matte), this._shelf(b, mats.matte)); if (REV[s.id]) this._reverse(REV[s.id], mats);
    this.mats = mats; this.screen = new Windscreen(this, b); if (b.tinted) for (const k in this.m) { this.m[k].vertexColors = true; this.m[k].color.set(0xffffff); } this.mats = mats; const pt = plateTexture(s.plate || `NP ${1000 + ((s.L * 7919) | 0) % 8999}`), pm = new THREE.MeshStandardMaterial({ map: pt, roughness: 0.6, emissive: 0xffffff, emissiveMap: pt, emissiveIntensity: 0 }); this.plateMat = pm;
    for (const [x, y, z, f, w] of b.plates) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.1), pm); p.position.set(x, y, z + f * 0.006); if (w) p.scale.setScalar(w / 0.46); if (f < 0) p.rotation.y = Math.PI; this.body.add(p); }
    const wg = wheelGeometry(s), wm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, envMapIntensity: 0.5 });
    for (let i = 0; i < 4; i++) { const p = new THREE.Group(), m = new THREE.Mesh(wg, wm), left = i % 2 === 0; m.castShadow = true; const flip = new THREE.Group(); if (!left) flip.rotation.y = Math.PI; flip.add(m); p.add(flip); p.spin = m; p.dir = left ? 1 : -1; this.group.add(p); this.wheels.push(p); }
    if (b.roofRack) { this.rackMesh = new THREE.Mesh(b.roofRack, mats.matte); this.rackMesh.visible = false; this.rackMesh.castShadow = true; this.body.add(this.rackMesh); } { /* the driver sits under the roof that is really there, not under the highest point of the car */ const m = new THREE.Mesh(b.geo.paint, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster(); let top = s.H; for (const dz of [0.1, 0, -0.12]) for (const dx of [-0.1, 0, 0.1]) { rc.set(new THREE.Vector3(b.seat[0] + dx, b.seat[1] + 0.45, b.seat[2] + dz), new THREE.Vector3(0, 1, 0)); const h = rc.intersectObject(m)[0]; if (h) top = Math.min(top, h.point.y); } this._seat = [b.seat, b.dash, top]; } this.dress(this.season); this.eye = b.eye; this.rack = b.rack; this.zN = b.zN; this.zT = b.zT; this._rest(); return this;
  }

  /** The painted panels seen from inside: the same metal turned inside out in the colours of the upholstery, so the cabin has no gaps round its trim. */
  _inner(b) {
    const src = b.geo.paint, P = src.attributes.position, N = src.attributes.normal, ix = src.index, n = ix ? ix.count : P.count, at = (i) => (ix ? ix.getX(i) : i), t = b.trim || { y: b.dash[1], low: 0x3c3b39, top: 0x6a6761 }, zF = b.dash[0] + 1.3, p = [], q = [], c = [], low = new THREE.Color(t.low), top = new THREE.Color(t.top), roof = new THREE.Color(t.roof || 0x8f8a7e);
    for (let i = 0; i < n; i += 3) { const v = [at(i), at(i + 2), at(i + 1)], y = (P.getY(v[0]) + P.getY(v[1]) + P.getY(v[2])) / 3; if (v.every((k) => P.getZ(k) > zF)) continue; const k = y > t.y + 0.25 && N.getY(v[0]) > 0.6 ? roof : top; for (const j of v) { p.push(P.getX(j), P.getY(j), P.getZ(j)); q.push(-N.getX(j), -N.getY(j), -N.getZ(j)); c.push(k.r, k.g, k.b); } }
    { const [, , zs, fl] = b.seat, rc = new THREE.Raycaster(), y = fl - 0.012, wall = new THREE.Mesh(src, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), dir = new THREE.Vector3(1, 0, 0), reach = (z) => { let x = 0; for (const h of [0, 0.05, 0.1]) { rc.set(new THREE.Vector3(0.3, fl + h, z), dir); x = Math.max(x, rc.intersectObject(wall)[0]?.point.x || 0); } const [f, r] = this.axles, R = this.spec.wr + 0.13; return Math.abs(z - f) < R || Math.abs(z - r) < R ? 0.43 : (x || this.spec.W / 2 - 0.07) + 0.002; /* the wheel houses close the rest */ }, Q = []; for (let i = 0; i <= 24; i++) { const z = b.dash[0] + 0.25 + (zs - 0.8 - b.dash[0]) * i / 24; Q.push([reach(z), z]); } for (let i = 0; i < 24; i++) { const [w, a] = Q[i], [u, e] = Q[i + 1]; for (const v of [[-w, a], [w, a], [u, e], [-w, a], [u, e], [-u, e]]) { p.push(v[0], y, v[1]); q.push(0, 1, 0); c.push(0.012, 0.012, 0.012); } } } // floor from sill to sill
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['normal', q], ['color', c]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 0.4 }); mat.onBeforeCompile = (h) => { h.uniforms.belt = { value: t.y }; h.uniforms.low = { value: low }; h.vertexShader = h.vertexShader.replace('void main() {', 'varying float vBy; void main() { vBy = position.y;'); h.fragmentShader = h.fragmentShader.replace('void main() {', 'varying float vBy; uniform float belt; uniform vec3 low; void main() {').replace('#include <color_fragment>', '#include <color_fragment>\n if (vBy < belt && diffuseColor.g > .013) diffuseColor.rgb = low;'); }; mat.customProgramCacheKey = () => 'inner'; // the line of the belt is drawn per pixel, straight across the panels
    const m = new THREE.Mesh(g, mat); m.name = 'inner'; m.receiveShadow = true; return m;
  }

  /** Door cards: armrest, pull, opener and window crank on both front doors, set on the real inner wall. */
  /** Top of the dashboard up to the lower edge of the windscreen: without it the driver looks under the bonnet. */
  _shelf(b, mat) {
    const [zd, yd] = b.dash, n = 29, wx = this.spec.W / 2 - 0.09, z0 = zd - 0.3, nz = 106, dz = 0.01, map = (geo) => { // height seen from above, on a small grid
      const H = new Float32Array(n * nz).fill(-9), p = geo.attributes.position, ix = geo.index, X = (i) => (i / (n - 1) * 2 - 1) * wx, sx = (n - 1) / (2 * wx), t = [0, 0, 0]; for (let q = 0, m = ix ? ix.count : p.count; q < m; q += 3) {
        for (let k = 0; k < 3; k++) t[k] = ix ? ix.getX(q + k) : q + k; const [A, B, C] = t, az = p.getZ(A), bz = p.getZ(B), cz = p.getZ(C), j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / dz)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / dz)); if (j0 > j1) continue;
        const ax = p.getX(A), bx = p.getX(B), cx = p.getX(C), i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) + wx) * sx)), i1 = Math.min(n - 1, Math.floor((Math.max(ax, bx, cx) + wx) * sx)), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (i0 > i1 || Math.abs(d) < 1e-12) continue;
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const x = X(i), z = z0 + j * dz, u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const y = u * p.getY(A) + v * p.getY(B) + (1 - u - v) * p.getY(C); if (y > H[i * nz + j]) H[i * nz + j] = y; } } return H; };
    const Hp = map(b.geo.paint), Hg = map(b.geo.glass), E = []; for (let i = 0; i < n; i++) { let seen = 0, e = null; for (let j = 0; j < nz; j++) { const p = Hp[i * nz + j], g = Hg[i * nz + j]; if (g > -8 && g > p) seen = 1; else if (seen && p > -8 && p < yd + 0.35) { e = [p, z0 + j * dz]; break; } } E.push(e && [(i / (n - 1) * 2 - 1) * wx, ...e]); }
    const L = E.filter(Boolean), P = [], N = []; if (L.length > 3) { L.unshift([-this.spec.W / 2 + 0.03, L[0][1], L[0][2]]); L.push([this.spec.W / 2 - 0.03, L.at(-1)[1], L.at(-1)[2]]); }
    const zn = zd - 0.02; for (let i = 0; i < L.length - 1; i++) { const [x0, y0, z0] = L[i], [x1, y1, z1] = L[i + 1], a = [x0, yd - 0.01, zn], c = [x1, yd - 0.01, zn], d = [x1, y1 - 0.012, Math.max(z1, zn + 0.02) + 0.015], e = [x0, y0 - 0.012, Math.max(z0, zn + 0.02) + 0.015]; for (const v of [a, e, d, a, d, c]) { P.push(...v); N.push(0, 1, 0); } }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)), c = new THREE.Color(0x212326); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(P.length).map((_, i) => [c.r, c.g, c.b][i % 3]), 3)); const m = new THREE.Mesh(g, mat); m.name = 'shelf'; this.shelfN = L.length; return m;
  }
  _doors(b, mat) {
    const g = new GB(), wall = new THREE.Mesh(b.geo.matte, mat), rc = new THREE.Raycaster(), t = b.trim?.y ?? b.dash[1], z = b.seat[2], d = new THREE.Vector3(1, 0, 0), at = (y, k) => { rc.set(new THREE.Vector3(b.seat[0] + 0.24, y, k), d); return rc.intersectObject(wall)[0]?.point.x; };
    for (const [y, k, w, h, l, c] of [[t - 0.2, z + 0.12, 0.06, 0.045, 0.36, 0x17181a], [t - 0.09, z + 0.36, 0.024, 0.026, 0.11, 0xb9bec2], [t - 0.09, z + 0.36, 0.012, 0.05, 0.15, 0x1c1d1f], [t - 0.27, z + 0.42, 0.03, 0.022, 0.022, 0xb9bec2], [t - 0.3, z + 0.38, 0.016, 0.016, 0.12, 0xb9bec2], [t - 0.33, z + 0.33, 0.045, 0.026, 0.026, 0x111213], [t - 0.035, z + 0.1, 0.014, 0.012, 0.62, 0xaab0b4]]) { const x = at(y, k); if (!x) continue; for (const q of [-1, 1]) g.box(w, h, l, q * (x - w / 2 + 0.004), y, k, c); }
    const m = new THREE.Mesh(g.build(), mat); m.name = 'doors'; m.receiveShadow = true; return m;
  }

  /** White reversing lamps on brackets under the bumper, for cars whose drawings show none. */
  _reverse([x, y, yb, w = 0.1, h = 0.045], mats) {
    const rc = new THREE.Raycaster(), ms = this.body.children.filter((o) => ['paint', 'matte', 'chrome'].includes(o.name)); this.body.updateMatrixWorld(true); const L = [], H = [], hit = (px, py) => { rc.set(new THREE.Vector3(px, py, -6), new THREE.Vector3(0, 0, 1)); return rc.intersectObjects(ms, false)[0]?.point.z ?? -this.spec.L / 2; };
    for (const q of [-1, 1]) { const z = hit(q * x, yb) + (y < yb ? 0.035 : 0), box = (a, b, d, r, oz) => new RoundedBoxGeometry(a, b, d, 3, r).translate(q * x, y, z + oz); H.push(box(w + 0.018, h + 0.018, 0.05, 0.01, 0)); if (y < yb) H.push(new RoundedBoxGeometry(0.03, yb - y, 0.014, 2, 0.004).translate(q * x, (y + yb) / 2, z + 0.012)); L.push(box(w, h, 0.03, 0.009, -0.018)); }
    const join = (A, col) => { const n = A.reduce((s, g) => s + g.attributes.position.count, 0), g = new THREE.BufferGeometry(), c = new THREE.Color(col); for (const k of ['position', 'normal']) { const v = new Float32Array(n * 3); let o = 0; for (const a of A) { v.set(a.attributes[k].array, o); o += a.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(v, 3)); } const v = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(v, i * 3); g.setAttribute('color', new THREE.BufferAttribute(v, 3)); A.forEach((a) => a.dispose()); return g; };
    this.info.geo.rev.dispose(); this.info.geo.rev = join(L, 0xd9dcd8); for (const [k, g] of [['rev', this.info.geo.rev], ['revcan', join(H, 0x16181a)]]) { const m = new THREE.Mesh(g, k === 'rev' ? mats.rev : mats.matte); m.name = k; m.receiveShadow = true; this.body.add(m); }
  }

  /** Clothes for the season of the route: zima, wiosna, lato, jesien. */
  dress(season = 'zima') {
    this.season = season; if (!this._seat) return; this.driver?.dispose();
    this.driver = buildDriver(...this._seat, season, this.who); this.body.add(this.driver.group);
  }
  _flares() { // glow sprites at the lamps
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); this.flares = {};
    this.ready.then(() => { const add = (k, geo, col, size, dir) => { if (!geo?.attributes.position.count) return; const p = geo.attributes.position; let a = [0, 0, 0, 0], b = [0, 0, 0, 0]; for (let i = 0; i < p.count; i++) { const q = p.getX(i) > 0 ? a : b; q[0] += p.getX(i); q[1] += p.getY(i); q[2] += p.getZ(i); q[3]++; } mk(k, [a, b].filter((q) => q[3]).map((q) => [q[0] / q[3], q[1] / q[3], q[2] / q[3] + dir * 0.05]), col, size, dir); }, mk = (k, L, col, size, dir) => { const m = new THREE.SpriteMaterial({ map: t, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }); const S = L.map((p) => { const s = new THREE.Sprite(m); s.position.set(...p); s.scale.setScalar(size); this.body.add(s); return s; }); this.flares[k] = { m, S, dir }; };
      if (this.info) { const G = this.info.geo; add('head', G.head, 0xffd9a0, 0.75, 1); add('tail', G.tail, 0xff2010, 0.5, -1); add('fog', G.fog, 0xffd080, 0.6, 1); add('rev', G.rev, 0xfff4e2, 0.3, -1); } });
  }
  _rest() { const s = this.spec, [zf, zr] = this.axles; this.wheels.forEach((w, i) => (w.rest = new THREE.Vector3((i % 2 ? -1 : 1) * s.tr / 2, s.wr, i < 2 ? zf : zr))); this.wheels.forEach((w) => w.position.copy(w.rest)); }

  /** st: {lights, brake, reverse, night, steer, speed, cam} */
  setLamps(st) {
    const on = st.lights ? 1 : 0, n = 0.45 + 0.55 * st.night, m = this.m; m.head.emissiveIntensity = on * 2.6 * n; m.fog.emissiveIntensity = on * (st.night > 0.3 ? 2.2 : 0.8); m.tail.emissiveIntensity = st.brake ? 4.2 : on * 1.1; m.rev.emissiveIntensity = st.reverse ? 3.4 : 0; if (this.plateMat) this.plateMat.emissiveIntensity = on * 0.12 * st.night;
    const f = this.flares, v = (k, o) => { if (f[k]) { f[k].m.opacity = o; f[k].S.forEach((s) => (s.visible = o > 0.01)); } }, d = st.facing; v('head', on * n * Math.max(0, d) * 0.9); v('fog', on * n * Math.max(0, d) * 0.6); v('tail', (st.brake ? 0.75 : on * 0.3 * n) * Math.max(0, -d + 0.2)); v('rev', st.reverse ? (0.3 + 0.2 * st.night) * Math.max(0, -d) : 0);
  }
  dispose() { this.driver?.dispose(); this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.group.removeFromParent(); }
}
