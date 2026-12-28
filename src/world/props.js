import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../util/math.js';
import { ROAD_HALF } from './road.js';
import { iceYAt } from './terrain.js';

function box(w, h, d, x, y, z, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

export function buildProps(layout, materials, base, snowGround) {
  const group = new THREE.Group();
  group.name = 'props';
  const anchors = [];
  const halos = [];
  const smoke = [];
  const mailboxObjects = [];
  const rng = mulberry32(9090);
  const groundAt = (x, z) => (snowGround ? snowGround(x, z) : layout.terrain.heightAt(x, z));
  const roadRef = layout.roadRef;

  /* ---------------- street lamps ---------------- */
  const lampParts = [];
  const lampWhite = [];
  for (let i = 0; i < layout.lamps.length; i++) {
    const L = layout.lamps[i];
    const post = new THREE.CylinderGeometry(0.055, 0.085, L.h, 7);
    post.translate(L.x, L.y + L.h / 2, L.z);
    lampParts.push(post);
    const baseC = new THREE.CylinderGeometry(0.16, 0.20, 0.5, 7);
    baseC.translate(L.x, L.y + 0.22, L.z);
    lampParts.push(baseC);
    // lantern head
    const head = new THREE.BoxGeometry(0.30, 0.40, 0.30);
    head.translate(L.x, L.y + L.h + 0.18, L.z);
    lampWhite.push(head);
    const cap = new THREE.ConeGeometry(0.28, 0.20, 4);
    cap.rotateY(Math.PI / 4);
    cap.translate(L.x, L.y + L.h + 0.48, L.z);
    lampParts.push(cap);
    const arm = new THREE.BoxGeometry(0.05, 0.05, 0.34);
    arm.translate(L.x, L.y + L.h + 0.0, L.z);
    lampParts.push(arm);
    const snowCap = new THREE.BoxGeometry(0.32, 0.06, 0.32);
    snowCap.translate(L.x, L.y + L.h + 0.60, L.z);
    lampWhite.push(snowCap);

    const anchor = new THREE.Vector3(L.x, L.y + L.h + 0.18, L.z);
    anchors.push({ ...anchor, warm: true, power: 2.6, radius: 16 });
    halos.push({ ...anchor, scale: 2.6, color: 0xffb066, kind: 'lamp' });
  }
  const lampGeo = mergeGeometries(lampParts, false);
  const lampMesh = new THREE.Mesh(lampGeo, materials.metalDark);
  lampMesh.castShadow = true;
  group.add(lampMesh);
  const headGeo = mergeGeometries(lampWhite, false);
  group.add(new THREE.Mesh(headGeo, materials.lampGlass));
  // actual bulb glow sprites
  for (const h of halos) {
    const sp = new THREE.Sprite(materials.lampGlow.clone());
    sp.material.opacity = 0.62;
    sp.position.set(h.x, h.y, h.z);
    sp.scale.setScalar(1.55);
    group.add(sp);
  }

  /* ---------------- festive strings across the lane ---------------- */
  {
    const stringT = [0.994, 0.044, 0.094, 0.144, 0.198];
    const rngL = mulberry32(4141);
    const bulbPos = [];
    const wirePos = [];
    for (const t of stringT) {
      const fr = roadRef.atT(t);
      let prev = null;
      for (let k = 0; k <= 22; k++) {
        const u = k / 22;
        const p = fr.p.clone().addScaledVector(fr.right, (u * 2 - 1) * (ROAD_HALF + 1.8));
        const ground = groundAt(p.x, p.z);
        const y = Math.max(ground, fr.p.y) + 4.3 - Math.sin(u * Math.PI) * 0.55;
        if (prev) wirePos.push(prev.x, prev.y, prev.z, p.x, y, p.z);
        prev = { x: p.x, y, z: p.z };
        if (k % 2 === 0 && k > 0 && k < 22) {
          bulbPos.push(p.x, y - 0.06 + rngL() * 0.1, p.z);
        }
      }
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bulbPos, 3));
    const bulbs = new THREE.Points(bg, new THREE.PointsMaterial({
      map: materials.glowTex, size: 0.26, sizeAttenuation: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc27c,
      toneMapped: false, fog: true,
    }));
    group.add(bulbs);
    const wg2 = new THREE.BufferGeometry();
    wg2.setAttribute('position', new THREE.Float32BufferAttribute(wirePos, 3));
    group.add(new THREE.LineSegments(wg2, new THREE.LineBasicMaterial({ color: 0x0a0f18, transparent: true, opacity: 0.9 })));
  }

  /* ---------------- fences ---------------- */
  const fenceParts = [];
  for (const f of layout.fences) {
    const house = layout.houses[f.house];
    if (!roadRef) continue;
    const fr = roadRef.atT(house.roadT);
    const dx = house.x - fr.p.x, dz = house.z - fr.p.z;
    const side = Math.sign(dx * fr.right.x + dz * fr.right.z) || 1;
    const off = Math.abs(dx * fr.right.x + dz * fr.right.z) - 4.2;
    if (off < 4 || off > 18) continue;
    for (let i = 0; i < 12; i++) {
      const u = (i / 11 - 0.5) * f.len;
      const p = fr.p.clone().addScaledVector(fr.t, u).addScaledVector(fr.right, side * off);
      const y = groundAt(p.x, p.z);
      const post = new THREE.BoxGeometry(0.09, 1.0, 0.09);
      post.translate(p.x, y + 0.5, p.z);
      fenceParts.push(post);
      const snow = new THREE.BoxGeometry(0.13, 0.05, 0.13);
      snow.translate(p.x, y + 1.01, p.z);
      fenceParts.push(snow);
      if (i < 11) {
        const u2 = ((i + 1) / 11 - 0.5) * f.len;
        const p2 = fr.p.clone().addScaledVector(fr.t, u2).addScaledVector(fr.right, side * off);
        const y2 = groundAt(p2.x, p2.z);
        for (const hh of [0.32, 0.72]) {
          const rail = new THREE.BoxGeometry(0.05, 0.07, p.distanceTo(p2));
          const mid = p.clone().add(p2).multiplyScalar(0.5);
          rail.rotateY(Math.atan2(p2.x - p.x, p2.z - p.z));
          rail.translate(mid.x, (y + y2) / 2 + hh, mid.z);
          fenceParts.push(rail);
        }
      }
    }
  }
  if (fenceParts.length) {
    const fg = mergeGeometries(fenceParts, false);
    const fm = new THREE.Mesh(fg, materials.plank);
    fm.castShadow = true;
    fm.receiveShadow = true;
    group.add(fm);
  }

  /* ---------------- mailboxes ---------------- */
  for (const house of layout.houses) {
    if (house.delivery === undefined) continue;
    const { x, z } = house.mailbox;
    const y = house.mailbox.y;
    const parts = [];
    const post = box(0.10, 1.25, 0.10, x, y + 0.62, z);
    parts.push(post);
    const bx = box(0.44, 0.34, 0.34, x, y + 1.38, z);
    parts.push(bx);
    const roof = new THREE.BoxGeometry(0.52, 0.06, 0.42);
    roof.rotateZ(0.12);
    roof.translate(x, y + 1.58, z);
    parts.push(roof);
    const snow = new THREE.BoxGeometry(0.50, 0.07, 0.40);
    snow.translate(x, y + 1.64, z);
    parts.push(snow);
    const gm = mergeGeometries(parts, false);
    const mesh = new THREE.Mesh(gm, materials.plank);
    mesh.castShadow = true;
    group.add(mesh);

    // flag
    const flag = new THREE.Group();
    flag.position.set(x + 0.25, y + 1.44, z);
    const fp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.4, 0.04), materials.metalDark);
    fp.position.y = 0.15;
    flag.add(fp);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.02), materials.plank);
    cloth.position.set(0.11, 0.3, 0);
    flag.add(cloth);
    flag.rotation.z = -1.2;
    group.add(flag);

    // little lantern post at the mailbox
    const lp = box(0.07, 0.9, 0.07, x - 0.55, y + 0.45, z + 0.1);
    group.add(new THREE.Mesh(lp, materials.metalDark));
    const glass = box(0.15, 0.2, 0.15, x - 0.55, y + 0.98, z + 0.1);
    group.add(new THREE.Mesh(glass, materials.lampGlass));
    const cap = new THREE.ConeGeometry(0.16, 0.14, 4);
    cap.translate(x - 0.55, y + 1.14, z + 0.1);
    group.add(new THREE.Mesh(cap, materials.metalDark));
    const halo = new THREE.Sprite(materials.lampGlow.clone());
    halo.material.opacity = 0.6;
    halo.position.set(x - 0.55, y + 0.98, z + 0.1);
    halo.scale.setScalar(1.4);
    group.add(halo);
    anchors.push({ x: x - 0.55, y: y + 0.98, z: z + 0.1, warm: true, power: 0.9, radius: 8 });
    mailboxObjects.push({ house, flag, halo, pos: new THREE.Vector3(x, y + 1.2, z) });
  }

  /* ---------------- power poles + wires ---------------- */
  {
    const poleParts = [];
    const wires = [];
    const rng2 = mulberry32(551);
    for (let i = 0; i < layout.poles.length; i++) {
      const p = layout.poles[i];
      const pole = new THREE.CylinderGeometry(0.13, 0.19, p.h, 7);
      pole.translate(p.x, p.y + p.h / 2, p.z);
      poleParts.push(pole);
      const arm = new THREE.BoxGeometry(2.1, 0.12, 0.14);
      // orient the crossarm along the road tangent
      const s = layout.roadRef.atDistance((i * 58) % layout.roadRef.length);
      arm.rotateY(Math.atan2(-s.t.z, s.t.x));
      arm.translate(p.x, p.y + p.h - 0.5, p.z);
      poleParts.push(arm);
      for (const off of [-0.85, 0.85]) {
        const ins = new THREE.CylinderGeometry(0.05, 0.06, 0.16, 5);
        ins.translate(p.x + s.t.x * 0 + s.right.x * off, p.y + p.h - 0.36, p.z + s.right.z * off);
        poleParts.push(ins);
      }
    }
    const mesh = new THREE.Mesh(mergeGeometries(poleParts, false), materials.wood);
    mesh.castShadow = true;
    group.add(mesh);

    // catenary wires between consecutive poles
    const pts = [];
    for (let i = 0; i < layout.poles.length; i++) {
      const a = layout.poles[i], b2 = layout.poles[(i + 1) % layout.poles.length];
      const s = layout.roadRef.atDistance((i * 58) % layout.roadRef.length);
      for (const off of [-0.85, 0.85]) {
        const ax = a.x + s.right.x * off, az = a.z + s.right.z * off;
        const bx2 = b2.x + s.right.x * off, bz2 = b2.z + s.right.z * off;
        const ay = a.y + a.h - 0.3, by = b2.y + b2.h - 0.3;
        const segs = 10;
        for (let k = 0; k < segs; k++) {
          const t0 = k / segs, t1 = (k + 1) / segs;
          const sag = (t) => -Math.sin(t * Math.PI) * 0.9;
          pts.push(
            ax + (bx2 - ax) * t0, ay + (by - ay) * t0 + sag(t0), az + (bz2 - az) * t0,
            ax + (bx2 - ax) * t1, ay + (by - ay) * t1 + sag(t1), az + (bz2 - az) * t1,
          );
        }
      }
    }
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const wm = new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x0a1018, transparent: true, opacity: 0.85 }));
    group.add(wm);
  }

  /* ---------------- village christmas tree ---------------- */
  {
    const T = layout.villageTree;
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.14, 0.26, 1.4, 6);
    trunk.translate(T.x, T.y + 0.7, T.z);
    parts.push(trunk);
    const tiers = 7;
    for (let i = 0; i < tiers; i++) {
      const f = i / (tiers - 1);
      const r = 3.0 * (1 - f * 0.86);
      const y = T.y + 0.9 + f * T.h * 0.78;
      const cone = new THREE.ConeGeometry(r, T.h * 0.17, 9, 1);
      const p = cone.attributes.position;
      for (let k = 0; k < p.count; k++) {
        if (p.getY(k) < 0) {
          p.setX(k, p.getX(k) * (0.88 + rng() * 0.24));
          p.setZ(k, p.getZ(k) * (0.88 + rng() * 0.24));
        }
      }
      cone.translate(T.x, y, T.z);
      parts.push(cone);
    }
    const tree = new THREE.Mesh(mergeGeometries(parts, false), new THREE.MeshStandardMaterial({ color: 0x183129, roughness: 0.95 }));
    tree.castShadow = true;
    group.add(tree);

    // fairy lights spiral
    const lightPts = [];
    for (let i = 0; i < 190; i++) {
      const f = i / 190;
      const y = T.y + 1.0 + f * T.h * 0.82;
      const r = 3.0 * (1 - f * 0.86) * (1.02 + rng() * 0.04);
      const a = f * Math.PI * 2 * 7 + rng() * 0.3;
      lightPts.push(T.x + Math.cos(a) * r, y, T.z + Math.sin(a) * r);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lightPts, 3));
    const lights = new THREE.Points(lg, new THREE.PointsMaterial({
      map: materials.glowTex, size: 0.24, sizeAttenuation: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc98a,
      toneMapped: false, fog: true,
    }));
    group.add(lights);
    const star = new THREE.Sprite(materials.lampGlow.clone());
    star.material.color.setHex(0xffe6b8);
    star.position.set(T.x, T.y + 0.9 + T.h * 0.86, T.z);
    star.scale.setScalar(2.2);
    group.add(star);
    anchors.push({ x: T.x, y: T.y + 2.2, z: T.z, warm: true, power: 2.0, radius: 12 });
    anchors.push({ x: T.x, y: T.y + 6.0, z: T.z, warm: true, power: 1.4, radius: 14 });

    // presents at the base
    const giftMats = [
      new THREE.MeshStandardMaterial({ color: 0x7a1f22, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x1f3a52, roughness: 0.8 }),
      new THREE.MeshStandardMaterial({ color: 0x8a6a32, roughness: 0.8 }),
    ];
    for (let i = 0; i < 7; i++) {
      const a = rng() * Math.PI * 2, r = 1.2 + rng() * 1.8;
      const gx = T.x + Math.cos(a) * r, gz = T.z + Math.sin(a) * r;
      const s = 0.35 + rng() * 0.35;
      const g = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.8, s * 0.9), giftMats[i % 3]);
      const gy = groundAt(gx, gz);
      g.position.set(gx, gy + s * 0.4, gz);
      g.rotation.y = rng() * 3;
      g.castShadow = true;
      group.add(g);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(s * 1.02, s * 0.82, 0.06), new THREE.MeshStandardMaterial({ color: 0xd8c39a, roughness: 0.6 }));
      ribbon.position.copy(g.position);
      ribbon.rotation.copy(g.rotation);
      group.add(ribbon);
    }
  }

  /* ---------------- pier, boat, ice hut ---------------- */
  {
    const P = layout.pier;
    const y = iceYAt(base, P.x, P.z);
    const pier = new THREE.Group();
    const plankMat = materials.plank;
    for (let i = 0; i < 12; i++) {
      const t = i / 11;
      const px = P.x + Math.sin(P.rot) * (t * -P.len + 2);
      const pz = P.z + Math.cos(P.rot) * (t * -P.len + 2);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.42), plankMat);
      plank.position.set(px, y + 0.16, pz);
      plank.rotation.y = P.rot;
      group.add(plank);
      const snow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.40), materials.roofSnow);
      snow.position.set(px, y + 0.23, pz);
      snow.rotation.y = P.rot;
      group.add(snow);
      if (i % 3 === 0) {
        for (const side of [-0.62, 0.62]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.0, 5), materials.woodDark);
          post.position.set(px + Math.cos(P.rot) * side, y - 0.2, pz - Math.sin(P.rot) * side);
          group.add(post);
        }
      }
    }
    // boat, frozen in the ice
    const B = layout.boat;
    const boat = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), materials.woodDark);
    hull.scale.set(1.9, 0.55, 0.75);
    hull.rotation.x = Math.PI;
    hull.position.y = 0.28;
    boat.add(hull);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.94, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c1118, roughness: 1 }));
    inner.scale.set(1.8, 0.4, 0.66);
    inner.rotation.x = Math.PI;
    inner.position.y = 0.34;
    boat.add(inner);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 4, 14), materials.plank);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(1.9, 0.75, 1);
    rim.position.y = 0.45;
    boat.add(rim);
    for (const bx of [-0.7, 0.7]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 1.2), materials.plank);
      bench.position.set(bx, 0.32, 0);
      boat.add(bench);
    }
    const snow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), materials.roofSnow);
    snow.scale.set(1.5, 0.16, 0.6);
    snow.position.set(0.1, 0.42, 0);
    boat.add(snow);
    boat.position.set(B.x, iceYAt(base, B.x, B.z), B.z);
    boat.rotation.y = B.rot;
    boat.rotation.z = 0.08;
    group.add(boat);

    // ice-fishing hut out on the pond
    const H = { x: -34, z: -44, rot: 0.4 };
    const hy = iceYAt(base, H.x, H.z);
    const hut = new THREE.Group();
    const wallMat = materials.woodDark;
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.1, 2.2), wallMat);
    w1.position.y = 1.05;
    hut.add(w1);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.3, 0.9, 4), wallMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 2.55;
    hut.add(roof);
    const rsnow = new THREE.Mesh(new THREE.ConeGeometry(2.34, 0.98, 4), materials.roofSnow);
    rsnow.rotation.y = Math.PI / 4;
    // snow blanket follows the roof cone: base on the eave (2.10), same slope
    rsnow.position.y = 2.59;
    hut.add(rsnow);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), materials.windows[1]);
    win.position.set(0, 1.4, 1.11);
    hut.add(win);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.7, 0.06), materials.plank);
    door.position.set(0.7, 0.85, 1.11);
    hut.add(door);
    const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 6), materials.metalDark);
    stove.position.set(-0.6, 3.1, -0.3);
    hut.add(stove);
    hut.position.set(H.x, hy, H.z);
    hut.rotation.y = H.rot;
    group.add(hut);
    const whalo = new THREE.Sprite(materials.lampGlow.clone());
    whalo.material.opacity = 0.5;
    whalo.position.set(H.x + Math.sin(H.rot) * 1.3, 1.5, H.z + Math.cos(H.rot) * 1.3);
    whalo.scale.setScalar(2.0);
    group.add(whalo);
    anchors.push({ x: H.x + Math.sin(H.rot) * 1.3, y: 1.5, z: H.z + Math.cos(H.rot) * 1.3, warm: true, power: 1.3, radius: 10 });
    smoke.push(new THREE.Vector3(H.x - 0.6, hy + 3.9, H.z - 0.3));
    // fishing hole + stool
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({ color: 0x0a1a24 }));
    hole.rotation.x = -Math.PI / 2;
    hole.position.set(H.x + 2.2, iceYAt(base, H.x + 2.2, H.z + 1.4) + 0.002, H.z + 1.4);
    group.add(hole);
  }

  /* ---------------- snowman ---------------- */
  {
    const S = layout.snowman;
    const g = new THREE.Group();
    const snowMat = materials.roofSnow;
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), snowMat); b1.position.y = 0.5; g.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), snowMat); b2.position.y = 1.2; g.add(b2);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), snowMat); head.position.y = 1.7; g.add(head);
    const coal = new THREE.MeshStandardMaterial({ color: 0x0a0c10, roughness: 0.6 });
    for (const dx of [-0.09, 0.09]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 5), coal);
      eye.position.set(dx, 1.76, 0.24); g.add(eye);
    }
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), coal);
      btn.position.set(0, 1.25 - i * 0.17, 0.36); g.add(btn);
    }
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 6), new THREE.MeshStandardMaterial({ color: 0xc06a22, roughness: 0.7 }));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.7, 0.34); g.add(nose);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 0.95 });
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.85, 4), armMat);
      arm.rotation.z = side * 1.05;
      arm.position.set(side * 0.6, 1.35, 0);
      g.add(arm);
    }
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 6, 12), new THREE.MeshStandardMaterial({ color: 0x7d2024, roughness: 0.85 }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.48; g.add(scarf);
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.25, 8), coal);
    hat.position.y = 1.95; g.add(hat);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 8), coal);
    brim.position.y = 1.83; g.add(brim);
    g.position.set(S.x, S.y, S.z);
    g.rotation.y = 2.1;
    group.add(g);
  }

  // small benches by the tree
  const benchMat = materials.plank;
  for (const [bx, bz, ry] of [[layout.villageTree.x - 4, layout.villageTree.z + 2, 0.4], [layout.villageTree.x + 4.5, layout.villageTree.z - 1, -0.6]]) {
    const by = groundAt(bx, bz);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.09, 0.45), benchMat);
    seat.position.set(bx, by + 0.5, bz); seat.rotation.y = ry; group.add(seat);
    const snow = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 0.44), materials.roofSnow);
    snow.position.set(bx, by + 0.57, bz); snow.rotation.y = ry; group.add(snow);
    for (const s of [-0.7, 0.7]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.4), materials.metalDark);
      leg.position.set(bx + Math.cos(ry) * s, by + 0.25, bz - Math.sin(ry) * s);
      leg.rotation.y = ry;
      group.add(leg);
    }
  }

  return { group, anchors, halos, smoke, mailboxObjects };
}

