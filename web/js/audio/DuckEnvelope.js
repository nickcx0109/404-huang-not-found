/**
 * Ducking: an important cue (getting hurt) briefly turns everything else down so it is heard over
 * gunfire, zombies and music. Writes the dip as automation on an AudioParam, so no timer is needed:
 * down to `depth` in `attack` seconds, stays there for `hold`, back to 1 over `release`.
 * A new dip while one is under way starts from where the gain is now. No DOM; the param can be fake.
 */
export class DuckEnvelope {
  /** @param {{depth?: number, attack?: number, hold?: number, release?: number}} [options]  depth is a gain, 0..1 */
  constructor({ depth = 0.5, attack = 0.015, hold = 0.25, release = 0.3 } = {}) {
    if (!(depth >= 0 && depth <= 1) || !(attack > 0) || !(hold >= 0) || !(release > 0)) throw new RangeError('Invalid duck');
    this.depth = depth;
    this.attack = attack;
    this.hold = hold;
    this.release = release;
  }

  /** Seconds from the start of a dip until the gain is back to 1. */
  get length() {
    return this.attack + this.hold + this.release;
  }

  /** The gain `seconds` after a dip started from 1. */
  gainAt(seconds) {
    const { depth, attack, hold, release } = this;
    if (seconds <= 0) return 1;
    if (seconds < attack) return 1 - (1 - depth) * seconds / attack;
    if (seconds <= attack + hold) return depth;
    if (seconds < this.length) return depth + (1 - depth) * (seconds - attack - hold) / release;
    return 1;
  }

  /**
   * Schedules one dip on `param` (an AudioParam) starting at `now` (its context's currentTime).
   * @param {{value: number, cancelScheduledValues(t: number): void, setValueAtTime(v: number, t: number): void,
   *   linearRampToValueAtTime(v: number, t: number): void}} param
   */
  apply(param, now) {
    const { depth, attack, hold, release } = this;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(depth, now + attack);
    param.setValueAtTime(depth, now + attack + hold);
    param.linearRampToValueAtTime(1, now + attack + hold + release);
  }
}
