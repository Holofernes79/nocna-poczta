import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../util/math.js';

const TILE = 3.4; // metres of wood texture per tile

function scaleBoxUV(geo, w, h, d) {
  const uv = geo.attributes.uv;
  // BoxGeometry face order: +x, -x, +y, -y, +z, -z (4 verts each)
  const scales = [
    [d / TILE, h / TILE], [d / TILE, h / TILE],
    [w / TILE, d / TILE], [w / TILE, d / TILE],
    [w / TILE, h / TILE], [w / TILE, h / TILE],
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * scales[f][0], uv.getY(i) * scales[f][1]);
    }
  }
  uv.needsUpdate = true;
}

function box(w, h, d, x, y, z, opts = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (opts.uv !== false) scaleBoxUV(g, w, h, d);
  if (opts.rz) g.rotateZ(opts.rz);
  if (opts.rx) g.rotateX(opts.rx);
  if (opts.ry) g.rotateY(opts.ry);
  g.translate(x, y, z);
  return g;
}

function cyl(rt, rb, h, seg, x, y, z, rx = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

class Buckets {
  constructor() { this.map = new Map(); }
  add(key, geo) {
    if (!this.map.has(key)) this.map.set(key, []);
    this.map.get(key).push(geo);
  }
  merged() {
    const out = new Map();
    for (const [k, list] of this.map) {
      // ExtrudeGeometry is non-indexed while primitives are indexed; merge in
      // one consistent (non-indexed) form.
      const prepared = list.map((g) => (g.index ? g.toNonIndexed() : g));
      const g = mergeGeometries(prepared, false);
      if (g) out.set(k, g);
      prepared.forEach((x) => x.dispose());
      list.forEach((x) => { if (!prepared.includes(x)) x.dispose(); });
    }
    return out;
  }
}

function windowUnit(b, wW, wH, x, y, z, ry, lit, variant, glowPoints, houseM) {
  // frame
  const frame = 0.075;
  const g = new THREE.Group();
  const parts = [
    box(wW + frame * 2, frame, 0.10, 0, wH / 2 + frame / 2, 0, { uv: false }),
    box(wW + frame * 2, frame, 0.10, 0, -wH / 2 - frame / 2, 0, { uv: false }),
    box(frame, wH, 0.10, -wW / 2 - frame / 2, 0, 0, { uv: false }),
    box(frame, wH, 0.10, wW / 2 + frame / 2, 0, 0, { uv: false }),
  ];
  for (const p of parts) {
    p.rotateY(ry); p.translate(x, y, z); p.applyMatrix4(houseM); b.add('woodDark', p);
  }
  // sill
  const sill = box(wW + 0.24, 0.07, 0.18, 0, -wH / 2 - 0.09, 0.06, { uv: false });
  sill.rotateY(ry); sill.translate(x, y, z); sill.applyMatrix4(houseM); b.add('woodDark', sill);
  const snowSill = box(wW + 0.24, 0.05, 0.16, 0, -wH / 2 - 0.04, 0.07, { uv: false });
  snowSill.rotateY(ry); snowSill.translate(x, y, z); snowSill.applyMatrix4(houseM); b.add('roofSnow', snowSill);
  // glass
  const glass = new THREE.PlaneGeometry(wW, wH);
  glass.rotateY(ry);
  const goff = new THREE.Vector3(0, 0, 0.085).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  glass.translate(x + goff.x, y, z + goff.z);
  glass.applyMatrix4(houseM);
  // mullions, so the window reads as joinery and not a glowing slab
  for (const m of [
    [0.045, wH, 0],
    [wW, 0.045, 0],
  ]) {
    const bar = box(m[0], m[1], 0.05, 0, 0, 0.055, { uv: false });
    bar.rotateY(ry);
    bar.translate(x, y, z);
    bar.applyMatrix4(houseM);
    b.add('woodDark', bar);
  }
  if (lit) {
    b.add('win' + variant, glass);
    // soft light spill onto the wall around the window
    const card = new THREE.PlaneGeometry(wW * 1.8, wH * 1.6);
    card.rotateY(ry);
    const co = new THREE.Vector3(0, 0, 0.14).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    card.translate(x + co.x, y, z + co.z);
    card.applyMatrix4(houseM);
    b.add('glowCard', card);
    // world-space glow anchor
    const o = new THREE.Vector3(0, 0, 0.55).applyEuler(new THREE.Euler(0, ry, 0));
    const p = new THREE.Vector3(x + o.x, y + o.y, z + o.z).applyMatrix4(houseM);
    glowPoints.push({ x: p.x, y: p.y, z: p.z, scale: 1.0 });
    const o2 = new THREE.Vector3(0, 0, 1.6).applyEuler(new THREE.Euler(0, ry, 0));
    const lp = new THREE.Vector3(x + o2.x, y + o2.y, z + o2.z).applyMatrix4(houseM);
    return lp;
  }
  b.add('winDark', glass);
  return null;
}

export function buildHouses(layout, materials) {
  const b = new Buckets();
  const lightAnchors = [];
  const haloPoints = [];
  const eaveLights = [];
  const smokeOrigins = [];
  const lampPositions = [];
  const houseData = [];

  for (const house of layout.houses) {
    const rng = mulberry32(house.seed);
    const M = new THREE.Matrix4()
      .makeRotationY(house.rotY)
      .setPosition(house.x, house.y, house.z);
    const w = house.w, d = house.d, h = house.h, roofH = house.roof;
    const baseH = 0.55;
    const ridgeY = baseH + h + roofH;
    const wallTop = baseH + h;

    const add = (key, geo) => { geo.applyMatrix4(M); b.add(key, geo); };

    // foundation
    add('stone', box(w + 0.24, 1.3, d + 0.24, 0, -0.10, 0, { uv: true }));

    // walls
    add('wood', box(w, h, d, 0, baseH + h / 2, 0));

    // gable (triangular prism)
    if (!house.barn) {
      const shape = new THREE.Shape();
      shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(0, roofH); shape.closePath();
      const gable = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 1 });
      gable.translate(0, 0, -d / 2);
      gable.translate(0, wallTop, 0);
      // extrude UVs are in shape units; bring them close to the wall scale
      const uv = gable.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
      add('wood', gable);
    }

    // roof slabs
    const overhang = 0.62;
    const slopeHalf = w / 2 + overhang;
    const angle = Math.atan2(roofH, slopeHalf);
    const slopeLen = Math.hypot(slopeHalf, roofH) + 0.12;
    const midY = wallTop + roofH / 2;
    for (const side of [-1, 1]) {
      const rz = -side * angle;
      const cx = side * slopeHalf / 2;
      const thick = 0.16;
      add('woodDark', box(slopeLen, thick, d + 1.0, cx, midY, 0, { rz, uv: false }));
      // snow blanket
      const sn = box(slopeLen - 0.06, 0.26, d + 1.04, cx, midY + 0.2, 0, { rz, uv: false });
      add('roofSnow', sn);
      // soft eave roll
      const ex = side * (slopeHalf - 0.02);
      const ey = wallTop - Math.tan(angle) * overhang + 0.02;
      const roll = cyl(0.15, 0.15, d + 1.05, 6, ex, ey + 0.16, 0, Math.PI / 2, 0);
      add('roofSnow', roll);
    }
    // ridge roll
    add('roofSnow', cyl(0.19, 0.19, d + 1.06, 6, 0, ridgeY + 0.12, 0, Math.PI / 2, 0));

    // festive string along the front eave on the cosier houses
    if (!house.barn) {
      const count = Math.max(10, Math.round(w * 2.2));
      for (let i = 0; i <= count; i++) {
        const t = i / count;
        const lp = new THREE.Vector3(
          -w / 2 - 0.3 + t * (w + 0.6),
          wallTop - 0.30 - Math.sin(t * Math.PI) * 0.22,
          d / 2 + 0.62,
        ).applyMatrix4(M);
        eaveLights.push({ x: lp.x, y: lp.y, z: lp.z });
      }
    }

    // chimney
    if (!house.barn) {
      const chx = w * 0.22, chz = -d * 0.16;
      const chimH = 2.1;
      const chTop = ridgeY - roofH * 0.15 + chimH;
      add('stone', box(0.56, chimH + 1.0, 0.56, chx, ridgeY - roofH * 0.15 + chimH / 2 - 0.5, chz, { uv: true }));
      add('stone', box(0.7, 0.12, 0.7, chx, chTop + 0.02, chz, { uv: true }));
      add('roofSnow', box(0.66, 0.10, 0.66, chx, chTop + 0.11, chz, { uv: false }));
      const sp = new THREE.Vector3(chx, chTop + 0.2, chz).applyMatrix4(M);
      smokeOrigins.push(sp);
    }

    // windows
    const litP = house.lit;
    const winW = 0.92, winH = 1.05;
    const litWin = (p = litP) => rng() < p;
    const variant = Math.floor(rng() * 3);
    const frontZ = d / 2 + 0.02;
    const cols = house.barn ? 0 : (w > 9 ? 3 : 2);
    const xs = cols === 3 ? [-w * 0.31, 0, w * 0.31] : [-w * 0.24, w * 0.24];
    const doorX = cols === 3 ? w * 0.31 : -w * 0.24;
    for (let ci = 0; ci < xs.length; ci++) {
      if (Math.abs(xs[ci] - doorX) < 1.1) continue;
      const lit = litWin(Math.max(0.62, litP));
      const lp = windowUnit(b, winW, winH, xs[ci], baseH + 1.45, frontZ, 0, lit, variant, haloPoints, M);
      if (lp) lightAnchors.push({ ...lp, warm: true, power: 1 });
      if (h > 3.2) {
        const lit2 = litWin(litP * 0.8);
        const lp2 = windowUnit(b, winW * 0.9, winH * 0.85, xs[ci], baseH + 2.62, frontZ, 0, lit2, variant, haloPoints, M);
        if (lp2) lightAnchors.push({ ...lp2, warm: true, power: 0.7 });
      }
    }
    // side windows
    for (const side of [-1, 1]) {
      const wx = side * (w / 2 + 0.02);
      const lit = litWin(Math.max(0.5, litP * 0.8));
      const ry = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      const lp = windowUnit(b, winW, winH, wx, baseH + 1.55, 0, ry, lit, variant, haloPoints, M);
      if (lp) lightAnchors.push({ ...lp, warm: true, power: 0.6 });
    }
    // gable window
    if (!house.barn && roofH > 3.6) {
      const lit = litWin(litP * 0.5);
      const lp = windowUnit(b, 0.62, 0.7, 0, wallTop + roofH * 0.42, frontZ - 0.0, 0, lit, variant, haloPoints, M);
      if (lp) lightAnchors.push({ ...lp, warm: true, power: 0.5 });
    }

    // door (skip on barns)
    if (!house.barn) {
      const doorW = 0.98, doorH = 1.98;
      add('plank', box(doorW, doorH, 0.08, doorX, baseH + doorH / 2, frontZ + 0.02, { uv: false }));
      add('woodDark', box(doorW + 0.14, 0.10, 0.12, doorX, baseH + doorH + 0.03, frontZ + 0.04, { uv: false }));
      add('stone', box(1.5, 0.18, 0.7, doorX, baseH - 0.02, frontZ + 0.3, { uv: false }));
      // porch canopy
      add('woodDark', box(1.6, 0.1, 0.95, doorX, baseH + 2.45, frontZ + 0.35, { uv: false }));
      add('roofSnow', box(1.62, 0.09, 0.97, doorX, baseH + 2.55, frontZ + 0.35, { uv: false }));
      // door lantern for delivery houses
      if (house.delivery !== undefined) {
        const lp = new THREE.Vector3(doorX + doorW / 2 + 0.35, baseH + 2.1, frontZ + 0.16).applyMatrix4(M);
        lampPositions.push({ ...lp, warm: true });
        add('lampGlass', box(0.16, 0.22, 0.16, doorX + doorW / 2 + 0.35, baseH + 2.05, frontZ + 0.14, { uv: false }));
        add('metalDark', box(0.05, 0.06, 0.14, doorX + doorW / 2 + 0.35, baseH + 2.2, frontZ + 0.12, { uv: false }));
        lightAnchors.push({ ...lp, warm: true, power: 0.75 });
      }
    } else {
      // barn: big doors + hay loft opening
      const bw = Math.min(3.0, w * 0.4), bh = h * 0.72;
      add('plank', box(bw, bh, 0.1, 0, baseH + bh / 2, frontZ + 0.02, { uv: false }));
      add('woodDark', box(0.12, bh, 0.12, 0, baseH + bh / 2, frontZ + 0.09, { uv: false }));
      add('woodDark', box(bw, 0.14, 0.14, 0, baseH + bh * 0.55, frontZ + 0.09, { uv: false }));
      add('woodDark', box(1.0, 0.9, 0.08, 0, wallTop + roofH * 0.25, frontZ + 0.02, { uv: false }));
    }

    // balcony on some houses
    if (house.style === 1 && !house.barn) {
      const by = baseH + 2.25;
      add('plank', box(w * 0.72, 0.14, 0.9, 0, by, d / 2 + 0.45, { uv: false }));
      add('roofSnow', box(w * 0.72, 0.10, 0.92, 0, by + 0.12, d / 2 + 0.45, { uv: false }));
      const rail = 0.9;
      for (let i = 0; i <= 8; i++) {
        const x = -w * 0.36 + (w * 0.72) * (i / 8);
        add('woodDark', box(0.055, rail, 0.055, x, by + rail / 2, d / 2 + 0.86, { uv: false }));
      }
      add('woodDark', box(w * 0.72, 0.07, 0.09, 0, by + rail, d / 2 + 0.86, { uv: false }));
      add('roofSnow', box(w * 0.72, 0.06, 0.1, 0, by + rail + 0.05, d / 2 + 0.86, { uv: false }));
    }

    // carved battens on the gable
    if (!house.barn) {
      for (let i = 0; i < 5; i++) {
        const x = -w * 0.35 + i * (w * 0.7 / 4);
        add('woodDark', box(0.07, roofH * 0.55, 0.07, x, wallTop + roofH * 0.30, frontZ + 0.03, { uv: false }));
      }
    }

    // woodpile + snow cap
    if (rng() > 0.42 && !house.barn) {
      const px = w / 2 + 0.55, pz = -d * 0.1;
      for (let row = 0; row < 3; row++) {
        for (let k = 0; k < 4; k++) {
          const g = cyl(0.10, 0.10, 1.0, 7, px + (rng() - 0.5) * 0.12, baseH + 0.12 + row * 0.2, pz - 0.35 + k * 0.23, 0, Math.PI / 2);
          add('bark', g);
        }
      }
      add('roofSnow', box(0.45, 0.10, 1.2, px + 0.05, baseH + 0.72, pz, { uv: false }));
    }

    // snow drift against the front wall
    const drift = new THREE.SphereGeometry(1, 9, 6);
    drift.scale(w * 0.32, 0.34, 0.55);
    drift.translate(0, 0.12, d / 2 + 0.32);
    add('roofSnow', drift);

    houseData.push({ ...house, ridgeY, worldMatrix: M });
  }

  /* ------------------------- church ------------------------- */
  {
    const ch = layout.church;
    const M = new THREE.Matrix4().makeRotationY(ch.rotY).setPosition(ch.x, ch.y, ch.z);
    const add = (key, geo) => { geo.applyMatrix4(M); b.add(key, geo); };
    const W = 10.5, D = 21, H = 6.2, roofH = 6.4;
    add('stone', box(W + 0.4, 1.4, D + 0.4, 0, -0.2, 0, { uv: true }));
    add('wood', box(W, H, D, 0, 0.5 + H / 2, 0));

    // roof
    const wallTop = 0.5 + H;
    const ridgeY = wallTop + roofH;
    const overhang = 0.8;
    const slopeHalf = W / 2 + overhang;
    const angle = Math.atan2(roofH, slopeHalf);
    const slopeLen = Math.hypot(slopeHalf, roofH) + 0.15;
    for (const side of [-1, 1]) {
      add('woodDark', box(slopeLen, 0.18, D + 1.2, side * slopeHalf / 2, wallTop + roofH / 2, 0, { rz: -side * angle, uv: false }));
      add('roofSnow', box(slopeLen - 0.05, 0.3, D + 1.24, side * slopeHalf / 2, wallTop + roofH / 2 + 0.23, 0, { rz: -side * angle, uv: false }));
      add('roofSnow', cyl(0.17, 0.17, D + 1.25, 6, side * slopeHalf, wallTop - Math.tan(angle) * overhang + 0.2, 0, Math.PI / 2, 0));
    }
    add('roofSnow', cyl(0.22, 0.22, D + 1.25, 6, 0, ridgeY + 0.14, 0, Math.PI / 2, 0));

    // tower at the front
    const tw = 4.6, tH = 15.5;
    add('wood', box(tw, tH, tw, 0, 0.5 + tH / 2, D / 2 - 0.2, { uv: true }));
    add('woodDark', box(tw + 0.5, 0.22, tw + 0.5, 0, 0.5 + tH * 0.62, D / 2 - 0.2, { uv: false }));
    add('woodDark', box(tw + 0.35, 0.2, tw + 0.35, 0, 0.5 + tH - 0.1, D / 2 - 0.2, { uv: false }));
    // clock
    const clock = new THREE.CircleGeometry(1.35, 32);
    clock.translate(0, 0.5 + tH * 0.84, D / 2 - 0.2 + tw / 2 + 0.02);
    b.add('clockFace', (() => { const g = clock.clone(); g.applyMatrix4(M); return g; })());
    const clockHalo = new THREE.Vector3(0, 0.5 + tH * 0.84, D / 2 - 0.2 + tw / 2 + 0.6).applyMatrix4(M);
    haloPoints.push({ x: clockHalo.x, y: clockHalo.y, z: clockHalo.z, scale: 1.4 });
    lightAnchors.push({ x: clockHalo.x, y: clockHalo.y, z: clockHalo.z, warm: true, power: 0.9, radius: 12 });
    // hands
    add('metalDark', box(0.07, 0.72, 0.03, 0, 0.5 + tH * 0.84 + 0.28, D / 2 - 0.2 + tw / 2 + 0.05, { uv: false }));
    add('metalDark', box(0.5, 0.06, 0.03, 0.2, 0.5 + tH * 0.84 - 0.05, D / 2 - 0.2 + tw / 2 + 0.05, { uv: false }));
    // tower windows (lit)
    for (const y of [0.5 + tH * 0.5, 0.5 + tH * 0.7]) {
      const g = new THREE.PlaneGeometry(0.7, 1.4);
      g.translate(0, y, D / 2 - 0.2 + tw / 2 + 0.02);
      b.add('win1', (() => { const gg = g.clone(); gg.applyMatrix4(M); return gg; })());
    }
    // spire
    const spire = new THREE.ConeGeometry(3.0, 9.5, 8, 1, false);
    spire.translate(0, 0.5 + tH + 4.75, D / 2 - 0.2);
    add('woodDark', spire);
    add('roofSnow', cyl(3.02, 3.1, 0.14, 8, 0, 0.5 + tH + 0.02, D / 2 - 0.2, 0, 0));
    // cross
    add('metal', box(0.10, 1.7, 0.10, 0, 0.5 + tH + 9.9, D / 2 - 0.2, { uv: false }));
    add('metal', box(0.7, 0.10, 0.10, 0, 0.5 + tH + 10.25, D / 2 - 0.2, { uv: false }));

    // tall side windows
    for (const side of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const g = new THREE.PlaneGeometry(0.62, 2.6);
        g.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
        g.translate(side * (W / 2 + 0.02), 3.6, i * 3.4);
        b.add('win' + (i % 2 === 0 ? 1 : 0), (() => { const gg = g.clone(); gg.applyMatrix4(M); return gg; })());
        const p = new THREE.Vector3(side * (W / 2 + 0.5), 3.6, i * 3.4).applyMatrix4(M);
        haloPoints.push({ x: p.x, y: p.y, z: p.z, scale: 1.3 });
        lightAnchors.push({ x: p.x, y: p.y, z: p.z, warm: true, power: 0.8 });
      }
    }
    // rose window + door
    const rose = new THREE.CircleGeometry(1.0, 24);
    rose.translate(0, 0.5 + H - 1.6, D / 2 + 0.03);
    b.add('win2', (() => { const gg = rose.clone(); gg.applyMatrix4(M); return gg; })());
    const roseHalo = new THREE.Vector3(0, 0.5 + H - 1.6, D / 2 + 0.7).applyMatrix4(M);
    haloPoints.push({ x: roseHalo.x, y: roseHalo.y, z: roseHalo.z, scale: 2.0 });
    lightAnchors.push({ x: roseHalo.x, y: roseHalo.y, z: roseHalo.z, warm: true, power: 1.5 });

    // door
    add('plank', box(1.7, 2.9, 0.12, 0, 0.5 + 1.45, D / 2 + 0.04, { uv: false }));
    add('stone', box(2.4, 0.22, 1.2, 0, 0.4, D / 2 + 0.45, { uv: false }));
    add('roofSnow', box(2.0, 0.12, 0.7, 0, 3.9, D / 2 + 0.35, { uv: false }));
    lampPositions.push(new THREE.Vector3(1.4, 3.2, D / 2 + 0.3).applyMatrix4(M));
    const churchDoor = new THREE.Vector3(0, 3.0, D / 2 + 1.2).applyMatrix4(M);
    lightAnchors.push({ x: churchDoor.x, y: churchDoor.y, z: churchDoor.z, warm: true, power: 1.8, radius: 18 });
    const churchTower = new THREE.Vector3(0, 8, D / 2 + 2.5).applyMatrix4(M);
    lightAnchors.push({ x: churchTower.x, y: churchTower.y, z: churchTower.z, warm: true, power: 1.0, radius: 14 });

    // chimney
    add('stone', box(0.8, 3.0, 0.8, W * 0.25, ridgeY - 0.4, -D * 0.2, { uv: true }));
    add('roofSnow', box(0.9, 0.12, 0.9, W * 0.25, ridgeY + 1.15, -D * 0.2, { uv: false }));
    const sp = new THREE.Vector3(W * 0.25, ridgeY + 1.25, -D * 0.2).applyMatrix4(M);
    smokeOrigins.push(sp);

    // porch step snow drift
    const drift = new THREE.SphereGeometry(1, 9, 6);
    drift.scale(4.2, 0.3, 0.9);
    drift.translate(0, 0.1, D / 2 + 0.8);
    add('roofSnow', drift);
  }

  const merged = b.merged();
  return { merged, lightAnchors, haloPoints, eaveLights, smokeOrigins, lampPositions, houseData };
}
