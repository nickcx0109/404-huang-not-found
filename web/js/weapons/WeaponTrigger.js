import { EVENTS } from '../game/events.js';

export class WeaponTrigger {
  constructor(ctx, ownerId, aiming = () => false) {
    this.context = ctx;
    this.ownerId = ownerId;
    this.held = false;
    this.aiming = aiming;
    this.request = Object.freeze({ ownerId });
    this.aimedRequest = Object.freeze({ ownerId, aiming: true });
  }

  press() {
    if (this.held) return;
    this.held = true;
    this._fire();
  }

  release() {
    this.held = false;
  }

  update() {
    if (!this.held) return;
    const player = this.context.players.find(player => player.id === this.ownerId);
    if (player?.weapons.current?.automatic) {
      this._fire();
    }
  }

  _fire() {
    this.context.events.emit(EVENTS.FIRE_REQUESTED, this.aiming() ? this.aimedRequest : this.request);
  }
}
