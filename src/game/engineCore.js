// Physical model of the car sound, computed sample by sample. It runs in an AudioWorklet (see audio.js) and in node for tests,
// so this file must stay free of imports. No recordings but one (see `sample`): every bang of every cylinder travels down a simulated exhaust.
// Characters were tuned by comparing spectra with recordings of real cars (Fiat 126p, FSO, Trabant, UAZ-469, Mercedes 180D).
const VOICES = {
  // cyl, turns per cycle, header lengths (m), pipe (m), reflection, silencer cut-off (Hz), pulse width (part of a cycle), roughness
  r4: { cyl: 4, turns: 2, amp: [1, 0.9, 0.96, 1.05], hdr: [0.34, 0.5, 0.52, 0.38], pipe: 3.1, refl: 0.58, cut: 2600, w: 0.05, rough: 0.12, form: [[118, 1.6, 0.8], [305, 3.2, 1.5], [720, 2.5, 0.7]], drive: 1.7, hiss: 0.9, intake: [215, 2.2, 0.8], tick: 0.3, tickF: 3100, fan: 0.036, knock: 0, gain: 1, bay: 1 },
  r2: { cyl: 2, turns: 2, amp: [1, 0.78], hdr: [0.28, 0.4], pipe: 1.5, refl: 0.66, cut: 2900, w: 0.045, rough: 0.2, form: [[104, 2, 1.1], [195, 2, 2.6], [760, 2, 2.6]], drive: 2.1, hiss: 0.9, intake: [330, 2.4, 0.7], tick: 0.6, tickF: 2700, fan: 0.15, knock: 0.1, gain: 1, bay: 1.15 },
  dwusuw: { cyl: 3, turns: 1, amp: [1, 0.84, 0.93], hdr: [0.3, 0.42, 0.55], pipe: 2.3, refl: 0.7, cut: 5200, w: 0.09, rough: 0.3, form: [[240, 2, 0.9], [560, 3.4, 1.8], [1180, 1.4, 1.5]], drive: 2.4, hiss: 1.5, hp: 90, intake: [420, 2, 0.9], tick: 0.12, tickF: 3600, fan: 0.03, knock: 0.05, four: 0.3, wheel: 1, gain: 0.95, bay: 0.9 },
  dolny: { cyl: 4, turns: 2, amp: [1, 0.86, 0.92, 1.04], hdr: [0.45, 0.62, 0.66, 0.5], pipe: 3.6, refl: 0.6, cut: 1300, w: 0.075, rough: 0.16, form: [[66, 1.8, 1.5], [150, 2.2, 1.0], [410, 2.4, 0.7]], drive: 1.6, hiss: 0.6, intake: [165, 2, 0.9], tick: 0.34, tickF: 2100, fan: 0.12, knock: 0, gain: 1.05, bay: 1 },
  diesel: { cyl: 4, turns: 2, amp: [1, 0.93, 0.97, 1.03], hdr: [0.4, 0.55, 0.58, 0.44], pipe: 3.4, refl: 0.55, cut: 1200, w: 0.06, rough: 0.1, form: [[62, 1.8, 1.4], [130, 2, 0.8], [520, 2, 0.6]], drive: 1.6, hiss: 0.4, intake: [190, 2, 0.6], tick: 0.3, tickF: 2300, fan: 0.105, knock: 1.5, gain: 1, bay: 1.2 },
};

