import { SpreadFire } from './SpreadFire.js';

/**
 * Fire mode for a gun that gets less accurate the faster it is fired: the first shot goes exactly where
 * the view points, every shot adds a little spread (the bloom), and the bloom drains away while the
 * trigger is left alone. It only picks the direction; SpreadFire does the offset and hitscan does the
 * rest, so walls, headshots and damage work as for any other gun. One instance belongs to one weapon.
 */
export class BloomFire {
  /**
   * @param {object} [options]
   * @param {number} [options.perShot]       spread (tangent of the cone's half-angle) each shot adds
   * @param {number} [options.max]           the most bloom there can be
   * @param {number} [options.drainPerSecond] bloom lost per second between shots
   * @param {() => number} [options.rng]     uniform [0, 1); defaults to the context's
   * @param {{fire: Function}} [options.fireMode] what fires the shot once it is aimed (HitscanFire)
   */
  constructor({ perShot = 0, max = 0, drainPerSecond = 0, rng = null, fireMode } = {}) {
    if (!(perShot >= 0) || !(max >= 0) || !(drainPerSecond >= 0)) throw new RangeError('Invalid bloom');
    this.perShot = perShot;
    this.max = max;
    this.drainPerSecond = drainPerSecond;
    this.bloom = 0;
    this._lastShotAt = null;
    this._spread = new SpreadFire({ rng, fireMode });
    this._shot = { damage: 0, range: 0, pellets: 1, spread: 0 };
  }

  fire(shot, ctx, ownerId, weaponId = null) {
    this._drain(ctx.time);
    this._shot.damage = shot.damage;
    this._shot.range = shot.range;
    this._shot.spread = this.bloom;
    const hit = this._spread.fire(this._shot, ctx, ownerId, weaponId);
    this.bloom = Math.min(this.max, this.bloom + this.perShot);
    this._lastShotAt = ctx.time;
    return hit;
  }

  _drain(time) {
    this.bloom = this.spreadAt(time);
  }

  /** The next shot's spread at this time, without changing the bloom clock. */
  spreadAt(time) {
    if (this._lastShotAt !== null && Number.isFinite(time)) {
      return Math.max(0, this.bloom - this.drainPerSecond * Math.max(0, time - this._lastShotAt));
    }
    return this.bloom;
  }
}
