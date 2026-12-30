import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clamp, damp, lerp, smoothstep } from '../util/math.js';
import { adaptFiatMaterials } from './fiatMaterials.js';

// Fiat 125p Kombi "Nocna Poczta" — the visual model comes from a Blender-built GLB
// (models/fiat125p, copied to /public/models/fiat125p_kombi.glb).
// Hierarchy in the GLB: vehicle_fiat_125p -> body_chassis (body_shell, greenhouse,
// glazing, details, plates, door_decals, wheel_wells), wheel_front_L/R, wheel_rear_L/R,
// roof_rack (roof_rack_frame, packages_group -> pkg_01..pkg_03).
const WHEEL_R = 0.30;            // tyre outer radius in the GLB (dia 600 mm)
const WHEELBASE = 2.50;          // front axle at +1.447, rear at -1.059 (in model X)
const CAR_URL = `${import.meta.env.BASE_URL}models/fiat125p_scene.glb`;

function makeCarEnv() {
  // cheap painted environment for paint/chrome reflections
  const faces = [];
  const mk = (top, bottom, warm) => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, top);
    g.addColorStop(0.72, bottom);
    g.addColorStop(1, warm || '#221a14');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return c;
  };
  const side = () => mk('#0a1220', '#1c2740', '#3a2a1e');
  faces.push(side(), side(), mk('#060a12', '#0a101a', '#0a101a'), mk('#232a34', '#39424e', '#4a4a44'), side(), side());
  const t = new THREE.CubeTexture(faces);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.72)');
  g.addColorStop(0.5, 'rgba(0,0,0,0.38)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Car {
  constructor(materials) {
    this.group = new THREE.Group();
    this.group.name = 'car';
    this.chassis = new THREE.Group();
    this.group.add(this.chassis);
    // The GLB is authored with its nose along +X; the physics frame drives
    // along +Z, so the whole visual car is rotated into the physics frame.
    this.model = new THREE.Group();
    this.model.rotation.y = -Math.PI / 2;
    this.chassis.add(this.model);

    this.wheels = [];
    this.headlightMeshes = [];
    this.parcels = [];
    this.tailMat = null;
    this.revMat = null;
    this.env = makeCarEnv();
    this.ready = false;
    this.modelLoaded = false;

    this._loadModel();

    // soft contact shadow, so the car never looks pasted onto the snow
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.30, 4.75),
      new THREE.MeshBasicMaterial({
        map: makeShadowTexture(), transparent: true, opacity: 0.85,
        depthWrite: false, color: 0x05070c, toneMapped: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.035;
    shadow.renderOrder = 2;
    this.chassis.add(shadow);
    this.contactShadow = shadow;

    // --- lamps ---
    this.headlights = [];
    this.headlightsOn = true;
    this.brakeAmount = 0;
    for (const side of [-1, 1]) {
      const sl = new THREE.SpotLight(0xffd9a8, 10, 46, 0.42, 0.72, 1.5);
      sl.position.set(side * 0.42, 0.66, 2.05);
      sl.target.position.set(side * 2.6, -0.45, 22.0);
      this.chassis.add(sl);
      this.chassis.add(sl.target);
      this.headlights.push(sl);
    }
    // a whisper of cool fill so the car has a silhouette at night
    const fill = new THREE.PointLight(0x9db8e8, 2.0, 11, 2.0);
    fill.position.set(0, 3.0, 0.4);
    this.chassis.add(fill);
    // brake lights spill a little red onto the snow behind the car
    const brakeLight = new THREE.PointLight(0xff1c0a, 0, 7, 2.0);
    brakeLight.position.set(0, 0.65, -2.35);
    this.chassis.add(brakeLight);
    this.brakeLight = brakeLight;
    // tail-light glow sprites (positions in chassis frame, +Z is the car's nose)
    for (const side of [-1, 1]) {
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: materials.glowTex, color: 0xff2f1c, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      glow.position.set(side * 0.56, 0.56, -2.13);
      glow.scale.setScalar(0.55);
      this.chassis.add(glow);
      this.tailGlowSprites = this.tailGlowSprites || [];
      this.tailGlowSprites.push(glow);
    }
    // no interior glow mesh: the GLB has dark tinted glass and a box behind the
    // windscreen read as a cardboard crate inside the cabin
    this.interior = null;

    // --- state ---
    this.pos = new THREE.Vector3();
    this.yaw = 0;
    this.forwardVel = 0;
    this.lateralVel = 0;
    this.steer = 0;
    this.steerInputSmooth = 0;
    this.pitch = 0;
    this.roll = 0;
    this.bodyPitch = 0;
    this.bodyRoll = 0;
    this.frontSpin = 0;
    this.rearSpin = 0;
    this.offroad = 0;
    this.throttleSm = 0;
    this.distanceDriven = 0;
    this.velocity = new THREE.Vector2();
    this.lastPos = new THREE.Vector3();
    this.collisionRadius = 1.20;
    this.grounded = true;
  }

  // ---------------------------------------------------------------- GLB model
  _loadModel() {
    const loader = new GLTFLoader();
    loader.load(CAR_URL, (gltf) => {
      const root = gltf.scene;
      root.name = 'fiat125p_root';
      adaptFiatMaterials(root);

      // --- wheels: pivot node (steer) -> mesh node (spin about local Z)
      const wheelDefs = [
        ['wheel_front_L', true], ['wheel_front_R', true],
        ['wheel_rear_L', false], ['wheel_rear_R', false],
      ];
      for (const [name, front] of wheelDefs) {
        const pivot = root.getObjectByName(name);
        const spin = root.getObjectByName(name + '_mesh') || (pivot && pivot.children[0]);
        if (!pivot || !spin) continue;
        // the right-hand wheels were mirrored with a 180° yaw — the lathe geometry is
        // symmetric, so drop it and let both sides spin about the same local Z axis
        spin.rotation.set(0, 0, 0);
        this.wheels.push({ pivot, spin, front });
      }

      // --- cargo parcels (bounce animation)
      ['pkg_01', 'pkg_02', 'pkg_03'].forEach((name, i) => {
        const node = root.getObjectByName(name);
        if (node) {
          this.parcels.push({
            node, baseY: node.position.y, baseX: node.position.x,
            phase: i * 2.1, side: i === 1 ? -1 : 1,
          });
        }
      });

      // --- materials: env reflections, night look, lamp emissives
      const envNames = { paint: 1.15, chrome: 0.75, mirror: 1.1, glass: 0.9, rack: 0.9, steel: 0.8, badge_red: 0.9 };
      root.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material;
        if (!m) return;
        const nm = m.name || '';
        const transparent = !!m.transparent || nm === 'glass' || nm === 'decal';
        o.castShadow = !transparent;
        o.receiveShadow = true;
        if (nm in envNames) {
          m.envMap = this.env;
          m.envMapIntensity = envNames[nm];
          m.needsUpdate = true;
        }
        if (nm === 'paint') {
          m.emissive.setHex(0x2a0504);
          m.emissiveIntensity = 0.8;
        } else if (nm === 'chrome') {
          // dull 1970s chrome: the moon-light specular no longer blooms on the hubcaps
          m.roughness = 0.55;
          m.metalness = 0.9;
          m.color.setRGB(0.55, 0.556, 0.566);
        } else if (nm === 'glass') {
          m.depthWrite = false;
          m.side = THREE.FrontSide;
        } else if (nm === 'decal') {
          m.depthWrite = false;
          o.renderOrder = 1;
        } else if (nm === 'lens_white') {
          m.emissiveIntensity = 2.0;
          this.headlightMeshes.push(o);
        } else if (nm === 'lens_amber') {
          m.emissiveIntensity = 0.9;
        } else if (nm === 'lens_rev') {
          m.emissiveIntensity = 0;
          this.revMat = m;
        } else if (nm === 'lens_red' && !this.tailMat) {
          // clone so braking can drive emissive without touching other meshes
          this.tailMat = m.clone();
          this.tailMat.emissiveIntensity = 0.8;
          this.tailMatBase = 0.8;
        }
        if (nm === 'lens_red' && this.tailMat) o.material = this.tailMat;
      });

      this.model.add(root);
      this.modelLoaded = true;
      this.ready = true;
    }, undefined, (err) => {
      console.error('[car] GLB load failed', err);
      window.__ERRORS = window.__ERRORS || [];
      window.__ERRORS.push('car GLB load failed: ' + (err && err.message ? err.message : err));
    });
  }

  reset(x, z, yaw, groundY) {
    this.pos.set(x, groundY, z);
    this.yaw = yaw;
    this.forwardVel = 0;
    this.lateralVel = 0;
    this.steer = 0;
    this.frontSpin = 0;
    this.rearSpin = 0;
    this.velocity.set(0, 0);
    this.lastPos.copy(this.pos);
    this.group.position.copy(this.pos);
    this.group.rotation.y = yaw;
  }

  update(dt, input, sampleHeight, colliders, pondPR) {
    // --- steering smoothing ---
    this.steerInputSmooth = damp(this.steerInputSmooth, input.steer, 9, dt);
    const speed = Math.hypot(this.forwardVel, this.lateralVel);
    const maxSteer = lerp(0.66, 0.075, smoothstep(0, 16, Math.abs(this.forwardVel)));
    this.steer = this.steerInputSmooth * maxSteer;

    // --- longitudinal ---
    const throttle = input.throttle;
    this.throttleSm = damp(this.throttleSm, throttle, 7, dt);
    const forward = new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw));
    const right = new THREE.Vector2(Math.cos(this.yaw), -Math.sin(this.yaw));

    const onIce = pondPR < 0.99;
    const accel = (onIce ? 4.2 : this.offroad > 0.5 ? 4.6 : 7.4) * throttle;
    if (throttle > 0) this.forwardVel += accel * dt;
    else if (throttle < 0) this.forwardVel += accel * 0.75 * dt;
    // drag + rolling resistance
    const drag = onIce ? 0.10 : this.offroad > 0.5 ? 0.55 : 0.22;
    this.forwardVel -= this.forwardVel * drag * dt;
    this.forwardVel -= Math.sign(this.forwardVel) * 0.6 * dt;
    // handbrake: lock the rear wheels, scrub speed but keep enough momentum
    // for the tail to come round
    if (input.handbrake) {
      this.forwardVel *= Math.exp(-0.9 * dt);
    }
    this.forwardVel = clamp(this.forwardVel, -7.5, 25.5);
    if (Math.abs(this.forwardVel) < 0.03) this.forwardVel = 0;

    // --- yaw (front-axle steering, rear axle stays planted) ---
    const grip = onIce ? 0.55 : this.offroad > 0.5 ? 0.78 : 1.0;
    const hb = input.handbrake;
    const speedAbs = Math.abs(this.forwardVel);
    let yawRate = (this.forwardVel / WHEELBASE) * Math.tan(this.steer) * grip;
    // Handbrake locks the rear: the rear tyres lose lateral grip and the tail
    // steps out in the direction of the front wheels. Rear-wheel drive means
    // the front axle only steers, it never pulls the car round.
    if (hb && speedAbs > 2.0) {
      const dir = Math.sign(this.forwardVel);
      const amount = clamp((speedAbs - 2.0) / 9.0, 0, 1);
      yawRate += this.steer * dir * (1.1 + 1.8 * amount);
    }
    // tyres can only pull so much sideways: this keeps fast corners wide and
    // stops the car from pivoting like a forklift around its centre. With the
    // handbrake the rear is sliding, so allow a much quicker rotation.
    const maxLat = onIce ? (hb ? 6.0 : 3.2) : this.offroad > 0.5 ? (hb ? 8.0 : 4.6) : (hb ? 12.5 : 7.8);
    const maxYaw = maxLat / Math.max(4.5, speedAbs);
    yawRate = clamp(yawRate, -maxYaw, maxYaw);
    this.yaw += yawRate * dt;

    // --- lateral slip ---
    // Snow gives a little drift, but the rear axle is not a steering axle:
    // no artificial tail kick, and the sideways velocity bleeds off quickly.
    // The handbrake drops rear grip hard and lets the car slide.
    const latGrip = hb ? (onIce ? 0.70 : this.offroad > 0.5 ? 0.80 : 0.85) : (onIce ? 1.15 : this.offroad > 0.5 ? 3.4 : 6.2);
    this.lateralVel += -yawRate * this.forwardVel * (hb ? 0.11 : 0.012) * dt;
    this.lateralVel *= Math.exp(-latGrip * dt);

    // --- integrate ---
    forward.set(Math.sin(this.yaw), Math.cos(this.yaw));
    right.set(Math.cos(this.yaw), -Math.sin(this.yaw));
    const vx = forward.x * this.forwardVel + right.x * this.lateralVel;
    const vz = forward.y * this.forwardVel + right.y * this.lateralVel;
    this.pos.x += vx * dt;
    this.pos.z += vz * dt;
    this.distanceDriven += Math.hypot(vx * dt, vz * dt);
    this.velocity.set(vx, vz);

    // --- collisions ---
    for (const c of colliders) {
      const dx = this.pos.x - c.x, dz = this.pos.z - c.z;
      const minD = this.collisionRadius + c.r;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD * minD && d2 > 1e-5) {
        const d = Math.sqrt(d2);
        const nx = dx / d, nz = dz / d;
        this.pos.x = c.x + nx * minD;
        this.pos.z = c.z + nz * minD;
        const vn = vx * nx + vz * nz;
        if (vn < 0) {
          this.forwardVel *= 0.55;
          this.lateralVel *= 0.55;
          this.forwardVel -= vn * 0.3;
        }
      }
    }
    // keep inside the world
    const rr = Math.hypot(this.pos.x, this.pos.z);
    if (rr > 360) {
      this.pos.x *= 360 / rr; this.pos.z *= 360 / rr;
      this.forwardVel *= 0.7;
    }

    // --- ground follow ---
    const g = sampleHeight(this.pos.x, this.pos.z);
    const hF = sampleHeight(this.pos.x + Math.sin(this.yaw) * 1.25, this.pos.z + Math.cos(this.yaw) * 1.25);
    const hB = sampleHeight(this.pos.x - Math.sin(this.yaw) * 1.06, this.pos.z - Math.cos(this.yaw) * 1.06);
    const hR = sampleHeight(this.pos.x + Math.cos(this.yaw) * 0.70, this.pos.z - Math.sin(this.yaw) * 0.70);
    const hL = sampleHeight(this.pos.x - Math.cos(this.yaw) * 0.70, this.pos.z + Math.sin(this.yaw) * 0.70);
    this.pos.y = g;
    const targetPitch = Math.atan2(hB - hF, 2.31);
    const targetRoll = Math.atan2(hR - hL, 1.40);
    this.pitch = damp(this.pitch, targetPitch, 8, dt);
    this.roll = damp(this.roll, targetRoll, 8, dt);
    // gravity along the grade: climbs slow the car, descents pull it
    this.forwardVel += 9.8 * Math.sin(this.pitch) * 0.55 * dt;
    this.forwardVel = clamp(this.forwardVel, -7.5, 30.5);

    // --- suspension / body attitude ---
    const accelVisual = (this.throttleSm * 0.035) - (input.handbrake ? 0.03 : 0);
    const latAccel = yawRate * this.forwardVel * 0.010;
    const bump = this.offroad * 0.012 * Math.sin(performance.now() * 0.02 + this.distanceDriven * 3);
    this.bodyPitch = damp(this.bodyPitch, -accelVisual + bump, 6, dt);
    this.bodyRoll = damp(this.bodyRoll, clamp(latAccel, -0.09, 0.09), 6, dt);

    this.group.position.set(this.pos.x, this.pos.y, this.pos.z);
    this.group.rotation.y = this.yaw;
    this.chassis.rotation.x = this.pitch + this.bodyPitch;
    this.chassis.rotation.z = this.roll + this.bodyRoll;
    // no whole-body sine bob: the old idle wobble read as a micro-jump while
    // accelerating; suspension attitude comes from pitch/roll instead
    this.chassis.position.y = 0;

    // --- wheels (GLB nodes: pivot = steer about model Y, mesh = spin about model Z)
    // Rear-wheel drive: the rear tyres also spin up under throttle, while the
    // front axle only rolls. The handbrake locks the rear pair.
    const driveSlip = input.throttle > 0 && !hb ? this.throttleSm * 1.1 : 0;
    this.frontSpin -= this.forwardVel * dt / WHEEL_R;
    this.rearSpin -= (hb ? 0 : this.forwardVel + driveSlip) * dt / WHEEL_R;
    for (const w of this.wheels) {
      w.spin.rotation.z = w.front ? this.frontSpin : this.rearSpin;
      w.pivot.rotation.y = w.front ? this.steer * 0.9 : 0;
    }

    // --- cargo bounce on the roof rack ---
    if (this.parcels.length) {
      const t = performance.now() * 0.001;
      const rough = this.offroad > 0.5 ? 1 : 0;
      const amp = 0.004 + Math.abs(this.forwardVel) * 0.0005 + rough * 0.012;
      for (const p of this.parcels) {
        const wob = Math.sin(t * (7.0 + Math.abs(this.forwardVel) * 0.3) + p.phase) * amp
          + Math.sin(t * 2.3 + p.phase * 1.7) * 0.0025;
        p.node.position.y = p.baseY + wob * 0.5;
        p.node.position.x = p.baseX - this.brakeAmount * 0.006;
        p.node.rotation.z = wob * 0.9 * p.side;
        p.node.rotation.x = wob * 0.5;
      }
    }

    // headlights respond to speed
    const target = 10 + Math.abs(this.forwardVel) * 0.06;
    for (const h of this.headlights) h.intensity = damp(h.intensity, target, 3, dt);
    // brake lamps: pedal against the direction of travel, or the handbrake
    const reversing = this.forwardVel < -0.3;
    const braking = input.handbrake || (reversing ? input.throttle > 0.05 : input.throttle < -0.05);
    this.brakeAmount = damp(this.brakeAmount, braking ? 1 : 0, 18, dt);
    const b = this.brakeAmount;
    const on = this.headlightsOn ? 1 : 0;
    for (const h of this.headlightMeshes) h.material.emissiveIntensity = 1.5 * on;
    if (this.revMat) this.revMat.emissiveIntensity = reversing ? 1.6 : 0;
    for (const s of this.tailGlowSprites) {
      s.material.opacity = 0.28 * on + 0.48 * b;
      s.scale.setScalar(0.5 + 0.26 * b);
    }
    if (this.tailMat) this.tailMat.emissiveIntensity = this.tailMatBase * on + 2.2 * b;
    if (this.brakeLight) this.brakeLight.intensity = 1.4 * b;
    if (this.interior) this.interior.material.opacity = 0.42 + 0.06 * Math.sin(performance.now() * 0.002);

    return { speed: Math.hypot(this.forwardVel, this.lateralVel), onIce };
  }

  get speedKmh() { return Math.abs(this.forwardVel) * 3.6; }

  worldHeadlightPositions(out) {
    // chassis frame: +Z is the nose, +X is the car's left
    out[0].set(-0.46, 0.57, 2.05).applyMatrix4(this.chassis.matrixWorld);
    out[1].set(0.46, 0.57, 2.05).applyMatrix4(this.chassis.matrixWorld);
    return out;
  }
}
