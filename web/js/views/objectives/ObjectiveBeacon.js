import * as THREE from 'three';
import { ObjectivePrompt } from '../../game/objectives/ObjectivePrompt.js';

const BLUE = '#4fa8ff';
/** How much bigger than the vehicle the glowing shell is drawn. */
const SHELL_SCALE = 1.05;
/** The same breathing as the ring under a weapon on the ground (WeaponPickupViews). */
const PULSE_PER_SECOND = 2.4;

/**
 * Marks what the objective wants the players to act on (chapter 1: the jeep) the way a weapon on the
 * ground is marked: its edge glows blue and pulses. The edge is a second copy of the vehicle's prop,
 * a little bigger, drawn back faces only in plain blue (an inverted hull), so only a rim shows around
 * the real vehicle. While the local player stands at the objective's marker the HUD offers its key.
 * Built only with gameplay on (`?play=1`) and only for an objective with a `beacon`, so the plain scene
 * is unchanged. A game view: `update(dt)`, `dispose()`.
 */
export class ObjectiveBeacon {
  /**
   * @param {THREE.Scene} scene
   * @param {object} parts  events, objective, level, locate (see ObjectivePrompt) and `props`, the
   *   PropFactory that built the level (it builds the copy of the vehicle)
   * @returns {ObjectiveBeacon|null} null when the objective marks no place
   */
  static create(scene, parts) {
    if (!parts.objective?.beacon) return null;
    return new ObjectiveBeacon(scene, parts);
  }

  constructor(scene, { events, objective, level, locate, props = null }) {
    this.scene = scene;
    this.time = 0;
    this.prompt = new ObjectivePrompt({ events, objective, level, locate });
    this.material = new THREE.MeshBasicMaterial({
      color: BLUE, side: THREE.BackSide, fog: false, transparent: true, depthWrite: false,
    });
    this.shell = ObjectiveBeacon._shell(level, objective.outline, props, this.material);
    if (this.shell) scene.add(this.shell);
    this.update(0);
  }

  /** A copy of the prop bound to collider `colliderId`, every mesh drawn with `material`, a little bigger. */
  static _shell(level, colliderId, props, material) {
    if (!colliderId || !props) return null;
    const prop = level.props?.find(candidate => candidate.collider === colliderId);
    if (!prop) return null;
    const shell = props.create(prop, level.collider(colliderId), level.collisionBox(colliderId));
    shell.name = 'objective-outline';
    shell.traverse(object => {
      if (object.isMesh) {
        object.material = material;
        object.castShadow = false;
        object.receiveShadow = false;
      }
    });
    // Grown about the middle of the vehicle, not its feet, so the rim shows all round.
    shell.updateMatrixWorld(true);
    const centre = new THREE.Box3().setFromObject(shell).getCenter(new THREE.Vector3());
    shell.scale.multiplyScalar(SHELL_SCALE);
    shell.position.sub(centre).multiplyScalar(SHELL_SCALE).add(centre);
    return shell;
  }

  update(dt) {
    this.time += dt;
    this.material.opacity = 0.4 + 0.45 * (0.5 + 0.5 * Math.sin(this.time * PULSE_PER_SECOND));
    this.prompt.update();
  }

  dispose() {
    this.prompt.dispose();
    if (this.shell) this.scene.remove(this.shell);
    this.material.dispose();
  }
}
