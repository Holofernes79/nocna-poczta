import * as THREE from 'three';
import { Car } from '../vehicles/car.js';
import { GB } from '../props/builder.js';
import { shared } from '../core/materials.js';
import { wrap } from '../util/math.js';

const beamMat = (col) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color(col) }, uTime: shared.uTime }, vertexShader: 'varying vec2 vu; void main(){ vu = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vu; uniform vec3 c; uniform float uTime; void main(){ float s = .75 + .25 * sin(vu.y * 26. - uTime * 3.); gl_FragColor = vec4(c * pow(max(1. - vu.y, 0.), 2.2) * s, 1.); }' });

export class DeliveryMode {
  constructor(g) { this.g = g; this.stops = g.world.stops; this.i = 0; this.hold = 0; this.score = 0; this.lost = 0; this.done = 0; this.count = this.stops.length; this.id = 'deliver';
    // green arrow dropping onto the mailbox, as in the first version of the game
    const G = (this.group = new THREE.Group()), geo = new GB().cyl(0.1, 0.13, 0.62, 10, 0, 0.86, 0, 0xffffff, { smooth: true }).cone(0.36, 0.58, 10, 0, 0.29, 0, 0xffffff, { rx: Math.PI, smooth: true }).build();
    this.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 1.25, 0.24), transparent: true, fog: false }); this.arrow = new THREE.Mesh(geo, this.mat); G.add(this.arrow); g.world.scene.add(G); this._place(); }
  get target() { return this.stops[this.i]; }
  _place() { const s = this.target; this.group.visible = !!s; if (s) this.group.position.set(s.bx, this.g.world.terrain.groundAt(s.bx, s.bz), s.bz); }
  _arrow(d) { const t = shared.uTime.value, q = 1 - ((t * 0.52) % 1), k = 1.15 + Math.min(Math.max(d - 12, 0) / 45, 2.2); this.arrow.position.y = 1.75 + q * q * 2.3 * k; this.arrow.rotation.y = t * 0.9; this.arrow.scale.setScalar(k * (0.9 + Math.sin(q * Math.PI) * 0.15)); this.mat.opacity = Math.min(1, (1 - q) * 8, q * 14); }
  update(dt) {
    const g = this.g, p = g.car.group.position, s = this.target; if (!s) return; const d = Math.hypot(p.x - s.x, p.z - s.z); this.dist = d; this._arrow(d); const near = d < 5.2; if (near && Math.abs(g.phys.speed) < 1.4) this.hold += dt; else this.hold = Math.max(0, this.hold - dt * 2); g.hud.hold(near ? Math.min(1, this.hold / 0.8) : -1);
    const c = g.cargo.pickup(p, g.phys.speed); if (c) { g.audio.check(); g.hud.toast(g.t.picked); this.lost--; }
    if (this.hold > 0.8) { this.hold = 0; const q = g.cargo.take(), pts = q ? 100 : 0; this.score += pts; if (q) { this.done++; } g.audio.deliver(); g.hud.toast(q ? `${g.t.delivered}  +${pts}` : g.t.noparcel); for (let i = 0; i < 26; i++) g.particles.emit('spark', s.bx, s.y + 1.4, s.bz, (Math.random() - 0.5) * 4, 3 + Math.random() * 3, (Math.random() - 0.5) * 4, 1.6); this.i++; if (this.i >= this.count) { g.hud.hold(-1); this._place(); setTimeout(() => g.finish({ done: this.done, count: this.count, lost: this.lost, score: this.score }), 900); } else this._place(); }
  }
  cargo(ev) { if (ev === 'lost') { this.lost++; this.g.audio.lost(); this.g.hud.toast(this.g.t.lost, this.g.t.pick); } }
  dispose() { this.group.removeFromParent(); this.arrow.geometry.dispose(); this.mat.dispose(); }
}

const enc = (a) => { const u = new Uint8Array(Int16Array.from(a).buffer); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const dec = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Int16Array(u.buffer); };
export const best = { key: (m, c) => `np2:best:${m}:${c}`, get: (m, c) => { try { return JSON.parse(localStorage.getItem(best.key(m, c))); } catch { return null; } }, ghost: (m) => { try { const o = JSON.parse(localStorage.getItem(`np2:ghost:${m}`)); return o && { ...o, d: dec(o.d) }; } catch { return null; } } };
export const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const HZ = 8;

