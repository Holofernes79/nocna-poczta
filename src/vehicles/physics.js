import * as THREE from 'three';
import { clamp, lerp } from '../util/math.js';

const G = 9.81, H = 1 / 240;
// mu = grip, rr = rolling resistance, slide = how much grip survives a full
// slide (high = progressive drift), bump = roughness amplitude in metres.
export const SURFACES = {
  asphalt: { mu: 1.28, rr: 0.013, slide: 0.86, bump: 0.0008, fx: 'smoke', mark: 1 },
  piasek: { mu: 1.14, rr: 0.016, slide: 0.88, bump: 0.0012, fx: 'dust', mark: 0.8 },
  bruk: { mu: 1.14, rr: 0.017, slide: 0.88, bump: 0.004, fx: 'dust', mark: 0.5 },
  bruk2: { mu: 1.15, rr: 0.016, slide: 0.87, bump: 0.0035, fx: 'dust', mark: 0.5 },
  brukMokry: { mu: 1.02, rr: 0.016, slide: 0.9, bump: 0.003, fx: 'spray', mark: 0.2 },
  snow: { mu: 0.84, rr: 0.022, slide: 0.95, bump: 0.002, fx: 'snow', mark: 1 },
  grass: { mu: 0.88, rr: 0.045, slide: 0.93, bump: 0.008, fx: 'dust', mark: 0.9 },
  sand: { mu: 0.84, rr: 0.06, slide: 0.95, bump: 0.005, fx: 'sand', mark: 1 },
  plaza: { mu: 1.05, rr: 0.018, slide: 0.88, bump: 0.003, fx: 'spray', mark: 0.2 },
  deski: { mu: 1.08, rr: 0.016, slide: 0.88, bump: 0.003, fx: 'none', mark: 0.3 },
  kaluza: { mu: 0.8, rr: 0.13, slide: 0.92, bump: 0.003, fx: 'none', mark: 0 }, // a puddle: slippery, and it drags
  water: { mu: 0.5, rr: 0.3, slide: 0.92, bump: 0.005, fx: 'spray', mark: 0 },
};

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion();

/** Rigid body on four raycast struts. Local axes: +Z ahead, +X left, +Y up. */
export class CarPhysics {
  constructor(spec, axles, world) {
    this.h = H; this.spec = spec; this.world = world; this.T = { ...spec.phys }; this.tune = { mass: 1, grip: 1, susp: 1 }; this.aid = { grip: 1, slide: 1, yaw: 1, tc: false };
    this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.f = new THREE.Vector3(); this.tq = new THREE.Vector3();
    this.R = new THREE.Matrix3(); this.up = new THREE.Vector3(0, 1, 0); this.fw = new THREE.Vector3(0, 0, 1); this.lf = new THREE.Vector3(1, 0, 0);
    this.in = { throttle: 0, brake: 0, steer: 0, hand: 0 }; this.steer = 0; this.gear = 1; this.rpm = 850; this.shift = 0; this.acc = 0; this.time = 0; this.g = new THREE.Vector3(); this.impact = 0; this.upset = 0; this.shove = 0; this.air = 0; this.hint = -1; this.speed = 0; this.slipA = 0; this.ext = 0;
    this.wheels = [0, 1, 2, 3].map((i) => ({ front: i < 2, side: i % 2 ? -1 : 1, x: ((i % 2 ? -1 : 1) * spec.tr) / 2, z: axles[i < 2 ? 0 : 1], comp: 0, prev: 0, load: 0, ground: false, slip: 0, slipLat: 0, bite: 0, spin: 0, omega: 0, surf: 'asphalt', n: new THREE.Vector3(0, 1, 0), c: new THREE.Vector3(), y: 0, bump: 0 }));
    this.setup();
  }

