/**
 * Turns a volume slider position (0 to 1) into a gain. Ears hear loudness roughly logarithmically,
 * so a straight line makes the top half of a slider seem to do almost nothing; raising the position
 * to a power (squared by default) makes each step of the slider sound about as big as the last.
 * `base` is the gain at 100%.
 */
export class VolumeCurve {
  constructor({ exponent = 2, base = 1 } = {}) {
    if (!(exponent > 0) || !Number.isFinite(exponent)) throw new RangeError('VolumeCurve needs a positive exponent');
    if (!(base >= 0) || !Number.isFinite(base)) throw new RangeError('VolumeCurve needs a base gain of 0 or more');
    this.exponent = exponent;
    this.base = base;
  }

  /** The gain for slider `position`; anything outside 0..1 (or not a number) is held to the nearest end. */
  gain(position) {
    const clamped = Number.isFinite(position) ? Math.min(1, Math.max(0, position)) : 0;
    return this.base * clamped ** this.exponent;
  }
}
