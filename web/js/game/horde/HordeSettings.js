import { ENEMY_TYPES } from '../WaveTable.js';

/** Zombies alive at once never go above this (PERFORMANCE_PLAN allows 40). */
export const HORDE_MAX_ALIVE_LIMIT = 40;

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
    Object.freeze(this);
  }

  /** How many zombies may be alive at once with this many players. */
  maxAliveFor(players) {
    const extra = Math.max(0, players - 1);
    return Math.min(HORDE_MAX_ALIVE_LIMIT, Math.round(this.maxAlive + this.perExtraPlayer * extra));
  }
}
