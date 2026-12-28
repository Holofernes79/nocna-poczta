import * as THREE from 'three';
import { mulberry32, clamp } from '../util/math.js';

// Village layout: houses, church, lamps, fences, trees, landmarks.
// All positions are derived from the road so the village always hugs the loop.

const HOUSE_SPECS = [
  // t, side(+1 = toward the pond), offset m, width, depth, wallH, roofH, style
  { t: 0.862, side: -1, off: 17, w: 10.0, d: 8.0, h: 3.5, roof: 4.2, style: 0, lit: 1.0 },
  { t: 0.893, side: -1, off: 19, w: 8.6, d: 7.2, h: 3.3, roof: 3.9, style: 1, lit: 0.8 },
  { t: 0.923, side: -1, off: 20, w: 9.4, d: 8.0, h: 3.2, roof: 4.4, style: 2, lit: 0.6 },
  { t: 0.952, side: -1, off: 17, w: 8.0, d: 7.0, h: 3.1, roof: 3.7, style: 0, lit: 1.0 },
  { t: 0.984, side: -1, off: 18, w: 9.8, d: 7.6, h: 3.4, roof: 4.1, style: 1, lit: 0.7 },
  { t: 0.012, side: -1, off: 19, w: 10.4, d: 8.2, h: 3.5, roof: 4.3, style: 2, lit: 1.0, delivery: 0 },
  { t: 0.044, side: -1, off: 16, w: 8.4, d: 7.4, h: 3.2, roof: 3.9, style: 0, lit: 0.8 },
  { t: 0.074, side: -1, off: 21, w: 9.0, d: 7.8, h: 3.3, roof: 4.0, style: 1, lit: 0.9 },
  { t: 0.104, side: -1, off: 17, w: 8.8, d: 7.2, h: 3.3, roof: 3.8, style: 0, lit: 0.7 },
  { t: 0.134, side: -1, off: 20, w: 10.2, d: 8.4, h: 3.6, roof: 4.4, style: 2, lit: 0.9 },
  { t: 0.166, side: -1, off: 16, w: 8.2, d: 7.0, h: 3.0, roof: 3.6, style: 1, lit: 0.9, delivery: 2 },
  { t: 0.198, side: -1, off: 23, w: 9.6, d: 7.8, h: 3.4, roof: 4.0, style: 0, lit: 0.4 },
  { t: 0.055, side: -1, off: 44, w: 11.0, d: 9.0, h: 3.6, roof: 4.6, style: 2, lit: 0.2, barn: true },
  { t: 0.118, side: -1, off: 40, w: 7.6, d: 6.4, h: 2.9, roof: 3.3, style: 1, lit: 0.5 },
  { t: 0.150, side: -1, off: 58, w: 8.0, d: 7.0, h: 3.1, roof: 3.6, style: 0, lit: 0.4 },

  // pond side
  { t: 0.907, side: 1, off: 15, w: 8.0, d: 7.0, h: 3.2, roof: 3.8, style: 1, lit: 1.0 },
  { t: 0.968, side: 1, off: 14, w: 7.4, d: 6.6, h: 3.0, roof: 3.5, style: 0, lit: 0.7 },
  { t: 0.030, side: 1, off: 17, w: 8.6, d: 7.4, h: 3.2, roof: 3.9, style: 2, lit: 1.0 },
  { t: 0.088, side: 1, off: 14, w: 8.0, d: 6.8, h: 3.1, roof: 3.7, style: 1, lit: 0.8, delivery: 1 },
  { t: 0.152, side: 1, off: 16, w: 9.0, d: 7.6, h: 3.3, roof: 4.0, style: 0, lit: 0.6 },

  // out along the water / forest / hills
  { t: 0.996, side: -1, off: 24, w: 12.4, d: 9.4, h: 4.0, roof: 4.8, style: 2, lit: 1.0 },
  { t: 0.070, side: 1, off: 12.5, w: 9.4, d: 8.0, h: 3.5, roof: 4.2, style: 1, lit: 1.0 },
  { t: 0.300, side: 1, off: 13, w: 8.2, d: 7.2, h: 3.1, roof: 3.8, style: 1, lit: 1.0, delivery: 3 },
  { t: 0.448, side: -1, off: 18, w: 7.8, d: 6.8, h: 3.0, roof: 3.4, style: 0, lit: 1.0, delivery: 4 },
  { t: 0.556, side: 1, off: 15, w: 9.2, d: 7.8, h: 3.3, roof: 4.2, style: 2, lit: 0.9, delivery: 5 },
  { t: 0.720, side: -1, off: 26, w: 10.0, d: 8.0, h: 3.5, roof: 4.5, style: 1, lit: 0.8, delivery: 6 },
  { t: 0.845, side: -1, off: 30, w: 9.4, d: 7.6, h: 3.4, roof: 4.2, style: 2, lit: 0.9, delivery: 7 },
  { t: 0.622, side: -1, off: 34, w: 7.0, d: 6.2, h: 2.7, roof: 3.0, style: 0, lit: 0.15, barn: true },
  { t: 0.662, side: 1, off: 22, w: 7.6, d: 6.6, h: 3.0, roof: 3.4, style: 1, lit: 0.3 },
];

