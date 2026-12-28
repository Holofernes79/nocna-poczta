import * as THREE from 'three';

// A green delivery marker: an arrow that descends onto the mailbox in a loop,
// plus a ground ring and a faint beam so it can be spotted between the trees.
export class DeliveryBeacon {
  constructor(scene, materials) {
    this.group = new THREE.Group();
    this.group.name = 'delivery-beacon';
    this.group.visible = false;

    const mat = new THREE.MeshBasicMaterial({
      color: 0x24e279, transparent: true, opacity: 0.96,
      depthWrite: false, toneMapped: false,
      fog: false, side: THREE.DoubleSide,
    });
    this.arrowMat = mat;

    const arrow = new THREE.Group();
    // arrow points at the ground: head at the bottom with the tip down, shaft above
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.15, 0.55, 8), mat);
    shaft.position.y = 0.95;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.55, 8), mat);
    head.rotation.x = Math.PI;
    head.position.y = 0.67;
    arrow.add(shaft, head);
    this.arrow = arrow;
    this.group.add(arrow);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x35ff8c, transparent: true, opacity: 0.7,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      fog: false, side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 6, 36), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    this.ring = ring;
    this.ringMat = ringMat;
    this.group.add(ring);

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0x2bff88, transparent: true, opacity: 0.035,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      fog: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, 4.4, 10, 1, true), beamMat);
    beam.position.y = 2.1;
    this.group.add(beam);

    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: materials.glowTex, color: 0x46ff9c, transparent: true, opacity: 0.4,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
    }));
    this.sprite.scale.setScalar(1.25);
    this.sprite.position.y = 1.9;
    this.group.add(this.sprite);

    this.light = new THREE.PointLight(0x35ff8c, 1.3, 9, 2.0);
    this.light.position.y = 1.6;
    this.group.add(this.light);

    scene.add(this.group);
    this.visible = false;
  }

  setTarget(x, groundY, z) {
    this.group.position.set(x, groundY, z);
    this.group.visible = true;
    this.visible = true;
    this.base = groundY;
  }

  hide() {
    this.group.visible = false;
    this.visible = false;
  }

  update(time) {
    if (!this.visible) return;
    const p = (time * 0.52) % 1;
    const q = 1 - p;
    // the marker falls from above onto the box (top -> bottom), tip first,
    // and brightens as it reaches the mailbox; the old loop rose instead
    this.arrow.position.y = 1.25 + q * 2.55;
    const fade = 1 - q * 0.78;
    this.arrowMat.opacity = 0.95 * fade;
    this.arrow.rotation.y = time * 0.7;
    this.arrow.scale.setScalar(0.88 + Math.sin(q * Math.PI) * 0.18);
    this.sprite.material.opacity = 0.55 * (1 - q * 0.7);
    this.ringMat.opacity = 0.38 + 0.32 * (0.5 + 0.5 * Math.sin(time * 3.2));
    const rs = 1 + 0.16 * (0.5 + 0.5 * Math.sin(time * 2.3));
    this.ring.scale.set(rs, rs, 1);
    this.light.intensity = 1.0 + 0.4 * Math.sin(time * 2.6);
  }
}