  setup() {
    const s = this.spec, t = this.T, m = (this.m = t.mass * this.tune.mass), wb = this.wheels[0].z - this.wheels[2].z;
    this.cgz = this.wheels[2].z + wb * t.cgf; this.cgy = t.cg; // CG in body space (origin on the ground)
    const W = s.W, L = s.L, Hh = s.H * 0.8; this.I = new THREE.Vector3((m / 12) * (Hh * Hh + L * L) * 0.95, (m / 12) * (W * W + L * L) * 0.98, (m / 12) * (W * W + Hh * Hh) * 1.15);
    const lf = t.cgf, F = [lf, lf, 1 - lf, 1 - lf];
    this.wheels.forEach((w, i) => { const mc = (m * F[i]) / 2, f = (1.15 + t.freq * 0.72) * this.tune.susp * (i < 2 ? 1 : 1.08), k = mc * (2 * Math.PI * f) ** 2; w.mc = mc; w.k = k; w.cd = 2 * (0.3 + t.zeta * 0.7) * Math.sqrt(k * mc); w.stat = (mc * G) / k; w.bumpT = w.stat + 0.05; w.droop = 0.075; }); // stat = static compression
    this.rc = this.cgy - Math.min(this.cgy * 0.5, (0.5 * s.tr * 0.5) / (1.28 * t.mu)); // lever of the side force: tall vans lean but stay on their wheels
    this.arbK = [this.wheels[0].k * t.arb * 0.9, this.wheels[2].k * t.arb * 0.45];
    const vmax = t.vmax / 3.6, r = s.wr; this.redline = s.snd === 'dwusuw' ? 5200 : s.snd === 'r2' ? 5600 : s.snd === 'r4' ? 6200 : 4600; this.idle = s.snd === 'diesel' ? 720 : 850;
    this.ratios = [3.7, 2.15, 1.42, 1.0].map((g) => g * ((this.redline * 0.97 * Math.PI) / 30 / (vmax / r)));
    this.vRev = clamp(t.vmax * 0.36, 42, 56) / 3.6; this.rRev = ((this.redline * 0.94 * Math.PI) / 30 / this.vRev) * r; // one reverse gear, good for 42 to 56 km/h
    this.tMax = ((t.P * 1000) / ((this.redline * 0.88 * Math.PI) / 30)) * 1.7; // peak torque that gives P near the red line
    const Fv = (this.torque(this.redline * 0.96) * this.ratios[3]) / r; this.cd = Math.max((Fv - m * G * 0.013) / (vmax * vmax), 0.2);
  }
  torque(rpm) { const x = rpm / this.redline; return this.tMax * (x < 0.5 ? 0.72 + 0.56 * x : x < 0.72 ? 1 : 1 - (x - 0.72) ** 2 * 3.2) * (x > 1.0 ? Math.max(0, 1 - (x - 1) * 18) : 1); }

  place(x, z, yaw) {
    const T = this.world.terrain, y = T.groundAt(x, z); this.q.setFromAxisAngle(v1.set(0, 1, 0), yaw); // sit on the slope
    const n = T.normalAt(x, z, v2); q1.setFromUnitVectors(v1.set(0, 1, 0), n); this.q.premultiply(q1); this._axes();
    this.rolled = false; this.p.set(x, y, z).addScaledVector(this.up, this.cgy + 0.02).addScaledVector(this.fw, this.cgz); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.steer = 0; this.gear = 1; this.rev = 0; this.acc = 0; this.hint = -1; this.flip = 0; for (const w of this.wheels) { w.comp = w.prev = w.stat; w.omega = 0; w.slip = 0; } this.upset = this.shove = 0; this.pit = false; this.prevV = null; this.g.set(0, 0, 0); for (let i = 0; i < 90; i++) this._sub(true); this.v.set(0, 0, 0); this.w.set(0, 0, 0);
  }
  _axes() { this.up.set(0, 1, 0).applyQuaternion(this.q); this.fw.set(0, 0, 1).applyQuaternion(this.q); this.lf.set(1, 0, 0).applyQuaternion(this.q); }

