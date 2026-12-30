import * as THREE from 'three';
import { buildWorld } from './world/world.js';
import { Car } from './car/car.js';
import { Post } from './fx/post.js';
import { UI } from './ui/ui.js';
import { AudioEngine } from './audio/audio.js';
import { CAMERA_NAMES } from './ui/i18n.js';
import { Snowfall, Spindrift, HeadlightBeams, ChimneySmoke, ParticlePool } from './fx/fx.js';
import { SkidMarks } from './fx/skid.js';
import { DeliveryBeacon } from './world/beacon.js';
import { damp, clamp, wrap, smoothstep, mulberry32 } from './util/math.js';
import { MOON_DIR } from './world/sky.js';
import { PERF_LEVELS, PerfGovernor } from './perf.js';

const params = new URLSearchParams(location.search);

export class Game {
  constructor() {
    this.state = 'loading';
    this.time = 0;
    this.simTime = 0;
    this.freeze = false;
    this.frame = 0;
    this.cameraMode = 0;
    this.camReverse = 0;
    this.zoom = 0;
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.dragging = false;
    this.lastDragAt = -99;
    this.headlightsOn = true;
    this.deliverTimer = 0;
    this.delivered = 0;
    this.nextTarget = 0;
    this.drivingTime = 0;
    this.quality = params.get('quality') || 'high';
    // Firefox na tym samym GPU jest wyraźnie wolniejszy od Chrome, więc startuje
    // niżej, a regulator (src/perf.js) podnosi poziom, jeśli klatki są szybkie.
    this.isFirefox = /firefox/i.test(navigator.userAgent || '');
    this.manualQuality = params.has('quality');
    const startLevel = this.manualQuality
      ? (this.quality === 'high' ? 0 : 3)
      : (this.isFirefox ? 2 : 0);
    this.perf = new PerfGovernor({ level: startLevel });
    this.perfLevel = this.perf.level;
    this.dpr = parseFloat(params.get('dpr') || '') || this.effectiveDpr(this.perfLevel);

    this.canvas = document.getElementById('scene');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 6000);
    this.camera.position.set(0, 5, 20);

    this.ui = new UI({
      onStart: () => this.start(),
      onLang: (l) => this.setLang(l),
      onResume: () => this.togglePause(false),
      onRestart: () => this.restart(),
      onFree: () => this.continueDriving(),
      onQuality: (q) => this.setQuality(q),
      onFog: (on) => this.setFog(on),
      onVolume: (v) => { this.audio.setVolume(v); },
      onGesture: () => { this.audio.init(); this.audio.resume(); },
    });
    this.audio = new AudioEngine();

    this.input = { throttle: 0, steer: 0, handbrake: false };
    this.keys = new Set();
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.camTmp = new THREE.Vector3();
    this.lookTmp = new THREE.Vector3();
    this.hlPositions = [new THREE.Vector3(), new THREE.Vector3()];

    const lang = (navigator.language || 'pl').slice(0, 2).toLowerCase() === 'pl' ? 'pl' : 'en';
    this.lang = lang;
    this.ui.setLang(lang);
    this.ui.showLoading(true);
    this.ui.showTitle(false);
    this.ui.setQualityButtons(this.quality);
    this.fogOn = false;

    window.addEventListener('resize', () => this.onResize());
    this.bindInput();

    this.init().catch((e) => {
      console.error(e);
      document.querySelector('.loading-copy').textContent = 'Błąd / Error: ' + e.message;
    });

