import { PlayerController } from '../PlayerController.js';

// Only instantiated on a debug autoplay page. Gameplay still sees the usual lock contract.
export class AutoplayController extends PlayerController {
  get locked() {
    return this.active || super.locked;
  }

  activate() {
    this.active = true;
    this.enabled = true;
    this.onLockChange?.(true);
  }

  drive({ yaw, pitch, forward, back, left, right }) {
    if (Number.isFinite(yaw)) this.yaw = yaw;
    if (Number.isFinite(pitch)) this.nudge(pitch - this.pitch, 0);
    Object.assign(this._keys, { forward, back, left, right });
    this._syncCamera();
  }

  update(dt) {
    const { x, z } = this;
    super.update(dt);
    if (this.active) this.onMove?.(x, z);
  }
}
