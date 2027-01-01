// The settings window: every row changes the running game at once; "cancel" puts the old values back.
import { version } from '../../package.json';

const $ = (s) => document.querySelector(s), KEY = 'np2:settings';
export const DEFAULTS = { drive: 'sim', camera: 2, tc: false, steer: 100, rumble: true, quality: 'auto', shadows: true, fx: true, far: 100, fps: false, vol: 100, musicVol: 100, sfxVol: 100, engVol: 100, rollVol: 100 };
/** grip, help of the front wheels in a slide, help that holds the nose */
export const DRIVE = { arcade: { grip: 1.14, slide: 1.15, yaw: 1.25 }, sim: { grip: 1, slide: 1, yaw: 1 }, real: { grip: 0.94, slide: 0.45, yaw: 0.35 } };
const load = () => { try { const v = JSON.parse(localStorage.getItem(KEY) || '{}'); return { ...DEFAULTS, ...v, engVol: v.engVol ?? v.sfxVol ?? 100 }; /* engines used to share the slider of the effects */ } catch { return { ...DEFAULTS }; } };

const ROWS = {
  play: [['drive', ['arcade', 'sim', 'real']], ['camera', [0, 1, 2]], ['tc'], ['steer', 40, 160], ['rumble']],
  video: [['quality', ['auto', 'low', 'mid', 'high']], ['shadows'], ['fx'], ['far', 50, 130], ['fps']],
  sound: [['vol', 0, 100], ['musicVol', 0, 100], ['engVol', 0, 100], ['sfxVol', 0, 100], ['rollVol', 0, 100]], keys: [], about: [],
};

export class Settings {
  constructor(g) {
    this.g = g; this.v = load(); this.tab = 'play'; this.el = $('#set'); this.on = false;
    this.el.addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) { this.tab = b.dataset.tab; this.draw(); if (g.pad.used) this.el.querySelector(`[data-tab=${this.tab}]`).focus(); g.audio.ui(); } });
  }
  /** Everything a new route or a new car has to be told again. */
  apply() {
    const g = this.g, v = this.v, a = g.audio; a.volumes(v.vol / 100, v.musicVol / 100, v.sfxVol / 100, v.engVol / 100, v.rollVol / 100); g.pad.motors = v.rumble; $('#fps').hidden = !v.fps;
    const p = g.perf, top = { auto: 1, high: 1, mid: 0.8, low: 0.6 }[v.quality], was = p.scale; p.auto = v.quality === 'auto'; if (this.q !== v.quality) { p.scale = top; this.q = v.quality; } if (was !== p.scale) g.resize();
    if (g.phys) { g.phys.aid = { ...DRIVE[v.drive], tc: v.tc }; } if (g.rig) g.rig.lift = [0.62, 0.8, 1][v.camera];
    const w = g.world; if (w?.sky) { w.sky.sun.castShadow = v.shadows; w.scatter.range = v.far / 100; w.scatter.quality = v.quality === 'low' ? 0.55 : p.scale < 0.75 && p.auto ? 0.55 : 1; w.scatter.last.x = 1e9; g.particles.off = !v.fx; }
  }
  set(k, x) { this.v[k] = x; this.apply(); this.draw(); }
  open() { if (this.on) return; this.on = true; this.old = { ...this.v }; this.el.hidden = false; this.draw(); if (this.g.pad.used) this.el.querySelector('[data-tab]').focus(); }
  close(save) { if (!this.on) return; this.on = false; this.el.hidden = true; if (save) { try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* private mode */ } } else this.v = this.old; this.apply(); this.g.syncUi(); if (this.g.pad.used) this.g.pad.focus(this.g.state); }
  reset() { this.v = { ...DEFAULTS }; this.apply(); this.draw(); }

  draw() {
    const g = this.g, t = g.t, S = t.set, box = $('#setb'), f = document.activeElement?.dataset?.k, mk = (n, c, x) => { const e = document.createElement(n); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; }, btn = (x, on, fn, k) => { const b = mk('button', '', x); b.type = 'button'; b.dataset.k = k; if (on !== null) b.setAttribute('aria-pressed', on); b.onclick = () => { fn(); g.audio.ui(); }; return b; };
    for (const b of this.el.querySelectorAll('[data-tab]')) { b.setAttribute('aria-pressed', b.dataset.tab === this.tab); b.querySelector('span').textContent = S.tabs[b.dataset.tab]; } box.innerHTML = ''; box.append(mk('h3', '', S.tabs[this.tab]));
    for (const [k, a, b] of ROWS[this.tab]) {
      const r = mk('div', 'row'), c = mk('div', 'ctl'), v = this.v[k]; r.append(mk('span', '', S[k]), c);
      if (Array.isArray(a)) { const s = mk('div', 'seg join'); a.forEach((x, i) => s.append(btn(S.opt[k][i], v === x, () => this.set(k, x), `${k}:${x}`))); c.append(s); }
      else if (a !== undefined) { const i = mk('input'), o = mk('output', '', `${v}%`); Object.assign(i, { type: 'range', min: a, max: b, step: 5, value: v }); i.dataset.k = k; i.setAttribute('aria-label', S[k]); const p = () => i.style.setProperty('--p', `${((i.value - a) / (b - a)) * 100}%`); p(); i.oninput = () => { this.v[k] = +i.value; o.textContent = `${i.value}%`; p(); this.apply(); }; c.append(i, o); }
      else { const q = btn('', v, () => this.set(k, !v), k); q.className = 'sw'; q.setAttribute('aria-label', S[k]); c.append(mk('em', '', v ? t.on : t.offS), q); }
      box.append(r);
    }
    if (S.note[this.tab]) box.append(mk('p', 'note', S.note[this.tab]));
    if (this.tab === 'keys') { const list = (h, L) => { const d = mk('div', 'kl'); d.append(mk('h4', '', h)); for (const [k, x] of L) { const p = mk('p'); p.append(mk('kbd', '', k), mk('span', '', x)); d.append(p); } return d; }, w = mk('div', 'kls'); w.append(list(S.kb, [...S.menuKeys, ...t.keys]), list(t.pad, g.pad.keys())); box.append(w); const b = btn(g.pad.on ? t.padSet : t.padOut, null, () => g.pad.open(), 'pad'); b.className = 'btn'; b.disabled = !g.pad.on; box.append(b); }
    if (this.tab === 'about') { box.append(mk('p', 'ver', `PRL Rally ${version}`)); for (const x of S.about) box.append(mk('p', '', x)); }
    if (f) this.el.querySelector(`[data-k="${f}"]`)?.focus();
  }
}
