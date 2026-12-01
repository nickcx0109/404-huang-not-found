/**
 * Stamina as the HUD sees it: how full the bar is, whether it is nearly gone, whether the player ran it
 * dry and must walk, and whether the bar needs to be on screen at all. No DOM.
 */
export class StaminaMeter {
  /** @param {{lowRatio?: number}} options  below this share the bar turns to its warning colour */
  constructor({ lowRatio = 0.2 } = {}) {
    if (!Number.isFinite(lowRatio) || lowRatio < 0 || lowRatio > 1) throw new RangeError('Invalid low-stamina ratio');
    this.lowRatio = lowRatio;
    this.ratio = 1;
    this.locked = false;
    this.sprinting = false;
  }

  /**
   * Stores the numbers of this frame.
   * @param {number} ratio  0 (empty) to 1 (full)
   * @param {boolean} locked  true from running dry until sprinting is allowed again
   * @param {boolean} sprinting
   * @returns {'same'|'moved'|'locked'|'unlocked'|'refilled'}  what happened compared with the last call
   */
  set(ratio, locked, sprinting = false) {
    if (!Number.isFinite(ratio)) throw new RangeError('Invalid stamina');
    const next = Math.min(1, Math.max(0, ratio));
    const before = { ratio: this.ratio, locked: this.locked, full: this.full };
    this.ratio = next;
    this.locked = Boolean(locked);
    this.sprinting = Boolean(sprinting);
    if (this.locked && !before.locked) return 'locked';
    if (!this.locked && before.locked) return 'unlocked';
    if (this.full && !before.full) return 'refilled';
    return next === before.ratio ? 'same' : 'moved';
  }

  get full() {
    return this.ratio >= 1 && !this.locked;
  }

  get low() {
    return this.ratio < this.lowRatio;
  }

  /** The bar is shown while the player sprints or it is not full; a full, resting bar fades away. */
  get needed() {
    return this.sprinting || !this.full;
  }

  /** Which colour state the bar is in: 'locked' (walk only), 'low' (nearly gone) or 'ok'. */
  get tone() {
    if (this.locked) return 'locked';
    return this.low ? 'low' : 'ok';
  }
}
