import * as THREE from 'three';
import { OutlinePulse } from './OutlinePulse.js';

/**
 * The highlight outline of everything the players can act on (guns, ammo boxes, the jeep, fuel
 * barrels): a copy of the thing's model, a little bigger, drawn back faces only in one flat colour
 * that pulses (an inverted hull), so only a rim shows around the real model. One OutlineShell owns
 * one material (one colour, one pulse) and any number of copies; every copy changes together.
 *
 * The copy is made with `around` (a sibling in the same space as the source, for a model that stands
 * still) or `on` (a child of the source, so it follows the source when it moves). Nothing is built
 * unless a view asks for it, so a scene without gameplay is unchanged.
 *
 * `depthTest` and `renderOrder` decide whether walls hide the outline; the options (or a subclass)
 * can turn the depth test off to make an outline show through walls.
 */
export class OutlineShell {
  /**
   * @param {object} [options]
   * @param {string|number} [options.color]  the outline colour
   * @param {string|number|null} [options.restColor]  colour while not lit (default: the same)
   * @param {OutlinePulse} [options.pulse]  opacity over time
   * @param {number} [options.scale]  how much bigger than the source the copy is drawn
   * @param {boolean} [options.depthTest]  false: shown through walls
   * @param {number} [options.renderOrder]
   * @param {() => number} [options.clock]  seconds; the outline pulses by it just before it is drawn
   */
  constructor({ color = '#ffb03a', restColor = null, pulse = new OutlinePulse(), scale = 1.05,
    depthTest = true, renderOrder = 0, clock = () => performance.now() / 1000 } = {}) {
    this.pulse = pulse;
    this.scale = scale;
    this.renderOrder = renderOrder;
    this.clock = clock;
    this.lit = true;
    this.phase = 0;
    this.color = new THREE.Color(color);
    this.restColor = new THREE.Color(restColor ?? color);
    this.material = new THREE.MeshBasicMaterial({ color: this.color, side: THREE.BackSide, fog: false,
      transparent: true, depthWrite: false, depthTest });
    this._updatedAt = null;
    this.update(clock());
  }

  /** A bigger copy of `source` in the same space as it; the caller adds it to the same parent (or the scene). */
  around(source) {
    const shell = this._copy(source);
    // Grown about the middle of the model, not its feet, so the rim shows all round.
    shell.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(shell);
    const scale = this.scaleFor(box.getSize(new THREE.Vector3()));
    const centre = box.getCenter(new THREE.Vector3());
    shell.scale.multiplyScalar(scale);
    shell.position.sub(centre).multiplyScalar(scale).add(centre);
    return shell;
  }

  /** A bigger copy of `source` added as its child, so it moves, turns and hides with it. */
  on(source) {
    const shell = this._copy(source);
    shell.position.set(0, 0, 0);
    shell.quaternion.identity();
    shell.scale.set(1, 1, 1);
    shell.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(shell);
    const scale = this.scaleFor(box.getSize(new THREE.Vector3()));
    const centre = box.getCenter(new THREE.Vector3());
    shell.scale.setScalar(scale);
    shell.position.copy(centre).multiplyScalar(1 - scale);
    source.add(shell);
    return shell;
  }

  /** How much bigger than a model of bounding box `size` (a THREE.Vector3) the copy is drawn; here always `scale`. */
  scaleFor(size) {
    return this.scale;
  }

  /**
   * A copy of `source` drawn with `material` (default: the outline's) at `renderOrder`, without lights or shadows.
   * Parts a model marks `outline: false` (thin mesh grilles and tube racks, see asset.part in
   * art/blender/_lib/asset.py) are left out: their bigger copy would float beside them as a second grid.
   */
  _copy(source, material = this.material, renderOrder = this.renderOrder) {
    const shell = source.clone();
    shell.name = 'outline';
    const dropped = [];
    shell.traverse(object => {
      if (object.isLight || object.userData.outline === false) dropped.push(object);
      if (!object.isMesh) return;
      object.material = material;
      object.castShadow = false;
      object.receiveShadow = false;
      object.renderOrder = renderOrder;
      object.onBeforeRender = () => this.update(this.clock());
    });
    for (const object of dropped) object.parent.remove(object);
    return shell;
  }

  /** Whether the thing is ready: lit pulses in its colour, unlit rests dim and still. */
  setLit(lit) {
    this.lit = lit;
    this._updatedAt = null;
    this.update(this.clock());
  }

  /** Sets the pulse offset (radians) so a row of outlines does not blink in step. */
  setPhase(phase) {
    this.phase = phase;
    this._updatedAt = null;
  }

  /** Colours and fades the outline for `time` seconds; called before every draw. */
  update(time) {
    if (time === this._updatedAt) return;
    this._updatedAt = time;
    this.material.color.copy(this.lit ? this.color : this.restColor);
    this.material.opacity = this.pulse.opacity(time, this.lit, this.phase);
  }

  dispose() {
    this.material.dispose();
  }
}