    this.loop = this.loop.bind(this);
    this.lastT = performance.now();
    requestAnimationFrame(this.loop);
  }

  async init() {
    await new Promise((r) => setTimeout(r, 80));
    console.time('buildWorld');
    this.world = buildWorld(this.renderer, this.scene);
    console.timeEnd('buildWorld');
    console.log('world stats', this.scene.children.length);
    if (this.world.setFog) this.world.setFog(this.fogOn);
    this.ui.setFogButtons(this.fogOn);
    this.materials = this.world.materials;
    this.car = new Car(this.materials);
    this.skids = new SkidMarks(this.scene);
    this.beacon = new DeliveryBeacon(this.scene, this.materials);
    this.scene.add(this.car.group);
    this.startPoint = this.world.start;
    this.ui.buildMinimap(this.world);
    this.resetParcels();
    this.car.reset(this.startPoint.x, this.startPoint.z, this.startPoint.yaw, this.startPoint.y);
    this.car.group.position.y = this.world.groundAt(this.startPoint.x, this.startPoint.z);
    this.car.pos.y = this.car.group.position.y;
    this.world.updateWarmLights(this.car.pos, 1);

    // camera start
    const back = new THREE.Vector3(Math.sin(this.startPoint.yaw), 0, Math.cos(this.startPoint.yaw));
    this.camPos.copy(this.car.pos).addScaledVector(back, -8).add(new THREE.Vector3(0, 3.2, 0));
    this.camLook.copy(this.car.pos).add(new THREE.Vector3(0, 1.2, 0)).addScaledVector(back, 6);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);

    // fx
    this.snow = new Snowfall(this.materials.flakeTex, 7500, 58);
    this.scene.add(this.snow.points);
    this.drift = new Spindrift(this.materials.flakeTex, 300, 48);
    this.scene.add(this.drift.points);
    this.beams = new HeadlightBeams();
    this.car.chassis.add(this.beams.group);
    this.spray = new ParticlePool(this.materials.flakeTex, 220, 0.20, 0xdfeaff, 0.55);
    this.scene.add(this.spray.points);
    this.exhaust = new ParticlePool(this.materials.smokeTex, 90, 0.55, 0x8d98aa, 0.16);
    this.scene.add(this.exhaust.points);
    this.sparkle = new ParticlePool(this.materials.glowTex, 90, 0.22, 0xffc27a, 0.9);
    this.scene.add(this.sparkle.points);
    this.poolSystems = [this.spray, this.exhaust, this.sparkle];

    this.hlSprites = [];
    for (let i = 0; i < 2; i++) {
      const sp = new THREE.Sprite(this.materials.headlightGlow.clone());
      sp.material.opacity = 0.5;
      sp.scale.setScalar(1.10);
      this.scene.add(sp);
      this.hlSprites.push(sp);
    }

    console.time('post');
    this.post = new Post(this.renderer, this.scene, this.camera, this.quality);
    console.timeEnd('post');
    this.post.setQuality(this.quality);
    this.onResize();

    // first render + title
    this.time = 0;
    this.state = 'title';
    this.ui.showLoading(false);
    this.ui.showTitle(true);
    console.time('firstUpdateCamera');
    this.updateCamera(1 / 60, true);
    console.timeEnd('firstUpdateCamera');
    console.time('firstRender');
    this.post.render(this.time);
    console.timeEnd('firstRender');
    this.emitExhaust(0.5);
    const gl = this.renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    console.log('GL', dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'n/a');

    window.__GAME = this;
    this.ready = true;
  }

  resetParcels() {
    const targets = this.world.housePack.houseData
      .filter((h) => h.delivery !== undefined)
      .sort((a, b) => a.delivery - b.delivery);
    this.targets = targets;
    this.nextTarget = 0;
    this.delivered = 0;
    this.deliverTimer = 0;
    for (const t of targets) {
      t.delivered = false;
      const mo = this.world.propsPak.mailboxObjects.find((m) => m.house.id === t.id);
      if (mo) { mo.flag.rotation.z = -1.2; mo.halo.scale.setScalar(1.4); }
    }
    this.ui.setParcels(0, targets.length);
    if (this.deliveryFx && this.deliveryFx.mesh) this.scene.remove(this.deliveryFx.mesh);
    this.deliveryFx = null;
    this.setBeaconTarget(0);
  }

  setBeaconTarget(i) {
    if (!this.beacon) return;
    const t = this.targets && this.targets[i];
    if (!t) { this.beacon.hide(); return; }
    const mb = t.mailbox;
    this.beacon.setTarget(mb.x, this.world.groundAt(mb.x, mb.z), mb.z);
  }

  start() {
    if (this.state !== 'title') return;
    this.audio.init();
    this.audio.resume();
    this.audio.setVolume(parseInt(this.ui.els.volume.value, 10) / 100 || 0.7);
    this.state = 'playing';
    this.ui.showTitle(false);
    this.updateCamera(1 / 60, true);
    this.ui.showHints(true);
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.ui.showHints(false), 14000);
    this.ui.toast(this.lang === 'pl' ? 'Poczta nocna wyrusza' : 'The night mail sets off', 2400);
    this.orbitYaw = 0;
    this.orbitPitch = 0;
    this.camReverse = 0;
    this.checkAudioUnlock();
  }

  checkAudioUnlock() {
    clearTimeout(this._audioCheck);
    this._audioCheck = setTimeout(() => {
      const ctx = this.audio.ctx;
      if (!ctx || ctx.state === 'running') return;
      this.ui.toast(this.lang === 'pl' ? 'Kliknij, aby włączyć dźwięk' : 'Click to enable sound', 4200);
      const unlock = () => {
        this.audio.resume();
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      };
      window.addEventListener('pointerdown', unlock, { once: true });
      window.addEventListener('keydown', unlock, { once: true });
    }, 700);
  }

  restart() {
    this.ui.showPause(false);
    this.ui.showFinale(false);
    this.resetParcels();
    this.car.reset(this.startPoint.x, this.startPoint.z, this.startPoint.yaw, this.startPoint.y);
    this.car.group.position.y = this.world.groundAt(this.startPoint.x, this.startPoint.z);
    this.car.pos.y = this.car.group.position.y;
    this.drivingTime = 0;
    this.distance = 0;
    this.state = 'playing';
    this.input.throttle = 0; this.input.steer = 0;
    this.cameraMode = 0;
    this.camReverse = 0;
    this.audio.resume();
  }

  continueDriving() {
    this.ui.showFinale(false);
    this.state = 'playing';
  }

  setLang(l) {
    this.lang = l;
    this.ui.setLang(l);
    document.querySelectorAll('.dest-name').forEach(() => { });
    if (this.world && this.targets && this.targets[this.nextTarget]) {
      const t = this.targets[this.nextTarget];
      if (t.name && t.name.name && t.name.name[l]) this.ui.els.destName.textContent = t.name.name[l];
    }
  }

  // ---- regulacja wydajności -------------------------------------------------
  effectiveDpr(level) {
    const cap = PERF_LEVELS[level].dpr;
    const native = window.devicePixelRatio || 1;
    // cap to górna granica; powyżej natywnej nie ma sensu, poniżej 1 renderujemy taniej.
    return Math.min(cap, Math.max(1, native));
  }

  applyPerfLevel(level) {
    const L = PERF_LEVELS[Math.max(0, Math.min(PERF_LEVELS.length - 1, level))];
    this.perfLevel = PERF_LEVELS.indexOf(L);
    this.dpr = this.effectiveDpr(this.perfLevel);
    this.renderer.setPixelRatio(this.dpr);
    if (this.post) {
      this.post.setQuality(L.bloom ? 'high' : 'low');
      this.post.bloom.enabled = L.bloom;
      this.post.smaa.enabled = L.smaa;
    }
    if (this.world) {
      if (this.world.setLightBudget) this.world.setLightBudget(L.lights);
      if (this.world.setShadowSize) this.world.setShadowSize(L.shadow);
    }
    this.renderer.shadowMap.enabled = L.shadow > 0;
    this.onResize();
    return L;
  }

  setFog(on) {
    this.fogOn = !!on;
    if (this.world && this.world.setFog) this.world.setFog(this.fogOn);
    this.ui.setFogButtons(this.fogOn);
  }

  setQuality(q) {
    this.quality = q;
    const target = q === 'high' ? 0 : 3;   // "Ostra" = pełny poziom, "Płynna" = poziom 3
    this.perf.setMin(q === 'high' ? 0 : 3);
    this.applyPerfLevel(this.perf.pin(target));
    this.ui.setQualityButtons(q);
  }

  // ---- licznik FPS (klawisz F) ----------------------------------------------
  toggleFps() {
    if (!this.fpsEl) {
      const d = document.createElement('div');
      d.id = 'fps';
      d.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:20;padding:4px 8px;border-radius:3px;'
        + 'background:rgba(6,10,18,.72);color:#bcd3f5;font:11px/1.4 ui-monospace,Consolas,monospace;'
        + 'letter-spacing:.04em;pointer-events:none;display:none';
      document.body.appendChild(d);
      this.fpsEl = d;
    }
    this.fpsOn = !this.fpsOn;
    this.fpsEl.style.display = this.fpsOn ? 'block' : 'none';
  }

  updateFpsHud() {
    if (!this.fpsOn || !this.fpsEl) return;
    const L = PERF_LEVELS[this.perfLevel];
    this.fpsEl.textContent = `${Math.round(this.perf.fps || 0)} fps · dpr ${this.dpr.toFixed(2)} · ${L.name}`
      + ` · świateł ${L.lights} · cień ${L.shadow}${this.perf.auto ? '' : ' · ręcznie'}`;
  }

  onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.post) this.post.setSize(w, h, this.renderer.getPixelRatio());
    const scale = (h * this.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2));
    this.sizeScale = scale;
    if (this.snow) this.snow.uniforms.uSizeScale.value = scale;
    if (this.drift) this.drift.uniforms.uSizeScale.value = scale;
    if (this.poolSystems) for (const p of this.poolSystems) p.setScale(this.dpr, scale);
  }

  bindInput() {
    const codeMap = {
      KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
      KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
    };
    const GAME_KEYS = new Set([
      'KeyW', 'KeyA', 'KeyS', 'KeyD',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'KeyM', 'KeyC', 'KeyH', 'KeyR',
    ]);
    const isTyping = (el) => !!el && (
      el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable
    );
    const isGameKey = (e) => GAME_KEYS.has(e.code)
      || (e.key && e.key.length === 1 && GAME_KEYS.has(`Key${e.key.toUpperCase()}`));

    window.addEventListener('keydown', (e) => {
      if (isTyping(e.target)) return;
      // Stop Firefox's "search for text when you start typing" from eating WASD.
      if (isGameKey(e)) e.preventDefault();
      if (this.audio.ctx && this.audio.ctx.state !== 'running' && this.state !== 'paused') this.audio.resume();
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'Space') {
        if (this.state === 'title') this.start();
        else if (this.state === 'playing') this.input.handbrake = true;
      }
      if (e.code === 'Escape') {
        if (this.state === 'playing') this.togglePause(true);
        else if (this.state === 'paused') this.togglePause(false);
      }
      if (e.code === 'KeyM') {
        this.audio.init();
        this.audio.resume();
        this.audio.setMuted(!this.audio.muted);
        this.ui.toast(this.audio.muted ? this.ui.t('toast.muted') : this.ui.t('toast.unmuted'), 1600);
      }
      if (e.code === 'KeyF') {
        this.toggleFps();
      }
      if (e.code === 'KeyC' && this.state === 'playing') {
        this.cameraMode = (this.cameraMode + 1) % 3;
        const names = CAMERA_NAMES[this.lang] || CAMERA_NAMES.pl;
        this.ui.toast(names[this.cameraMode], 1400);
      }
      if (e.code === 'KeyH' && this.state === 'playing') {
        this.headlightsOn = !this.headlightsOn;
        this.ui.toast(this.ui.t('toast.headlights') + (this.headlightsOn ? ' · on' : ' · off'), 1400);
      }
      if (e.code === 'KeyR' && this.state === 'playing') {
        this.resetToRoad();
      }
      if (codeMap[e.code] && this.state === 'playing') this.updateDriveInput();
    }, { passive: false });
    // Firefox uses keypress for its type-ahead find; cancel it there as well.
    window.addEventListener('keypress', (e) => {
      if (isTyping(e.target)) return;
      if (isGameKey(e)) e.preventDefault();
    }, { passive: false });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space') this.input.handbrake = false;
      this.updateDriveInput();
    });

    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing') return;
      this.dragging = true;
      this.dragX = e.clientX;
      this.dragY = e.clientY;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.orbitYaw -= (e.clientX - this.dragX) * 0.005;
      this.orbitPitch = clamp(this.orbitPitch + (e.clientY - this.dragY) * 0.02, -1.5, 4);
      this.orbitYaw = clamp(this.orbitYaw, -2.6, 2.6);
      this.dragX = e.clientX; this.dragY = e.clientY;
      this.lastDragAt = this.time;
    });
    this.canvas.addEventListener('pointerup', () => { this.dragging = false; this.lastDragAt = this.time; });
    this.canvas.addEventListener('wheel', (e) => {
      if (this.state !== 'playing') return;
      this.zoom = clamp(this.zoom + e.deltaY * 0.01, -2.4, 6);
      e.preventDefault();
    }, { passive: false });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.state === 'playing') this.audio.resume();
    });
  }

  updateDriveInput() {
    let throttle = 0, steer = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    this.input.throttle = throttle;
    this.input.steer = steer;
  }

  resetToRoad() {
    const near = this.world.road.nearest(this.car.pos.x, this.car.pos.z, 60);
    if (!near) return;
    const s = near.sample;
    this.car.reset(s.p.x, s.p.z, Math.atan2(s.t.x, s.t.z), this.world.groundAt(s.p.x, s.p.z));
    this.car.group.position.y = this.car.pos.y;
    this.audio.chime('bell');
    this.ui.toast(this.lang === 'pl' ? 'Z powrotem na drodze' : 'Back on the road', 1600);
  }

  togglePause(on) {
    if (on && this.state === 'playing') {
      this.state = 'paused';
      this.ui.showPause(true);
      this.audio.suspend();
    } else if (!on && this.state === 'paused') {
      this.state = 'playing';
      this.ui.showPause(false);
      this.audio.resume();
    }
  }

  get pondPR() { return this.world.base.pondPR(this.car.pos.x, this.car.pos.z); }

  simulate(dt) {
    this.time += dt;
    this.simTime += dt;
    const car = this.car;
    const groundAt = this.world.groundAt;

    // how far off the ploughed road are we?
    const nearRoad = this.world.road.nearest(car.pos.x, car.pos.z, 16);
    const offDist = nearRoad ? nearRoad.dist : 20;
    car.offroad = clamp((offDist - 4.1) / 3.0, 0, 1);

    const res = car.update(dt, this.input, groundAt, this.world.colliders, this.pondPR);
    this.distance = car.distanceDriven;
    if (this.skids) this.skids.update(dt, this.time, car, groundAt, this.input.handbrake);
    if (this.deliveryFx) this.updateDeliveryFx(dt);
    if (this.beacon) this.beacon.update(this.time);
    if (this.state === 'playing') this.drivingTime += dt;

    // moon shadow follows the car
    const moon = this.world.moon;
    moon.position.copy(car.pos).addScaledVector(MOON_DIR, 170);
    moon.target.position.copy(car.pos);
    moon.target.updateMatrixWorld();

    // warm lights: reassign a few times a second
    if (!this._lightT || this.time - this._lightT > 0.22) {
      this._lightT = this.time;
      this.world.updateWarmLights(car.pos, 1);
    }

    // effects
    this.snow.update(this.time, this.camera.position, car.pos, new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw)), this.dpr, this.sizeScale);
    this.drift.update(this.time, this.camera.position, this.dpr, this.sizeScale);
    this.beams.update(this.time);
    this.beams.group.visible = this.cameraMode !== 2;
    this.beams.uniforms.uOpacity.value = this.headlightsOn ? 0.05 : 0.0;
    this.materials.shared.time.value = this.time;
    this.world.skyMat.uniforms.uTime.value = this.time;
    this.world.starMat.uniforms.uTime.value = this.time;
    this.world.smoke.update(this.time, this.dpr, this.sizeScale);
    this.world.halos.update(this.dpr, this.sizeScale);
    if (this.world.pennants) this.world.pennants.update(this.time);
    this.spray.update(dt);
    this.exhaust.update(dt);
    this.sparkle.update(dt);

    // car lights
    const lightsOn = this.headlightsOn;
    car.headlightsOn = lightsOn;
    const forTarget = 10;
    for (const l of car.headlights) l.intensity = lightsOn ? forTarget : 0;
    for (const m of car.headlightMeshes) m.visible = true;
    for (const l of this.world.pointPool) { /* warm village lights always on */ }

    // spray + exhaust
    const speed = Math.abs(res.speed);
    if (speed > 2.0) {
      const p = new THREE.Vector3();
      const dir = new THREE.Vector3(car.velocity.x, 0, car.velocity.y).normalize();
      const emitRate = Math.min(38, speed * 2.2) * (this.pondPR < 1 ? 0.6 : 1);
      this._sprayAcc = (this._sprayAcc || 0) + dt * emitRate * (res.onIce ? 0.35 : 1);
      while (this._sprayAcc > 1) {
        this._sprayAcc -= 1;
        const side = Math.random() < 0.5 ? -1 : 1;
        p.set(side * 0.56, 0.12, -0.88).applyMatrix4(car.chassis.matrixWorld);
        this.spray.spawn(
          p.x, p.y, p.z,
          -dir.x * speed * 0.12 + (Math.random() - 0.5) * 0.8,
          0.4 + Math.random() * 1.1,
          -dir.z * speed * 0.12 + (Math.random() - 0.5) * 0.8,
          0.45 + Math.random() * 0.5, 0.22,
        );
      }
    }
    this._exhAcc = (this._exhAcc || 0) + dt * (3 + Math.max(0, this.input.throttle) * 5);
    while (this._exhAcc > 1) {
      this._exhAcc -= 1;
      const p = new THREE.Vector3(-0.35, 0.3, -1.58).applyMatrix4(car.chassis.matrixWorld);
      const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
      this.exhaust.spawn(
        p.x, p.y, p.z,
        -fwd.x * 0.7 + (Math.random() - 0.5) * 0.18,
        0.18 + Math.random() * 0.2,
        -fwd.z * 0.7 + (Math.random() - 0.5) * 0.18,
        1.6 + Math.random() * 1.2, 0.12,
      );
    }

    // headlight glow sprites follow
    if (this.hlSprites) {
      car.worldHeadlightPositions(this.hlPositions);
      for (let i = 0; i < this.hlSprites.length; i++) {
        this.hlSprites[i].position.copy(this.hlPositions[i]);
        this.hlSprites[i].material.opacity = this.headlightsOn ? 0.55 : 0.08;
      }
    }

    if (this.state === 'playing') this.updateDelivery(dt, res.speed);

    this.audio.update(dt, res.speed, this.input.throttle, res.onIce ? 0.2 : (this.car.offroad || 0));

    // UI
    this.ui.updateSpeed(car.speedKmh);
    this.updateCamera(dt);
    this.updateDeliveryHud();
  }

  updateDelivery(dt, speed) {
    if (this.deliveryFx) return;
    const t = this.targets[this.nextTarget];
    if (!t) return;
    const dx = t.mailbox.x - this.car.pos.x;
    const dz = t.mailbox.z - this.car.pos.z;
    const dist = Math.hypot(dx, dz);
    const near = dist < 5.4;
    const stopped = Math.abs(speed) < 0.55;
    if (near && stopped) {
      this.deliverTimer += dt;
      this.ui.setPrompt(true, clamp(this.deliverTimer / 0.9, 0, 1), false);
      if (this.deliverTimer >= 0.9) this.beginDelivery(t);
    } else {
      this.deliverTimer = Math.max(0, this.deliverTimer - dt * 0.8);
      this.ui.setPrompt(dist < 18, clamp(this.deliverTimer / 0.9, 0, 1), near && !stopped);
    }
  }

  updateDeliveryHud() {
    const t = this.targets[this.nextTarget];
    if (!t) { this.ui.hideDestination(); return; }
    const dx = t.mailbox.x - this.car.pos.x;
    const dz = t.mailbox.z - this.car.pos.z;
    const dist = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, dz) - this.car.yaw;
    const nObj = t.name;
    const nm = nObj && nObj.name && nObj.name[this.lang] ? nObj.name[this.lang] : (this.lang === 'pl' ? 'Dom' : 'House');
    this.ui.updateDestination(nm, dist, wrap(bearing, Math.PI * 2));
    this.ui.drawMinimap(this.car, this.targets, this.nextTarget, this.time);
  }

  beginDelivery(house) {
    this.deliverTimer = 0;
    this.ui.setPrompt(false, 0);
    this.beacon.hide();
    const fwd = new THREE.Vector3(Math.sin(this.car.yaw), 0, Math.cos(this.car.yaw));
    const from = new THREE.Vector3(
      this.car.pos.x - fwd.x * 1.75,
      this.car.pos.y + 1.00,
      this.car.pos.z - fwd.z * 1.75,
    );
    const to = new THREE.Vector3(
      house.mailbox.x,
      this.world.groundAt(house.mailbox.x, house.mailbox.z) + 1.15,
      house.mailbox.z,
    );
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.36, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xb18454, roughness: 0.82 }),
    );
    box.castShadow = true;
    g.add(box);
    const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf0e3c4, roughness: 0.8 });
    const rb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.38), ribbonMat);
    const rb2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.38, 0.05), ribbonMat);
    g.add(rb, rb2);
    const pglow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.materials.glowTex, color: 0xffc27c, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    }));
    pglow.scale.setScalar(1.15);
    g.add(pglow);
    g.position.copy(from);
    this.scene.add(g);
    this.deliveryFx = { t: 0, house, mesh: g, from, to, burst: false };
    this.audio.chime('pickup');
  }

  updateDeliveryFx(dt) {
    const fx = this.deliveryFx;
    if (!fx) return;
    fx.t += dt;
    const p = clamp(fx.t / 1.30, 0, 1);
    const pos = fx.from.clone().lerp(fx.to, p);
    pos.y += Math.sin(Math.PI * p) * 1.85;
    fx.mesh.position.copy(pos);
    fx.mesh.rotation.y += dt * 9;
    fx.mesh.rotation.x += dt * 2.4;
    const sc = p > 0.75 ? 1 - (p - 0.75) * 2.2 : 1;
    fx.mesh.scale.setScalar(Math.max(0.15, sc));
    if (!fx.burst && p > 0.62) {
      fx.burst = true;
      const q = fx.house.mailbox;
      const gy = this.world.groundAt(q.x, q.z) + 1.15;
      for (let i = 0; i < 22; i++) {
        const a = Math.random() * Math.PI * 2;
        this.sparkle.spawn(
          q.x, gy, q.z,
          Math.cos(a) * (0.4 + Math.random() * 1.0),
          0.5 + Math.random() * 1.4,
          Math.sin(a) * (0.4 + Math.random() * 1.0),
          0.8 + Math.random() * 0.8, 0.18,
        );
      }
      this.audio.chime('deliver');
    }
    if (p >= 1) this.finishDelivery(fx.house);
  }

  finishDelivery(house) {
    if (this.deliveryFx && this.deliveryFx.mesh) this.scene.remove(this.deliveryFx.mesh);
    this.deliveryFx = null;
    house.delivered = true;
    const mo = this.world.propsPak.mailboxObjects.find((m) => m.house.id === house.id);
    if (mo) {
      mo.flag.rotation.z = 0.4;
      mo.halo.scale.setScalar(3.0);
    }
    this.delivered++;
    this.ui.setParcels(this.delivered, this.targets.length);
    const nm = house.name && house.name.name && house.name.name[this.lang] ? house.name.name[this.lang] : (this.lang === 'pl' ? 'Dom' : 'House');
    const lightsLine = this.lang === 'pl' ? 'Światła zapalone.' : 'The lights are on.';
    this.ui.toast(`${nm}. ${lightsLine}`, 3600);
    this.nextTarget++;
    if (this.nextTarget >= this.targets.length) {
      this.beacon.hide();
      setTimeout(() => this.finale(), 2600);
    } else {
      this.setBeaconTarget(this.nextTarget);
    }
  }

  finale() {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    this.state = 'finale';
    this.ui.setPrompt(false, 0);
    this.ui.hideDestination();
    const km = (this.car.distanceDriven / 1000).toFixed(1).replace('.', this.lang === 'pl' ? ',' : '.');
    const mm = Math.floor(this.drivingTime / 60), ss = Math.floor(this.drivingTime % 60);
    this.ui.showFinale(true, {
      distance: `${km} ${this.ui.t('hud.km')}`,
      time: `${mm}:${String(ss).padStart(2, '0')}`,
    });
    this.audio.chime('bell');
    setTimeout(() => { if (this.state === 'finale') this.audio.chime('bell'); }, 2200);
    this.input.throttle = 0; this.input.steer = 0;
    this.keyFree = true;
  }

  updateCamera(dt, snap = false) {
    const car = this.car;
    const speed = Math.abs(this.car.forwardVel);
    const pos = this.camTmp;
    const look = this.lookTmp;

    if (this.state === 'title' || this.state === 'loading') {
      const baseYaw = car.yaw + 2.55 + Math.sin(this.time * 0.055) * 0.18;
      const r = 8.8 + Math.sin(this.time * 0.11) * 0.5;
      pos.set(
        car.pos.x + Math.sin(baseYaw) * r,
        car.pos.y + 2.9 + Math.sin(this.time * 0.08) * 0.25,
        car.pos.z + Math.cos(baseYaw) * r,
      );
      look.copy(car.pos);
      look.x += Math.sin(car.yaw) * 9;
      look.z += Math.cos(car.yaw) * 9;
      look.y += 1.6;
      this.camera.position.copy(pos);
      this.camera.lookAt(look);
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
      this.camPos.copy(pos);
      this.camLook.copy(look);
      return;
    }

    // smooth orbit back to centre when driving
    if (!this.dragging && this.time - this.lastDragAt > 1.4) {
      this.orbitYaw = damp(this.orbitYaw, 0, 1.1, dt);
      this.orbitPitch = damp(this.orbitPitch, 0, 1.1, dt);
    }

    // When the car actually rolls backwards, swing the chase camera around
    // to the front so the player sees the road behind. Damped so it arcs
    // around the car instead of cutting through it.
    const revTarget = this.state === 'playing' && car.forwardVel < -0.35 ? 1 : 0;
    this.camReverse = snap ? revTarget : damp(this.camReverse, revTarget, 3.0, dt);
    const rev = this.camReverse;
    const carFwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));

    let fovTarget = 54 + Math.min(10, speed * 0.5);
    if (this.cameraMode === 1) {
      // high chase
      const yaw = car.yaw + Math.PI * rev + this.orbitYaw;
      pos.set(
        car.pos.x - Math.sin(yaw) * (12 + this.zoom),
        car.pos.y + 7.2 + this.orbitPitch,
        car.pos.z - Math.cos(yaw) * (12 + this.zoom),
      );
      look.copy(car.pos).addScaledVector(carFwd, 10 * (1 - 2 * rev));
      look.y += 0.6;
      fovTarget = 48;
    } else if (this.cameraMode === 2) {
      // bonnet: when reversing, pull the camera back to the front chase and
      // swing the look towards the rear, so reverse works in every camera mode
      const off = new THREE.Vector3(0.15, 1.30, 1.25).applyMatrix4(car.chassis.matrixWorld);
      const bLook = off.clone().addScaledVector(carFwd, 16);
      bLook.y -= 0.9;
      if (rev > 0.001) {
        const frontPos = new THREE.Vector3(
          car.pos.x + carFwd.x * (7.9 + speed * 0.05),
          car.pos.y + 2.80,
          car.pos.z + carFwd.z * (7.9 + speed * 0.05),
        );
        const rearLook = new THREE.Vector3(
          car.pos.x - carFwd.x * 5.6,
          car.pos.y + 1.15,
          car.pos.z - carFwd.z * 5.6,
        );
        off.lerp(frontPos, rev);
        bLook.lerp(rearLook, rev);
      }
      this.camera.position.copy(off);
      this.camera.lookAt(bLook);
      this.camera.fov = (62 + Math.min(8, speed * 0.3)) * (1 - rev) + 54 * rev;
      this.camera.updateProjectionMatrix();
      this.camPos.copy(this.camera.position);
      this.camLook.copy(bLook);
      return;
    } else {
      // chase
      const yaw = car.yaw + Math.PI * rev + this.orbitYaw;
      const dist = 7.9 + speed * 0.05 + this.zoom;
      pos.set(
        car.pos.x - Math.sin(yaw) * dist,
        car.pos.y + 2.80 + this.orbitPitch,
        car.pos.z - Math.cos(yaw) * dist,
      );
      look.copy(car.pos).addScaledVector(carFwd, 5.6 * (1 - 2 * rev));
      look.y += 1.15;
    }

    const ground = this.world.groundAt(pos.x, pos.z);
    if (pos.y < ground + 0.7) pos.y = ground + 0.7;

    if (snap) {
      this.camPos.copy(pos);
      this.camLook.copy(look);
    } else {
      const posLambda = this.cameraMode === 1 ? 3.2 : 4.6;
      this.camPos.x = damp(this.camPos.x, pos.x, posLambda, dt);
      this.camPos.y = damp(this.camPos.y, pos.y, posLambda * 0.9, dt);
      this.camPos.z = damp(this.camPos.z, pos.z, posLambda, dt);
      this.camLook.x = damp(this.camLook.x, look.x, 7, dt);
      this.camLook.y = damp(this.camLook.y, look.y, 7, dt);
      this.camLook.z = damp(this.camLook.z, look.z, 7, dt);
    }

    // shake
    const shakeAmt = Math.min(0.03, speed * 0.0015) * (this.car.offroad || 0);
    const t = this.time;
    this.camPos.y += Math.sin(t * 13.1) * shakeAmt + Math.sin(t * 7.7) * shakeAmt * 0.5;
    this.camPos.x += Math.sin(t * 11.3) * shakeAmt * 0.6;

    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    this.camera.fov = damp(this.camera.fov, fovTarget, 2.5, dt || 0.016);
    this.camera.updateProjectionMatrix();
  }

  emitExhaust(scale) {
    if (!this.exhaust) return;
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Vector3(-0.35, 0.3, -1.58).applyMatrix4(this.car.chassis.matrixWorld);
      const fwd = new THREE.Vector3(Math.sin(this.car.yaw), 0, Math.cos(this.car.yaw));
      this.exhaust.spawn(p.x, p.y, p.z, -fwd.x * 0.7, 0.2, -fwd.z * 0.7, 2.2, 0.1);
    }
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.lastT) / 1000) || 0.016;
    this.lastT = now;
    if (this.freeze || this.state === 'loading') {
      if (this.post) this.post.render(this.time);
      return;
    }
    if (this.state === 'paused' || this.state === 'finale') {
      this.updateCamera(dt);
      this.post.render(this.time);
      return;
    }
    this.stepSim(dt);
    if (now) {
      const r = this.perf.sample(dt);
      if (r.changed) this.applyPerfLevel(r.level);
    }
    this.post.render(this.time);
    this.updateFpsHud();
  }

  stepSim(dt) {
    const steps = Math.max(1, Math.round(dt / (1 / 60)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.simulate(h);
  }

  /* ---------- debug / screenshot helpers ---------- */
  debugTeleport(t, lateral = 0, speed = 0) {
    const s = this.world.road.atT(t);
    const x = s.p.x + s.right.x * lateral;
    const z = s.p.z + s.right.z * lateral;
    const y = this.world.groundAt(x, z);
    this.car.reset(x, z, Math.atan2(s.t.x, s.t.z), y);
    this.car.pos.y = y;
    this.car.group.position.set(x, y, z);
    this.car.group.rotation.y = this.car.yaw;
    this.car.chassis.rotation.set(0, 0, 0);
    this.car.chassis.position.set(0, 0, 0);
    this.car.group.updateMatrixWorld(true);
    this.car.forwardVel = speed;
    this.camPos.copy(this.car.pos).add(new THREE.Vector3(0, 3, -7));
    this.world.updateWarmLights(this.car.pos, 1);
    this.updateCamera(1, true);
  }

  debugSetFree(x, y, z, tx, ty, tz, fov = 50) {
    this.freeze = true;
    this.camera.position.set(x, y, z);
    this.camera.lookAt(new THREE.Vector3(tx, ty, tz));
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  debugStep(seconds) {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) this.simulate(1 / 60);
  }

  debugRender() {
    this.post.render(this.time);
  }
}
