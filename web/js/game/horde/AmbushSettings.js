import { ENEMY_TYPES } from '../WaveTable.js';

/** No group is bigger than this: a group is a handful of zombies, and the awake cap is 48. */
export const AMBUSH_MAX_GROUP_SIZE = 24;
export const AMBUSH_MAX_GROUPS = 40;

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

/** One validated, frozen group of fixed zombies. */
export class AmbushGroupSpec {
  /**
   * @param {object} data  `{ id, marker | at: [x, z], count, radius, wakeDistance?, types? }`
   * @param {string} path  where it is in the level file, for the error messages
   * @param {ReadonlyArray<{id: string, x: number, z: number}>} markers  what `marker` may name
   * @param {number} wakeDistance  the block's default
   */
  constructor(data, path, markers, wakeDistance) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError(path + ' must be an object');
    if (typeof data.id !== 'string' || data.id.trim() === '') throw new TypeError(path + '.id must be a non-empty string');
    this.id = data.id;
    if ((data.marker === undefined) === (data.at === undefined)) throw new TypeError(path + ' needs exactly one of marker or at');
    if (data.marker !== undefined) {
      const marker = markers.find(item => item.id === data.marker);
      if (!marker) throw new RangeError(`${path}.marker "${data.marker}" is not a marker of the level`);
      this.x = marker.x;
      this.z = marker.z;
    } else {
      if (!Array.isArray(data.at) || data.at.length !== 2 || !data.at.every(Number.isFinite)) throw new TypeError(path + '.at must be [x, z]');
      [this.x, this.z] = data.at;
    }
    this.count = Math.round(positive(data, 'count', path, { max: AMBUSH_MAX_GROUP_SIZE }));
    /** The zombies stand at random spots within this many metres of the centre. */
    this.radius = positive(data, 'radius', path, { max: 20 });
    this.wakeDistance = data.wakeDistance === undefined ? wakeDistance : positive(data, 'wakeDistance', path);
    if (data.types === undefined) {
      /** Relative weights of the kinds in this group, or null to use the level's `horde.types`. */
      this.types = null;
    } else {
      const given = data.types;
      if (!given || typeof given !== 'object' || Array.isArray(given)) throw new TypeError(path + '.types must be an object');
      for (const type of Object.keys(given)) {
        if (!ENEMY_TYPES.includes(type)) throw new TypeError(`${path}.types.${type}: unknown enemy type`);
      }
      const weights = {};
      let total = 0;
      for (const type of ENEMY_TYPES) {
        weights[type] = given[type] === undefined ? 0 : nonNegative(given, type, path + '.types');
        total += weights[type];
      }
      if (total <= 0) throw new RangeError(path + '.types needs a positive weight');
      this.types = Object.freeze(weights);
    }
    Object.freeze(this);
  }
}

/**
 * The validated, frozen numbers of a level's fixed zombie groups (the `ambush` block), like HordeSettings for the
 * ambient horde. Distances are metres. Throws with the field path.
 *
 * `{ spawnDistance, wakeDistance, patience, perExtraPlayer, groups: [...] }`: a group is put on the field once a
 * living player comes within `spawnDistance` of its centre (that is past the fog, so nobody sees it appear); its
 * zombies stand still and wake when someone is within `wakeDistance` of any of them or one is hurt; a zombie that
 * cannot be put anywhere unseen within `patience` seconds is dropped. `perExtraPlayer` is the share of a group
 * added per player beyond the first.
 */
export class AmbushSettings {
  /**
   * @param {object} data  a level's `ambush` block
   * @param {{markers?: ReadonlyArray<object>, countScale?: number}} [options]
   *   markers: the level's markers (for groups placed with `marker`); countScale: Difficulty.hordeScale
   */
  constructor(data, { markers = [], countScale = 1 } = {}) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('ambush must be an object');
    if (!Number.isFinite(countScale) || countScale <= 0) throw new RangeError('ambush countScale must be positive');
    this.spawnDistance = positive(data, 'spawnDistance', 'ambush');
    this.wakeDistance = positive(data, 'wakeDistance', 'ambush');
    if (this.wakeDistance >= this.spawnDistance) throw new RangeError('ambush.wakeDistance must be below spawnDistance');
    this.patience = positive(data, 'patience', 'ambush');
    this.perExtraPlayer = nonNegative(data, 'perExtraPlayer', 'ambush');
    this.countScale = countScale;
    if (!Array.isArray(data.groups) || data.groups.length === 0 || data.groups.length > AMBUSH_MAX_GROUPS) {
      throw new TypeError(`ambush.groups must list 1 to ${AMBUSH_MAX_GROUPS} groups`);
    }
    const ids = new Set();
    this.groups = Object.freeze(data.groups.map((group, index) => {
      const spec = new AmbushGroupSpec(group, `ambush.groups[${index}]`, markers, this.wakeDistance);
      if (ids.has(spec.id)) throw new RangeError(`ambush.groups[${index}].id "${spec.id}" is used twice`);
      ids.add(spec.id);
      return spec;
    }));
    Object.freeze(this);
  }

  /** How many zombies a group puts out with this many players. */
  countFor(group, players) {
    const extra = Math.max(0, players - 1);
    return Math.max(1, Math.round(group.count * this.countScale * (1 + this.perExtraPlayer * extra)));
  }

  /** The zombies all groups put out with this many players (for a read-out). */
  totalFor(players) {
    let total = 0;
    for (const group of this.groups) total += this.countFor(group, players);
    return total;
  }
}
