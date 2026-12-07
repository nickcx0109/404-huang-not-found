/**
 * Things a bullet can hit besides zombies (a fuel barrel, later maybe a window or a lamp), kept in
 * one registry so HitscanFire does not need to know any of them. A provider has
 * `nearestShot(origin, direction, range, shooterId)`, which returns null or
 * `{ distance, targetId, shoot(ownerId, ctx) }` for the nearest thing of its own the ray reaches.
 */
export class ShotTargets {
  constructor() {
    this._providers = [];
  }

  /** @returns {() => void} removes the provider again */
  add(provider) {
    if (typeof provider?.nearestShot !== 'function') throw new TypeError('A shot target provider needs nearestShot()');
    if (!this._providers.includes(provider)) this._providers.push(provider);
    return () => this.remove(provider);
  }

  remove(provider) {
    const index = this._providers.indexOf(provider);
    if (index >= 0) this._providers.splice(index, 1);
  }

  get size() { return this._providers.length; }

  /**
   * The things that explode when shot, for a bot that must not set them off next to a teammate (G72): every
   * provider with a `hazards()` adds its own. A hazard has `id`, `x`, `z`, `blastRadius` and
   * `hit(origin, direction, range, shooterId)`, the distance at which a bullet hits it or Infinity.
   * The list is reused from one call to the next.
   */
  hazards() {
    const list = this._hazardList ?? (this._hazardList = []);
    list.length = 0;
    for (const provider of this._providers) if (provider.hazards) list.push(...provider.hazards());
    return list;
  }

  /** The nearest hit of all providers within range, or null. */
  nearest(origin, direction, range, shooterId = null) {
    let best = null;
    for (const provider of this._providers) {
      const shot = provider.nearestShot(origin, direction, range, shooterId);
      if (shot && (best === null || shot.distance < best.distance)) best = shot;
    }
    return best;
  }
}
