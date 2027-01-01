// Physical model of tyres and body noise, computed sample by sample in an AudioWorklet (see audio.js). Engines are elsewhere: src/engine-sim.
// This file must stay free of imports.
class TyreCore {
  constructor(sr, seed = 12345) { this.sr = sr; this.seed = seed; this.p = { v: 0, surf: 0, slip: 0, bite: 0, wet: 0, rattle: 0.3 }; this.v = 0; this.slip = 0; this.bite = 0; this.r = this.road(); }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) | 0; return this.seed / 2147483648; }
  /** two-pole band-pass, unity gain at the peak */
  bp(f, q) { const w = (2 * Math.PI * Math.min(f, this.sr * 0.45)) / this.sr, a = Math.sin(w) / (2 * q), n = 1 + a; return { b: a / n, a1: (-2 * Math.cos(w)) / n, a2: (1 - a) / n, x1: 0, x2: 0, y1: 0, y2: 0, run(x) { const y = this.b * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; } }; }
  road() { return { a: this.bp(180, 0.7), b: this.bp(900, 0.8), sq: [this.bp(820, 16), this.bp(1130, 18), this.bp(1610, 14)], st: [this.bp(1700, 5), this.bp(3100, 6), this.bp(640, 4)], ra: [this.bp(310, 9), this.bp(545, 11), this.bp(1240, 13)], l1: 0, l2: 0, next: 0, stone: 0, hitE: 0, rattle: 0, w: 0, br: 0, sh: 0, sn: this.bp(2100, 1.4), hp: 0, imp: 0, q1: 0, q2: 0.4, j1: 0, j2: 0, am: 0, bb: this.bp(1500, 1.1), gr: this.bp(420, 1) }; }
  render(out, n) { const p = this.p, dt = 1 / this.sr, kv = 1 - Math.exp(-dt / 0.06); for (let i = 0; i < n; i++) { this.v += (p.v - this.v) * kv; this.slip += (p.slip - this.slip) * kv; this.bite += ((p.bite || 0) - this.bite) * kv; out[i] = this.tyre(dt); } }
  /** Tyres under hard braking. On tarmac two of them howl a little apart, the tread letting go and gripping again; on loose ground they plough. */
  brake(dt, nz, s) {
    const r = this.r, v = this.v, k = this.bite * Math.min(1, v / 2.5), n2 = this.rnd(); if (s > 1) return (r.gr.run(nz * (0.5 + r.stone)) * 1.5 + r.bb.run(n2) * 0.55) * k * Math.min(1, v / 7) * (s === 2 ? 0.8 : 1);
    r.j1 += (nz - r.j1) * 0.004; r.j2 += (n2 - r.j2) * 0.003; r.am += (n2 - r.am) * 0.012; const f = (690 + Math.min(v, 38) * 9) * (0.93 + 0.07 * k); r.q1 += f * (1 + r.j1 * 1.1) * dt; r.q2 += f * 1.083 * (1 + r.j2 * 1.1) * dt; if (r.q1 > 1) r.q1 -= 1; if (r.q2 > 1) r.q2 -= 1;
    const a = 6.28319 * r.q1, b = 6.28319 * r.q2, t = Math.sin(a + 0.8 * Math.sin(a)) + 0.3 * Math.sin(2 * a) + 0.85 * Math.sin(b + 0.8 * Math.sin(b)) + 0.2 * Math.sin(3 * b); return (t * 0.3 * (1 + r.am * 4) * (this.p.wet ? 0.2 : s === 1 ? 0.5 : 1) + r.bb.run(nz) * (this.p.wet ? 0.9 : 0.5)) * k;
  }
  /** surf: 0 asphalt, 1 cobbles or planks, 2 snow, 3 sand, gravel or grass */
  tyre(dt) {
    const r = this.r, p = this.p, v = this.v, sl = this.slip, nz = this.rnd(), s = p.surf, air = p.air ? 0 : 1; r.br += (nz - r.br) * 0.035; let y = 0; const u = Math.min(1, v / 28);
    if (v > 0.15 && air) {
      if (s === 0) y += r.a.run(r.br * 6) * u * 0.9 + r.b.run(nz) * u * u * 0.3;
      else if (s === 1) { r.next -= v * dt; if (r.next <= 0) { r.next = 0.1 + Math.abs(this.rnd()) * 0.09; r.hitE = 0.5 + Math.abs(this.rnd()) * 0.8; } r.hitE *= 1 - dt * 190; y += r.a.run(r.hitE * 1.5 + r.br * 3) * Math.min(1, v / 11) * 1.25 + r.b.run(r.hitE * nz) * u * 0.8; }
      else if (s === 2) { r.next -= v * dt; if (r.next <= 0) { r.next = 0.012 + Math.abs(this.rnd()) * 0.03; r.stone = 0.3 + Math.abs(this.rnd()); } r.stone *= 1 - dt * 420; y += r.sn.run(nz * r.stone) * Math.min(1, v / 6) * (0.8 + sl * 0.9) * 0.85 + r.a.run(r.br * 5) * u * 0.6; }
      else { r.next -= (v + sl * 6) * dt; if (r.next <= 0) { r.next = 0.02 + Math.abs(this.rnd()) * 0.12; r.stone = Math.abs(this.rnd()) ** 2 * 1.6; } r.stone *= 1 - dt * 900; const e = r.stone * nz * 2.2; y += (r.st[0].run(e) + r.st[1].run(e) * 0.7 + r.st[2].run(e)) * Math.min(1, v / 7) * 0.75 + r.b.run(nz) * Math.min(1, v / 14) * (0.22 + sl * 0.3) + r.a.run(r.br * 5) * u * 0.7; }
      // Plain rolling is only a soft rumble far under the engine. The stones, the snow and the joints of the cobbles used to come through at 2-3 kHz, where the engine has next to nothing,
      // and were heard as hiss and crackle as soon as the car moved. They are left for a real slide.
      r.l1 += (y - r.l1) * 0.05; r.l2 += (r.l1 - r.l2) * 0.05; y = (r.l2 * (s === 1 ? 0.18 : 0.3) + y * Math.min(1, Math.max(0, sl - 0.45) * 1.6) * (s > 1 ? 0.12 : 0.22)) * (p.roll ?? 1);
      if (p.wet && s !== 2) { r.hp += (nz - r.hp) * 0.3; y += (nz - r.hp) * Math.min(1, v / 18) * 0.02 * (p.roll ?? 1); }
      // squeal: rubber sticking and slipping, only where there is something to grip
      const q = Math.max(0, sl - 0.32) * 1.5, k = (s === 0 ? 1 : s === 1 ? 0.35 : 0) * (p.wet ? 0.25 : 1) * Math.min(1, v / 5) * Math.min(1, q); if (k > 0.002) { r.w += (nz - r.w) * 0.0012; r.sh += (850 + sl * 130 + v * 4) * (1 + r.w * 3) * dt; if (r.sh > 1) r.sh -= 1; const e = nz * 0.9 + (r.sh * 2 - 1) * 0.22; /* saw: stick, slip */ y += (r.sq[0].run(e) * 1.5 + r.sq[1].run(e) + r.sq[2].run(e) * 0.5) * k * 1.7; } if (this.bite > 0.004) y += this.brake(dt, nz, s);
      if (s !== 1 && sl > 0.3) y += r.b.run(nz) * Math.min(1, sl - 0.3) * Math.min(1, v / 6) * (s === 0 ? 0.35 : 0.12);
    }
    if (p.imp > 0) { r.rattle = Math.max(r.rattle, p.imp); r.imp = p.imp; p.imp = 0; } if (r.rattle > 0.002) { r.rattle *= 1 - dt * 14; const e = r.rattle * nz * (Math.abs(nz) > 0.6 ? 1.6 : 0.2) * p.rattle; y += (r.ra[0].run(e) + r.ra[1].run(e) + r.ra[2].run(e) * 0.7) * 1.1; }
    return Math.tanh(y * 0.8);
  }
}
/* the comment keeps the single-file check calm: this text is also embedded as a string */ export { TyreCore };
