import { ENEMY_TYPES } from './WaveTable.js';
import { HORDE_MAX_ALIVE_LIMIT } from './horde/HordeSettings.js';

/**
 * The validated, frozen numbers of a held place's zombie stream (the `stream` block of a level file), so
 * StreamDirector holds no magic numbers. Throws with the field path, like HordeSettings and WaveTable.
 *
 * `types` are relative weights. `maxAlive` never goes above HORDE_MAX_ALIVE_LIMIT.
 */
export class StreamSettings {
  constructor(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError('stream must be an object');
    const maxAlive = data.maxAlive;
    if (!Number.isFinite(maxAlive) || maxAlive <= 0 || maxAlive > HORDE_MAX_ALIVE_LIMIT) {
      throw new RangeError(`stream.maxAlive must be a positive number up to ${HORDE_MAX_ALIVE_LIMIT}`);
    }
    this.maxAlive = Math.round(maxAlive);
    const extra = data.perExtraPlayer === undefined ? 0 : data.perExtraPlayer;
    if (!Number.isFinite(extra) || extra < 0) throw new RangeError('stream.perExtraPlayer must be a non-negative number');
    this.perExtraPlayer = extra;
    if (!Number.isFinite(data.spawnInterval) || data.spawnInterval <= 0) {
      throw new RangeError('stream.spawnInterval must be a positive number');
    }
    this.spawnInterval = data.spawnInterval;

    const types = data.types;
    if (!types || typeof types !== 'object' || Array.isArray(types)) throw new TypeError('stream.types must be an object');
    for (const type of Object.keys(types)) {
      if (!ENEMY_TYPES.includes(type)) throw new TypeError(`stream.types.${type}: unknown enemy type`);
    }
    const weights = {};
    let total = 0;
    for (const type of ENEMY_TYPES) {
      const weight = types[type] === undefined ? 0 : types[type];
      if (!Number.isFinite(weight) || weight < 0) throw new RangeError(`stream.types.${type} must be a non-negative number`);
      weights[type] = weight;
      total += weight;
    }
    if (total <= 0) throw new RangeError('stream.types needs a positive weight');
    this.types = Object.freeze(weights);
    this.totalWeight = total;
    Object.freeze(this);
  }

  /** How many zombies may be alive at once with this many players. */
  maxAliveFor(players) {
    const extra = Math.max(0, players - 1);
    return Math.min(HORDE_MAX_ALIVE_LIMIT, Math.round(this.maxAlive + this.perExtraPlayer * extra));
  }
}
