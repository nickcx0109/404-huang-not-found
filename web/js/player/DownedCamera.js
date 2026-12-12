import { DownedView } from './DownedView.js';

/**
 * Puts DownedView on the local player's camera: each frame `update(dt)` asks whether the player is down
 * and moves the view along; the controller calls `apply` whenever it sets the camera, so the lying view
 * holds even on frames the game is paused. Only the shown view changes (and, while down, how far the mouse
 * may turn); the simulation never sees it, so single player and online use it alike.
 * A gameView-like object ({update, dispose}); no DOM.
 */
export class DownedCamera {
  /**
   * @param {{camera: object, options: {eyeHeight: number}, pitch: number, yaw: number, viewPose: object|null,
   *   _syncCamera(): void}} controller  the PlayerController
   * @param {() => boolean} isDowned  whether the local player is down (or dead) now
   * @param {DownedView} [view]
   * @param {() => ({yawRange: number, pitchRange: number}|null)} [lookRange]  how far the mouse may turn the lying view
   *   (degrees; see LyingLook); null = the view's own default
   */
  constructor(controller, isDowned, view = new DownedView({ eyeHeight: controller.options.eyeHeight }), lookRange = () => null) {
    this.controller = controller;
    this.isDowned = isDowned;
    this.view = view;
    this.lookRange = lookRange;
    controller.viewPose = this;
  }

  update(dt) {
    const wasActive = this.view.active;
    this.view.update(dt, this.isDowned(), this.controller, this.lookRange());
    if (wasActive || this.view.active) this.controller._syncCamera();
  }

  limitLook(look) {
    this.view.limitLook(look);
  }

  /** Where the crosshair points ({yaw, pitch}, radians) for the controller's look: the shown view's, not the controller's own. */
  shownLook(look) {
    return this.view.shownLook(look);
  }

  /** Called by the controller right after it set the standing view on the camera. */
  apply(camera, controller) {
    if (!this.view.active) return;
    const pose = this.view.pose(controller);
    camera.position.y -= pose.drop;
    camera.rotation.set(pose.pitch, pose.yaw, pose.roll);
  }

  dispose() {
    if (this.controller.viewPose === this) this.controller.viewPose = null;
    this.view.reset();
  }
}
