import { HordeRamp } from './HordeRamp.js';

/**
 * Gives the ambient horde its own rhythm inside a cleared zone (Decorator round another HordeRamp). The wrapped
 * ramp still decides how strong the horde is at this point of the road (HordeRamp) and the mix of kinds; while the
 * players stand in a cleared zone the zone's numbers replace it: up to `maxAliveFor(players)` zombies alive (this can
 * be more than the wrapped ramp allowed; 0 during the quiet right after the clear), a spawn every `interval` seconds,
 * and `batchFor(players)` zombies at each spawn. The players are the standing ones it was shown by `survey`.
 * `zones.trickle` is null in any other zone, and everything passes through untouched. So AmbientHordeDirector needs no zone logic of
 * its own: it asks its ramp, as it always did.
 */
export class ZoneRamp extends HordeRamp {
  /**
   * @param {HordeRamp} inner  the ramp it wraps (the route ramp, or the full-strength one)
   * @param {{trickle: {interval: number, maxAliveFor: function(number): number, batchFor: function(number): number}|null}} zones  an EncounterZones, asked for the current trickle
   */
  constructor(inner, zones) {
    super();
    if (!(inner instanceof HordeRamp)) throw new TypeError('ZoneRamp needs a HordeRamp to wrap');
    if (!zones || !('trickle' in zones)) throw new TypeError('ZoneRamp needs EncounterZones');
    this.inner = inner;
    this.zones = zones;
    this._players = 1;
  }

  get strength() { return this.inner.strength; }

  survey(standing) {
    this.inner.survey(standing);
    this._players = Math.max(1, standing.length);
  }

  count(full) {
    const trickle = this.zones.trickle;
    return trickle ? trickle.maxAliveFor(this._players) : this.inner.count(full);
  }

  interval(seconds) {
    const trickle = this.zones.trickle;
    return trickle ? trickle.interval : this.inner.interval(seconds);
  }

  batch() {
    const trickle = this.zones.trickle;
    return trickle ? trickle.batchFor(this._players) : this.inner.batch();
  }

  weight(type, full) { return this.inner.weight(type, full); }
}
