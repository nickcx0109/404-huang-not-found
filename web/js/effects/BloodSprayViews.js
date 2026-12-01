import * as THREE from 'three';
import { BloodSpray } from './BloodSpray.js';
import { BloodOnHit } from './BloodOnHit.js';

const BLOOD = 0x6e0b0b;
const STAIN = 0x3d0606;

function softDot() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.7)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Draws a BloodSpray: droplets and mist as two point clouds (one draw call each) and the stains as a
 * small pool of flat discs on the floor, fading out. A game view like the others (`update(dt)`,
 * `dispose()`); its BloodOnHit makes the blood from the damage events.
 */
export class BloodSprayViews {
  /**
   * @param {THREE.Scene} scene
   * @param {EventBus} events
   * @param {{locate?: Function, spray?: BloodSpray}} [options]  see BloodOnHit
   */
  constructor(scene, events, { locate, spray = new BloodSpray() } = {}) {
    this.scene = scene;
    this.spray = spray;
    this.onHit = new BloodOnHit(events, spray, { locate });
    this.dot = softDot();
    this.drops = this._cloud(0.05, 0.95, BLOOD, false);
    this.mist = this._cloud(0.5, 0.3, BLOOD, true);
    const disc = new THREE.CircleGeometry(1, 12);
    disc.rotateX(-Math.PI / 2);
    this.disc = disc;
    this.stains = spray.stains.map((stain, index) => {
      const material = new THREE.MeshBasicMaterial({ color: STAIN, transparent: true, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const mesh = new THREE.Mesh(disc, material);
      mesh.visible = false;
      mesh.renderOrder = 1;
      mesh.userData.lift = 0.012 + index * 0.0004;
      scene.add(mesh);
      return mesh;
    });
  }

  _cloud(size, opacity, color, soft) {
    const capacity = this.spray.particles.length;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3));
    geometry.setDrawRange(0, 0);
    const material = new THREE.PointsMaterial({ color, size, sizeAttenuation: true, map: this.dot,
      transparent: true, opacity, depthWrite: false, alphaTest: soft ? 0 : 0.2 });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.scene.add(points);
    return points;
  }

  update(dt) {
    this.spray.update(dt);
    this._fill(this.drops, false);
    this._fill(this.mist, true);
    const stains = this.spray.stains;
    for (let index = 0; index < stains.length; index++) {
      const stain = stains[index];
      const mesh = this.stains[index];
      mesh.visible = stain.alive;
      if (!stain.alive) continue;
      mesh.position.set(stain.x, stain.y + mesh.userData.lift, stain.z);
      mesh.scale.set(stain.radius, 1, stain.radius);
      mesh.material.opacity = 0.85 * stain.opacity;
    }
  }

  _fill(points, mist) {
    const positions = points.geometry.getAttribute('position');
    let count = 0;
    for (const particle of this.spray.particles) {
      if (!particle.alive || particle.mist !== mist) continue;
      positions.setXYZ(count++, particle.x, particle.y, particle.z);
    }
    positions.needsUpdate = true;
    points.geometry.setDrawRange(0, count);
  }

  dispose() {
    this.onHit.dispose();
    for (const points of [this.drops, this.mist]) {
      this.scene.remove(points);
      points.geometry.dispose();
      points.material.dispose();
    }
    for (const mesh of this.stains) {
      this.scene.remove(mesh);
      mesh.material.dispose();
    }
    this.disc.dispose();
    this.dot.dispose();
    this.spray.clear();
  }
}
