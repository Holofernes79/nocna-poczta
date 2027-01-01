import * as THREE from 'three';
import { radialTexture } from '../core/materials.js';

const TURN = 1.8 * Math.PI * 2, LEN = 7; // turns of the mirror per second, length of the visible beams in metres
let glow;
const beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying float d; varying vec3 vN, vV; void main(){ d = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float d; varying vec3 vN, vV; uniform float k; void main(){ gl_FragColor = vec4(vec3(.12, .3, 1.) * d * d * d * pow(abs(dot(vN, vV)), 1.5) * k, 1.); }' });

/** The blue rotating light on the roof. A mirror turns around the bulb, so it flashes once per turn for whoever looks at it. */
export class Beacon {
  constructor(lamp, dome) {
    this.dome = dome.material; this.rest = this.dome.emissiveIntensity; this.on = false; this.a = 0; this.at = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3();
    this.flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: (glow ||= radialTexture([[0, 1], [0.1, 0.7], [0.3, 0.2], [1, 0]])), color: 0x3a66ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); this.flare.position.y = 0.12;
    this.turn = new THREE.Group(); this.turn.position.y = 0.115; const g = new THREE.ConeGeometry(0.85, LEN, 20, 1, true).translate(0, -LEN / 2, 0).rotateX(-Math.PI / 2); this.beam = new THREE.Mesh(g, beamMat()); this.beam.frustumCulled = false; this.turn.add(this.beam); this.turn.visible = this.flare.visible = false; lamp.add(this.flare, this.turn);
  }
  set(on) { if (on === this.on) return; this.on = on; this.turn.visible = this.flare.visible = on; if (!on) this.dome.emissiveIntensity = this.rest; }
  /** lit: a spare point light of the world, which then sweeps the road and the walls. cab: how much of it gets to the eyes inside. */
  update(dt, cam, night, lit, cab) {
    if (!this.on) return; this.a = (this.a + dt * TURN) % (Math.PI * 2); this.turn.rotation.y = this.a; this.turn.updateWorldMatrix(true, false); this.turn.getWorldPosition(this.at); this.turn.getWorldQuaternion(this.q); const d = this.v.set(0, 0, 1).applyQuaternion(this.q), x = cam.position.x - this.at.x, z = cam.position.z - this.at.z, f = Math.max(0, (d.x * x + d.z * z) / (Math.hypot(x, z) || 1)) ** 10;
    this.dome.emissiveIntensity = 1.1 + 2.6 * f; this.flare.material.opacity = (0.22 + 0.78 * f) * (0.55 + 0.45 * night); this.flare.scale.setScalar(0.5 + 1.5 * f); this.beam.material.uniforms.k.value = (0.05 + 0.3 * night) * cab;
    if (lit) { lit.color.setHex(0x2f5cff); lit.position.copy(this.at).addScaledVector(d, 2.6); lit.position.y += 0.35; lit.intensity = (20 + 65 * night) * cab; }
  }
}
