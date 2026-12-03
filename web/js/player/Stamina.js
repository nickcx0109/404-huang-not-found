/**
 * Stamina numbers in one place. Every value is a share of a full bar (1 = full), so the
 * HUD and the server read them without knowing a unit. No three.js, no DOM: Node imports this.
 */
export const STAMINA = Object.freeze({
  /** Seconds of sprinting from a full bar to empty. */
  drainSeconds: 4.5,
  /** Seconds without sprinting or jumping before the bar starts to refill (0: the moment sprint is let go). */
  regenDelay: 0,
  /** Seconds to refill from empty to full once it has started. */
  regenSeconds: 3.5,
  /** Share of the bar one jump costs. */
  jumpCost: 0.08,
  /** After the bar ran dry the player may sprint again only from this share upward. */
  resumeAt: 0.3,
  /** Below this share the HUD warns that the bar is nearly gone. */
  lowAt: 0.2,
});

/**
 * A player's sprint stamina: sprinting drains it, resting refills it, and running it dry locks
 * sprinting until it has come back to `resumeAt` (so the player cannot flicker on and off).
 * The browser's PlayerController and the server's RemoteController each run one with the same numbers.
 */
export class Stamina {
  /**
   * @param {typeof STAMINA} [config]
   * @param {{grace?: number}} [options]  grace: seconds of extra sprinting the bar holds above
   *   full. The server uses it so a player is never cut short by network delay.
   */
  constructor(config = STAMINA, { grace = 0 } = {}) {
    for (const key of ['drainSeconds', 'regenSeconds']) {
      if (!(config[key] > 0)) throw new RangeError('Invalid stamina ' + key);
    }
    if (!(config.regenDelay >= 0) || !(config.jumpCost >= 0) || !(grace >= 0)) throw new RangeError('Invalid stamina settings');
    if (!(config.resumeAt > 0 && config.resumeAt <= 1)) throw new RangeError('Invalid stamina resumeAt');
    this.config = config;
    this.drainRate = 1 / config.drainSeconds;
    this.regenRate = 1 / config.regenSeconds;
    this.cap = 1 + grace * this.drainRate;
    this.value = this.cap;
    /** True from the moment the bar hit 0 until it is back at `resumeAt`. */
    this.exhausted = false;
    this._rest = 0; // seconds since the last sprint or jump
  }

  /** Whether sprinting is allowed right now. */
  get canSprint() {
    return !this.exhausted && this.value > 0;
  }

  /** 0 (empty) to 1 (full) for the display. */
  get ratio() {
    return Math.min(1, this.value);
  }

  get full() {
    return this.value >= this.cap;
  }

  get low() {
    return this.ratio < this.config.lowAt;
  }

  /**
   * Advances by `dt` seconds. `sprinting` says the player really sprinted during this time.
   * @returns {boolean} true when the bar ran dry during this step
   */
  update(dt, sprinting) {
    if (!(dt > 0)) return false;
    let ranDry = false;
    if (sprinting && this.canSprint) {
      this._rest = 0;
      this.value = Math.max(0, this.value - this.drainRate * dt);
      if (this.value === 0) {
        this.exhausted = true;
        ranDry = true;
      }
    } else {
      const before = this._rest;
      this._rest += dt;
      if (this._rest > this.config.regenDelay) {
        // only the time past the delay refills
        const seconds = Math.min(dt, this._rest - Math.max(before, this.config.regenDelay));
        this.value = Math.min(this.cap, this.value + this.regenRate * seconds);
      }
      if (this.exhausted && this.value >= this.config.resumeAt) this.exhausted = false;
    }
    return ranDry;
  }

  /** Takes the price of a jump; the refill waits again. @returns {boolean} true when the bar ran dry */
  spendJump() {
    this._rest = 0;
    this.value = Math.max(0, this.value - this.config.jumpCost);
    if (this.value === 0 && !this.exhausted) {
      this.exhausted = true;
      return true;
    }
    return false;
  }

  reset() {
    this.value = this.cap;
    this.exhausted = false;
    this._rest = 0;
  }
}
