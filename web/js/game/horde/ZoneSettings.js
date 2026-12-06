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
 * The validated, frozen numbers of the encounter zones (the `zones` block inside a level's `horde` block):
 * the road cut into stretches, how few zombies of a stretch must be left to call it cleared, and how the
 * random horde behaves once it is (a batch every few seconds, up to a cap). Throws with the field path, like HordeSettings.
 *
 * `zones: { clearedAlive, trickle: { maxAlive, interval, batch? }, list: [{ id, to, groups: [groupId, ...] }, ...] }`
 */
export class ZoneSettings {
  constructor(data) {
    const path = 'horde.zones';
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new TypeError(`${path} must be an object`);
    const clearedAlive = data.clearedAlive;
    if (!Number.isInteger(clearedAlive) || clearedAlive < 0) throw new RangeError(`${path}.clearedAlive must be a whole number, 0 or more`);
    /** A zone is cleared when its groups are all out and at most this many of its zombies are still alive. */
    this.clearedAlive = clearedAlive;

    const trickle = data.trickle;
    if (!trickle || typeof trickle !== 'object' || Array.isArray(trickle)) throw new TypeError(`${path}.trickle must be an object`);
    if (!Number.isInteger(trickle.maxAlive) || trickle.maxAlive < 1) throw new RangeError(`${path}.trickle.maxAlive must be a whole number, 1 or more`);
    if (!Number.isFinite(trickle.interval) || trickle.interval <= 0) throw new RangeError(`${path}.trickle.interval must be a positive number`);
    const batch = trickle.batch ?? 1;
    if (!Number.isInteger(batch) || batch < 1) throw new RangeError(`${path}.trickle.batch must be a whole number, 1 or more`);
    /**
     * What the random horde does inside a cleared zone: it may keep `maxAlive` zombies alive, and every `interval`
     * seconds it brings a batch of `batch` of them (1 when the level does not say).
     */
    this.trickle = Object.freeze({ maxAlive: trickle.maxAlive, interval: trickle.interval, batch });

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
