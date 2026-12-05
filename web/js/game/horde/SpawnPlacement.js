/**
 * Where on the ground a new zombie stands, given the direction (`heading`, a yaw: 0 is −Z) and the distance
 * the director picked round a player. Strategy: `RingPlacement` puts it right there, on the ring;
 * `WoodsEdgePlacement` moves it sideways to the edge of the road, into the undergrowth at the foot of the
 * trees, so it walks out of the wood instead of standing on the tarmac.
 */
export class SpawnPlacement {
  /**
   * Writes the point into `out` ({x, z}); false when there is no good point this time.
   * @param {{x: number, z: number}} anchor  the player the ring is round
   * @param {number} heading  yaw of the direction from the anchor
   * @param {number} distance  metres from the anchor
   * @param {() => number} rng
   * @param {(x: number, z: number) => boolean} allowed  whether the director still takes a point there
   */
  place(anchor, heading, distance, rng, allowed, out) { // eslint-disable-line no-unused-vars
    throw new Error('Implement SpawnPlacement.place');
  }
}

/** On the ring itself (the original behaviour). Uses no randomness of its own. */
export class RingPlacement extends SpawnPlacement {
  place(anchor, heading, distance, rng, allowed, out) {
    out.x = anchor.x - Math.sin(heading) * distance;
    out.z = anchor.z - Math.cos(heading) * distance;
    return true;
  }
}

/**
 * At the edge of the road: the ring point is pushed along the road's cross-section to between `inner` and
 * `outer` metres from the centre line of the nearest leg of `route` (on the same side it was on), keeping how
 * far along the road it was. The walkable strip of chapter 1 ends at 8.75 m, the trees start at about 9.4 m,
 * so 6.6 to 8.1 m is the undergrowth right in front of the trees.
 *
 * A point that lands closer than `inner` to another leg (on the road round a corner) is dropped, and so is one
 * the move turned into a direction the director does not spawn from (behind the player).
 */
export class WoodsEdgePlacement extends SpawnPlacement {
  /** @param {{inner: number, outer: number}} woods  @param {number[][]} route  [[x, z], ...] centre line */
  constructor(woods, route) {
    super();
    if (!Array.isArray(route) || route.length < 2) throw new TypeError('WoodsEdgePlacement needs a route');
    this.inner = woods.inner;
    this.outer = woods.outer;
    this.legs = [];
    for (let index = 1; index < route.length; index++) {
      const [x1, z1] = route[index - 1];
      const [x2, z2] = route[index];
      const length = Math.hypot(x2 - x1, z2 - z1);
      if (length > 1e-9) this.legs.push({ x1, z1, ax: (x2 - x1) / length, az: (z2 - z1) / length, length });
    }
    if (this.legs.length === 0) throw new RangeError('WoodsEdgePlacement needs a route with length');
    this._foot = { leg: null, along: 0, across: 0 };
  }

  place(anchor, heading, distance, rng, allowed, out) {
    const ringX = anchor.x - Math.sin(heading) * distance;
    const ringZ = anchor.z - Math.cos(heading) * distance;
    const foot = this.nearest(ringX, ringZ, this._foot);
    const leg = foot.leg;
    const side = foot.across < 0 ? -1 : 1;
    const offset = this.inner + rng() * (this.outer - this.inner);
    // Across the leg along its normal (−az, ax), on the side the ring point was.
    out.x = leg.x1 + leg.ax * foot.along - leg.az * side * offset;
    out.z = leg.z1 + leg.az * foot.along + leg.ax * side * offset;
    if (this.distanceToRoad(out.x, out.z) < this.inner - 1e-6) return false;
    return allowed(out.x, out.z);
  }

  /** The nearest leg to (x, z), how far along it (clamped to the leg) and the signed distance across it. */
  nearest(x, z, result = { leg: null, along: 0, across: 0 }) {
    let best = Infinity;
    for (const leg of this.legs) {
      const along = Math.min(leg.length, Math.max(0, (x - leg.x1) * leg.ax + (z - leg.z1) * leg.az));
      const px = x - (leg.x1 + leg.ax * along);
      const pz = z - (leg.z1 + leg.az * along);
      const distance = px * px + pz * pz;
      if (distance < best) {
        best = distance;
        result.leg = leg;
        result.along = along;
        result.across = -px * leg.az + pz * leg.ax; // along the normal (−az, ax)
      }
    }
    return result;
  }

  /** Distance from (x, z) to the nearest centre line of the route. */
  distanceToRoad(x, z) {
    const foot = this.nearest(x, z, this._foot);
    const leg = foot.leg;
    return Math.hypot(x - (leg.x1 + leg.ax * foot.along), z - (leg.z1 + leg.az * foot.along));
  }
}

/** Woods edge when the level has a `woods` block, otherwise the ring. */
export function createPlacement(settings) {
  return settings.woods ? new WoodsEdgePlacement(settings.woods, settings.route) : new RingPlacement();
}