  step(dt) {
    if (this.rb) { // Rapier has already moved the body this frame (game/loose.js): only the gauges and the wheels are left
      const k = 1 - Math.exp(-dt * 14), a = v3.copy(this.v).sub(this.v0).divideScalar(Math.max(dt, 1e-3)); this.g.x += (a.dot(this.lf) / G - this.g.x) * k; this.g.y += (a.y / G - this.g.y) * k; this.g.z += (a.dot(this.fw) / G - this.g.z) * k; this.impact = this.blow; this._post(dt); return;
    }
    this._run(dt);
  }
  _run(dt) { this.acc = Math.min(this.acc + dt, 0.1); this.impact = 0; const v0 = v3.copy(this.v).clone(); let n = 0; while (this.acc >= this.h) { this._sub(false); this.acc -= this.h; n++; } if (n) { const a = v0.sub(this.v).multiplyScalar(-1 / (n * this.h)); const k = 1 - Math.exp(-dt * 14); this.g.x += (a.dot(this.lf) / G - this.g.x) * k; this.g.y += ((a.y + 0) / G - this.g.y) * k; this.g.z += (a.dot(this.fw) / G - this.g.z) * k; } this._post(dt); }

  _force(F, r) { this.f.add(F); this.tq.add(v3.crossVectors(r, F)); }