class EngineCore {
  constructor(sr) { this.sr = sr; this.seed = 12345; this.p = { rpm: 850, thr: 0, v: 0, gear: 1, surf: 0, slip: 0, bite: 0, wet: 0, rattle: 0.3, lat: 0 }; this.rpm = 850; this.thr = 0; this.v = 0; this.slip = 0; this.bite = 0; this.ph = 0; this.wob = 0; this.crank = -1; this.voice('r4'); this.r = this.road(); }
  rnd() { this.seed = (this.seed * 1664525 + 1013904223) | 0; return this.seed / 2147483648; }
  /** two-pole band-pass, unity gain at the peak */
  bp(f, q) { const w = (2 * Math.PI * Math.min(f, this.sr * 0.45)) / this.sr, a = Math.sin(w) / (2 * q), n = 1 + a; return { b: a / n, a1: (-2 * Math.cos(w)) / n, a2: (1 - a) / n, x1: 0, x2: 0, y1: 0, y2: 0, run(x) { const y = this.b * (x - this.x2) - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; } }; }
  tune(b, f, q) { const w = (2 * Math.PI * Math.min(f, this.sr * 0.45)) / this.sr, a = Math.sin(w) / (2 * q), n = 1 + a; b.b = a / n; b.a1 = (-2 * Math.cos(w)) / n; b.a2 = (1 - a) / n; }
  line(m, c = 480) { const n = Math.max(2, Math.round((m / c) * this.sr)); return { d: new Float32Array(n), i: 0, n }; }
  voice(id) {
    const V = (this.V = VOICES[id] || VOICES.r4), n = V.cyl; this.id = id; this.c = Array.from({ length: n }, (_, i) => ({ off: i / n, base: i / n, w: V.w, last: 1, a: 1, line: this.line(V.hdr[i]), pop: 0, miss: 0 })); this.pipe = this.line(V.pipe * 2); this.box = this.line(0.42 * 2, 420); this.rl = 0; this.bl = 0; this.lp = [0, 0, 0]; this.dc = 0; this.dcx = 0; this.form = V.form.map(([f, q, g]) => ({ b: this.bp(f, q), g })); this.in1 = this.bp(V.intake[0], V.intake[1]); this.in2 = this.bp(V.intake[0] * 3.4, 1.6); this.t1 = this.bp(V.tickF, 1.6); this.t2 = this.bp(V.tickF * 1.63, 2); this.k = [this.bp(1050, 1.6), this.bp(1900, 1.8), this.bp(3300, 2)]; this.fanB = this.bp(520, 0.7); this.tick = 0; this.tap = 0; this.tp = 0; this.ks = 0; this.burst = 0; this.hl = 0; this.hx = 0; this.kn = 0;
  }
  /** A recording of the real engine at steady revs: every firing is cut out and played again at the pace of the game's engine, so the pitch follows the revs while the tone of the car stays. hz: firings per second in the recording */
  sample(d, hz, id) {
    const P = this.sr / hz, n = 48, E = new Float32Array(n * 2); let l = 0; for (let i = 0; i < d.length; i++) { l += (d[i] - l) * 0.06; E[Math.floor(((i / P) % 2) * n)] += l * l; } let b = 0, best = -1; for (let k = 0; k < n; k++) { let e = 0; for (let q = -2; q <= 2; q++) e += E[(k + q + n * 2) % (n * 2)] + E[(k + n + q) % (n * 2)]; if (e > best) { best = e; b = k; } }
    this.S = { d, P, id, off: ((b + 0.5) / n) * P, n: Math.floor(d.length / P) - 5, at: 3, ph: 0, G: Array.from({ length: 10 }, () => ({ on: 0, x: 0, c: 0, h: 1, r: 1, a: 1 })), g: 0, es: 0, em: 0, lp: 0 };
  }
  /** one output sample of the recorded engine */
  grains(dt, rpm, thr) {
    const S = this.S, T = 60 / rpm; S.ph += dt / T; if (S.ph >= 1) { S.ph -= 1; S.at += 1; if (Math.abs(this.rnd()) < 0.07) S.at += this.rnd() > 0 ? 14 : -10; if (S.at >= S.n) S.at = 3 + (S.at & 1); if (S.at < 3) S.at += S.n - 6 - ((S.n - 6) & 1); const g = S.G[(S.g = (S.g + 1) % 10)], rate = (rpm * S.P / 60 / this.sr) ** 0.22, h = Math.min(T * this.sr, S.P * 1.05); g.on = 1; g.c = S.off + S.at * S.P; g.h = h; g.x = -h; g.r = rate; g.a = 1 + this.rnd() * 0.1; }
    let y = 0; for (const g of S.G) { if (!g.on) continue; const u = g.c + g.x * g.r, i = u | 0, f = u - i; y += (S.d[i] + (S.d[i + 1] - S.d[i]) * f) * (0.5 + 0.5 * Math.cos((Math.PI * g.x) / g.h)) * g.a; g.x += 1; if (g.x >= g.h) g.on = 0; } S.lp += (y - S.lp) * (0.16 + 0.8 * thr); return S.lp;
  }
  start() { this.crank = 0; }
  road() { return { a: this.bp(180, 0.7), b: this.bp(900, 0.8), sq: [this.bp(820, 16), this.bp(1130, 18), this.bp(1610, 14)], st: [this.bp(1700, 5), this.bp(3100, 6), this.bp(640, 4)], ra: [this.bp(310, 9), this.bp(545, 11), this.bp(1240, 13)], next: 0, stone: 0, hitE: 0, rattle: 0, w: 0, br: 0, sh: 0, sn: this.bp(2100, 1.4), hp: 0, imp: 0, q1: 0, q2: 0.4, j1: 0, j2: 0, am: 0, bb: this.bp(1500, 1.1), gr: this.bp(420, 1) }; }

