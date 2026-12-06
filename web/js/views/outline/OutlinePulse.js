/**
 * How bright an outline is over time: a soft pulse between `min` and `max` opacity while the thing is
 * ready, a dim steady `rest` opacity while it is not (an ammo box that is resting). Each outline can
 * have its own phase so a row of them does not blink in step. No three.js.
 */
export class OutlinePulse {
  /**
   * @param {{min?: number, max?: number, perSecond?: number, rest?: number}} [options]
   *   min..max: opacity range while lit, 0..1; perSecond: radians per second of the pulse
   */
  constructor({ min = 0.72, max = 1, perSecond = 2.4, rest = 0.5 } = {}) {
    if (!(min >= 0) || !(max <= 1) || !(min <= max) || !(rest >= 0) || !(rest <= 1)) {
      throw new RangeError('Invalid outline pulse');
    }
    this.min = min;
    this.max = max;
    this.perSecond = perSecond;
    this.rest = rest;
  }

  /** Opacity at `time` seconds; the steady `rest` opacity when `lit` is false. */
  opacity(time, lit = true, phase = 0) {
    if (!lit) return this.rest;
    return this.min + (this.max - this.min) * (0.5 + 0.5 * Math.sin(time * this.perSecond + phase));
  }
}
