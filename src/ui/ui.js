import { STRINGS } from './i18n.js';
import { POND } from '../world/terrain.js';

const $ = (sel) => document.querySelector(sel);

export class UI {
  constructor(handlers = {}) {
    this.h = handlers;
    this.lang = 'pl';
    this.els = {
      ui: $('#ui'),
      title: $('#title'),
      loading: $('#loading'),
      pause: $('#pause'),
      finale: $('#finale'),
      parcels: $('#parcel-count'),
      dest: $('#destination'),
      destName: $('#destination .dest-name'),
      destDist: $('#destination .dest-dist'),
      arrow: $('#dest-arrow'),
      prompt: $('#deliver-prompt'),
      promptTitle: $('#deliver-prompt b'),
      promptSub: $('#deliver-prompt span'),
      ring: $('#deliver-prompt .ring-fg'),
      speedVal: $('#speed-val'),
      needle: $('#speedo-needle'),
      fill: $('#speedo-fill'),
      hints: $('#hints'),
      toast: $('#toast'),
      volume: $('#volume'),
      map: $('#minimap'),
      mapCanvas: $('#minimap-canvas'),
    };
    this.buildTicks();
    this.bind();
    this.hideHintsTimer = null;
  }

  buildTicks() {
    const g = $('#speedo-ticks');
    const cx = 90, cy = 106, rOuter = 66, rInner = 59;
    let html = '';
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI - (i / 10) * Math.PI;
      const major = i % 2 === 0;
      const r1 = major ? rOuter - 8 : rOuter - 5;
      const x1 = cx + Math.cos(a) * r1, y1 = cy - Math.sin(a) * r1;
      const x2 = cx + Math.cos(a) * rInner, y2 = cy - Math.sin(a) * rInner;
      html += `<line class="${major ? 'major' : ''}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
    }
    g.innerHTML = html;
  }

  bind() {
    const start = () => this.h.onStart && this.h.onStart();
    $('#start-btn').addEventListener('click', start);
    this.els.title.addEventListener('click', (e) => {
      if (e.target.closest('[data-lang]')) return;
      start();
    });
    document.querySelectorAll('[data-lang]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.h.onLang && this.h.onLang(b.dataset.lang);
      });
    });
    document.querySelectorAll('[data-action]').forEach((b) => {
      b.addEventListener('click', () => {
        const a = b.dataset.action;
        if (a === 'resume') this.h.onResume && this.h.onResume();
        if (a === 'restart') this.h.onRestart && this.h.onRestart();
        if (a === 'free') this.h.onFree && this.h.onFree();
      });
    });
    document.querySelectorAll('[data-quality]').forEach((b) => {
      b.addEventListener('click', () => this.h.onQuality && this.h.onQuality(b.dataset.quality));
    });
    document.querySelectorAll('[data-fog]').forEach((b) => {
      b.addEventListener('click', () => this.h.onFog && this.h.onFog(b.dataset.fog === 'on'));
    });
    this.els.volume.addEventListener('input', () => {
      this.h.onVolume && this.h.onVolume(parseInt(this.els.volume.value, 10) / 100);
    });
    // first gesture unlocks audio
    const unlock = () => { this.h.onGesture && this.h.onGesture(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  setLang(lang) {
    this.lang = lang;
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
    for (const [key, val] of Object.entries(STRINGS[lang])) {
      document.querySelectorAll(`[data-i18n="${key}"]`).forEach((el) => {
        el.innerHTML = val;
      });
    }
  }

  t(key) {
    return (STRINGS[this.lang] || STRINGS.pl)[key] || key;
  }

  showLoading(on) {
    this.els.loading.classList.toggle('hidden', !on);
    if (on) this.els.loading.style.display = 'flex';
    else setTimeout(() => { this.els.loading.style.display = 'none'; }, 900);
  }

  showTitle(on) {
    this.els.title.classList.toggle('hidden', !on);
    this.els.ui.classList.toggle('hidden', on);
  }

  showPause(on) {
    this.els.pause.classList.toggle('hidden', !on);
  }

  showFinale(on, stats) {
    this.els.finale.classList.toggle('hidden', !on);
    if (on && stats) {
      $('#stat-distance').textContent = stats.distance;
      $('#stat-time').textContent = stats.time;
    }
  }

  setParcels(done, total) {
    this.els.parcels.textContent = `${done} / ${total}`;
  }

  updateDestination(name, dist, bearingRad) {
    if (!name) { this.els.dest.classList.remove('show'); return; }
    this.els.dest.classList.add('show');
    this.els.destName.textContent = name;
    this.els.destDist.textContent = dist < 1000
      ? `${Math.round(dist)} ${this.t('hud.m')}`
      : `${(dist / 1000).toFixed(1).replace('.', this.lang === 'pl' ? ',' : '.')} ${this.t('hud.km')}`;
    const bob = Math.sin(performance.now() * 0.005) * 3;
    this.els.arrow.style.transform = `translateY(${bob.toFixed(1)}px) rotate(${bearingRad * 180 / Math.PI}deg)`;
  }

  hideDestination() { this.els.dest.classList.remove('show'); }

  buildMinimap(world) {
    const c = this.els.mapCanvas;
    if (!c) return;
    const dpr = 2;
    c.width = 194 * dpr;
    c.height = 194 * dpr;
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.mapCtx = ctx;
    const samples = world.road.samples;
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const s of samples) {
      if (s.p.x < minX) minX = s.p.x;
      if (s.p.x > maxX) maxX = s.p.x;
      if (s.p.z < minZ) minZ = s.p.z;
      if (s.p.z > maxZ) maxZ = s.p.z;
    }
    minX -= 16; maxX += 16; minZ -= 16; maxZ += 16;
    const W = 194, H = 194, pad = 7;
    const s = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxZ - minZ));
    const ox = (W - (maxX - minX) * s) / 2 - minX * s;
    const oy = (H - (maxZ - minZ) * s) / 2 - minZ * s;
    this.map = { s, ox, oy };
    const pts = [];
    for (let i = 0; i < samples.length; i += 4) {
      pts.push([samples[i].p.x * s + ox, samples[i].p.z * s + oy]);
    }
    this.map.road = pts;
    this.map.last = 0;
    this.els.map.classList.add('show');
    this.drawMinimap(null, [], 0, 0);
  }

  drawMinimap(car, targets, nextTarget, time) {
    if (!this.map || !this.mapCtx) return;
    const now = performance.now();
    if (car && now - this.map.last < 70) return;
    this.map.last = now;
    const ctx = this.mapCtx;
    const W = 194, H = 194;
    const X = (x) => x * this.map.s + this.map.ox;
    const Y = (z) => z * this.map.s + this.map.oy;
    ctx.clearRect(0, 0, W, H);

    // frozen pond
    ctx.beginPath();
    ctx.ellipse(X(POND.x), Y(POND.z), POND.rx * this.map.s, POND.rz * this.map.s, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(22,48,74,0.75)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,160,205,0.38)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // the lane
    if (this.map.road) {
      ctx.beginPath();
      for (let i = 0; i < this.map.road.length; i++) {
        const p = this.map.road[i];
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.strokeStyle = 'rgba(198,218,240,0.85)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    const t = targets && targets[nextTarget];
    if (t && car) {
      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.beginPath();
      ctx.moveTo(X(car.pos.x), Y(car.pos.z));
      ctx.lineTo(X(t.mailbox.x), Y(t.mailbox.z));
      ctx.strokeStyle = 'rgba(75,255,156,0.38)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }

    if (targets) {
      for (const h of targets) {
        const x = X(h.mailbox.x), y = Y(h.mailbox.z);
        const current = h === t;
        const done = h.delivered;
        if (current) {
          const pulse = (time * 1.15) % 1;
          ctx.beginPath();
          ctx.arc(x, y, 4 + pulse * 8, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(75,255,156,${0.55 * (1 - pulse)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(x, y, current ? 4.8 : done ? 2.5 : 3.5, 0, Math.PI * 2);
        ctx.fillStyle = done ? 'rgba(150,165,180,0.55)' : current ? '#55ffa2' : 'rgba(244,185,104,1)';
        ctx.fill();
        ctx.font = 'bold 6.6px "Inter", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = current ? '#062015' : done ? 'rgba(230,238,245,0.5)' : '#2a1a08';
        ctx.fillText(String(h.delivery + 1), x, y + 0.4);
      }
    }

    if (car) {
      const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
      const px = X(car.pos.x), py = Y(car.pos.z);
      const L = 6.2, Wd = 3.3;
      ctx.beginPath();
      ctx.moveTo(px + fx * L, py + fz * L);
      ctx.lineTo(px - fx * L * 0.7 - fz * Wd, py - fz * L * 0.7 + fx * Wd);
      ctx.lineTo(px - fx * L * 0.7 + fz * Wd, py - fz * L * 0.7 - fx * Wd);
      ctx.closePath();
      ctx.fillStyle = '#ff8a5c';
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,18,28,0.9)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  updateSpeed(kmh) {
    const v = Math.min(100, Math.abs(kmh));
    this.els.speedVal.textContent = String(Math.round(kmh));
    this.els.needle.style.transform = `rotate(${-90 + (v / 100) * 180}deg)`;
    this.els.fill.style.strokeDashoffset = String(214 * (1 - v / 100));
  }

  setPrompt(state, progress = 0, slow = false) {
    const el = this.els.prompt;
    if (!state) { el.classList.remove('show'); return; }
    el.classList.add('show');
    this.els.promptTitle.textContent = this.t('hud.deliver');
    this.els.promptSub.textContent = slow ? this.t('hud.slow') : this.t('hud.stop');
    const circ = 119.4;
    this.els.ring.style.strokeDashoffset = String(circ * (1 - progress));
  }

  toast(text, ms = 2800) {
    const el = this.els.toast;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => el.classList.remove('show'), ms);
  }

  showHints(on) {
    this.els.hints.classList.toggle('hide', !on);
  }

  setQualityButtons(q) {
    document.querySelectorAll('[data-quality]').forEach((b) => b.classList.toggle('on', b.dataset.quality === q));
  }

  setFogButtons(on) {
    document.querySelectorAll('[data-fog]').forEach((b) => b.classList.toggle('on', b.dataset.fog === (on ? 'on' : 'off')));
  }

  setVolume(v) {
    this.els.volume.value = String(Math.round(v * 100));
  }
}