  _sub(settle) {
    const { T: t, m, world: { terrain }, wheels } = this, I = this.in, dt = this.h; this.time += dt; this._axes(); const { up, fw, lf } = this; this.f.set(0, -m * G, 0); this.tq.set(0, 0, 0);
    const vF = this.v.dot(fw), vL = this.v.dot(lf), sp = Math.abs(vF), spd = this.v.length(); this.speed = vF; this.slipA = spd > 2 ? Math.atan2(vL, Math.max(sp, 0.5)) : 0;
    // --- steering: speed-dependent lock with help into a slide
    const surf = SURFACES[wheels[0].surf], muF = surf.mu * t.mu, wb = wheels[0].z - wheels[2].z, lock = (t.lock * Math.PI) / 180, lim = Math.min(lock, Math.atan((wb * muF * G * 1.12) / Math.max(spd * spd, 1)) + 0.1 + 0.04 * (1.3 - surf.mu)), slideAssist = clamp(this.slipA * Math.sign(vF || 1), -0.5, 0.5) * (sp > 5 ? 0.62 : 0) * this.aid.slide;
    const up1 = Math.min(1, this.upset * 2.2), calm = 1 - up1; /* 1 = the tail has been knocked loose by another car: no helping hand until it passes */
    const target = clamp(I.steer * lim + slideAssist * calm, -lock, lock), rate = (Math.abs(target) < Math.abs(this.steer) ? 7.5 : 4.6) * (this.analog ? 1.6 : 1) * (this.aid.steer || 1); this.steer += clamp(target - this.steer, -rate * dt, rate * dt);

    // --- engine, gearbox
    let dw = t.drive === 'awd' ? [0, 1, 2, 3] : t.drive === 'fwd' ? [0, 1] : [2, 3]; let thr = I.throttle, brk = I.brake, rev = this.gear < 0; if (this.clutch) { this.gear = 1; rev = false; }
    if (this.clutch) { /* held on the clutch: no gear, no reverse */ } else if (vF < 1.2 && brk > 0.1 && thr < 0.1) { if (vF < 0.4 || rev) rev = true; } else if (thr > 0.1 && vF > -1.5) rev = false; if (rev) { if (this.gear > 0) this.gear = -1; const a = thr; thr = vF < 0.6 ? brk : 0; brk = a; if (thr < 0.05 && a > 0.1 && vF > -0.8) { this.gear = 1; } } else if (this.gear < 0) this.gear = 1; if (this.gear < 0) dw = [0, 1, 2, 3]; /* backing out should be quick: all four wheels pull */
    const wr = this.spec.wr, om = sp / wr; let gi = Math.max(0, this.gear - 1), ratio = this.gear < 0 ? this.rRev : this.ratios[gi]; let rpm = Math.max((om * ratio * 30) / Math.PI, this.idle); if (this.gear > 0) { const drv = dw.some((i) => wheels[i].spin > 0.3); if (this.shift > 0) this.shift -= dt; else if (rpm > this.redline * (0.62 + 0.3 * thr) && this.gear < 4 && !drv) { this.gear++; this.shift = 0.28; } else if (this.gear > 1) { const lower = (om * this.ratios[gi - 1] * 30) / Math.PI; if (lower < this.redline * (0.4 + 0.34 * thr)) { this.gear--; this.shift = 0.16; } } gi = this.gear - 1; ratio = this.ratios[gi]; rpm = Math.max((om * ratio * 30) / Math.PI, this.idle); }
    if (this.clutch) { this.cut = (this.cut || 0) - dt; if (this.rev > this.redline * 1.0) this.cut = 0.07; const up = this.cut > 0 ? 0 : thr, to = this.idle + up * this.redline * 1.08; this.rev = (this.rev || this.idle) + (to - (this.rev || this.idle)) * Math.min(1, dt * (up > 0.05 ? 3.6 : 2.4)); } else if (this.rev) { this.rev += (this.idle - this.rev) * Math.min(1, dt * 1.5); if (thr < 0.1 || this.rev < rpm || this.gear !== 1) this.rev = 0; } // revs held on the grid go into the start and fade within a second
    const launch = Math.max(rpm, this.idle + thr * this.redline * 0.42, this.rev || 0), eng = this.shift > 0 || this.clutch ? 0 : this.torque(launch) * thr; let Fd = (eng * ratio * 0.9) / wr; if (this.gear < 0) Fd = -Math.min((eng * this.ratios[0] * 0.9) / wr, (t.P * 1300 * thr) / Math.max(sp, 1)) * clamp((this.vRev - sp) / 1.5, 0, 1) * 0.8; const coast = thr < 0.05 && this.gear > 0 && sp > 1 ? -Math.sign(vF) * m * 0.32 * (ratio / this.ratios[0] + 0.75) : 0;
    const spin = Math.max(...dw.map((i) => wheels[i].spin)); if (this.clutch) this.rpm = this.rev; else this.rpm += (Math.min(launch * (1 + spin * 0.35), this.redline * 1.02) - this.rpm) * Math.min(1, dt * (this.shift > 0 ? 9 : 16)); this.thr = thr; this.brk = brk;

    // --- struts
    let grounded = 0; this.stick = 0;
    for (const w of wheels) {
      w.c.set(w.x, 0, w.z - this.cgz).applyQuaternion(this.q); w.c.y = w.c.y; // vector from CG to wheel, at CG height
      const ax = this.p.x + w.c.x, az = this.p.z + w.c.z, ay = this.p.y + w.c.y - this.cgy * up.y; // body-floor point above the contact
      // contact patch lies straight below along the body's down axis
      let gy = terrain.groundAt(ax - up.x * this.cgy * 1, az - up.z * this.cgy * 1, this.p.y); w.gx = ax - up.x * this.cgy; w.gz = az - up.z * this.cgy; w.gy = gy;
      if (this.tick % 4 === 0 || settle) { w.surf = terrain.surfaceAt(w.gx, w.gz); terrain.normalAt(w.gx, w.gz, w.n); }
      const S = SURFACES[w.surf]; w.bump = settle ? 0 : S.bump * Math.min(1, sp / 6) * (Math.sin(w.gx * 9.1 + w.gz * 3.7) * 0.5 + Math.sin(w.gx * 2.3 - w.gz * 5.9 + w.side) * 0.5); gy += w.bump;
      const comp = w.stat + (gy - ay) / Math.max(up.y, 0.4); w.prev = w.comp; w.comp = comp; w.ground = comp > 0 - w.droop && up.y > 0.25 && !this.rolled; w.gap = -comp;
    }
    for (let a = 0; a < 2; a++) { const L = wheels[a * 2], R = wheels[a * 2 + 1], d = (clamp(L.comp, 0, 1) - clamp(R.comp, 0, 1)) * this.arbK[a]; L.arb = d; R.arb = -d; }
    for (const [i, w] of wheels.entries()) {
      w.load = 0; if (!w.ground) { w.slip *= 0.99; w.bite = 0; w.spin *= 0.98; if (up.y > 0.4 && w.gap < 0.5 && !this.rolled) this.stick++; continue; }
      const cv = clamp((w.comp - w.prev) / dt, -3, 3); let N = w.k * Math.max(w.comp, 0) + w.cd * (cv > 0 ? 0.85 : 1.25) * cv + w.arb; const over = w.comp - w.bumpT; if (over > 0) N += over * w.k * 9 + Math.max(cv, 0) * w.cd * 2.4; N = clamp(N, 0, w.mc * G * 7); if (w.comp <= 0) N = Math.min(N, w.mc * G * 0.2); w.load = N; grounded++;
      const n = w.n; v1.set(w.gx - this.p.x, w.gy - this.p.y, w.gz - this.p.z); const rx = v1.clone(); this._force(v2.copy(up).multiplyScalar(N * 0.35).addScaledVector(n, N * 0.65), rx); if (N < 1) { w.bite = 0; continue; }
      // tyre frame on the ground
      const st = w.front ? this.steer : 0, cs = Math.cos(st), sn = Math.sin(st), F = v1.copy(fw).multiplyScalar(cs).addScaledVector(lf, sn); F.addScaledVector(n, -F.dot(n)).normalize(); const fx = F.x, fy = F.y, fz = F.z, L = v2.crossVectors(n, F), lx = L.x, ly = L.y, lz = L.z;
      const wx = this.w.y * rx.z - this.w.z * rx.y, wy = this.w.z * rx.x - this.w.x * rx.z, wz = this.w.x * rx.y - this.w.y * rx.x, px = this.v.x + wx, py = this.v.y + wy, pz = this.v.z + wz, vx = px * fx + py * fy + pz * fz, vy = px * lx + py * ly + pz * lz;
      const S = SURFACES[w.surf], wet = this.wet && S.fx !== 'snow' ? 0.8 : 1, k = (w.front ? 1 : 1 - 0.66 * up1) * this.tune.grip * this.aid.grip * t.mu * S.mu * (w.surf === 'brukMokry' ? 1 : wet) * (t.surf[w.surf === 'bruk2' || w.surf === 'brukMokry' ? 'bruk' : w.surf === 'piasek' ? 'asphalt' : w.surf] || 1), nl = N / (w.mc * G), cap = k * N * (1.06 - 0.06 * nl); // load sensitivity
      // longitudinal demand
      let Fx = 0; if (dw.includes(i)) Fx += (Fd + coast) / dw.length; if (this.aid.tc && thr > 0.1 && brk < 0.1) Fx = clamp(Fx, -cap * 0.93, cap * 0.93); /* traction control */ const bias = w.front ? 0.62 : 0.38, bmax = m * G * 1.75 * (0.6 + 0.4 * t.brake) * brk * bias / 2; let hold = 0; if (brk > 0) hold += bmax; const lock1 = !w.front && I.hand > 0.1; if (lock1) hold += cap * 0.95; hold += S.rr * N * (sp > 0.2 ? 1 : 0.4) + (thr < 0.02 && sp < 0.6 && !settle ? N * 0.5 : 0); if (settle) hold = cap; const need = (Math.abs(vx) * w.mc) / dt * 0.55; Fx += -Math.sign(vx) * Math.min(hold, need);
      const dem = Math.abs(Fx) / Math.max(cap, 1); let lock2 = 0; w.spin += (((dw.includes(i) && dem > 1 && thr > 0.1 ? clamp((dem - 1) * 0.9, 0, 1) : 0)) - w.spin) * 0.06; if (dem > 0.98) { const pw = thr > 0.1 && brk < 0.1; Fx = Math.sign(Fx) * cap * (pw ? lerp(0.96, 0.86, clamp(dem - 1, 0, 1)) : 0.94); lock2 = pw ? clamp(dem - 1, 0, 1) : 0; }
      // lateral: slip-angle curve, progressive past the peak, friction circle
      const den = Math.max(Math.abs(vx), 1.6), al = Math.atan2(vy, den), pk = 0.12 + Math.max(0, 1.28 - S.mu) * 0.09, x = Math.abs(al) / pk, curve = x < 1 ? Math.sin((x * Math.PI) / 2) ** 0.92 : lerp(1, S.slide, Math.min(1, (x - 1) / 3.2)); const room = Math.sqrt(Math.max(1 - (Fx / Math.max(cap, 1)) ** 2, 0.09)); let lat = cap * curve * (lock1 ? 0.5 : room) * (1 - 0.25 * lock2); lat = Math.min(lat, (Math.abs(vy) * w.mc) / dt * 0.5); const Fy = -Math.sign(vy) * lat;
      w.slipLat = Math.abs(vy); w.slip = clamp(Math.max(x - 0.9, 0) * 0.5 * Math.min(1, sp / 4) + w.spin * 0.9 + (lock1 && sp > 2 ? 0.8 : 0) + (brk > 0.5 && dem > 1 && sp > 6 ? 0.35 : 0), 0, 1); w.lock = lock1; w.bite += (((brk > 0.25 || lock1) && sp > 0.8 ? clamp((dem - 0.82) * 3, 0, 1) : 0) - w.bite) * Math.min(1, dt * 14); /* how hard the brakes drag the tyre: only for the ear */
      // tall cars: part of the side force acts near the roll centre, not at the tarmac
      const rc = this.rc; v3.set(0, 0, 0); const FX = fx * Fx + lx * Fy, FY = fy * Fx + ly * Fy, FZ = fz * Fx + lz * Fy; this.f.x += FX; this.f.y += FY; this.f.z += FZ; const RY = rx.y + rc; this.tq.x += RY * FZ - rx.z * FY; this.tq.y += rx.z * FX - rx.x * FZ; this.tq.z += rx.x * FY - RY * FX;
    }
    this.grounded = grounded; this.air = grounded ? 0 : this.air + dt; this.tick = (this.tick || 0) + 1;
    // aero, and a gentle pull that keeps the wheels on the road over crests
    this.f.addScaledVector(this.v, -this.cd * spd); if (grounded < 4 && this.stick) this.f.y -= m * G * 0.55 * this.stick / 4; this.f.y -= m * 0.0016 * spd * spd * (up.y > 0.7 ? 1 : 0);
    const yawV = this.w.dot(up);
    if (grounded > 1 && spd > 2 && vF > 0) { // rally helper: the nose follows the wheel at once, a slide holds at a readable angle and comes back by itself
      const want = clamp((vF * Math.tan(this.steer - slideAssist)) / wb, -(muF * G * 1.2) / spd, (muF * G * 1.2) / spd), hb = I.hand > 0.1, sl = this.slipA, over = Math.max(0, Math.abs(sl) - (hb ? 0.75 : 0.42)) * Math.sign(sl); let yt = (want * (hb ? 1.7 : 1) - yawV) * (hb ? 2.2 : 3.4) + over * 16;
      yt = clamp(yt, -7, 7) * Math.min(1, spd / 8) * (grounded / 4) * this.aid.yaw * calm; this.tq.addScaledVector(up, yt * this.I.y);
    } else if (grounded > 1 && vF < -2 && this.gear < 0) { // the same backwards, where a steered front axle would otherwise swing the car round
      const lim2 = (muF * G * 0.9) / spd; this.tq.addScaledVector(up, clamp((clamp((vF * Math.tan(this.steer)) / wb, -lim2, lim2) - yawV) * 5, -7, 7) * Math.min(1, spd / 6) * (grounded / 4) * this.aid.yaw * calm * this.I.y);
    } if (grounded > 1) this.tq.addScaledVector(up, -yawV * this.I.y * (I.hand > 0.1 ? 0.35 : 1.0) * (1 - 0.8 * up1) * (0.5 + 0.5 * Math.max(0, 1.28 - surf.mu))); if (!grounded) this.tq.addScaledVector(this.w, -m * 1.2);
    // --- integrate
    this.v.addScaledVector(this.f, dt / m); const L = v1.copy(this.tq).applyQuaternion(q1.copy(this.q).invert()), wl = v2.copy(this.w).applyQuaternion(q1); L.x -= wl.y * wl.z * (this.I.z - this.I.y); L.y -= wl.z * wl.x * (this.I.x - this.I.z); L.z -= wl.x * wl.y * (this.I.y - this.I.x); wl.x += (L.x / this.I.x) * dt; wl.y += (L.y / this.I.y) * dt; wl.z += (L.z / this.I.z) * dt; wl.x *= 0.9995; wl.z *= 0.9992; this.w.copy(wl).applyQuaternion(this.q); if (this.w.lengthSq() > 64) this.w.setLength(8);
    this.p.addScaledVector(this.v, dt); const w = this.w; q1.set(w.x * dt * 0.5, w.y * dt * 0.5, w.z * dt * 0.5, 0).multiply(this.q); this.q.x += q1.x; this.q.y += q1.y; this.q.z += q1.z; this.q.w += q1.w; this.q.normalize();
    if (!settle) { if (!this.rolled) this._hull(); if (this.tick % 2 === 0) { if (this.rb) this._edge(); else this._collide(); } }
  }

