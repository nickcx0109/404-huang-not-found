export const DEFAULT_MAX_PUSH = 2;

/**
 * A zombie's reeling after being hit: stopped for a moment and pushed back. Pure numbers.
 *
 * `hit` adds to it (a shotgun's nine pellets pile up into one shove, a chainsaw keeps renewing the
 * pause); `advance` is called every tick while it is `active`, instead of the zombie's own brain,
 * and says how far to slide this tick. The push eases out: most of it is spent in the first frames.
 */
export class Stagger {
  /**
   * @param {{maxPause?: number, maxPush?: number, settleRate?: number}} [limits]
   *   maxPause: longest stop (s); maxPush: most it can be pushed back at once (m);
   *   settleRate: how fast the push is spent (1/s)
   */
  constructor({ maxPause = 0.6, maxPush = DEFAULT_MAX_PUSH, settleRate = 14 } = {}) {
    this.maxPause = maxPause;
    this.maxPush = maxPush;
    this.settleRate = settleRate;
    this.pause = 0;
    this.pushX = 0;
    this.pushZ = 0;
  }

  /** Whether the zombie is still reeling (its brain waits). */
  get active() {
    return this.pause > 0;
  }

  /**
   * @param {number} pause  seconds to stop for; the longer of this and what is left wins
   * @param {number} push   metres to be pushed along (dirX, dirZ), added to what is left
   * @param {number} dirX  direction of the push, away from the attacker; any length
   * @param {number} dirZ
   * @param {number} pushLimit  optional higher cap for a particularly heavy hit
   */
  hit(pause, push, dirX, dirZ, pushLimit = 0) {
    if (!(pause > 0)) return;
    this.pause = Math.min(this.maxPause, Math.max(this.pause, pause));
    const length = Math.hypot(dirX, dirZ);
    if (!(push > 0) || length < 1e-9) return;
    // A light hit cannot take away any remaining momentum from a previous heavy one.
    const limit = Math.max(this.maxPush, pushLimit, Math.hypot(this.pushX, this.pushZ));
    this.pushX += dirX / length * push;
    this.pushZ += dirZ / length * push;
    const total = Math.hypot(this.pushX, this.pushZ);
    if (total > limit) {
      this.pushX *= limit / total;
      this.pushZ *= limit / total;
    }
  }

  /**
   * Ends `dt` seconds of reeling.
   * @param {{x: number, z: number}} out  receives how far to slide this tick (metres)
   */
  advance(dt, out) {
    const share = 1 - Math.exp(-this.settleRate * dt);
    out.x = this.pushX * share;
    out.z = this.pushZ * share;
    this.pushX -= out.x;
    this.pushZ -= out.z;
    this.pause = Math.max(0, this.pause - dt);
    if (this.pause === 0) this.reset();
    return out;
  }

  reset() {
    this.pause = 0;
    this.pushX = 0;
    this.pushZ = 0;
  }
}
