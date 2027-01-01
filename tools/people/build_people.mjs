// Lightweight people for the game out of the Microsoft Rocketbox avatars (MIT).
// node build_people.mjs <dir with *.mid.glb> <dir with *.max.fbx> <out dir>
// Avatars: github.com/ch-bas/rocketbox-threejs (release v0.1.0, mid). Clips: Assets/Animations of microsoft/Microsoft-Rocketbox.
// Needs: npm i @gltf-transform/core @gltf-transform/extensions meshoptimizer sharp three (kept out of package.json, the game does not use them).
// One file for each person: header JSON + vertices (22 bones instead of 80) + three levels of detail; one WebP atlas; one file with the clips of both skeletons.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp'; import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
globalThis.window = globalThis; globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');

const [, , SRC, FBX, OUT, only] = process.argv; fs.mkdirSync(OUT, { recursive: true });
export const PEOPLE = { f01: 'Female_Adult_01', f04: 'Female_Adult_04', f05: 'Female_Adult_05', f07: 'Female_Adult_07', f09: 'Female_Adult_09', f11: 'Female_Adult_11', f14: 'Female_Adult_14', f15: 'Female_Adult_15', m02: 'Male_Adult_02', m03: 'Male_Adult_03', m05: 'Male_Adult_05', m06: 'Male_Adult_06', m07: 'Male_Adult_07', m08: 'Male_Adult_08', m10: 'Male_Adult_10', m13: 'Male_Adult_13', m14: 'Male_Adult_14', m17: 'Male_Adult_17', m20: 'Male_Adult_20', md1: 'Delivery_Male_01', mc7: 'Construction_Male_07' };
const KEEP = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L Clavicle', 'L UpperArm', 'L Forearm', 'L Hand', 'L Finger2', 'R Clavicle', 'R UpperArm', 'R Forearm', 'R Hand', 'R Finger2', 'L Thigh', 'L Calf', 'L Foot', 'R Thigh', 'R Calf', 'R Foot'], B = (n) => 'Bip01 ' + n;
// [clip, name in the game, frames a second, longest piece in s]
const CLIPS = [['idle_neutral_01', 'idle', 10, 8], ['idle_look_around_01', 'look', 12, 9], ['cheer_03', 'cheer1', 20, 9], ['cheer_04', 'cheer2', 20, 9], ['cheer_05', 'cheer3', 20, 9], ['claphands_01', 'clap', 24, 4], ['wave_01', 'wave', 15, 6], ['umbrella_idle_01', 'brolly', 10, 7], ['walk_neutral_01', 'walk', 30, 9], ['run_neutral', 'run', 30, 9]];
const fbx = (n) => { const b = fs.readFileSync(path.join(FBX, n + '.max.fbx')); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); };
await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const q16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v * 32767)));

