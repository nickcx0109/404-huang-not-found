import { PlayerController } from '../PlayerController.js';

// Only instantiated on a autoplay page. Gameplay still sees the usual lock contract.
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
    this.setLook(Number.isFinite(yaw) ? yaw : this.yaw, Number.isFinite(pitch) ? pitch : this.pitch);
    Object.assign(this._keys, { forward, back, left, right });
    this._syncCamera();
  }

  update(dt) {
    const { x, z } = this;
    super.update(dt);
    if (this.active) this.onMove?.(x, z);
  }
}
