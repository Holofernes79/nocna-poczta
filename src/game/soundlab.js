// Developer's panel: the sound check. Every layer of the sound has a switch, so that a noise can be traced by ear while driving.
// Opened from the developer's panel (T), or by itself in a build with window.SOUND_CHECK (tools/make_single.mjs), which starts with the engine and the surroundings only.
const ROWS = [
  ['Silnik: wydech', ['exhaust']], ['Silnik: komora (zawory, wentylator)', ['bay']], ['Pogłos otoczenia', ['echoE', 'echo']], ['Silniki innych aut', ['rivalsE']],
  ['Otoczenie: tło, deszcz, ptaki', ['nature']], ['Opony', ['tyres', 'rivals']], ['Wiatr', ['wind']], ['Kibice', ['crowd']], ['Uderzenia, biegi, wycieraczki', ['events']], ['Muzyka', ['music']], ['Wibracje pada', ['rumble']],
];
const ENGINE = ['exhaust', 'bay'], ALL = ROWS.flatMap((r) => r[1]);
const mk = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t !== undefined) e.textContent = t; return e; };

export class SoundLab {
  constructor(g) { this.g = g; this.on = false; if (window.SOUND_CHECK) { this.only([...ENGINE, 'nature']); this.toggle(true); } }
  only(list) { for (const k of ALL) this.g.audio.layer(k, list.includes(k)); this.mark?.(); }
  toggle(v = !this.on) {
    this.on = v; clearInterval(this.iv); if (!v) { if (this.el) this.el.hidden = true; return; } if (!this.el) this.draw(); this.el.hidden = false; this.mark(); this.log = []; this.iv = setInterval(() => this.meter(), 500);
  }
  draw() {
    const e = (this.el = mk('aside', 'glass')), A = this.g.audio, bt = (t, f) => { const b = mk('button', '', t); b.type = 'button'; b.onclick = () => { f(); b.blur(); this.mark(); }; return b; }, row = (...q) => { const d = mk('div', 'tr'); d.append(...q); return d; }; e.id = 'lab'; e.setAttribute('aria-label', 'Próba dźwięku'); for (const n of ['pointerdown', 'wheel']) e.addEventListener(n, (q) => q.stopPropagation());
    e.append(row(mk('h3', '', 'Próba dźwięku'), bt('Zamknij', () => this.toggle(false))), row(bt('Silnik i otoczenie', () => this.only([...ENGINE, 'nature'])), bt('Sam silnik', () => this.only(ENGINE)), bt('Wszystko', () => this.only(ALL))), mk('p', '', 'Jedź i włączaj po jednej warstwie. Zapamiętaj, przy której wraca szum.'));
    const L = ROWS.map(([t, k]) => { const b = bt(t, () => { const on = A.off.has(k[0]); for (const q of k) A.layer(q, on); }); e.append(b); return [b, t, () => !A.off.has(k[0])]; }), f = bt('', () => { A.bench = !A.bench; }); e.append(mk('h4', '', 'Filtry'), f); L.push([f, 'Jak w panelu strojenia, w każdej kamerze', () => A.bench]);
    this.mark = () => { for (const [b, t, on] of L) { const v = on(); b.textContent = `${v ? '●' : '○'} ${t}`; b.classList.toggle('on', v); b.setAttribute('aria-pressed', v); } }; this.out = mk('p'); e.append(mk('h4', '', 'Pomiar'), this.out); document.body.append(e);
  }
  /** The clock of the sound falls behind the real one whenever the computer did not deliver the sound in time: that is heard as crackle. */
  meter() {
    const A = this.g.audio, ac = A.ac; if (!ac || ac.state !== 'running') { this.log = []; this.out.textContent = 'Dźwięk jeszcze nie gra.'; return; } const L = this.log; L.push([performance.now() / 1000, ac.currentTime]); if (L.length > 21) L.shift(); const a = L[0], b = L[L.length - 1], gap = Math.max(0, b[0] - a[0] - (b[1] - a[1])) * 1000;
    this.out.textContent = `Przerwy w dźwięku: ${gap < 45 ? 'brak' : `${gap.toFixed(0)} ms w ${(b[0] - a[0]).toFixed(0)} s`} · synteza: ${A.how || '…'} · opóźnienie ${((ac.baseLatency || 0) * 1000).toFixed(0)} ms · limiter ${(A.limiter.reduction || 0).toFixed(1)} dB · silniki innych aut: ${(A.slots || []).filter((o) => o.on).length}`;
  }
}
