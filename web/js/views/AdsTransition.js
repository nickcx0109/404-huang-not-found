const ADS_SECONDS = 0.14;

/** Keeps the outgoing weapon's pose and camera zoom while its sights lower. */
export class AdsTransition {
  constructor() { this.reset(); }

  update(dt, weapon) {
    if (weapon && weapon !== this.weapon) {
      this.weapon = weapon;
      this.progress = 0;
    }
    this.progress = Math.max(0, Math.min(1, this.progress + (weapon ? dt : -dt) / ADS_SECONDS));
    if (!weapon && this.progress === 0) this.weapon = null;
  }

  get amount() {
    return this.progress * this.progress * (3 - 2 * this.progress);
  }

  reset() {
    this.weapon = null;
    this.progress = 0;
  }
}
