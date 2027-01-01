// Developer's panel: the sound of every engine, tuned by ear while the game runs. T opens the developer's panel, K (or the button there) opens this one.
// Changes are heard at once, also in the other cars with the same engine, and stay on this computer until they are reset or copied into vehicles.js.
import { VEHICLES } from './vehicles.js';
import { engineOf, preset, stock, changed, change } from './engine.js';

const pc = (v) => `${Math.round(v * 100)}%`, hz = (v) => `${Math.round(v)} Hz`, rpm = (v) => `${Math.round(v)}`, ms = (v) => `${(v * 1000).toFixed(0)} ms`, x2 = (v) => v.toFixed(2), db = (v) => `${v.toFixed(1)} dB`;
// [label, path, min, max, step, format, shown when]
const ROWS = {
  'Warstwy': [
    ['Wydech', 'layers.exhaust', 0, 1.5, 0.01, pc], ['Metaliczny rezonans (róża)', 'layers.metal', 0, 1.5, 0.01, pc], ['Wentylator chłodzenia', 'layers.fan', 0, 1.5, 0.01, pc, (V) => V.fan],
    ['Klekot zaworów', 'layers.valves', 0, 1.5, 0.01, pc, (V) => V.camDivider > 0], ['Nierówność biegu jałowego', 'layers.rough', 0, 1, 0.01, pc], ['Klekot spalania (diesel)', 'layers.knock', 0, 1.5, 0.01, pc, (V) => V.layers.knock > 0], ['Głośność całego silnika', 'gain', 0.2, 2, 0.01, pc],
  ],
  'Wydech': [
    ['Korpus na wolnych obrotach', 'bodyBase', 40, 300, 1, hz], ['Korpus: ile rośnie z obrotami', 'bodyRange', 0, 200, 1, hz], ['Długość wybuchu', 'pulse', 0.012, 0.1, 0.001, ms], ['Suchy trzask zapłonu', 'crack', 0, 1.5, 0.01, pc],
    ['Tłumik: jasność na jałowym', 'lowpass.0', 200, 4000, 10, hz], ['Tłumik: otwarcie z obrotami', 'lowpass.1', 0, 4000, 10, hz], ['Tłumik: otwarcie z gazem', 'lowpass.2', 0, 2000, 10, hz], ['Przesterowanie pod obciążeniem', 'drive.1', 0, 1.5, 0.01, x2],
  ],
  'Praca': [
    ['Siła po odpuszczeniu gazu', 'overrun', 0.1, 1, 0.01, pc], ['Strzały po odpuszczeniu gazu', 'pops', 0, 2, 0.01, pc], ['Gubienie zapłonów (2-suw)', 'miss', 0, 0.8, 0.01, pc, (V) => V.strokes === 2], ['Rozrzut zapłonów', 'jitter', 0, 0.8, 0.01, x2], ['Bieg jałowy', 'idle', 400, 1200, 10, rpm], ['Czerwone pole', 'redline', 2000, 7000, 50, rpm],
  ],
};
const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
/** a copy of `o` with the value at `p` changed; `full` supplies arrays, which are always kept whole */
const put = (o, full, p, v) => { const [a, b] = p.split('.'), r = { ...o }; if (b === undefined) r[a] = v; else if (Array.isArray(full[a])) { r[a] = [...(o[a] || full[a])]; r[a][b] = v; } else r[a] = { ...o[a], [b]: v }; return r; };
const mk = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t !== undefined) e.textContent = t; return e; };

export class EngineTuner {
  constructor(g) { this.g = g; this.on = false; this.play = false; this.thr = 0; this.rpm = 0; }
  get audio() { return this.g.audio; }
  toggle(v = !this.on) {
    this.on = v; if (!v) { this.stop(); if (this.el) this.el.hidden = true; return; } if (!this.el) { this.el = mk('aside', 'glass'); this.el.id = 'tuner'; this.el.setAttribute('aria-label', 'Strojenie silnika'); document.body.append(this.el); for (const n of ['pointerdown', 'wheel']) this.el.addEventListener(n, (e) => e.stopPropagation()); this.el.addEventListener('change', (e) => e.target.blur()); /* arrows drive the car, not the slider */ }
    this.el.hidden = false; this.id = engineOf(this.g.spec?.id); this.draw();
  }
  stop() { if (!this.play) return; this.play = false; cancelAnimationFrame(this.raf); this.audio.setProbe(null); }
  /** The engine runs on the bench: revs from the slider or following the pedal. */
  bench() {
    this.play = true; this.rpm = preset(this.id).idle; this.auto = true; this.audio.setProbe({ id: this.id, rpm: this.rpm, thr: 0 }); let last = performance.now();
    const step = (now) => {
      if (!this.play) return; const dt = Math.min(0.1, (now - last) / 1000), V = preset(this.id), P = this.audio.probe; last = now; if (!P) return this.stop(); this.raf = requestAnimationFrame(step);
      if (this.auto) { const to = V.idle + this.thr * (V.redline - V.idle); this.rpm += (to - this.rpm) * Math.min(1, dt * (to > this.rpm ? 2.6 : 1.9)); } P.rpm = this.rpm; P.thr = this.thr; this.audio.probeFrame(this.g.state !== 'drive'); this.show?.();
    }; this.raf = requestAnimationFrame(step);
  }
  set(path, v) { change(this.id, put(changed(this.id) || {}, preset(this.id), path, v)); this.audio.retune(this.id); this.mark(); }
  mark() { const c = !!changed(this.id); this.note.textContent = c ? 'Zmienione, zapisane na tym komputerze' : 'Ustawienia fabryczne gry'; this.res.disabled = !c; }