  /** exh: tailpipe, bay: engine bay, road: tyres and body */
  render(exh, bay, road, n) {
    const { V, p, sr } = this, dt = 1 / sr, exp = Math.exp, cyc = V.turns, kr = 1 - exp(-dt / 0.022), kt = 1 - exp(-dt / 0.035), kv = 1 - exp(-dt / 0.06), idle = 1 - Math.min(1, Math.max(0, (p.rpm - 900) / 1300));
    const cut = V.cut * (0.55 + 0.9 * this.thr + this.rpm / 9000), kc = 1 - exp((-2 * Math.PI * cut) / sr), refl = V.refl, hk = V.hp ? 1 - exp((-2 * Math.PI * V.hp) / sr) : 0, over = this.thr < 0.06 && this.rpm > 1700 ? 1 : 0, w1 = V.w, w0 = Math.max(V.w * 0.08, 0.00018 * this.rpm / 60 / cyc); /* the valve opens in a fraction of a millisecond: a harder edge is heard as a crackle */
    this.tune(this.fanB, 240 + this.rpm * 0.16, 0.8);
    for (let i = 0; i < n; i++) {
      let R = p.rpm, T = p.thr, fire = 1;
      // starting: no starter motor, the engine just catches and settles at idle
      if (this.crank >= 0) { const c = (this.crank += dt); fire = Math.min(1, 0.25 + c * 2.2); if (c > 0.4) this.crank = -1; }
      this.wob += (this.rnd() - this.wob) * 0.00035; this.rpm += (R - this.rpm) * kr; this.thr += (T - this.thr) * kt; this.v += (p.v - this.v) * kv; this.slip += (p.slip - this.slip) * kv; this.bite += ((p.bite || 0) - this.bite) * kv; const rpm = Math.max(120, this.rpm * (1 + this.wob * (0.5 * idle + 0.12))), thr = this.thr, load = 0.32 + 0.68 * thr, dp = (rpm / 60 / cyc) * dt; this.ph += dp; if (this.ph >= 1) this.ph -= 1;
      // every cylinder: blow-down when the exhaust valve opens, then the piston pushing out the rest
      let col = 0, inl = 0; const nz = this.rnd();
      for (let j = 0; j < this.c.length; j++) {
        const c = this.c[j]; let q = this.ph - c.off; q -= Math.floor(q); if (q < c.last) { const four = V.four ? V.four * (1 - Math.min(1, thr * 1.7)) : 0; c.miss = four && Math.abs(this.rnd()) < four && !c.miss ? 1 : 0; c.a = V.amp[j] * (1 + this.rnd() * V.rough * (0.8 - thr * 0.55)) * (c.miss ? 0.2 : 1) * fire; if (over && !V.knock && Math.abs(this.rnd()) < 0.014) c.pop = 0.3 + 0.7 * Math.abs(this.rnd()); this.burst = 1; if (V.knock) this.kn = V.knock * (0.55 + 0.45 * thr) * (1 + this.rnd() * 0.12) * fire; }
        if (q > 0.8 && c.last <= 0.8) { c.off = c.base + this.rnd() * 0.02; c.w = w1 * (1 + this.rnd() * 0.22); q = this.ph - c.off; q -= Math.floor(q); /* an early first cylinder runs past 1: without the floor its bang began in the middle, a click */ } /* no two bangs of a real engine come at quite the same moment or burn alike; without this the overtones are pure notes that climb with the revs, a whistle */
        c.last = q; const e = exp(-q / c.w) * (1 - exp(-q / w0)), h = q < 0.25 / (3 - cyc) ? Math.sin((q * Math.PI * (3 - cyc)) / 0.25) * 0.16 : 0; let f = c.a * (e * (over ? 0.34 : load) + h * load); if (c.pop > 0.01) { f += c.pop * e * (0.9 + nz * 0.12); c.pop *= 1 - dt * 40; } f += nz * V.hiss * 0.05 * Math.abs(f);
        const L = c.line, o = L.d[L.i]; L.d[L.i] = f; L.i = L.i + 1 === L.n ? 0 : L.i + 1; col += o; let qi = q + 0.45; if (qi > 1) qi -= 1; inl += qi < 0.22 ? Math.sin((qi * Math.PI) / 0.22) ** 2 * V.amp[j] : 0;
      }
      // tail pipe: a wave runs to the open end, comes back upside down and duller
      const P = this.pipe, back = P.d[P.i]; this.rl += (back - this.rl) * 0.05; const w = col - this.rl * refl; P.d[P.i] = w; P.i = P.i + 1 === P.n ? 0 : P.i + 1; const B = this.box, bk = B.d[B.i]; this.bl += (bk - this.bl) * 0.05; const m = back + this.bl * 0.12; B.d[B.i] = m; B.i = B.i + 1 === B.n ? 0 : B.i + 1;
      this.dc = m - this.dcx + this.dc * 0.9965; this.dcx = m; let x = this.dc, s = 0; for (const F of this.form) s += F.b.run(x) * F.g; x = x * 0.5 + s; const lp = this.lp; lp[0] += (x - lp[0]) * kc; lp[1] += (lp[0] - lp[1]) * kc; const bright = (x - lp[0]) * (0.22 + 0.4 * thr); this.hl += (Math.abs(lp[1]) - this.hl) * 0.01; let y = lp[1] + bright + nz * this.hl * V.hiss * 0.012; if (hk) { this.hx += (y - this.hx) * hk; y -= this.hx; } const g = V.drive * (1.25 + 0.2 * thr) ; y = Math.tanh(y * g * 0.28) * 2.6 / Math.sqrt(g); /* only the loudest peaks are rounded, so it does not sound overdriven */ y *= V.gain * 0.62; const S = this.S; if (S && S.id === this.id) { const q = this.grains(dt, rpm, thr); S.es += (y * y - S.es) * dt * 5; S.em += (q * q - S.em) * dt * 5; y = y * 0.22 + q * Math.min(9, Math.sqrt(S.es / (S.em + 1e-7))) * 0.92; const k = Math.abs(y); if (k > 0.75) y = Math.sign(y) * (0.75 + 0.3 * Math.tanh((k - 0.75) / 0.3)); } exh[i] = y;
      // engine bay: induction, valve gear, injection knock, a touch of fan. No gearbox tone: a pure note that follows the speed stands out of the engine as a whistle
      const ir = inl * (0.12 + 0.88 * thr); let b = (this.in1.run(ir) * V.intake[2] * 1.1 + this.in2.run(ir * (1 + nz * 0.08)) * 0.35) * (0.4 + 0.8 * thr); this.tick += dp * V.cyl * (cyc === 2 ? 2 : 1); if (this.tick >= 1) { this.tick -= 1; this.tap += 1 + this.rnd() * 0.25; } this.tap *= 1 - dt * 500; this.tp += (this.tap - this.tp) * dt * 2500; const tk = this.tp * nz * 0.45 * V.tick; /* a rattle of many parts, not one bell */ b += (this.t1.run(tk) + this.t2.run(tk) * 0.6) * (0.5 + rpm / 7000);
      if (V.knock) { this.kn = (this.kn || 0) * (1 - dt * 700); this.ks += (this.kn - this.ks) * dt * 3000; const e = this.ks * (0.15 + nz * 0.45); b += this.k[0].run(e) + this.k[1].run(e) * 0.9 + this.k[2].run(e) * 0.6; } const rv = rpm / 5000; b += this.fanB.run(nz) * V.fan * rv * rv * 0.3;
      bay[i] = Math.tanh(b * 0.62 * V.bay);
      road[i] = this.tyre(dt);
    }
  }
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
      else if (s === 1) { r.next -= v * dt; if (r.next <= 0) { r.next = 0.1 + Math.abs(this.rnd()) * 0.09; r.hitE = 0.5 + Math.abs(this.rnd()) * 0.8; if (Math.abs(this.rnd()) < p.rattle * 0.5) r.rattle = 1; } r.hitE *= 1 - dt * 190; y += r.a.run(r.hitE * 1.5 + r.br * 3) * Math.min(1, v / 11) * 1.25 + r.b.run(r.hitE * nz) * u * 0.8; }
      else if (s === 2) { r.next -= v * dt; if (r.next <= 0) { r.next = 0.012 + Math.abs(this.rnd()) * 0.03; r.stone = 0.3 + Math.abs(this.rnd()); } r.stone *= 1 - dt * 420; y += r.sn.run(nz * r.stone) * Math.min(1, v / 6) * (0.8 + sl * 0.9) * 0.85 + r.a.run(r.br * 5) * u * 0.6; }
      else { r.next -= (v + sl * 6) * dt; if (r.next <= 0) { r.next = 0.02 + Math.abs(this.rnd()) * 0.12; r.stone = Math.abs(this.rnd()) ** 2 * 1.6; } r.stone *= 1 - dt * 900; const e = r.stone * nz * 2.2; y += (r.st[0].run(e) + r.st[1].run(e) * 0.7 + r.st[2].run(e)) * Math.min(1, v / 7) * 0.75 + r.b.run(nz) * Math.min(1, v / 14) * (0.22 + sl * 0.3) + r.a.run(r.br * 5) * u * 0.7; }
      if (p.wet && s !== 2) { r.hp += (nz - r.hp) * 0.3; y += (nz - r.hp) * Math.min(1, v / 18) * 0.1; }
      // squeal: rubber sticking and slipping, only where there is something to grip
      const q = Math.max(0, sl - 0.32) * 1.5, k = (s === 0 ? 1 : s === 1 ? 0.35 : 0) * (p.wet ? 0.25 : 1) * Math.min(1, v / 5) * Math.min(1, q); if (k > 0.002) { r.w += (nz - r.w) * 0.0012; r.sh += (850 + sl * 130 + v * 4) * (1 + r.w * 3) * dt; if (r.sh > 1) r.sh -= 1; const e = nz * 0.9 + (r.sh * 2 - 1) * 0.22; /* saw: stick, slip */ y += (r.sq[0].run(e) * 1.5 + r.sq[1].run(e) + r.sq[2].run(e) * 0.5) * k * 1.7; } if (this.bite > 0.004) y += this.brake(dt, nz, s);
      if (s !== 1 && sl > 0.3) y += r.b.run(nz) * Math.min(1, sl - 0.3) * Math.min(1, v / 6) * 0.35;
    }
    if (p.imp > 0) { r.rattle = Math.max(r.rattle, p.imp); r.imp = p.imp; p.imp = 0; } if (r.rattle > 0.002) { r.rattle *= 1 - dt * 14; const e = r.rattle * nz * (Math.abs(nz) > 0.6 ? 1.6 : 0.2) * p.rattle; y += (r.ra[0].run(e) + r.ra[1].run(e) + r.ra[2].run(e) * 0.7) * 1.1; }
    return Math.tanh(y * 0.8);
  }
}
/* the comment keeps the single-file check calm: this text is also embedded as a string */ export { EngineCore, VOICES };
