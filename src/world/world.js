import * as THREE from 'three';
import { BaseTerrain, Terrain, POND, iceYAt } from './terrain.js';
import { smoothstep } from '../util/math.js';
import { Road, ROAD_HALF } from './road.js';
import { buildLayout } from './layout.js';
import { createMaterials } from './materials.js';
import { buildRoad } from './roadMesh.js';
import { buildHouses } from './houses.js';
import { buildTrees } from './trees.js';
import { buildProps } from './props.js';
import { buildPennants } from './pennants.js';
import { buildSky, buildMountains, MOON_DIR } from './sky.js';
import { GlowPoints, ChimneySmoke } from '../fx/fx.js';

export function buildWorld(renderer, scene) {
  const base = new BaseTerrain();
  const road = new Road((x, z) => base.height(x, z));
  const terrain = new Terrain(road, base);
  const layout = buildLayout(road, base, terrain);
  layout.roadRef = road;
  layout.terrain = terrain;
  const sampleHeight = terrain.buildSampler(640);

  const materials = createMaterials(null);

  // fog + sky — the fog is optional (pause menu); density 0 means off.
  const fogColor = new THREE.Color(0x2a3f5e);
  const fog = new THREE.FogExp2(fogColor.getHex(), 0);
  scene.fog = fog;
  scene.background = new THREE.Color(0x05080f);

  const { group: skyGroup, skyMat, starMat } = buildSky(materials.glowTex);
  scene.add(skyGroup);
  scene.add(buildMountains(base, fogColor, MOON_DIR));

  // terrain
  const occluders = [];
  for (const h of layout.houses) occluders.push({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.85, s: 0.55 });
  occluders.push({ x: layout.church.x, z: layout.church.z, r: 15, s: 0.6 });
  for (const t of layout.trees) occluders.push({ x: t.x, z: t.z, r: 2.0 * t.s, s: 0.30 });

  const terrainMesh = terrain.buildMesh(materials, occluders);
  scene.add(terrainMesh);
  terrainMesh.userData.collidable = true;

  // Collision sampler taken from the actual snow mesh (not from a coarser
  // second heightfield). This is the attribute the car and props stand on:
  // if the visible snow has no hole here, nothing can sink through it.
  const meshGround = (() => {
    const seg = terrain.seg, size = terrain.size;
    const pos = terrainMesh.geometry.attributes.position;
    const res = seg + 1, half = size / 2, cell = size / seg;
    const h = new Float32Array(res * res);
    for (let i = 0; i < res * res; i++) h[i] = pos.getY(i);
    return (x, z) => {
      const fx = Math.max(0, Math.min(res - 1.0001, (x + half) / cell));
      const fz = Math.max(0, Math.min(res - 1.0001, (z + half) / cell));
      const ix = Math.floor(fx), iz = Math.floor(fz);
      const u = fx - ix, v = fz - iz;
      const a = h[iz * res + ix], b = h[(iz + 1) * res + ix];
      const c = h[(iz + 1) * res + ix + 1], d = h[iz * res + ix + 1];
      if (u + v <= 1) return a + (d - a) * u + (b - a) * v;
      return c + (b - c) * (1 - u) + (d - c) * (1 - v);
    };
  })();
  terrainMesh.userData.groundSampler = meshGround;
  const ice = terrain.buildIce(materials);
  ice.userData.collidable = true;
  scene.add(ice);
  const shore = terrain.buildShore(materials);
  shore.userData.collidable = true;
  scene.add(shore);
  const roadMesh = buildRoad(road, terrain, materials);
  roadMesh.traverse((o) => { if (o.isMesh) o.userData.collidable = true; });
  scene.add(roadMesh);

  // buildings / trees / props
  const housePack = buildHouses(layout, materials);
  const houseGroup = new THREE.Group();
  const matForBucket = (k) => {
    if (k.startsWith('win') && !k.startsWith('winD')) {
      const i = parseInt(k.slice(3), 10);
      return materials.windows[i] || materials.windows[0];
    }
    if (k === 'winDark') return materials.windowDark;
    if (k === 'clockFace') return materials.clockFace;
    if (k === 'glowCard') return materials.windowGlowSoft;
    return materials[k];
  };
  for (const [k, geo] of housePack.merged) {
    const mat = matForBucket(k);
    if (!mat) continue;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = k !== 'roofSnow';
    mesh.receiveShadow = true;
    houseGroup.add(mesh);
  }
  scene.add(houseGroup);
  scene.add(buildTrees(layout, materials));

  const propsPak = buildProps(layout, materials, base, meshGround);
  scene.add(propsPak.group);

  // lights
  const hemi = new THREE.HemisphereLight(0x46618c, 0x0a1322, 1.5);
  scene.add(hemi);
  const ambient = new THREE.AmbientLight(0x1a2940, 0.42);
  scene.add(ambient);

  const moon = new THREE.DirectionalLight(0xb2ccf2, 3.0);
  moon.position.copy(MOON_DIR).multiplyScalar(180);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  moon.shadow.camera.left = -55; moon.shadow.camera.right = 55;
  moon.shadow.camera.top = 55; moon.shadow.camera.bottom = -55;
  moon.shadow.camera.near = 20; moon.shadow.camera.far = 380;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.06;
  scene.add(moon);
  scene.add(moon.target);

  // warm lights pool
  const anchors = [...housePack.lightAnchors, ...propsPak.anchors];
  for (const p of housePack.lampPositions) anchors.push({ x: p.x, y: p.y, z: p.z, warm: true, power: 1.2, radius: 12 });
  const pointPool = [];
  const POOL = 9;
  for (let i = 0; i < POOL; i++) {
    const l = new THREE.PointLight(0xffb066, 0, 22, 1.55);
    l.castShadow = false;
    scene.add(l);
    pointPool.push(l);
  }

  let lightBudget = pointPool.length;

  // window halos (one draw call)
  const halos = new GlowPoints(housePack.haloPoints, materials.glowTex, 0xffb066, 0.9);
  halos.uniforms.uOpacity.value = 0.22;
  scene.add(halos.points);

  const smoke = new ChimneySmoke(housePack.smokeOrigins.concat(propsPak.smoke), materials.smokeTex, 14);
  scene.add(smoke.points);

  // eave fairy lights
  if (housePack.eaveLights.length) {
    const eg = new THREE.BufferGeometry();
    const ep = new Float32Array(housePack.eaveLights.length * 3);
    housePack.eaveLights.forEach((p, i) => { ep[i * 3] = p.x; ep[i * 3 + 1] = p.y; ep[i * 3 + 2] = p.z; });
    eg.setAttribute('position', new THREE.BufferAttribute(ep, 3));
    const em = new THREE.PointsMaterial({
      map: materials.glowTex, size: 0.17, sizeAttenuation: true, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc483,
      toneMapped: false, fog: true,
    });
    scene.add(new THREE.Points(eg, em));
  }

  // colliders
  const colliders = [];
  for (const h of layout.houses) colliders.push({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.52 });
  colliders.push({ x: layout.church.x, z: layout.church.z, r: 8.5 });
  for (const t of layout.trees) colliders.push({ x: t.x, z: t.z, r: 0.55 * t.s });
  for (const p of layout.poles) colliders.push({ x: p.x, z: p.z, r: 0.22 });
  for (const l of layout.lamps) colliders.push({ x: l.x, z: l.z, r: 0.20 });
  colliders.push({ x: layout.snowman.x, z: layout.snowman.z, r: 0.62 });
  colliders.push({ x: layout.villageTree.x, z: layout.villageTree.z, r: 1.4 });
  colliders.push({ x: layout.boat.x, z: layout.boat.z, r: 1.5 });
  colliders.push({ x: -34, z: -44, r: 1.9 });
  // pier posts
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    colliders.push({
      x: layout.pier.x + Math.sin(layout.pier.rot) * (-t * layout.pier.len + 2),
      z: layout.pier.z + Math.cos(layout.pier.rot) * (-t * layout.pier.len + 2),
      r: 0.5,
    });
  }

  const startT = 0.968;
  const startSample = road.atT(startT);
  const start = {
    x: startSample.p.x,
    z: startSample.p.z,
    y: sampleHeight(startSample.p.x, startSample.p.z),
    yaw: Math.atan2(startSample.t.x, startSample.t.z),
  };

  const microRelief = (x, z) => {
    const nr = road.nearest(x, z, 12);
    const flat = nr ? smoothstep(3.0, 9.0, nr.dist) : 1;
    return base.noise.fbm(x * 0.21, z * 0.21, 2) * 0.12 * flat;
  };

  const groundAt = (x, z) => {
    const pr = base.pondPR(x, z);
    const snowY = meshGround(x, z);
    if (pr < 1.045) {
      // The shore climbs above the ice near the edge: standing on the ice
      // alone put the car under the visible snow there. Take the higher of
      // the two collidable surfaces.
      return Math.max(iceYAt(base, x, z), snowY);
    }
    // On the lane, stand on the packed-snow ribbon (the terrain is cut 20 cm
    // below it), so the tyres actually touch the surface. Blend to the snow
    // at the shoulder.
    const roadNear = road.nearest(x, z, 10);
    const off = snowY + 0.012;
    if (roadNear && roadNear.dist < ROAD_HALF + 2.0) {
      const roadY = roadNear.y + 0.035;
      // asphalt: stay on the ribbon; shoulder/bank: the visible bank is the
      // higher of the ribbon and the snow that climbs over it
      if (roadNear.dist <= ROAD_HALF - 0.2) return roadY;
      return Math.max(roadY, off);
    }
    return off;
  };

  // Re-seat everything that was placed against the old (coarser) sampler on
  // the actual snow mesh, so trunks, lamps, poles, the village tree, the
  // snowman and mailboxes cannot hover or sink.
  for (const t of layout.trees) t.y = meshGround(t.x, t.z);
  for (const p of layout.poles) p.y = meshGround(p.x, p.z);
  for (const l of layout.lamps) l.y = meshGround(l.x, l.z);
  layout.villageTree.y = meshGround(layout.villageTree.x, layout.villageTree.z);
  layout.snowman.y = meshGround(layout.snowman.x, layout.snowman.z);
  for (const h of layout.houses) {
    h.mailbox.y = meshGround(h.mailbox.x, h.mailbox.z);
  }

  const pennants = buildPennants(road, groundAt, materials);
  scene.add(pennants.group);

  return {
    base, road, terrain, layout, materials, sampleHeight, groundAt,
    snowSampler: meshGround, terrainMesh, ice,
    skyGroup, skyMat, starMat, moon, hemi, ambient,
    pointPool, anchors, halos, smoke, colliders, start,
    housePack, propsPak, pennants,
    // Regulator wydajności (src/perf.js): mniej świateł punktowych = mniej kosztowny
    // shader i krótszy czas klatki na słabych GPU (np. Firefox na Intel UHD).
    // Opcjonalna mgła (pauza → Mgła). Domyślnie wyłączona; 0 = brak.
    setFog(on, density = 0.012) {
      scene.fog.density = on ? density : 0;
      scene.fog.color.copy(fogColor);
    },
    isFogOn() { return scene.fog.density > 0.0001; },
    setLightBudget(n) {
      lightBudget = Math.max(0, Math.min(pointPool.length, n | 0));
      for (let i = 0; i < pointPool.length; i++) pointPool[i].visible = i < lightBudget;
    },
    getLightBudget() { return lightBudget; },
    setShadowSize(px) {
      if (moon.shadow.mapSize.x === px) return;
      moon.shadow.mapSize.set(px, px);
      if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
    },
    updateWarmLights(carPos, strength = 1) {
      // assign the pool to the closest warm sources
      const scored = [];
      for (const a of anchors) {
        const d2 = (a.x - carPos.x) ** 2 + (a.z - carPos.z) ** 2;
        if (d2 < 60 * 60) scored.push({ a, d2 });
      }
      scored.sort((p, q) => p.d2 - q.d2);
      const active = Math.min(lightBudget, pointPool.length);
      for (let i = 0; i < pointPool.length; i++) {
        const l = pointPool[i];
        if (i < active && i < scored.length) {
          const { a } = scored[i];
          l.position.set(a.x, a.y, a.z);
          l.distance = a.radius || 16;
          l.intensity = (a.power || 1) * 9 * strength;
          l.color.setHex(0xffb066);
        } else {
          l.intensity = 0;
        }
      }
    },
  };
}
