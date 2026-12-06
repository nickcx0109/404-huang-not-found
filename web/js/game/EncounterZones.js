import { WaveDirector } from './WaveDirector.js';
import { AMBUSH_STATES } from './horde/AmbushGroup.js';
import { ZoneSettings } from './horde/ZoneSettings.js';
import { EVENTS } from './events.js';

/**
 * The road cut into zones (a level's `horde.zones`), and which of them the players have cleared. It is a part of a
 * LayeredDirector that never spawns anything: each step it only watches.
 *
 * - Which zone the players are in: the furthest standing player's share of the route (RouteGuide.progress). It never
 *   goes back, like HordeRamp, so turning round does not make a cleared zone fresh again.
 * - A zone is cleared once all its fixed groups are `done` (every zombie put out or dropped) and at most
 *   `clearedAlive` of their zombies are still alive (told apart by the GuardPost they stand under). Cleared is for good,
 *   and announced once (EVENTS.ZONE_CLEARED).
 * - `trickle` is what the random horde may do now: `null` while the players are in a zone that is not cleared, else
 *   the thin `{ maxAlive, interval }` of the level file. ZoneRamp turns that into the ambient horde's limits.
 *
 * Pure logic: no Three.js, no DOM. The level numbers come from ZoneSettings, none are here.
 */
export class EncounterZones extends WaveDirector {
  /**
   * @param {object|ZoneSettings} settings  a level's `horde.zones` block
   * @param {{guide: {progress: Function, length: number}, groups: () => ReadonlyArray<import('./horde/AmbushGroup.js').AmbushGroup>}} options
   *   `guide`: the road (a RouteGuide); `groups`: the fixed groups of the run, asked every step because a director
   *   makes new ones when it starts
   */
  constructor(settings, { guide, groups }) {
    super();
    this.settings = settings instanceof ZoneSettings ? settings : new ZoneSettings(settings);
    if (!guide || typeof guide.progress !== 'function' || !(guide.length > 0)) throw new TypeError('EncounterZones needs a RouteGuide');
    if (typeof groups !== 'function') throw new TypeError('EncounterZones needs groups: () => AmbushGroup[]');
    this.guide = guide;
    this._groups = groups;
    /** Share of the road (0 to 1) the furthest player has reached; never goes back. */
    this.reached = 0;
    /** True per zone, in the order of the level file, once it is cleared. */
    this.cleared = this.settings.list.map(() => false);
    this._standing = [];
  }

  /** Index of the zone the furthest player is in. */
  get current() {
    const list = this.settings.list;
    for (let index = 0; index < list.length; index++) if (this.reached < list[index].to) return index;
    return list.length - 1;
  }

  /** The zone the furthest player is in. */
  get zone() { return this.settings.list[this.current]; }

  /** Whether the zone the players are in is cleared. */
  get inClearedZone() { return this.cleared[this.current]; }

  /** The thin trickle the random horde is held to right now, or null when it should run as usual. */
  get trickle() { return this.inClearedZone ? this.settings.trickle : null; }

  /** The zones never spawn; Session must not end the wave on their account either. */
  get openEnded() { return true; }

  start(wave, ctx) {
    this.reached = 0;
    this.cleared.fill(false);
  }

  update(dt, ctx) {
    if (!Number.isFinite(dt) || dt < 0) throw new RangeError('Zones update dt must be non-negative and finite');
    const standing = this._standing;
    standing.length = 0;
    for (const player of ctx.players) if (player.damageable.alive && !player.downed) standing.push(player);
    for (const player of standing) {
      const share = this.guide.progress(player.controller.x, player.controller.z) / this.guide.length;
      if (share > this.reached) this.reached = Math.min(1, share);
    }
    const list = this.settings.list;
    for (let index = 0; index < list.length; index++) {
      if (this.cleared[index] || !this._isCleared(list[index], ctx)) continue;
      this.cleared[index] = true;
      ctx.events.emit(EVENTS.ZONE_CLEARED, { zoneId: list[index].id, index });
    }
  }

  nextSpawn(ctx, result) { return false; }

  /** All the zone's groups are out, and few enough of their zombies are left. */
  _isCleared(zone, ctx) {
    const posts = [];
    let found = 0;
    for (const group of this._groups()) {
      if (!zone.groups.includes(group.id)) continue;
      found++;
      if (group.state !== AMBUSH_STATES.DONE) return false;
      if (group.post) posts.push(group.post);
    }
    if (found < zone.groups.length) return false; // a group of the zone is not in this run
    let alive = 0;
    for (const enemy of ctx.enemies) {
      if (enemy.active && enemy.damageable.alive && posts.includes(enemy.guard)) alive++;
    }
    return alive <= this.settings.clearedAlive;
  }
}
