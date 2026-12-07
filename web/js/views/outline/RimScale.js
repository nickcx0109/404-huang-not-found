/**
 * How much bigger an outline copy is drawn so its rim is about the same width in metres on a barrel and
 * on a launch pad: a fixed 5% is a hair on a small thing and a thick band on a big one. The rim is sized
 * on the model's largest side and kept between `min` and `max`. No three.js.
 */
export class RimScale {
  /**
   * @param {{metres?: number, min?: number, max?: number}} [options]
   *   metres: rim width on the largest side; min..max: the scale is kept in this range
   */
  constructor({ metres = 0.08, min = 1.02, max = 1.25 } = {}) {
    if (!(metres > 0) || !(min >= 1) || !(min <= max)) throw new RangeError('Invalid rim scale');
    this.metres = metres;
    this.min = min;
    this.max = max;
  }

  /** The scale for a model whose bounding box is `size` (metres); `max` for an empty or broken box. */
  scaleFor({ x = 0, y = 0, z = 0 } = {}) {
    const largest = Math.max(x, y, z);
    if (!(largest > 0) || !Number.isFinite(largest)) return this.max;
    return Math.min(this.max, Math.max(this.min, 1 + (2 * this.metres) / largest));
  }
}
