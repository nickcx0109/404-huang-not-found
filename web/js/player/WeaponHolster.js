const DEGREES = Math.PI / 180;

/**
 * How far the weapon in the local player's hands is put away: on going down it sinks out of view over
 * about the time the view takes to fall (DownedView), stays away while down, and comes back up after a
 * revive. Pure numbers, no DOM, no three.js: DownedHolster applies the result to the first-person weapon.
 */
export class WeaponHolster {
  /**
   * @param {{lower?: number, raise?: number, drop?: number, tilt?: number}} [options]
   *   lower, raise: seconds to put the weapon away and to bring it back; drop: how far it sinks (m, in the
   *   weapon's own view); tilt: how far it dips forward on the way (degrees). The weapon sits a hand's
   *   breadth from its camera, so a little of each takes it right off the bottom of the screen
   */
  constructor({ lower = 0.5, raise = 0.5, drop = 0.12, tilt = 12 } = {}) {
    if (!(lower > 0) || !(raise > 0)) throw new RangeError('Invalid holster timing');
    if (!(drop >= 0) || !(tilt >= 0)) throw new RangeError('Invalid holster distance');
    this.lower = lower;
    this.raise = raise;
    this.drop = drop;
    this.tilt = tilt * DEGREES;
    /** 0 in hand, 1 put away; moves linearly, `amount` is the eased value. */
    this.progress = 0;
    this._pose = { drop: 0, tilt: 0 };
  }

  /** 0 in hand .. 1 put away, eased in and out. */
  get amount() {
    const t = this.progress;
    return t * t * (3 - 2 * t);
  }

  /** Whether the weapon is anywhere but in hand. */
  get active() {
    return this.progress > 0;
  }

  /** Whether the weapon is all the way out of view (nothing of it, not even a muzzle flash, should show). */
  get hidden() {
    return this.progress >= 1;
  }

  /** @param {number} dt seconds  @param {boolean} away  whether the weapon should be put away now */
  update(dt, away) {
    if (away) this.progress = Math.min(1, this.progress + dt / this.lower);
    else this.progress = Math.max(0, this.progress - dt / this.raise);
  }

  /**
   * Where the weapon is now: `drop` metres down and `tilt` radians dipped forward; both 0 in hand.
   * @returns {{drop: number, tilt: number}} (reused object)
   */
  pose() {
    const a = this.amount;
    this._pose.drop = a * this.drop;
    this._pose.tilt = a * this.tilt;
    return this._pose;
  }

  /** Back in hand at once (a new run). */
  reset() {
    this.progress = 0;
  }
}
