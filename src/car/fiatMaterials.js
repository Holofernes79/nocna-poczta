import * as THREE from 'three';

// The Sketchfab "Fiat 125p" body has opaque white glass and a single material
// for every lamp. This maps it onto the material names car.js already drives:
// glass, mirror, lens_white, lens_red, lens_rev.
const GLASS = 'MarzeniamiZyemJakKrl6Mtl';
const MIRROR = 'MarzeniamiZyemJakKrl8Mtl';
const LAMPS = 'MarzeniamiZyemJakKrl12Mtl';

// Lamp groups, picked by triangle centroid in the mesh's own space (X = nose,
// Z = up), and the part of the lamp photo that lights up as [u0, v0, u1, v1].
const LAMP_PARTS = [
  {
    name: 'lens_white', emissive: 0xffe2b8, test: (x) => x > 30,
    lit: [[0.02, 0.65, 0.72, 1.0], [0.75, 0.54, 1.0, 0.745]], // round lamps + position lamps
  },
  {
    name: 'lens_red', emissive: 0xff2a14, test: (x, z) => x < 30 && z > 1.8,
    lit: [[0.0, 0.28, 0.73, 0.468]], // red half only, amber is the indicator
  },
  { name: 'lens_rev', emissive: 0xfff2dc, test: (x, z) => x < 30 && z < 1.3, lit: [[0.56, 0.0, 1.0, 0.2]] },
  { name: 'lens_plate', emissive: 0xffe2b8, test: () => true, lit: [] },
];

function litMask(map, rects) {
  const img = map.image;
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, c.width, c.height);
  for (const [u0, v0, u1, v1] of rects) {
    const r = [u0 * c.width, v0 * c.height, (u1 - u0) * c.width, (v1 - v0) * c.height];
    x.drawImage(img, ...r, ...r);
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = map.flipY;
  t.wrapS = map.wrapS; t.wrapT = map.wrapT;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function splitLamps(mesh) {
  const pos = mesh.geometry.attributes.position;
  const src = mesh.geometry.index.array;
  const buckets = LAMP_PARTS.map(() => []);
  for (let i = 0; i < src.length; i += 3) {
    const [a, b, c] = [src[i], src[i + 1], src[i + 2]];
    const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
    const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
    buckets[LAMP_PARTS.findIndex((p) => p.test(x, z))].push(a, b, c);
  }
  LAMP_PARTS.forEach((part, i) => {
    if (!buckets[i].length) return;
    const g = new THREE.BufferGeometry();
    for (const [k, attr] of Object.entries(mesh.geometry.attributes)) g.setAttribute(k, attr);
    g.setIndex(buckets[i]);
    const m = mesh.material.clone();
    m.name = part.name;
    if (part.lit.length) {
      m.emissive.setHex(part.emissive);
      m.emissiveMap = litMask(m.map, part.lit);
    }
    const o = new THREE.Mesh(g, m);
    o.name = part.name;
    mesh.parent.add(o);
    o.position.copy(mesh.position);
    o.quaternion.copy(mesh.quaternion);
    o.scale.copy(mesh.scale);
  });
  mesh.removeFromParent();
}

export function adaptFiatMaterials(root) {
  const lamps = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material;
    if (m.name === GLASS) {
      m.name = 'glass';
      m.color.setHex(0x1a2630);
      m.transparent = true;
      m.opacity = 0.3;
      m.roughness = 0.06;
    } else if (m.name === MIRROR) {
      m.name = 'mirror';
      m.color.setRGB(0.75, 0.78, 0.82);
      m.metalness = 1;
      m.roughness = 0.05;
    } else if (m.name === LAMPS) lamps.push(o);
  });
  lamps.forEach(splitLamps);
}