export const DELIVERIES = [
  { name: { pl: 'Dom Kowalskich', en: 'The Kowalski House' }, short: { pl: 'Kowalscy', en: 'Kowalskis' } },
  { name: { pl: 'Chata nad stawem', en: 'The Pond Cottage' }, short: { pl: 'Nad stawem', en: 'Pond Cottage' } },
  { name: { pl: 'Chałupa Janka', en: "Janek's Cottage" }, short: { pl: 'Janek', en: 'Janek' } },
  { name: { pl: 'Stara kuźnia', en: 'The Old Forge' }, short: { pl: 'Kuźnia', en: 'The Forge' } },
  { name: { pl: 'Schronisko', en: 'The Mountain Shelter' }, short: { pl: 'Schronisko', en: 'Shelter' } },
  { name: { pl: 'Dom nad wodą', en: 'The Lakeside House' }, short: { pl: 'Nad wodą', en: 'Lakeside' } },
  { name: { pl: 'Willa na wzgórzu', en: 'The Hill House' }, short: { pl: 'Na wzgórzu', en: 'Hill House' } },
  { name: { pl: 'Plebania', en: 'The Rectory' }, short: { pl: 'Plebania', en: 'Rectory' } },
];

export function buildLayout(road, base, terrain) {
  const rng = mulberry32(424242);
  const houses = [];
  const lamps = [];
  const fences = [];
  const trees = [];
  const lampsByT = [0.875, 0.925, 0.975, 0.025, 0.075, 0.125, 0.175, 0.86];

  function roadFrame(t, off) {
    const s = road.atT(t);
    const p = s.p.clone().addScaledVector(s.right, off);
    return { p, s };
  }

  // ---- houses ----
  for (let i = 0; i < HOUSE_SPECS.length; i++) {
    const spec = HOUSE_SPECS[i];
    const off = spec.side * spec.off * 0.8;
    const fr = roadFrame(spec.t, off);
    const groundY = terrain.heightAt(fr.p.x, fr.p.z);
    const y = groundY - 0.15;
    terrain.addPad(fr.p.x, fr.p.z, Math.max(spec.w, spec.d) * 0.85, y);
    const toRoad = fr.s.right.clone().multiplyScalar(-Math.sign(off));
    const rotY = Math.atan2(toRoad.x, toRoad.z) + (rng() - 0.5) * 0.12;
    // mailbox sits at the road end of the driveway
    const mbSide = Math.sign(off);
    const mb = fr.s.p.clone().addScaledVector(fr.s.right, mbSide * Math.max(5.0, Math.abs(off) * 0.58));
    const mbDist = spec.delivery !== undefined ? 6.4 : 0;
    houses.push({
      id: i,
      x: fr.p.x, z: fr.p.z, y,
      rotY,
      w: spec.w, d: spec.d, h: spec.h, roof: spec.roof,
      style: spec.style,
      lit: Math.min(1, spec.lit * 1.2 + 0.18),
      barn: !!spec.barn,
      delivery: spec.delivery,
      mailbox: { x: mb.x, z: mb.z, y: terrain.heightAt(mb.x, mb.z) },
      roadT: spec.t,
      seed: Math.floor(rng() * 1e9),
      name: spec.delivery !== undefined ? DELIVERIES[spec.delivery] : null,
      delivered: false,
    });
  }

  // ---- lamps ----
  const lampT = [0.885, 0.935, 0.985, 0.035, 0.085, 0.135, 0.185, 0.28, 0.52, 0.71];
  const lampSide = [-1, 1, -1, 1, -1, 1, -1, -1, 1, -1];
  for (let i = 0; i < lampT.length; i++) {
    const fr = roadFrame(lampT[i], lampSide[i] * 5.4);
    lamps.push({
      x: fr.p.x, z: fr.p.z, y: terrain.heightAt(fr.p.x, fr.p.z),
      h: 3.4, warm: true,
    });
  }
  // two lanterns near the village tree
  {
    const fr = roadFrame(0.018, 30);
    lamps.push({ x: fr.p.x - 5, z: fr.p.z + 2, y: terrain.heightAt(fr.p.x - 5, fr.p.z + 2), h: 2.9, warm: true });
    lamps.push({ x: fr.p.x + 6, z: fr.p.z - 3, y: terrain.heightAt(fr.p.x + 6, fr.p.z - 3), h: 2.9, warm: true });
  }

  // ---- fences in front of some houses ----
  for (let i = 0; i < houses.length; i++) {
    if (rng() > 0.55 || houses[i].barn) continue;
    const h = houses[i];
    fences.push({ house: i, len: 10 + rng() * 8, y: h.y, seed: Math.floor(rng() * 1e9) });
  }

  // ---- church ----
  const churchFr = roadFrame(0.048, -36);
  const churchY = terrain.heightAt(churchFr.p.x, churchFr.p.z);
  terrain.addPad(churchFr.p.x, churchFr.p.z, 24, churchY - 0.1);
  const toRoad = churchFr.s.right.clone().multiplyScalar(1);
  const church = {
    x: churchFr.p.x, z: churchFr.p.z, y: churchY - 0.05,
    rotY: Math.atan2(toRoad.x, toRoad.z),
  };

  // ---- village tree ----
  const treeFr = roadFrame(0.010, 22);
  const villageTree = {
    x: treeFr.p.x, z: treeFr.p.z, y: terrain.heightAt(treeFr.p.x, treeFr.p.z) - 0.2,
    h: 13.5,
  };

  // ---- pier & boat on the pond (south shore) ----
  const pierRoad = roadFrame(0.006, 0);
  const pdx = pierRoad.p.x - 0, pdz = pierRoad.p.z - (-10);
  const plen = Math.hypot(pdx, pdz);
  const pux = pdx / plen, puz = pdz / plen;
  const pr = 1 / Math.sqrt((pux / 104) ** 2 + (puz / 84) ** 2);
  const pier = {
    x: pux * pr * 0.985,
    z: -10 + puz * pr * 0.985,
    rot: Math.atan2(-pux, -puz),
    len: 10,
  };
  const boat = {
    x: pier.x - pux * 6 + 3,
    z: pier.z - puz * 6 + 1,
    rot: pier.rot + 0.7,
  };

  // ---- snowman near the second house ----
  const h1 = houses[1];
  const snowman = { x: h1.x - 5.5, z: h1.z + 4.5, y: terrain.heightAt(h1.x - 5.5, h1.z + 4.5) };

  // ---- power poles (outer side of the road) ----
  const poles = [];
  for (let d = 0; d < road.length; d += 58) {
    const s = road.atDistance(d);
    const p = s.p.clone().addScaledVector(s.right, -7.5);
    poles.push({ x: p.x, z: p.z, y: terrain.heightAt(p.x, p.z), h: 7.2 + rng() * 1.4 });
  }

  // ---- trees ----
  const treeNoise = base.noiseB;
  const houseClear = (x, z, r) => {
    for (const h of houses) {
      const rr = Math.max(h.w, h.d) * 0.62 + r;
      if ((x - h.x) ** 2 + (z - h.z) ** 2 < rr * rr) return true;
    }
    if ((x - church.x) ** 2 + (z - church.z) ** 2 < (22 + r) ** 2) return true;
    if ((x - villageTree.x) ** 2 + (z - villageTree.z) ** 2 < (9 + r) ** 2) return true;
    return false;
  };

  const addTree = (x, z, scale, variant) => {
    if (base.pondPR(x, z) < 1.04) return;
    const near = road.nearest(x, z, 20);
    if (near && near.dist < 8.0 + 2 * rng()) return;
    if (houseClear(x, z, 3.5)) return;
    trees.push({ x, z, y: terrain.heightAt(x, z), s: scale, v: variant, rot: rng() * Math.PI * 2 });
  };

  // broad forest scatter
  for (let i = 0; i < 4200; i++) {
    const x = (rng() - 0.5) * 760;
    const z = (rng() - 0.5) * 760;
    const pr = base.pondPR(x, z);
    if (pr < 1.05) continue;
    const d = Math.hypot(x, z);
    if (d > 380) continue;
    // village clearing
    const villageZone = (z > 105 && Math.abs(x) < 155) || (Math.abs(x) < 185 && z > 55);
    const dens = treeNoise.fbm(x * 0.017, z * 0.017, 3) + (z < -120 ? 0.18 : 0) - (villageZone ? 0.55 : 0);
    if (dens < -0.12) continue;
    if (rng() > (villageZone ? 0.16 : 0.62)) continue;
    const s = 0.8 + rng() * 0.9;
    addTree(x, z, s, rng() < 0.86 ? 0 : 1);
    if (trees.length > 1850) break;
  }
  // deliberate framing trees near the road
  const framing = [
    [0.055, -9.5, 1.15], [0.115, 9.0, 0.95], [0.215, -10, 1.2],
    [0.255, 10.5, 1.0], [0.335, -11, 1.25], [0.385, 9.5, 0.9],
    [0.505, 10.5, 1.1], [0.585, -12, 1.3], [0.645, 11, 1.05],
    [0.775, -10, 1.2], [0.815, 10, 0.9], [0.835, -13, 1.3],
    [0.905, 8.6, 0.8], [0.945, -9.2, 1.0],
  ];
  for (const [t, off, s] of framing) {
    const fr = roadFrame(t, off);
    addTree(fr.p.x, fr.p.z, s, 0);
  }

  // young trees / bushes along the shore
  const bushes = [];
  for (let i = 0; i < 220; i++) {
    const a = rng() * Math.PI * 2;
    const r = 1.01 + rng() * 0.09;
    const x = Math.cos(a) * 104 * r;
    const z = -10 + Math.sin(a) * 84 * r;
    if (road.nearest(x, z, 12) && road.nearest(x, z, 12).dist < 7) continue;
    bushes.push({
      x, z, y: terrain.heightAt(x, z),
      s: 0.4 + rng() * 0.8, rot: rng() * 6.28,
    });
  }

  // reeds sticking out of the ice
  const reeds = [];
  for (let i = 0; i < 90; i++) {
    const a = rng() * Math.PI * 2;
    const r = 0.80 + rng() * 0.2;
    const x = Math.cos(a) * 104 * r;
    const z = -10 + Math.sin(a) * 84 * r;
    reeds.push({ x, z, y: 0, s: 0.6 + rng() * 1.1, rot: rng() * 6.28 });
  }

  return {
    houses, lamps, fences, church, villageTree, pier, boat,
    snowman, poles, trees, bushes, reeds, rng,
  };
}