  _hull() { // body corners against the ground (steep banks, roll-over)
    const s = this.spec, g = this.world.terrain, hw = s.W * 0.46, L = s.L * 0.47; if (this.up.y > 0.93 && this.wheels.every((w) => w.comp < w.bumpT + 0.05)) return;
    for (const y of [0.24, s.H - 0.05]) for (const x of [-hw, hw]) for (const z of [-L, L]) { v1.set(x, y - this.cgy, z - this.cgz).applyQuaternion(this.q); const gx = this.p.x + v1.x, gz = this.p.z + v1.z, pen = g.groundAt(gx, gz, this.p.y) - (this.p.y + v1.y); if (pen <= 0) continue; const r = v1.clone(), vel = v2.crossVectors(this.w, r).add(this.v), n = g.normalAt(gx, gz, new THREE.Vector3(), this.p.y), vn = vel.dot(n), P = Math.min(pen * this.m * 260 - vn * this.m * 5, this.m * 60); if (P <= 0) continue; const tan = vel.clone().addScaledVector(n, -vn), tl = tan.length(), F = n.clone().multiplyScalar(P); if (tl > 0.05) F.addScaledVector(tan, (-P * 0.4) / tl); this.v.addScaledVector(F, this.h / this.m); const Lq = r.clone().cross(F).applyQuaternion(q1.copy(this.q).invert()); Lq.set((Lq.x / this.I.x) * this.h, (Lq.y / this.I.y) * this.h, (Lq.z / this.I.z) * this.h).applyQuaternion(this.q); this.w.add(Lq); }
  }

