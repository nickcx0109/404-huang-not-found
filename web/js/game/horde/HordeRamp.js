import { ENEMY_TYPES } from '../WaveTable.js';

/**
 * How strong the ambient horde is right now (Strategy, like ForwardGuide): the director asks it to scale
 * how many zombies may be up, how long it waits between spawns and how often each kind is picked. The
 * plain HordeRamp is the Null Object: always full strength, every number passed through untouched, so a
 * level without a `ramp` block plays exactly as before. Pure numbers: no Three.js, no DOM.
 */
export class HordeRamp {
  /** Share of the full horde, above 0, 1 at full strength. */
  get strength() { return 1; }

  /** Looks at the standing players before a spawn is chosen. @param {Array<{controller: {x: number, z: number}}>} standing */
  survey(standing) {}

  /** A head count (zombies alive, the front target), scaled to the current strength. */
  count(full) { return full; }

  /** Seconds between spawns, stretched as the horde thins. */
  interval(seconds) { return seconds; }

  /** How many zombies one spawn brings at once (a batch); the base ramp keeps it at one at a time. */
  batch() { return 1; }

  /** How often a kind is picked, from its weight in the level file. */
  weight(type, full) { return full; }
}

/**
 * The horde grows as the players get along the road (a level's `horde.ramp`). Progress is the share of
 * `route` the furthest player has reached (RouteGuide.progress / length), and it never goes back: turning
 * round does not thin the horde again. Between two `points` everything blends linearly; before the first
 * and after the last the nearest point holds. Time does not matter, only the road.
 */
export class RouteHordeRamp extends HordeRamp {
  /**
   * @param {ReadonlyArray<{at: number, strength: number, types: Readonly<Record<string, number>>}>} points  checked by HordeSettings.readRamp
   * @param {import('./ForwardGuide.js').RouteGuide} guide  the road the progress is measured along
   */
  constructor(points, guide) {
    super();
    if (!guide || typeof guide.progress !== 'function' || !(guide.length > 0)) throw new TypeError('RouteHordeRamp needs a RouteGuide');
    this.points = points;
    this.guide = guide;
    /** Share of the road (0 to 1) the furthest player has reached so far. */
    this.reached = 0;
    this._strength = 1;
    this._types = {};
    this._blend();
  }

  get strength() { return this._strength; }

  survey(standing) {
    let furthest = this.reached;
    for (const player of standing) {
      const share = this.guide.progress(player.controller.x, player.controller.z) / this.guide.length;
      if (share > furthest) furthest = share;
    }
    if (furthest > this.reached) {
      this.reached = Math.min(1, furthest);
      this._blend();
    }
  }

  /** At least one, so even the thinnest horde keeps coming. */
  count(full) {
    return Math.max(1, Math.round(full * this._strength));
  }

  interval(seconds) {
    return seconds / this._strength;
  }

  weight(type, full) {
    return full * this._types[type];
  }

  /** Works out the strength and the kind multipliers at `reached`. */
  _blend() {
    const points = this.points;
    let index = 0;
    while (index < points.length && points[index].at <= this.reached) index++;
    const a = points[Math.max(0, index - 1)];
    const b = points[Math.min(points.length - 1, index)];
    const t = b.at > a.at ? (this.reached - a.at) / (b.at - a.at) : 0;
    this._strength = a.strength + (b.strength - a.strength) * t;
    for (const type of ENEMY_TYPES) this._types[type] = a.types[type] + (b.types[type] - a.types[type]) * t;
  }
}

/** The ramp a level's `horde` settings ask for: along their route when there is a `ramp` block, otherwise full strength. */
export function createRamp(settings, guide) {
  return settings.ramp ? new RouteHordeRamp(settings.ramp, guide) : new HordeRamp();
}