const chequer = () => { const c = document.createElement('canvas'); c.width = 256; c.height = 16; const x = c.getContext('2d'); for (let i = 0; i < 32; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f2efe6'; x.fillRect(i * 8, j * 8, 8, 8); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t }); };
/** Banners over the road at m.cps; the last one is the chequered finish. */
export function buildGates(m, g) {
    m.group = new THREE.Group(); const hw = g.map.width / 2 + 1.1, mat = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.7 }), red = new THREE.MeshStandardMaterial({ color: 0xb8322a, roughness: 0.7, emissive: 0x5a120c }); m.gates = m.cps.map((c, k) => { const G = new THREE.Group(), end = k === m.cps.length - 1; for (const s of [-1, 1]) { for (let j = 0; j < 5; j++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 10), j % 2 ? mat : red); b.position.set(s * hw, 0.45 + j * 0.9, 0); G.add(b); } } const f = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.7, 0.08), end ? chequer() : red); f.position.y = 4.5; f.castShadow = true; const b = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, 4.2).translate(0, 2.1, 0), beamMat(end ? 0x46505c : 0x5a3c14)); b.name = 'beam'; G.add(f, b); G.position.set(c.x, c.y, c.z); G.rotation.y = c.yaw; m.group.add(G); return G; }); g.world.scene.add(m.group);
}
export class TrialMode {
  constructor(g) {
    this.g = g; this.id = 'trial'; const t = g.world.track, n = (this.n = 10); this.cps = Array.from({ length: n }, (_, k) => t.at(((k + 1) / n) * t.length % t.length)); this.i = 0; this.t = 0; this.state = 'count'; this.cd = 3.2; this.rec = []; this.splits = []; this.best = best.get(g.map.id, g.spec.id + g.rules); this.gd = best.ghost(g.map.id + g.rules);
    buildGates(this, g); this._mark();
    if (this.gd) { const c = (this.ghost = new Car(g.specOf(this.gd.car), 0)); c.group.visible = false; c.ready.then(() => { if (c.driver) c.driver.group.visible = false; /* without his own shader the man would stand upright through the roof */ c.group.traverse((o) => { if (o.isSprite) o.visible = false; if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; o.material = this.gm || (this.gm = new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending })); }); }); g.world.scene.add(c.group); }
  }
  _mark() { this.gates.forEach((q, k) => { q.visible = k === this.i || k === this.i + 1 || k === this.n - 1; q.getObjectByName('beam').visible = k === this.i; }); }
  get target() { const c = this.cps[this.i]; return c && { x: c.x, z: c.z, y: c.y }; }
  update(dt) {
    const g = this.g, ph = g.phys, p = g.car.group.position; if (this.state === 'count') { const a = Math.ceil(this.cd); this.cd -= dt; const b = Math.ceil(this.cd); g.locked = true; if (b !== a && b >= 0) { g.hud.big(b > 0 ? b : g.t.go); g.audio.count(b === 0); } if (this.cd <= 0) { this.state = 'run'; g.locked = false; } return; } if (this.state !== 'run') return;
    this.t += dt; const k = Math.floor(this.t * HZ); while (this.rec.length / 7 <= k) this.rec.push(p.x * 20, p.y * 20, p.z * 20, ph.q.x * 32000, ph.q.y * 32000, ph.q.z * 32000, ph.q.w * 32000);
    const c = this.cps[this.i], al = (p.x - c.x) * c.tx + (p.z - c.z) * c.tz, la = Math.abs((p.x - c.x) * c.tz - (p.z - c.z) * c.tx); if (this.pa !== undefined && this.pa < 0 && al >= 0 && al < 8 && la < g.map.width / 2 + 7) { this.pa = undefined; this.splits.push(this.t); const bs = this.best?.splits?.[this.i], df = bs ? this.t - bs : null; this.i++; if (this.i === this.n) return this._end(); this._mark(); g.audio.check(); g.hud.toast(`${g.t.cp} ${this.i}/${this.n}   ${fmt(this.t)}`, df === null ? '' : `${df < 0 ? '−' : '+'}${Math.abs(df).toFixed(2)} s`, df === null ? '' : df < 0 ? 'good' : 'bad'); } else this.pa = al;
    if (this.ghost) { const d = this.gd.d, f = this.t * HZ, a = Math.floor(f), o = this.ghost.group; if ((a + 2) * 7 > d.length) o.visible = false; else { o.visible = true; const u = f - a, i = a * 7, j = i + 7, q = new THREE.Quaternion(d[i + 3], d[i + 4], d[i + 5], d[i + 6]).normalize(), r = new THREE.Quaternion(d[j + 3], d[j + 4], d[j + 5], d[j + 6]).normalize(); o.position.set(d[i] + (d[j] - d[i]) * u, d[i + 1] + (d[j + 1] - d[i + 1]) * u, d[i + 2] + (d[j + 2] - d[i + 2]) * u).multiplyScalar(0.05); o.quaternion.copy(q).slerp(r, u); const dd = o.position.distanceTo(p); if (this.gm) this.gm.opacity = 0.18 * Math.min(1, Math.max(0, (dd - 2.5) / 5)); } }
  }
  _end() { const g = this.g; this.state = 'end'; this.gates.forEach((c, j) => { c.visible = j === this.n - 1; c.getObjectByName('beam').visible = false; }); /* the finish stays for the film */ const rec = !this.best || this.t < this.best.t; if (rec) try { localStorage.setItem(best.key(g.map.id, g.spec.id + g.rules), JSON.stringify({ t: this.t, splits: this.splits })); } catch { /* storage full */ } if (!this.gd || this.t < this.gd.t) try { localStorage.setItem(`np2:ghost:${g.map.id}${g.rules}`, JSON.stringify({ t: this.t, car: g.spec.id, d: enc(this.rec) })); } catch { /* storage full */ } g.audio.win(); g.finish({ time: this.t, record: rec, prev: this.best?.t }); }
  cargo() {}
  dispose() { this.group.removeFromParent(); this.ghost?.dispose(); }
}
