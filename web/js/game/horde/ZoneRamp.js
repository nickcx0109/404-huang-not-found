import { HordeRamp } from './HordeRamp.js';

/**
 * Holds the ambient horde to a thin trickle inside a cleared zone (Decorator round another HordeRamp). The wrapped
 * ramp still decides how strong the horde is at this point of the road (HordeRamp, so later zones are rougher than
 * the first); while the players stand in a cleared zone this only ever lowers that: at most `maxAlive` zombies, and
 * no sooner than `interval` seconds apart. `zones.trickle` is null in any other zone, and everything passes through
 * untouched. So AmbientHordeDirector needs no zone logic of its own: it asks its ramp, as it always did.
 */
export class ZoneRamp extends HordeRamp {
  /**
   * @param {HordeRamp} inner  the ramp it wraps (the route ramp, or the full-strength one)
   * @param {{trickle: {maxAlive: number, interval: number}|null}} zones  an EncounterZones, asked for the current trickle
   */
  constructor(inner, zones) {
    super();
    if (!(inner instanceof HordeRamp)) throw new TypeError('ZoneRamp needs a HordeRamp to wrap');
    if (!zones || !('trickle' in zones)) throw new TypeError('ZoneRamp needs EncounterZones');
    this.inner = inner;
    this.zones = zones;
  }

  get strength() { return this.inner.strength; }

  survey(standing) { this.inner.survey(standing); }

  count(full) {
    const count = this.inner.count(full);
    const trickle = this.zones.trickle;
    return trickle ? Math.min(count, trickle.maxAlive) : count;
  }

  interval(seconds) {
    const interval = this.inner.interval(seconds);
    const trickle = this.zones.trickle;
    return trickle ? Math.max(interval, trickle.interval) : interval;
  }

  weight(type, full) { return this.inner.weight(type, full); }
}
