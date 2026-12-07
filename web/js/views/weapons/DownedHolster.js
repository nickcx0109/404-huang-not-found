import { WeaponHolster } from '../../player/WeaponHolster.js';

/**
 * Puts WeaponHolster on the first-person weapon: each frame `update(dt)` asks whether the local player is
 * down (or dead), the same question DownedCamera asks, and moves the weapon's own little camera up and
 * tips it up, so the gun sinks out of the bottom of the screen; once it is all the way down the weapon's
 * scene is not drawn at all (no muzzle flash either). After a revive it comes back the same way.
 * Only the weapon's own camera and scene change, which nothing else moves: the scope still decides
 * `FirstPersonWeapon.visible`, and the weapon's animations go on underneath.
 * A gameView-like object ({update, dispose}); no DOM.
 */
export class DownedHolster {
  /**
   * @param {() => ({rig: {camera: {position: {y: number}, rotation: {x: number}}, scene: {visible: boolean}}}|null)} weapon
   *   the first-person weapon, once it has loaded (app.overlay)
   * @param {() => boolean} isDowned  whether the local player is down (or dead) now
   * @param {WeaponHolster} [holster]
   */
  constructor(weapon, isDowned, holster = new WeaponHolster()) {
    this.weapon = weapon;
    this.isDowned = isDowned;
    this.holster = holster;
  }

  update(dt) {
    const wasActive = this.holster.active;
    this.holster.update(dt, this.isDowned());
    if (wasActive || this.holster.active) this._apply();
  }

  _apply() {
    const rig = this.weapon()?.rig;
    if (!rig) return;
    const pose = this.holster.pose();
    rig.camera.position.y = pose.drop;
    rig.camera.rotation.x = pose.tilt;
    rig.scene.visible = !this.holster.hidden;
  }

  dispose() {
    this.holster.reset();
    this._apply();
  }
}
