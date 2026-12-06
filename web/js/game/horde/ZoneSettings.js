/** One stretch of the road: where it ends (a share of the route) and which fixed groups belong to it. */
export class ZoneSpec {
  constructor({ id, from, to, groups }) {
    this.id = id;
    /** Share of the route (0 to 1) where the zone starts; the previous zone's `to`. */
    this.from = from;
    /** Share of the route (0 to 1) where the zone ends. */
    this.to = to;
    /** Ids of the `ambush.groups` that stand in this zone. */
    this.groups = Object.freeze([...groups]);
    Object.freeze(this);
  }
}

/**
 * What the random horde may do inside a cleared zone, once the quiet is over: every `interval` seconds it brings a
 * batch of zombies and keeps at most so many alive, both a little more for each player past the first.
 */
export class ZoneTrickle {
  constructor(path, trickle) {
    if (!trickle || typeof trickle !== 'object' || Array.isArray(trickle)) throw new TypeError(`${path} must be an object`);
    if (!Number.isInteger(trickle.maxAlive) || trickle.maxAlive < 1) throw new RangeError(`${path}.maxAlive must be a whole number, 1 or more`);
    if (!Number.isFinite(trickle.interval) || trickle.interval <= 0) throw new RangeError(`${path}.interval must be a positive number`);
    const batch = trickle.batch ?? 1;
    if (!Number.isInteger(batch) || batch < 1) throw new RangeError(`${path}.batch must be a whole number, 1 or more`);
    const quietSeconds = trickle.quietSeconds ?? 0;
    if (!Number.isFinite(quietSeconds) || quietSeconds < 0) throw new RangeError(`${path}.quietSeconds must be 0 or more`);
    const extra = trickle.perExtraPlayer ?? {};
    if (!extra || typeof extra !== 'object' || Array.isArray(extra)) throw new TypeError(`${path}.perExtraPlayer must be an object`);
    const extraBatch = extra.batch ?? 0;
    const extraMaxAlive = extra.maxAlive ?? 0;
    if (!Number.isFinite(extraBatch) || extraBatch < 0) throw new RangeError(`${path}.perExtraPlayer.batch must be 0 or more`);
    if (!Number.isFinite(extraMaxAlive) || extraMaxAlive < 0) throw new RangeError(`${path}.perExtraPlayer.maxAlive must be 0 or more`);
    /** Zombies alive at most with one player. */
    this.maxAlive = trickle.maxAlive;
    /** Seconds between two batches. */
    this.interval = trickle.interval;
    /** Zombies in a batch with one player (1 when the level does not say). */
    this.batch = batch;
    /** Seconds after a zone is cleared before the first batch (0 when the level does not say). */
    this.quietSeconds = quietSeconds;
    /** What each player past the first adds to the batch and to the alive cap. */
    this.perExtraPlayer = Object.freeze({ batch: extraBatch, maxAlive: extraMaxAlive });
    Object.freeze(this);
  }

  /** How many zombies may be alive at once with this many players. */
  maxAliveFor(players) {
    return Math.max(1, Math.round(this.maxAlive + this.perExtraPlayer.maxAlive * Math.max(0, players - 1)));
  }

  /** How many zombies one batch brings with this many players. */
  batchFor(players) {
    return Math.max(1, Math.round(this.batch + this.perExtraPlayer.batch * Math.max(0, players - 1)));
  }
}

/** The breather right after a zone is cleared: the same asks as a ZoneTrickle, but nothing may be alive or come. */
export class QuietTrickle {
  /** @param {number} interval  seconds to look again (the wrapped trickle's) */
  constructor(interval) {
    this.interval = interval;
    Object.freeze(this);
  }

  maxAliveFor(players) { return 0; }

  batchFor(players) { return 0; }
}

/**
 * The validated, frozen numbers of the encounter zones (the `zones` block inside a level's `horde` block):
 * the road cut into stretches, how few zombies of a stretch must be left to call it cleared, and how the
 * random horde behaves once it is (a batch every few seconds, up to a cap). Throws with the field path, like HordeSettings.
 *
 * `zones: { clearedAlive, trickle: { maxAlive, interval, batch?, quietSeconds?, perExtraPlayer?: { batch?, maxAlive? } }, list: [{ id, to, groups: [groupId, ...] }, ...] }`
 */
export class ZoneSettings {
  constructor(data) {
    const path = 'horde.zones';
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError(`${path} must be an object`);
    const clearedAlive = data.clearedAlive;
    if (!Number.isInteger(clearedAlive) || clearedAlive < 0) throw new RangeError(`${path}.clearedAlive must be a whole number, 0 or more`);
    /** A zone is cleared when its groups are all out and at most this many of its zombies are still alive. */
    this.clearedAlive = clearedAlive;

    /**
     * What the random horde does inside a cleared zone (a ZoneTrickle): quiet for `quietSeconds` after the clear,
     * then a batch every `interval` seconds, and so many alive at most, both counted by players.
     */
    this.trickle = new ZoneTrickle(`${path}.trickle`, data.trickle);

    if (!Array.isArray(data.list) || data.list.length === 0) throw new TypeError(`${path}.list must list at least one zone`);
    const seenIds = new Set();
    const seenGroups = new Set();
    let from = 0;
    const zones = data.list.map((zone, index) => {
      const where = `${path}.list[${index}]`;
      if (!zone || typeof zone !== 'object' || Array.isArray(zone)) throw new TypeError(`${where} must be an object`);
      if (typeof zone.id !== 'string' || zone.id.trim() === '') throw new TypeError(`${where}.id must be a non-blank string`);
      if (seenIds.has(zone.id)) throw new RangeError(`${where}.id "${zone.id}" is used twice`);
      seenIds.add(zone.id);
      if (!Number.isFinite(zone.to) || zone.to <= from || zone.to > 1) {
        throw new RangeError(`${where}.to must be a share of the route past the zone before it, up to 1`);
      }
      if (!Array.isArray(zone.groups) || zone.groups.length === 0 || !zone.groups.every(id => typeof id === 'string' && id !== '')) {
        throw new TypeError(`${where}.groups must list at least one group id`);
      }
      for (const id of zone.groups) {
        if (seenGroups.has(id)) throw new RangeError(`${where}.groups: group "${id}" is already in another zone`);
        seenGroups.add(id);
      }
      const spec = new ZoneSpec({ id: zone.id, from, to: zone.to, groups: zone.groups });
      from = zone.to;
      return spec;
    });
    if (from !== 1) throw new RangeError(`${path}.list must end at 1, the end of the route`);
    this.list = Object.freeze(zones);
    Object.freeze(this);
  }
}
