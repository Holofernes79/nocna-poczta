import * as THREE from 'three';
import { Track } from './track.js';
import { Terrain } from './terrain.js';
import { makeMaterials, shared } from './materials.js';
import { Sky } from './sky.js';
import { buildWater } from './water.js';
import { Scatter, Colliders } from './scatter.js';
import { placeAll } from './placement.js';
import { Ambient } from './ambient.js';

export class World {
  constructor(renderer, map) {
    this.map = map; this.renderer = renderer; this.scene = new THREE.Scene();
    this.track = new Track(map); this.terrain = new Terrain(map, this.track); this.mats = makeMaterials(map);
    this.scatter = new Scatter(this.scene); this.colliders = new Colliders(); this.floats = []; this.solids = []; placeAll(this);
    this.floatDefs = {}; for (const f of this.floats) this.floatDefs[f[0]] ||= this.scatter.kinds.get(f[0]);
    this.scene.add(this.terrain.build(this.mats)); this.scatter.finish(); this.scatter.occluders(this.terrain, this.solids);
    this.sky = new Sky(renderer, this.scene, map); this.water = buildWater(this.terrain, this.sky); if (this.water) this.scene.add(this.water);
    this.ambient = new Ambient(this, this.scene); this.setAtmosphere(map.time, map.weather);
  }
  setAtmosphere(time, weather) { this.sky.apply(time, weather); this.ambient.setWeather(); }
  update(dt, focus, cam, h) { shared.uTime.value += dt; this.terrain.updateLOD(cam.position.x, cam.position.z); this.sky.update(focus, cam.position); this.scatter.update(cam, false, this.sky.dir, focus); this.ambient.update(cam, focus, dt, h); }
  dispose() { this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !o.isInstancedMesh) o.geometry.dispose(); if (o.material && !o.isInstancedMesh && o.material !== this.mats.prop) { o.material.map?.dispose(); o.material.normalMap?.dispose(); o.material.roughnessMap?.dispose(); o.material.dispose(); } }); this.sky.env?.dispose(); this.sky.pmrem.dispose(); }
}
