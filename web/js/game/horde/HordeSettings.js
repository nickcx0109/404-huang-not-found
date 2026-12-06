import { ENEMY_TYPES } from '../WaveTable.js';
import { ZoneSettings } from './ZoneSettings.js';

/** Zombies alive at once never go above this (PERFORMANCE_PLAN allows 40). */
export const HORDE_MAX_ALIVE_LIMIT = 40;
/** Top-ups in front and zombies woken from rest may take the field this high, never higher (see tools/perf/horde.mjs). */
export const HORDE_MAX_AWAKE_LIMIT = 48;
/** The resting zombies are only a few numbers each; this keeps even a mistaken level file small. */
export const HORDE_MAX_DORMANT_LIMIT = 400;

function positive(data, key, path, { max = Infinity } = {}) {
  const value = data[key];
  if (!Number.isFinite(value) || value <= 0 || value > max) {
    throw new RangeError(`${path}.${key} must be a positive number${max < Infinity ? ' up to ' + max : ''}`);
  }
  return value;
}

function nonNegative(data, key, path) {
  const value = data[key];
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${path}.${key} must be a non-negative number`);
  return value;
}

function section(data, key) {
  const value = data[key];
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`horde.${key} must be an object`);
  return value;
}

/**
 * The validated, frozen numbers of an ambient horde (the `horde` block of a level file), so the
 * director holds no magic numbers. Throws with the field path, like WaveTable.
 *
 * Distances are metres, arcs are degrees, `directions` and `types` are relative weights.
 */
export class HordeSettings {
  constructor(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('horde must be an object');
    this.maxAlive = Math.round(positive(data, 'maxAlive', 'horde', { max: HORDE_MAX_ALIVE_LIMIT }));
    this.perExtraPlayer = nonNegative(data, 'perExtraPlayer', 'horde');
    this.spawnInterval = positive(data, 'spawnInterval', 'horde');
    this.minDistance = positive(data, 'minDistance', 'horde');
    this.maxDistance = positive(data, 'maxDistance', 'horde');
    if (this.maxDistance <= this.minDistance) throw new RangeError('horde.maxDistance must be greater than minDistance');
    this.reclaimDistance = positive(data, 'reclaimDistance', 'horde');
    if (this.reclaimDistance <= this.maxDistance) throw new RangeError('horde.reclaimDistance must be greater than maxDistance');
    /** Beyond this far the fog hides a zombie, so it may appear even in plain view. */
    this.fogDistance = positive(data, 'fogDistance', 'horde');
    /** Half the width of what the player sees, in degrees; spawns outside it count as unseen. */
    this.viewHalfAngle = positive(data, 'viewHalfAngle', 'horde', { max: 180 });
    /** A route to the spawn point may be at most this many times the straight line. */
    this.maxPathRatio = positive(data, 'maxPathRatio', 'horde');
    /** How far along the route (metres) "ahead" points, so it turns before a corner. */
    this.lookAhead = positive(data, 'lookAhead', 'horde');
    /**
     * The most zombies in the field at once, counting only those awake (a resting one is not in the field).
     * Normal spawns stop at `maxAlive`; keeping the road ahead thick and waking rested zombies may go up to this.
     */
    this.maxAwake = data.maxAwake === undefined ? this.maxAlive :
      Math.round(positive(data, 'maxAwake', 'horde', { max: HORDE_MAX_AWAKE_LIMIT }));
    if (this.maxAwake < this.maxAlive) throw new RangeError('horde.maxAwake must not be below maxAlive');
    /** Path searches the zombies may start per simulation step (PathBudget); null for no limit. */
    this.pathSearchesPerStep = data.pathSearchesPerStep === undefined ? null :
      Math.round(positive(data, 'pathSearchesPerStep', 'horde'));

    const directions = section(data, 'directions');
    this.directions = Object.freeze({
      front: nonNegative(directions, 'front', 'horde.directions'),
      sides: nonNegative(directions, 'sides', 'horde.directions'),
      back: nonNegative(directions, 'back', 'horde.directions'),
    });
    if (this.directions.front + this.directions.sides + this.directions.back <= 0) {
      throw new RangeError('horde.directions needs a positive weight');
    }
    const arcs = section(data, 'arcs');
    this.arcs = Object.freeze({
      front: positive(arcs, 'front', 'horde.arcs', { max: 180 }),
      back: positive(arcs, 'back', 'horde.arcs', { max: 180 }),
    });
    if (this.arcs.front / 2 + this.arcs.back / 2 >= 180) throw new RangeError('horde.arcs leave no room for the sides');

    const types = section(data, 'types');
    for (const type of Object.keys(types)) {
      if (!ENEMY_TYPES.includes(type)) throw new TypeError(`horde.types.${type}: unknown enemy type`);
    }
    const weights = {};
    let total = 0;
    for (const type of ENEMY_TYPES) {
      weights[type] = types[type] === undefined ? 0 : nonNegative(types, type, 'horde.types');
      total += weights[type];
    }
    if (total <= 0) throw new RangeError('horde.types needs a positive weight');
    this.types = Object.freeze(weights);

    /** How thick the road ahead is kept (FrontDensity), or null to leave it to the normal spawns. */
    this.front = data.front === undefined ? null : HordeSettings.readFront(section(data, 'front'), this);
    /** When far-behind zombies rest and wake again (HordeLod), or null when they are simply handed back. */
    this.rest = data.rest === undefined ? null : HordeSettings.readRest(section(data, 'rest'), this);

    if (data.route === undefined || data.route === null) {
      /** No route: "ahead" is wherever the player looks. */
      this.route = null;
    } else {
      if (!Array.isArray(data.route) || data.route.length < 2) throw new TypeError('horde.route must list at least two [x, z] points');
      this.route = Object.freeze(data.route.map((point, index) => {
        if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
          throw new TypeError(`horde.route[${index}] must be [x, z]`);
        }
        return Object.freeze([point[0], point[1]]);
      }));
    }
    /** How the horde grows along the route (RouteHordeRamp), or null for full strength from the start. */
    this.ramp = data.ramp === undefined ? null : HordeSettings.readRamp(section(data, 'ramp'), this);
    /** How the road is cut into zones that count as cleared (EncounterZones), or null for one unbroken horde. Needs `route`. */
    this.zones = data.zones === undefined ? null : HordeSettings.readZones(data.zones, this);
    /**
     * How the players' camera sees (CameraSight), or null for the original rough test. With it, `fogDistance`
     * is a view depth (how the renderer fogs) and resting and waking also wait until nobody looks.
     */
    this.sight = data.sight === undefined ? null : HordeSettings.readSight(section(data, 'sight'));
    /** Where beside the road new zombies stand (WoodsEdgePlacement), or null to use the ring point itself. */
    this.woods = data.woods === undefined ? null : HordeSettings.readWoods(section(data, 'woods'), this);
    Object.freeze(this);
  }

  /** `zones` are shares of `route`, so a level that has them needs a route; the numbers are checked by ZoneSettings. */
  static readZones(zones, settings) {
    if (!settings.route) throw new TypeError('horde.zones needs horde.route to measure progress along');
    return new ZoneSettings(zones);
  }

  static readFront(front, settings) {
    const result = {
      target: Math.round(positive(front, 'target', 'horde.front')),
      minDistance: positive(front, 'minDistance', 'horde.front'),
      maxDistance: positive(front, 'maxDistance', 'horde.front'),
      halfAngle: positive(front, 'halfAngle', 'horde.front', { max: 180 }),
      interval: positive(front, 'interval', 'horde.front'),
    };
    if (result.maxDistance <= result.minDistance) throw new RangeError('horde.front.maxDistance must be greater than minDistance');
    if (result.maxDistance > settings.maxDistance) throw new RangeError('horde.front.maxDistance must not be beyond horde.maxDistance');
    if (result.target > settings.maxAwake) throw new RangeError('horde.front.target must not be above horde.maxAwake');
    return Object.freeze(result);
  }

  static readRest(rest, settings) {
    const result = {
      sleepDistance: positive(rest, 'sleepDistance', 'horde.rest'),
      wakeDistance: positive(rest, 'wakeDistance', 'horde.rest'),
      aheadAngle: positive(rest, 'aheadAngle', 'horde.rest', { max: 180 }),
      maxDormant: Math.round(positive(rest, 'maxDormant', 'horde.rest', { max: HORDE_MAX_DORMANT_LIMIT })),
      drift: nonNegative(rest, 'drift', 'horde.rest'),
      interval: positive(rest, 'interval', 'horde.rest'),
      wakePerCheck: Math.round(positive(rest, 'wakePerCheck', 'horde.rest')),
    };
    // Never out of the fog's reach, so nobody sees a zombie vanish; and before the reclaim distance takes it for good.
    if (result.sleepDistance < settings.fogDistance) throw new RangeError('horde.rest.sleepDistance must not be inside the fog distance');
    if (result.sleepDistance >= settings.reclaimDistance) throw new RangeError('horde.rest.sleepDistance must be below reclaimDistance');
    if (result.wakeDistance >= result.sleepDistance) throw new RangeError('horde.rest.wakeDistance must be below sleepDistance');
    if (result.drift > 2) throw new RangeError('horde.rest.drift must be at most 2');
    return Object.freeze(result);
  }

  /**
   * `ramp: { points: [{ at, strength, types? }, ...] }`: `at` is a share of the route (0 to 1, rising),
   * `strength` the share of the full horde there (above 0, at most 1), `types` multiplies the kinds' weights
   * (a kind left out is 1). Progress is measured along `route`, so a ramp needs one.
   */
  static readRamp(ramp, settings) {
    if (!settings.route) throw new TypeError('horde.ramp needs horde.route to measure progress along');
    if (!Array.isArray(ramp.points) || ramp.points.length === 0) throw new TypeError('horde.ramp.points must list at least one point');
    let before = -Infinity;
    const points = ramp.points.map((point, index) => {
      const path = `horde.ramp.points[${index}]`;
      if (!point || typeof point !== 'object' || Array.isArray(point)) throw new TypeError(path + ' must be an object');
      const at = point.at;
      if (!Number.isFinite(at) || at < 0 || at > 1) throw new RangeError(path + '.at must be a share of the route from 0 to 1');
      if (at <= before) throw new RangeError(path + '.at must be past the point before it');
      before = at;
      const strength = positive(point, 'strength', path, { max: 1 });
      const given = point.types === undefined ? {} : point.types;
      if (!given || typeof given !== 'object' || Array.isArray(given)) throw new TypeError(path + '.types must be an object');
      for (const type of Object.keys(given)) {
        if (!ENEMY_TYPES.includes(type)) throw new TypeError(`${path}.types.${type}: unknown enemy type`);
      }
      const types = {};
      let total = 0;
      for (const type of ENEMY_TYPES) {
        types[type] = given[type] === undefined ? 1 : nonNegative(given, type, path + '.types');
        total += types[type] * settings.types[type];
      }
      if (total <= 0) throw new RangeError(path + '.types leaves no kind to spawn');
      return Object.freeze({ at, strength, types: Object.freeze(types) });
    });
    return Object.freeze(points);
  }

  /**
   * `sight: { verticalHalfAngle, eyeHeight, heights, halfWidth, cover?, trunkScale?, boxCover? }`: degrees up and
   * down the camera sees (half, with a margin), the eye above the feet, the heights on a zombie that count as seen
   * (m), half its width, the prop names whose trunks hide (e.g. ["tree"]), how much of a prop's width is trunk,
   * and whether visible boxes hide (true unless false).
   */
  static readSight(sight) {
    const heights = sight.heights;
    if (!Array.isArray(heights) || heights.length === 0 || !heights.every(h => Number.isFinite(h) && h >= 0)) {
      throw new TypeError('horde.sight.heights must list heights in metres, 0 or more');
    }
    const cover = sight.cover === undefined ? [] : sight.cover;
    if (!Array.isArray(cover) || !cover.every(name => typeof name === 'string' && name !== '')) {
      throw new TypeError('horde.sight.cover must list prop names');
    }
    if (sight.boxCover !== undefined && typeof sight.boxCover !== 'boolean') {
      throw new TypeError('horde.sight.boxCover must be true or false');
    }
    return Object.freeze({
      verticalHalfAngle: positive(sight, 'verticalHalfAngle', 'horde.sight', { max: 89 }),
      eyeHeight: positive(sight, 'eyeHeight', 'horde.sight'),
      heights: Object.freeze([...heights]),
      halfWidth: nonNegative(sight, 'halfWidth', 'horde.sight'),
      cover: Object.freeze([...cover]),
      trunkScale: sight.trunkScale === undefined ? 1 : positive(sight, 'trunkScale', 'horde.sight', { max: 2 }),
      boxCover: sight.boxCover ?? true,
    });
  }

  /** `woods: { inner, outer }`: new zombies stand this many metres from the route's centre line. Needs a route. */
  static readWoods(woods, settings) {
    if (!settings.route) throw new TypeError('horde.woods needs horde.route to measure from');
    const result = {
      inner: positive(woods, 'inner', 'horde.woods'),
      outer: positive(woods, 'outer', 'horde.woods'),
    };
    if (result.outer <= result.inner) throw new RangeError('horde.woods.outer must be greater than inner');
    return Object.freeze(result);
  }

  /** How many zombies may be awake at once with this many players (the hard cap). */
  maxAwakeFor(players) {
    const extra = Math.max(0, players - 1);
    return Math.min(HORDE_MAX_AWAKE_LIMIT, Math.round(this.maxAwake + this.perExtraPlayer * extra));
  }

  /** How many zombies may be alive at once with this many players. */
  maxAliveFor(players) {
    const extra = Math.max(0, players - 1);
    return Math.min(HORDE_MAX_ALIVE_LIMIT, Math.round(this.maxAlive + this.perExtraPlayer * extra));
  }
}
