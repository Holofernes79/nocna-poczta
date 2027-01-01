// Gamepads: any pad the browser reports, wired or Bluetooth. Pads with the "standard" mapping (Xbox, PlayStation, Switch Pro and most
// others) work at once; for the rest there is a guess at the usual order of buttons and a short set-up that asks for one press at a time.
const DEAD = 0.13, dz = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD)), cl = (v) => Math.max(0, Math.min(1, v)), $ = (s) => document.querySelector(s);
const STD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9, up: 12, down: 13, left: 14, right: 15 }, RAW = { a: 1, b: 2, x: 0, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, select: 8, start: 9 };
export const STEPS = ['left', 'right', 'rt', 'lt', 'a', 'y', 'b', 'start']; // what the set-up asks for
const NAMES = { xbox: { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', lt: 'LT', rt: 'RT', start: '☰', select: '⧉' }, ps: { a: '✕', b: '○', x: '□', y: '△', lb: 'L1', rb: 'R1', lt: 'L2', rt: 'R2', start: 'Options', select: 'Share' }, nsw: { a: 'B', b: 'A', x: 'Y', y: 'X', lb: 'L', rb: 'R', lt: 'ZL', rt: 'ZR', start: '+', select: '−' } };
const get = (k) => { try { return JSON.parse(localStorage.getItem('np2:pad:' + k)); } catch { return null; } }, put = (k, v) => { try { v ? localStorage.setItem('np2:pad:' + k, JSON.stringify(v)) : localStorage.removeItem('np2:pad:' + k); } catch { /* not saved */ } };
const vendor = (id) => (/vendor:\s*([0-9a-f]{4})/i.exec(id) || /^([0-9a-f]{3,4})-[0-9a-f]{3,4}-/i.exec(id) || [])[1]?.toLowerCase().padStart(4, '0') || (/pro controller|joy-con|nintendo/i.test(id) ? '057e' : '');
let ghost = new Set(); // buttons that press themselves
const val = (g, i) => { const b = g.buttons[i]; return b && !ghost.has(i) ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; };
const bound = (g, m) => (m.b !== undefined ? val(g, m.b) : cl(((g.axes[m.x] ?? m.r) - m.r) / (m.p - m.r)));

export class Pad {
  constructor(g) { this.g = g; this.id = null; this.on = false; this.used = false; this.now = {}; this.was = {}; this.map = null; this.maps = {}; this.rep = 0; this.t = 0; this.st = ''; this.free = true; this.blocked = false; this.wiz = null; this.clock = 0; this.calm = 9; this.keep = {}; this.drop = {}; this.gaps = []; this.hold = 0; this.lost = 0; this.lg = -9; this.edges = []; }
  /** embedded previews may forbid gamepads by policy: the call then throws */
  list() { if (this.blocked || !navigator.getGamepads) return []; try { return Array.from(navigator.getGamepads()).filter((q) => q && q.connected && (q.buttons.length > 3 || q.axes.length > 1)); } catch { this.blocked = true; this.sync(); return []; } }
  live(q) { return q.buttons.some((b, i) => (b.pressed || b.value > 0.4) && !(q === this.gp && ghost.has(i))) || (q.mapping === 'standard' && q.axes.some((v) => Math.abs(v) > 0.5)); }
  read(q) {
    const s = q.mapping === 'standard', M = s ? STD : RAW, o = {}, A = q.axes; for (const k in M) o[k] = val(q, M[k]); o.lx = dz(A[0] || 0); o.ly = dz(A[1] || 0); o.rx = dz(A[2] || 0); o.ry = dz(A[s ? 3 : A.length > 5 ? 5 : 3] || 0);
    if (!s) { o.up = o.down = o.left = o.right = 0; const h = A[9]; if (h !== undefined && h >= -1.01 && h <= 1.01) { const d = Math.round((h + 1) * 3.5); /* eight directions of a hat on one axis, clockwise from the top */ o.up = +(d === 0 || d === 1 || d === 7); o.right = +(d > 0 && d < 4); o.down = +(d > 2 && d < 6); o.left = +(d > 4); } }
    const m = this.map; if (m) { for (const k in m) if (k !== 'left' && k !== 'right') o[k] = bound(q, m[k]); if (m.left && m.right) { o.lx = dz(bound(q, m.right) - bound(q, m.left)); if (m.left.b !== undefined) o.left = o.right = 0; } } return o;
  }
  /** One pad can be listed twice (once by the system, once by the browser's own driver) with the presses split between the two entries: read them as one. */
  all(q, L) { const o = this.read(q), v = vendor(q.id); if (v && !this.map) for (const p of L) if (p !== q && p.mapping === q.mapping && vendor(p.id) === v) { const e = this.read(p); for (const k in e) if (Math.abs(e[k]) > Math.abs(o[k] || 0)) o[k] = e[k]; } return o; }
  /** Pads with a turbo function can press a button by themselves, several times a second, with nobody touching it. In a menu nobody taps one button that fast for that long. */
  watch(q) {
    const t = this.clock, s = this.g.state, rest = s === 'menu' || s === 'garage' || s === 'pause' || s === 'end', E = this.edges; let ch = false; q.buttons.forEach((b, i) => { const v = b.pressed || b.value > 0.5, e = (E[i] ||= { on: v, t: [] }); if (v && !e.on) e.t.push(t); e.on = v; while (e.t.length && e.t[0] < t - 1.5) e.t.shift(); if (!ghost.has(i)) { if (rest && e.t.length > 6) { ghost.add(i); ch = true; } } else if (!e.t.length && !v) { ghost.delete(i); ch = true; } });
    if (ch) { this.hold = 0; this.gaps = []; this.keep = {}; this.g.syncUi(); }
  }
  ghosts() { const M = this.std ? STD : RAW, o = {}; for (const k of Object.keys({ ...M, ...(this.map || {}) })) { const b = this.map?.[k] ? this.map[k].b : M[k]; if (ghost.has(b)) o[k] = 1; } return o; }
  /** Turbo that works only while the button is held comes as a row of short presses: bridge the gaps, they are too short and too regular for a thumb. */
  steady(n) {
    const t = this.clock; for (const k of ['rt', 'lt']) { const v = n[k] || 0, d = (this.drop[k] ||= { on: false, t: -9 }); if (d.on && v < 0.2) { d.on = false; d.t = t; } else if (!d.on && v > 0.6) { d.on = true; if (t - d.t < 0.2) { this.lost++; this.gaps.push([t, t - d.t]); this.lg = t; } } } this.gaps = this.gaps.filter((g) => t - g[0] < 2.5); if (this.gaps.length > 3) this.hold = Math.max(this.hold, Math.min(0.26, 0.05 + 1.3 * Math.max(...this.gaps.map((g) => g[1])))); this.raw = n;
    if (this.hold && t - this.lg > 6) this.hold = 0; if (!this.hold) return n; const o = {}; for (const k in n) { const v = n[k] || 0, h = (this.keep[k] ||= { v: 0, t: -9 }); if (Math.abs(v) >= Math.abs(h.v) * 0.5 || (v * h.v < 0 && Math.abs(v) > 0.1)) { h.v = v; h.t = t; } else if (t - h.t >= this.hold) h.v = v; o[k] = h.v; } return o;
  }
  /** with the throttle or the brake lost to turbo, driving moves to the face buttons */
  swap(n, s) { const G = this.gh = ghost.size ? this.ghosts() : null; if (!G || s !== 'drive') return n; if (G.rt) { n.rt = n.a; n.a = n.x; n.x = 0; } if (G.lt) { n.lt = n.b; n.b = 0; } return n; }
  hit(k) { return this.now[k] > 0.5 && !(this.was[k] > 0.5); }
  get names() { const i = this.id || ''; return /054c|sony|dualsense|dualshock|playstation|^wireless controller/i.test(i) ? NAMES.ps : /057e|pro controller|joy-con|nintendo/i.test(i) ? NAMES.nsw : NAMES.xbox; }
  get title() { const n = (this.id || '').replace(/\(.*?(\)|$)/g, '').replace(/^[0-9a-f]{3,4}-[0-9a-f]{3,4}-/i, '').trim(), q = n.replace(/\s*(wireless|controller|gamepad)/gi, '').trim() || (this.names === NAMES.ps ? 'PlayStation' : this.names === NAMES.nsw ? 'Switch' : n); return q.length > 18 ? q.slice(0, 17).trim() + '…' : q || '1'; }
  rumble(s, ms) { if (this.motors === false || this.g.audio?.off.has('rumble')) return; try { this.gp?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: cl(s), weakMagnitude: cl(s * 0.7) })?.catch?.(() => {}); } catch { /* no motors */ } }

  update(dt) {
    const g = this.g, L = this.list(); let q = L.find((p) => p.index === this.idx && p.id === this.id); this.clock += dt; this.calm = q && this.live(q) ? 0 : this.calm + dt; const other = L.find((p) => p !== q && this.live(p)); if (other && (!q || (this.calm > 1 && vendor(other.id) !== vendor(q.id)))) q = other; q = q || L[0]; this.gp = q || null;
    if (!q) { if (this.on) { this.on = false; this.now = this.was = {}; this.wiz = null; this.sync(); if (this.used && g.state === 'drive') g.pause(true); this.show(false); } return; }
    if (!this.on || this.idx !== q.index || this.id !== q.id) { this.on = true; this.idx = q.index; this.id = q.id; this.std = q.mapping === 'standard'; this.map = this.maps[q.id] || get(q.id); this.calm = 0; this.keep = {}; this.drop = {}; this.gaps = []; this.lost = 0; this.hold = 0; this.edges = []; ghost = new Set(); this.was = this.read(q); g.syncUi(); if (g.state === 'drive') g.hud.toast(`${g.t.pad}: ${this.title}`); }
    this.watch(q); if (this.wiz) { this.ask(q, dt); this.was = this.read(q); this.now = {}; return; }
    const s = g.state, n = (this.now = this.steady(this.swap(this.all(q, L), s))); if (s !== this.st) { this.st = s; this.t = 0; this.free = false; if (this.used && s !== 'drive' && s !== 'photo') this.focus(s, true); } this.t += dt; if (n.a < 0.3) this.free = true; // the press that chose "drive" must not pull the handbrake
    if (!this.used && this.live(q)) this.show(true);
    if (s === 'drive') { if (this.hit('y')) g.hud.toast(`${g.t.cam}: ${g.t.cams[g.rig.cycle()]}`); if (this.hit('b')) g.reset(); if (this.hit('x')) g.honk(); if (this.hit('lb') || this.hit('up')) g.toggleLights(); if (this.hit('start')) g.pause(true); else if (this.hit('select')) g.photo(true); if (n.rx || n.ry) { g.rig.turn('drive', -n.rx * dt * 0.9, n.ry * dt * 0.6); } if (g.phys.impact > 2.5 && !(this.rt > 0)) { this.rumble(g.phys.impact / 10, 180); this.rt = 0.25; } this.rt -= dt; }
    else if (s === 'photo') { if (this.hit('b') || this.hit('select') || this.hit('start')) g.photo(false); else if (this.hit('a') && this.t > 0.3) g.shot = true; else { g.rig.turn('photo', -n.rx * dt * 1.1, -n.ry * dt * 1.1); const z = n.up - n.down; if (z) { const f = g.rig.free; f.fov = Math.max(12, Math.min(95, f.fov - z * dt * 30)); $('#lens').value = f.fov; } } }
    else this.menu(dt, s, n); this.was = n;
  }
  /** what the pad adds to driving; null when nobody touches it */
  drive() { if (!this.on || this.wiz) return null; const n = this.now, d = (n.right || 0) - (n.left || 0), x = n.lx || 0; return { st: d ? -d : -Math.sign(x) * Math.abs(x) ** 1.35, ana: !d && x !== 0, th: n.rt > 0.04 ? n.rt : 0, br: n.lt > 0.04 ? n.lt : 0, hb: this.free && n.a > 0.3 ? 1 : 0, back: n.rb > 0.5 }; }
  show(v) { this.used = v; document.body.classList.toggle('pad', v); this.g.syncUi(); if (v && this.g.state === 'drive') { this.g.hint = 9; $('#keys').classList.add('on'); } if (v && this.g.state !== 'drive' && this.g.state !== 'photo') this.focus(this.g.state); }

  // ---- menus: the stick or the cross moves the focus to the nearest button in that direction
  box(s) { return this.g.settings.on ? $('#set') : $({ menu: '#menu', pause: '#pause', end: this.g.endOn > 0.45 ? '#end' : '#none', garage: '#garp' }[s] || '#none'); }
  items(s) { return [...(this.box(s)?.querySelectorAll('button,input') || [])].filter((b) => b.offsetWidth && !b.disabled); }
  focus(s, fresh) { const L = this.items(s), f = document.activeElement; if (!fresh && L.includes(f)) return f; const b = L.find((q) => q.dataset.a === { menu: 'start', pause: 'resume', end: 'again' }[s]) || L[0]; b?.focus({ preventScroll: s === 'menu' }); return b; }
  menu(dt, s, n) {
    if (this.used && document.activeElement === document.body) this.focus(s); if (this.g.settings.on && (this.hit('b') || this.hit('start'))) return this.g.settings.close(this.hit('start')); /* a panel that is still fading in cannot take the focus yet */
    if (this.g.settings.on) { /* only the window listens */ } else if (s === 'menu') { if (n.rx || n.ry) this.g.rig?.turn('menu', -n.rx * dt * 0.7, n.ry * dt * 0.7); if (this.hit('lb')) return this.g.pickCar(-1); if (this.hit('rb')) return this.g.pickCar(1); if (this.hit('start')) return this.g.start(); } else if (s === 'garage') { if (n.rx || n.ry) this.g.rig?.turn('menu', -n.rx * dt * 0.7, n.ry * dt * 0.7); if (this.hit('b')) return this.g.garageUi.close(); } else if (s === 'pause' && (this.hit('b') || this.hit('start'))) return this.g.pause(false); if (this.t < (s === 'end' ? 0.7 : 0.15)) return;
    const X = n.right - n.left || (Math.abs(n.lx) > 0.5 ? Math.sign(n.lx) : 0), Y = n.down - n.up || (Math.abs(n.ly) > 0.5 ? Math.sign(n.ly) : 0); if (!X && !Y) this.rep = 0; else if ((this.rep -= dt) <= 0) { this.rep = this.held ? 0.13 : 0.36; this.go(s, X && Y ? (Math.abs(n.lx) > Math.abs(n.ly) ? [X, 0] : [0, Y]) : [X, Y]); this.held = true; } if (!X && !Y) this.held = false;
    if (this.hit('a')) { const b = this.focus(s); if (this.used) b?.click(); }
  }
  go(s, [x, y]) {
    const f = document.activeElement, L = this.items(s); if (!L.includes(f)) return this.focus(s); if (x && f.type === 'range') { f.value = +f.value + x * 5; f.dispatchEvent(new Event('input')); return; } if (x && f.classList.contains('ar') && x > 0 === /next/.test(f.dataset.a)) return f.click(); /* on an arrow, pressing its way leafs on; no trigger does that, because turbo pads press them by themselves */ const r = f.getBoundingClientRect(); let best = null, bd = 1e9; for (const b of L) { if (b === f) continue; const q = b.getBoundingClientRect(), al = x ? (x > 0 ? q.left - r.right : r.left - q.right) : y > 0 ? q.top - r.bottom : r.top - q.bottom; if (al < -4) continue; const ov = x ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), c = x ? Math.abs(q.top + q.bottom - r.top - r.bottom) / 2 : Math.abs(q.left + q.right - r.left - r.right) / 2, d = Math.max(0, al) + ov * 3 + c * 0.25; if (d < bd) { bd = d; best = b; } } best?.focus();
  }

  // ---- set-up for unusual pads
  info() { if (!this.on) return 'pad: brak'; const r = this.raw || {}, n = this.now, L = this.list(); return `pad ${L.length}× ${this.id.slice(0, 60)}\n  ${this.std ? 'standard' : 'nietypowy'}  gaz ${(r.rt || 0).toFixed(2)} > ${(n.rt || 0).toFixed(2)}  hamulec ${(r.lt || 0).toFixed(2)} > ${(n.lt || 0).toFixed(2)}  przerwy ${this.lost}, podtrzymanie ${(this.hold * 1000) | 0} ms  turbo ${[...ghost].join(',') || 'nie'}`; }
  open() { if (!this.on) return; this.wiz = { i: 0, m: {}, wait: 0.35, rest: null }; this.sync(); }
  close(reset) { if (reset) { this.map = null; delete this.maps[this.id]; put(this.id, null); } this.wiz = null; this.st = this.g.state; this.t = 0; this.sync(); if (this.used) this.focus(this.g.state); }
  ask(q, dt) {
    const w = this.wiz, busy = () => q.buttons.some((b, i) => val(q, i) > 0.35), done = () => { w.i++; w.rest = null; w.wait = 0.25; w.held = null; if (w.i >= STEPS.length) { this.map = w.m; this.maps[this.id] = w.m; put(this.id, w.m); this.close(); } else this.sync(); };
    if (w.held) { const m = w.held, v = m.b !== undefined ? val(q, m.b) : q.axes[m.x]; if (m.b !== undefined ? v > 0.3 : Math.abs(v - m.p) < 0.5) { w.wait = 0.2; return; } if ((w.wait -= dt) > 0) return; if (m.x !== undefined) m.r = v; /* triggers often rest at -1 but report 0 until first touched */ return done(); }
    if ((w.wait -= dt) > 0) return; if (!w.rest) { if (busy()) return; w.rest = [...q.axes]; return; } for (let i = 0; i < q.buttons.length; i++) if (val(q, i) > 0.6) { w.held = w.m[STEPS[w.i]] = { b: i }; w.wait = 0.2; return; }
    for (let i = 0; i < q.axes.length; i++) { const d = q.axes[i] - w.rest[i]; if (Math.abs(d) > 0.65) { if (Math.abs(w.rest[i]) > 1.05) continue; w.held = w.m[STEPS[w.i]] = { x: i, r: w.rest[i], p: Math.sign(d) }; w.wait = 0.2; return; } }
  }
  sync() {
    const t = this.g.t, w = this.wiz; for (const b of document.querySelectorAll('.padb')) { b.hidden = !(this.on || (this.blocked && b.dataset.v === 'menu')); b.disabled = !this.on; b.textContent = this.on ? (this.std || this.map ? (ghost.size ? `${t.turbo}: ${Object.keys(this.ghosts()).map((k) => this.names[k] || k).join(', ')}` : `Pad: ${this.title}`) : t.padSet) : t.padOut; }
    const e = $('#padw'); e.hidden = !w; if (w) { $('#padq').textContent = t.padAsk[w.i]; $('#padn').textContent = `${w.i + 1} / ${STEPS.length}`; }
  }
  keys() { const n = this.names, G = ghost.size ? this.ghosts() : {}, sw = { ...(G.rt ? { rt: 'a', a: 'x', x: 0 } : {}), ...(G.lt ? { lt: 'b', b: 0 } : {}) }; return this.g.t.padKeys.filter(([k]) => sw[k] !== 0).map(([k, v]) => [n[sw[k] || k] || this.g.t.padStick[k] || k, v]); }
  photoKeys() { const n = this.names, t = this.g.t; return `${t.padStick.LS}: ${t.pMove}, ${t.padStick.RS}: ${t.pTurn}, ${n.lt}/${n.rt}: ${t.pUp}, ${n.a}: ${t.save.toLowerCase()}, ${n.b}: ${t.exit.toLowerCase()}`; }
}
