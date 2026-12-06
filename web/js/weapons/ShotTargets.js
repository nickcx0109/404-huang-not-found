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
