import * as THREE from 'three';
import { OutlinePulse } from '../outline/OutlinePulse.js';
import { OutlineShell } from '../outline/OutlineShell.js';

const PULSE = Object.freeze({ min: 0.65, max: 1, perSecond: 2.4, rest: 0.5 });
const SIZE = Object.freeze({ width: 0.7, height: 0.42, depth: 0.45 });

/**
 * Greybox look of the ammunition boxes: an olive box on the ground with a pulsing green outline
 * (an OutlineShell), like the guns on the ground but another colour, so it is found in the dark.
 * While a box rests its outline goes dim, dark green and still.
 * No lights are added. `update` is called once per frame.
 */
export class AmmoCrateViews {
  constructor(scene, field, clock) {
    this.scene = scene;
    this.field = field;
    this.clock = clock;
    this.time = 0;
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this.bodyMaterial = new THREE.MeshStandardMaterial({ color: '#4a5232', roughness: 0.8, metalness: 0.1 });
    this.views = field.crates.map(crate => this._create(crate));
  }

  _create(crate) {
    const root = new THREE.Group();
    root.name = 'ammo:' + crate.id;
    root.position.set(crate.position.x, 0, crate.position.z);
    root.rotation.y = (crate.position.x * 1.3 + crate.position.z * 0.7) % (Math.PI * 2);
    const body = new THREE.Mesh(this.box, this.bodyMaterial);
    body.scale.set(SIZE.width, SIZE.height, SIZE.depth);
    body.position.y = SIZE.height / 2;
    // One outline per crate: a resting crate dims while the others still pulse.
    const outline = new OutlineShell({ color: '#7dff6a', restColor: '#3b5a35', pulse: new OutlinePulse(PULSE),
      clock: () => this.time });
    root.add(body, outline.around(body));
    this.scene.add(root);
    return { crate, root, outline };
  }

  update(dt) {
    this.time += dt;
    const now = this.clock();
    for (const view of this.views) {
      view.outline.setLit(view.crate.ready(now));
      view.outline.update(this.time);
    }
  }

  dispose() {
    for (const view of this.views) {
      this.scene.remove(view.root);
      view.outline.dispose();
    }
    this.views.length = 0;
    this.box.dispose();
    this.bodyMaterial.dispose();
  }
}