  _collide() { // three circles along the car against static props
    const s = this.spec, r = s.W * 0.5, ex = s.L / 2 - r, W = this.world;
    for (const z of [ex, 0, -ex]) {
      v1.set(0, 0, z - this.cgz).applyQuaternion(this.q); const cx = this.p.x + v1.x, cz = this.p.z + v1.z, cy = this.p.y - this.cgy;
      for (const o of W.colliders.near(cx, cz)) {
        if (cy > o.y + o.h || cy + s.H < o.y) continue; let nx, nz, pen;
        if (o.t === 0) { nx = cx - o.x; nz = cz - o.z; const d = Math.hypot(nx, nz); pen = r + o.r - d; if (pen <= 0) continue; nx /= d || 1; nz /= d || 1; } else { const dx = cx - o.x, dz = cz - o.z, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, qx = clamp(lx, -o.hw, o.hw), qz = clamp(lz, -o.hd, o.hd); let ax = lx - qx, az = lz - qz, d = Math.hypot(ax, az); if (d < 1e-4) { if (o.hw - Math.abs(lx) < o.hd - Math.abs(lz)) { ax = Math.sign(lx) || 1; az = 0; pen = r + o.hw - Math.abs(lx); } else { ax = 0; az = Math.sign(lz) || 1; pen = r + o.hd - Math.abs(lz); } } else { pen = r - d; if (pen <= 0) continue; ax /= d; az /= d; } nx = ax * o.c + az * o.s; nz = -ax * o.s + az * o.c; }
        this._hit(nx, nz, pen, v1.x - nx * r, v1.z - nz * r);
      }
    }
    this._edge();
  }
  _edge() { // the end of the world
    const T = this.world.terrain, M = 14; let nx = 0, nz = 0, pen = 0; if (this.p.x < T.x0 + M) { nx = 1; pen = T.x0 + M - this.p.x; } else if (this.p.x > T.x1 - M) { nx = -1; pen = this.p.x - T.x1 + M; } else if (this.p.z < T.z0 + M) { nz = 1; pen = T.z0 + M - this.p.z; } else if (this.p.z > T.z1 - M) { nz = -1; pen = this.p.z - T.z1 + M; } if (pen > 0) this._hit(nx, nz, pen, 0, 0);
  }
  _hit(nx, nz, pen, rx, rz) {
    this.p.x += nx * Math.min(pen, 0.25); this.p.z += nz * Math.min(pen, 0.25); const vx = this.v.x + this.w.y * rz, vz = this.v.z - this.w.y * rx, vn = vx * nx + vz * nz; if (vn >= 0) return; const rn = rz * nx - rx * nz, im = 1 / (1 / this.m + (rn * rn) / this.I.y), j = -vn * 1.12 * im, tx = -nz, tz = nx, vt = vx * tx + vz * tz, jt = clamp(-vt * im * 0.6, -j * 0.22, j * 0.22);
    const ix = nx * j + tx * jt, iz = nz * j + tz * jt; this.v.x += ix / this.m; this.v.z += iz / this.m; this.w.y += (rz * ix - rx * iz) / this.I.y; this.impact = Math.max(this.impact, -vn);
  }