const CURL = {}; // finger joints at rest, for baking the hands
function clips() {
  const head = {}, data = []; let at = 0;
  for (const sex of ['f', 'm']) { head[sex] = {};
    for (const [src, name, fps, max] of CLIPS) {
      const o = fbx(`${sex}_${src}`), a = o.animations[0], mix = new THREE.AnimationMixer(o); mix.clipAction(a).play(); const N = {}; o.traverse((n) => { N[n.name] ??= n; }); const P = (n) => N['Bip01_' + n.replace(/ /g, '_')], T = Math.min(a.duration, max), cut = T < a.duration - 0.01, n = Math.round(T * fps), q = new THREE.Quaternion(), w = Array.from({ length: n + (cut ? 6 : 1) }, () => ({ q: [], p: null }));
      w.forEach((f, i) => { mix.setTime(Math.min(i / fps, a.duration - 1e-4)); o.updateMatrixWorld(true); const g = {}; for (const k of KEEP) g[k] = P(k).getWorldQuaternion(new THREE.Quaternion()); for (const k of KEEP) { const par = PARENT[k]; q.copy(par ? g[par] : new THREE.Quaternion()).invert().multiply(g[k]); f.q.push(q.clone()); } f.p = P('Pelvis').getWorldPosition(new THREE.Vector3()).multiplyScalar(0.01); });
      if (name === 'idle') CURL[sex] = Object.fromEntries(['L', 'R'].flatMap((s) => [0, 1, 2, 3, 4].flatMap((d) => ['', '1', '2'].map((j) => { const k = `${s} Finger${d}${j}`; return [k, P(k).quaternion.clone()]; }))));
      const p0 = w[0].p.clone(), pn = w[n].p.clone(), travel = Math.hypot(pn.x - p0.x, pn.z - p0.z), F = w.slice(0, n); F.forEach((f, i) => { const k = i / n; if (travel > 0.3) { f.p.x -= (pn.x - p0.x) * k; f.p.z -= (pn.z - p0.z) * k; } });
      if (cut) for (let i = 0; i < 6; i++) { const k = (i + 0.5) / 6; F[i].q.forEach((Q, j) => { const t = w[n + i].q[j].clone().slerp(Q, k); Q.copy(t); }); F[i].p.copy(w[n + i].p.clone().lerp(F[i].p, k)); } // the end flows into the beginning
      const mx = F.reduce((s, f) => s + f.p.x, 0) / n, mz = F.reduce((s, f) => s + f.p.z, 0) / n, out = new Int16Array(n * (KEEP.length + 1) * 4); F.forEach((f, i) => { let r = i * (KEEP.length + 1) * 4; for (const Q of f.q) { const s = Q.w < 0 ? -1 : 1; out[r++] = q16(Q.x * s); out[r++] = q16(Q.y * s); out[r++] = q16(Q.z * s); out[r++] = q16(Q.w * s); } out[r++] = q16((f.p.x - mx) / 2); out[r++] = q16(f.p.y / 2); out[r++] = q16((f.p.z - mz) / 2); });
      head[sex][name] = { at, n, fps, ...(travel > 0.3 ? { v: +(travel / (n / fps)).toFixed(3) } : {}) }; at += out.length; data.push(Buffer.from(out.buffer)); console.log(sex, name, n, 'klatek', travel.toFixed(2), 'm', 'miednica', F[0].p.y.toFixed(3));
    } }
  let j = Buffer.from(JSON.stringify({ bones: KEEP, parent: KEEP.map((k) => KEEP.indexOf(PARENT[k])), clips: head })); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const n = Buffer.alloc(4); n.writeUInt32LE(j.length); fs.writeFileSync(path.join(OUT, 'clips.bin'), Buffer.concat([n, j, ...data]));
}
const PARENT = { Pelvis: null, Spine: 'Pelvis', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' }; for (const s of ['L', 'R']) Object.assign(PARENT, { [s + ' Clavicle']: 'Neck', [s + ' UpperArm']: s + ' Clavicle', [s + ' Forearm']: s + ' UpperArm', [s + ' Hand']: s + ' Forearm', [s + ' Finger2']: s + ' Hand', [s + ' Thigh']: 'Spine', [s + ' Calf']: s + ' Thigh', [s + ' Foot']: s + ' Calf' });
KEEP.forEach((k, i) => { if (KEEP.indexOf(PARENT[k]) >= i) throw new Error('kolejność kości ' + k); });
clips();

const BOX = { body: [0, 0, 1024, 640], head: [0, 640, 640, 384], opacity: [640, 640, 384, 384] }, A = 1024;
for (const [id, name] of Object.entries(PEOPLE)) {
  if (only && !only.split(',').includes(id)) continue; const sex = id[0], doc = await io.read(path.join(SRC, `${name}.mid.glb`)), root = doc.getRoot(), V = [], tris = { body: [], hair: [] }, node = {};
  for (const n of root.listNodes()) node[n.getName()] = n; const M = (n) => new THREE.Matrix4().fromArray(n.getWorldMatrix()), skin0 = root.listSkins()[0];
  const near = (n) => { for (let k = n; k; k = k.getParentNode?.()) { const q = k.getName().replace('Bip01 ', ''); if (/^[LR] Finger[1-4]/.test(q)) return KEEP.indexOf(q[0] + ' Finger2'); const i = KEEP.indexOf(q); if (i >= 0) return i; } return 0; };
  // hands half closed: the finger joints past the knuckle take the pose of the idle clip
  const posed = new Map(); const pose = (n) => { if (posed.has(n)) return posed.get(n); const k = n.getName().replace('Bip01 ', ''), par = n.getParentNode?.(), m = /^[LR] Finger([1-4][12]|0)/.test(k) ? (par ? pose(par).clone() : new THREE.Matrix4()).multiply(new THREE.Matrix4().compose(new THREE.Vector3(...n.getTranslation()), CURL[sex][k], new THREE.Vector3(1, 1, 1))) : (par ? pose(par).clone() : new THREE.Matrix4()).multiply(new THREE.Matrix4().fromArray(n.getMatrix())); posed.set(n, m); return m; };
  const atlas = []; const px = {};
  for (const nd of root.listNodes()) { const mesh = nd.getMesh(); if (!mesh) continue; const skin = nd.getSkin() || skin0, J = skin.listJoints(), ib = skin.getInverseBindMatrices(), bind = J.map((j, i) => M(j).multiply(new THREE.Matrix4().fromArray(ib.getElement(i, [])))), rest = J.map((j, i) => pose(j).clone().multiply(new THREE.Matrix4().fromArray(ib.getElement(i, [])))), to = J.map(near), names = mesh.getExtras().targetNames || [], smile = names.map((t) => (/MouthSmile/i.test(t) && /^AK/.test(t) ? 0.42 : /CheekSquint/i.test(t) && /^AK/.test(t) ? 0.3 : 0));
    for (const pr of mesh.listPrimitives()) {
      const mat = pr.getMaterial(), solid = /helmet/.test(mat.getName()), part = solid || /opacity/.test(mat.getName()) ? 'opacity' : /head/.test(mat.getName()) ? 'head' : 'body', at = (s) => pr.getAttribute(s), P = at('POSITION'), N = at('NORMAL'), U = at('TEXCOORD_0'), JJ = at('JOINTS_0'), W = at('WEIGHTS_0'), T = pr.listTargets(), base = V.length, box = BOX[part];
      if (!px[part]) { const im = mat.getBaseColorTexture().getImage(); px[part] = await sharp(Buffer.from(im)).ensureAlpha().resize(256, 256, { fit: 'fill' }).raw().toBuffer(); let s = sharp(Buffer.from(im)).resize(box[2], box[3], { fit: 'fill', kernel: 'lanczos3' }); s = part === 'opacity' && !solid ? s.ensureAlpha() : s.removeAlpha().ensureAlpha(1); atlas.push({ input: await s.png().toBuffer(), left: box[0], top: box[1] }); }
      for (let i = 0; i < P.getCount(); i++) {
        const p = new THREE.Vector3(...P.getElement(i, [])); T.forEach((t, k) => { if (smile[k]) p.addScaledVector(new THREE.Vector3(...t.getAttribute('POSITION').getElement(i, [])), smile[k]); });
        const n = new THREE.Vector3(...N.getElement(i, [])), j = JJ.getElement(i, []), w = W.getElement(i, []), sum = w.reduce((a, b) => a + b, 0) || 1, X = new THREE.Vector3(), Y = new THREE.Vector3(), acc = {};
        for (let k = 0; k < 4; k++) if (w[k] > 0) { X.addScaledVector(p.clone().applyMatrix4(rest[j[k]]), w[k] / sum); Y.addScaledVector(n.clone().transformDirection(rest[j[k]]), w[k] / sum); acc[to[j[k]]] = (acc[to[j[k]]] || 0) + w[k] / sum; }
        const [u, v] = U.getElement(i, []), L = Object.entries(acc).sort((a, b) => b[1] - a[1]).slice(0, 4), uu = Math.min(0.998, Math.max(0.002, u)), vv = Math.min(0.998, Math.max(0.002, v)), c = (((vv * 256) | 0) * 256 + ((uu * 256) | 0)) * 4, r = px[part][c], gr = px[part][c + 1], bl = px[part][c + 2], main = KEEP[+L[0][0]];
        const skinny = r > 95 && r > gr * 1.18 && r > bl * 1.35 && r - bl < 130 && gr > bl, cloth = part === 'body' && /Spine|Arm|Forearm|Clav|Neck/i.test(main) && !skinny ? 1 : 0;
        V.push({ p: X, n: Y.normalize(), u: (box[0] + uu * box[2]) / A, v: (box[1] + vv * box[3]) / A, L, c: cloth, head: part !== 'body' });
      }
      const I = pr.getIndices().getArray(); for (let i = 0; i < I.length; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; if (part === 'head' && t.every((k) => { const [u, v] = U.getElement(k, []); return u < 0.19 && v > 0.57; })) continue; /* teeth and tongue behind closed lips */ tris[part === 'opacity' && !solid ? 'hair' : 'body'].push(...t.map((k) => base + k)); }
    } }
  const pos = new Float32Array(V.flatMap((v) => v.p.toArray())), att = new Float32Array(V.flatMap((v) => [v.n.x, v.n.y, v.n.z, v.u, v.v])), simp = (I, n, e) => (I.length / 3 <= n ? new Uint32Array(I) : MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(I), pos, 3, att, 5, [0.35, 0.35, 0.35, 1.2, 1.2], null, n * 3, e, [])[0]);
  const thin = (I, n) => { const c = I.length / 3, q = []; if (c <= n) return I; const r = MeshoptSimplifier.simplify(new Uint32Array(I), pos, 3, n * 3, 0.2, [])[0]; return Array.from(r.length / 3 > n * 1.4 && n < 300 ? MeshoptSimplifier.simplifySloppy(new Uint32Array(I), pos, 3, null, n * 3, 0.5)[0] : r); };
  const L0 = [[4600, 0.02, 600], [1700, 0.06, 240], [560, 0.3, 90]].map(([n, e, h]) => [...simp(tris.body, n, e), ...thin(tris.hair, h)]);
  // the head goes last in the finest level: from the driver's seat it is left out
  const isHead = (t) => t.every((k) => V[k].head && V[k].p.y > 0) ; const T0 = []; for (let i = 0; i < L0[0].length; i += 3) T0.push(L0[0].slice(i, i + 3)); T0.sort((a, b) => isHead(a) - isHead(b)); const neck = T0.findIndex(isHead) * 3; const body0 = T0.slice(0, neck / 3).flat(), head0 = T0.slice(neck / 3).flat(); L0[0] = [...body0, ...head0];
  const map = new Map(), order = []; for (const k of L0.flat()) if (!map.has(k)) { map.set(k, order.length); order.push(k); }
  const nv = order.length, vb = Buffer.alloc(nv * 24), ix = new Uint16Array(L0.flat().map((k) => map.get(k)));
  order.forEach((k, i) => { const v = V[k], o = i * 24; vb.writeInt16LE(q16(v.p.x / 2), o); vb.writeInt16LE(q16(v.p.y / 2), o + 2); vb.writeInt16LE(q16(v.p.z / 2), o + 4); vb.writeInt16LE(0, o + 6); vb.writeInt8(Math.round(v.n.x * 127), o + 8); vb.writeInt8(Math.round(v.n.y * 127), o + 9); vb.writeInt8(Math.round(v.n.z * 127), o + 10); vb.writeUInt8(v.c * 255, o + 11); vb.writeUInt16LE(Math.round(v.u * 65535), o + 12); vb.writeUInt16LE(Math.round(v.v * 65535), o + 14); let left = 255; const s = v.L.reduce((a, b) => a + b[1], 0); v.L.forEach(([b, w], j) => { const q = j === v.L.length - 1 ? left : Math.min(left, Math.round((w / s) * 255)); left -= q; vb.writeUInt8(+b, o + 16 + j); vb.writeUInt8(q, o + 20 + j); }); });
  const rest = KEEP.map((k) => { const m = M(node[B(k)]), par = PARENT[k] ? M(node[B(PARENT[k])]) : new THREE.Matrix4(), l = par.invert().multiply(m), t = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); l.decompose(t, q, s); return [...t.toArray(), ...q.toArray()].map((v) => +v.toFixed(5)); });
  let j = Buffer.from(JSON.stringify({ name, sex, nv, lod: L0.map((l) => l.length), neck, rest })); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const h = Buffer.alloc(4); h.writeUInt32LE(j.length);
  fs.writeFileSync(path.join(OUT, id + '.bin'), Buffer.concat([h, j, vb, Buffer.from(ix.buffer)]));
  await sharp({ create: { width: A, height: A, channels: 4, background: { r: 30, g: 24, b: 20, alpha: 1 } } }).composite(atlas.map((a) => ({ ...a, blend: 'over' }))).png().toBuffer().then(async (bg) => { // keep the cut-out of the hair
    const hair = atlas.find((a) => a.left === 640); if (!hair) return sharp(bg).removeAlpha().webp({ quality: 74, effort: 6 }).toFile(path.join(OUT, id + '.webp'));
    const raw = await sharp(bg).raw().toBuffer(), al = await sharp(hair.input).raw().toBuffer(); for (let y = 0; y < 384; y++) for (let x = 0; x < 384; x++) { const d = ((y + 640) * A + x + 640) * 4, s = (y * 384 + x) * 4; raw[d] = al[s]; raw[d + 1] = al[s + 1]; raw[d + 2] = al[s + 2]; raw[d + 3] = al[s + 3]; } return sharp(raw, { raw: { width: A, height: A, channels: 4 } }).webp({ quality: 74, alphaQuality: 70, effort: 6, exact: true }).toFile(path.join(OUT, id + '.webp')); });
  console.log(id, name, 'wierzch.', nv, 'trójk.', L0.map((l) => l.length / 3).join('/'), 'bez głowy', neck / 3, 'kB', (fs.statSync(path.join(OUT, id + '.bin')).size / 1024) | 0, '+', (fs.statSync(path.join(OUT, id + '.webp')).size / 1024) | 0);
}