  slider(label, min, max, step, val, fmt, fn) { const d = mk('label'), i = mk('input'), o = mk('output', '', fmt(val)); Object.assign(i, { type: 'range', min, max, step }); i.value = val; i.setAttribute('aria-label', label); i.oninput = () => { o.textContent = fmt(+i.value); fn(+i.value); }; d.append(mk('span', '', label), o, i); d.to = (v) => { i.value = v; o.textContent = fmt(v); }; return d; }
  draw() {
    const e = this.el, V = preset(this.id), top = e.scrollTop, bt = (t, f, c) => { const b = mk('button', c, t); b.type = 'button'; b.onclick = () => { f(b); b.blur(); }; return b; }, row = (...q) => { const d = mk('div', 'tr'); d.append(...q); return d; }; e.replaceChildren();
    const s = mk('select'); s.setAttribute('aria-label', 'Silnik'); for (const k in VEHICLES) { const o = mk('option', '', VEHICLES[k].name); o.value = k; s.append(o); } s.value = this.id; s.onchange = () => { const p = this.play; this.stop(); this.id = s.value; this.thr = 0; if (p) this.bench(); this.draw(); };
    e.append(row(mk('h3', '', 'Strojenie silnika'), bt('Zamknij', () => this.toggle(false))), s, mk('p', '', V.engine));
    const r = this.slider('Obroty', 400, V.redline, 10, this.play ? this.rpm : V.idle, rpm, (v) => { this.auto = false; this.rpm = v; }), g = this.slider('Gaz', 0, 1, 0.01, this.thr, pc, (v) => { this.auto = true; this.thr = v; });
    const hold = bt('Przytrzymaj gaz', () => {}); hold.onpointerdown = (q) => { hold.setPointerCapture(q.pointerId); this.auto = true; this.thr = 1; g.to(1); }; hold.onpointerup = hold.onpointercancel = () => { this.thr = 0; g.to(0); };
    e.append(row(bt(this.play ? 'Zatrzymaj próbę' : 'Uruchom na postoju', () => { if (this.play) this.stop(); else this.bench(); this.draw(); }, this.play ? 'on' : ''), ...(this.play ? [hold] : []))); if (this.play) { e.append(g, r); this.show = () => { if (this.auto) r.to(Math.round(this.rpm)); }; } else this.show = null;
    for (const h in ROWS) { e.append(mk('h4', '', h)); for (const [l, p, a, b, st, f, when] of ROWS[h]) if (!when || when(V)) e.append(this.slider(l, a, b, st, get(V, p), f, (v) => this.set(p, v))); }
    e.append(mk('h4', '', 'Rezonanse tłumika')); V.resonances.forEach(([f0, , g0], i) => { const edit = (k) => (v) => { const R = preset(this.id).resonances.map((q) => [...q]); R[i][k] = v; this.set('resonances', R); }; e.append(this.slider(`${i + 1}. częstotliwość`, 40, 3000, 5, f0, hz, edit(0)), this.slider(`${i + 1}. siła`, -12, 12, 0.1, g0, db, edit(2))); });
    this.note = mk('p'); this.res = bt('Przywróć fabryczne', () => { change(this.id, null); this.audio.retune(this.id); this.draw(); }); const out = mk('textarea'); out.readOnly = true; out.hidden = true; out.rows = 6; out.setAttribute('aria-label', 'Ustawienia do skopiowania');
    e.append(row(bt('Kopiuj ustawienia', async (b) => { const t = `${this.id}: ${JSON.stringify(changed(this.id) || { layers: stock(this.id).layers })}`; out.value = t; try { await navigator.clipboard.writeText(t); b.textContent = 'Skopiowane'; } catch { out.hidden = false; out.select(); } }), this.res), out, this.note); this.mark(); e.scrollTop = top;
  }
}