  _post(dt) {
    const wr = this.spec.wr; let spin = 0; for (const w of this.wheels) { const target = w.lock ? 0 : (this.speed / wr) * (1 + w.spin * 1.6) + (w.spin > 0.05 ? Math.sign(this.gear) * w.spin * 14 : 0); w.omega += (target - w.omega) * Math.min(1, dt * 18); w.rot = ((w.rot || 0) + w.omega * dt) % (Math.PI * 2); spin += w.omega; }
    this.flip = this.up.y < 0.35 || this.rolled ? (this.flip || 0) + dt * (this.rb && (this.w.lengthSq() > 2 || this.v.lengthSq() > 12) ? 0.25 : 1) : 0; /* let a car that still rolls finish its roll */
  }

  /** Writes the pose to the visual car. Wheels are set from the ground itself. */
  apply(car) {
    v1.set(0, this.cgy, this.cgz).applyQuaternion(this.q); car.group.position.copy(this.p).sub(v1); car.group.quaternion.copy(this.q); const wr = this.spec.wr, T = this.world.terrain;
    this.wheels.forEach((w, i) => {
      const o = car.wheels[i]; if (!o) return; const rx = w.x, rz = w.z; let y = 0; // iterate the hub height so that the tyre just touches
      v2.set(rx, 0, rz).applyQuaternion(this.q).add(car.group.position); const gy = T.groundAt(v2.x, v2.z, this.p.y), n = Math.max(0.5, this.up.y); y = (gy - v2.y) / n; const slope = w.n.dot(this.up); y += wr * (1 / Math.max(slope, 0.75) - 1); y = clamp(y, -0.12, 0.09); w.gapV = (gy - v2.y) / n - y; o.position.set(o.rest.x, wr + y, o.rest.z); o.rotation.y = w.front ? this.steer : 0; const a = w.rot || 0; if (o.axis === 'z') o.spin.rotation.z = -a; else o.spin.rotation.x = a * (o.dir || 1);
    });
  }
}
