const DEGREES = Math.PI / 180;

/**
 * Which way round a player the next zombie comes from: front, left, right or back, with a weight each.
 * A bearing is an angle from "ahead" in radians (positive turns left, like a player's yaw), in (-PI, PI].
 */
export class DirectionMix {
  /**
   * @param {{front: number, sides: number, back: number}} weights  relative weights; `sides` is split evenly left/right
   * @param {{front: number, back: number}} arcs  widths in degrees of the front and back sectors; the sides take the rest
   */
  constructor(weights, arcs) {
    const frontHalf = arcs.front / 2 * DEGREES;
    const backHalf = arcs.back / 2 * DEGREES;
    const sideEnd = Math.PI - backHalf;
    /** Each sector is the bearings from..to (back runs past PI and is wrapped); `name` is what `sectorOf` answers. */
    this.sectors = Object.freeze([
      { name: 'front', from: -frontHalf, to: frontHalf, weight: weights.front },
      { name: 'left', from: frontHalf, to: sideEnd, weight: weights.sides / 2 },
      { name: 'back', from: sideEnd, to: Math.PI + backHalf, weight: weights.back },
      { name: 'right', from: -sideEnd, to: -frontHalf, weight: weights.sides / 2 },
    ].map(sector => Object.freeze(sector)));
    this._total = this.sectors.reduce((sum, sector) => sum + sector.weight, 0);
    if (!(this._total > 0)) throw new RangeError('DirectionMix needs a positive weight');
    this._frontHalf = frontHalf;
    this._sideEnd = sideEnd;
  }

  /** A bearing in (-PI, PI]: first the sector by weight, then an even spread inside it. */
  pick(rng) {
    let roll = rng() * this._total;
    let chosen = this.sectors[this.sectors.length - 1];
    for (const sector of this.sectors) {
      if (roll < sector.weight) { chosen = sector; break; }
      roll -= sector.weight;
    }
    return DirectionMix.wrap(chosen.from + rng() * (chosen.to - chosen.from));
  }

  /** A bearing inside the front sector only. */
  pickFront(rng) {
    const front = this.sectors[0];
    return front.from + rng() * (front.to - front.from);
  }

  /** 'front', 'left', 'back' or 'right' for a bearing. */
  sectorOf(bearing) {
    const angle = DirectionMix.wrap(bearing);
    if (Math.abs(angle) <= this._frontHalf) return 'front';
    if (Math.abs(angle) > this._sideEnd) return 'back'; // the edge itself belongs to the side
    return angle > 0 ? 'left' : 'right';
  }

  /** False when the bearing lies in a sector with no weight (with `back: 0`, anything behind). */
  allows(bearing) {
    const name = this.sectorOf(bearing);
    return this.sectors.find(sector => sector.name === name).weight > 0;
  }

  static wrap(angle) {
    let wrapped = angle % (2 * Math.PI);
    if (wrapped > Math.PI) wrapped -= 2 * Math.PI;
    else if (wrapped <= -Math.PI) wrapped += 2 * Math.PI;
    return wrapped;
  }
}
