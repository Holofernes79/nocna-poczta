// Everything you hear is synthesised: engine, wind, snow, bells and a slow
// generative music box. No audio files.

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.started = false;
    this.muted = false;
    this.volume = 0.7;
    this.speed = 0;
    this.throttle = 0;
    this.offroad = 0;
    this.nextChord = 0;
    this.nextNote = 0;
    this.nextBell = 0;
    this.chordIndex = 0;
  }

  init() {
    if (this.started) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.started = true;
    // Chrome may create the context suspended even inside a gesture; resume it
    // while the gesture is still active. Safari reports "interrupted".
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
      ctx.resume().catch(() => {});
    }

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;
    master.gain.setTargetAtTime(this.volume, ctx.currentTime, 1.2);

    // reverb send
    const convolver = ctx.createConvolver();
    convolver.buffer = this.makeImpulse(3.2, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    convolver.connect(wet).connect(master);
    this.reverb = convolver;

    // --- noise beds ---
    const noiseBuf = this.makeNoise(2.0);
    this.noiseBuf = noiseBuf;

    const wind = this.loopNoise(noiseBuf, 'lowpass', 420, 0.9);
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0;
    wind.filter.connect(this.windGain).connect(master);
    wind.source.start();

    const snow = this.loopNoise(noiseBuf, 'bandpass', 1500, 0.7);
    this.snowGain = ctx.createGain();
    this.snowGain.gain.value = 0.0;
    snow.filter.connect(this.snowGain).connect(master);
    snow.source.start();

    // --- engine ---
    const engineBus = ctx.createGain();
    engineBus.gain.value = 0.0;
    this.engineGain = engineBus;
    const engLP = ctx.createBiquadFilter();
    engLP.type = 'lowpass';
    engLP.frequency.value = 380;
    engLP.Q.value = 0.6;
    engLP.connect(engineBus).connect(master);

    const oscA = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscA.frequency.value = 32;
    const oscB = ctx.createOscillator();
    oscB.type = 'square';
    oscB.frequency.value = 16.1;
    const sub = ctx.createGain();
    sub.gain.value = 0.35;
    const gA = ctx.createGain(); gA.gain.value = 0.5;
    const gB = ctx.createGain(); gB.gain.value = 0.28;
    oscA.connect(gA).connect(engLP);
    oscB.connect(gB).connect(engLP);
    sub.connect(engineBus);

    // firing tremolo for that tiny two-cylinder putter
    const trem = ctx.createOscillator();
    trem.type = 'sine'; trem.frequency.value = 22;
    const tremGain = ctx.createGain(); tremGain.gain.value = 0.35;
    trem.connect(tremGain).connect(engineBus.gain);
    oscA.start(); oscB.start(); trem.start();
    this.oscA = oscA; this.oscB = oscB; this.trem = trem; this.engLP = engLP;
    this.engineBus = engineBus;

    // engine air hiss
    const hiss = this.loopNoise(noiseBuf, 'highpass', 900, 0.6);
    const hissGain = ctx.createGain(); hissGain.gain.value = 0.06;
    hiss.filter.connect(hissGain).connect(engineBus);
    hiss.source.start();

    // --- music ---
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.55;
    this.musicBus.connect(master);
    const musicSend = ctx.createGain();
    musicSend.gain.value = 0.5;
    this.musicBus.connect(musicSend).connect(convolver);

    this.nextChord = ctx.currentTime + 1.5;
    this.nextNote = ctx.currentTime + 4.0;
    this.nextBell = ctx.currentTime + 22.0;
    this.scheduler = setInterval(() => this.schedule(), 300);

    // opening swell
    this.swell();
  }

  makeNoise(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = 0.98 * last + 0.02 * white;
        d[i] = last * 3.2 + white * 0.35;
      }
    }
    return buf;
  }

  makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - Math.exp(-i / 200));
      }
    }
    return buf;
  }

  loopNoise(buf, type, freq, q) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    src.connect(filter);
    return { source: src, filter };
  }

  note(freq, when, dur, gain, type = 'sine', send = true, detune = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g);
    g.connect(this.musicBus);
    if (send) g.connect(this.reverb);
    o.start(when);
    o.stop(when + dur + 0.1);
  }

  pad(freqs, when, dur) {
    const ctx = this.ctx;
    for (const f of freqs) {
      for (const det of [-6, 5]) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        o.detune.value = det;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(0.020, when + 3.2);
        g.gain.linearRampToValueAtTime(0.0001, when + dur);
        o.connect(g).connect(this.musicBus);
        g.connect(this.reverb);
        o.start(when); o.stop(when + dur + 0.1);
      }
    }
  }

  schedule() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // slow chord bed: Dm – Bb – F – C
    const chords = [
      [50, 57, 62, 65],   // D3 A3 D4 F4
      [46, 53, 58, 62],   // Bb2 F3 Bb3 D4
      [41, 48, 53, 57],   // F2 C3 F3 A3
      [48, 55, 60, 64],   // C3 G3 C4 E4
    ];
    while (this.nextChord < now + 2.5) {
      const c = chords[this.chordIndex % chords.length];
      this.pad(c.map(midi), this.nextChord, 15.5);
      this.chordIndex++;
      this.nextChord += 13.5;
    }

    // sparse music-box notes from the D minor scale
    const scale = [62, 64, 65, 67, 69, 70, 72, 74, 77, 79, 81, 82];
    while (this.nextNote < now + 2.0) {
      if (Math.random() < 0.82) {
        const n = scale[Math.floor(Math.random() * scale.length)];
        const vel = 0.035 + Math.random() * 0.035;
        this.note(midi(n), this.nextNote, 2.8 + Math.random() * 2.0, vel, 'triangle');
        if (Math.random() < 0.35) {
          this.note(midi(n + 12), this.nextNote + 0.18, 2.0, vel * 0.45, 'sine');
        }
      }
      this.nextNote += 2.6 + Math.random() * 3.4;
    }

    // distant church bell, very quiet
    while (this.nextBell < now + 2.0) {
      this.bell(this.nextBell, 0.022);
      this.nextBell += 48 + Math.random() * 34;
    }
  }

  bell(when, gain = 0.10) {
    const ctx = this.ctx;
    const t = when || ctx.currentTime;
    const base = 196;
    const partials = [
      [0.5, 0.6], [1.0, 0.9], [1.19, 0.5], [1.5, 0.35], [2.0, 0.45], [2.74, 0.22], [3.0, 0.15],
    ];
    for (const [mult, amp] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = base * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain * amp, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 5.5 / mult);
      o.connect(g).connect(this.musicBus);
      g.connect(this.reverb);
      o.start(t); o.stop(t + 6.0);
    }
  }

  chime(kind = 'deliver') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.02;
    if (kind === 'deliver') {
      // small warm doorbell
      const seq = [74, 78, 81];
      seq.forEach((n, i) => this.note(midi(n), t + i * 0.11, 1.6, 0.10, 'sine'));
      this.note(midi(86), t + 0.44, 2.2, 0.05, 'triangle');
    } else if (kind === 'bell') {
      this.bell(t, 0.11);
    }
  }

  swell() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.pad([midi(38), midi(50), midi(57), midi(62)], t + 0.1, 9);
    this.note(midi(74), t + 1.2, 3.5, 0.03, 'triangle');
    this.note(midi(81), t + 2.0, 4.0, 0.026, 'sine');
  }

  update(dt, speed, throttle, offroad) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const sp = Math.abs(speed);
    const targetWind = 0.02 + Math.min(0.10, sp * 0.0035);
    this.windGain.gain.setTargetAtTime(this.muted ? 0 : targetWind, now, 0.4);
    const targetSnow = (offroad > 0.5 ? 0.05 : 0.012) * Math.min(1, sp / 6);
    this.snowGain.gain.setTargetAtTime(this.muted ? 0 : targetSnow, now, 0.3);

    const rpm = 820 + sp * 95 + Math.max(0, throttle) * 260;
    const fire = rpm / 60;
    this.oscA.frequency.setTargetAtTime(fire * 2.02, now, 0.12);
    this.oscB.frequency.setTargetAtTime(fire * 1.0, now, 0.12);
    this.trem.frequency.setTargetAtTime(fire, now, 0.12);
    this.engLP.frequency.setTargetAtTime(220 + fire * 7 + Math.max(0, throttle) * 180, now, 0.15);
    this.engineBus.gain.setTargetAtTime(this.muted ? 0 : 0.055 + Math.min(0.05, sp * 0.0025) + Math.max(0, throttle) * 0.02, now, 0.2);
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : v, this.ctx.currentTime, 0.2);
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.25);
  }

  suspend() { if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() {
    if (!this.ctx) { this.init(); return; }
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      return this.ctx.resume().catch(() => {});
    }
  }
}
