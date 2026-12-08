import { PickupField } from './PickupField.js';

/**
 * What lies on the ground on each floor of a chapter the team has left (B45). Changing floor builds a new
 * GameSession, whose PickupField would deal every marker a fresh item again: a floor walked back to would hand out
 * the bandages and guns already taken. `remember(session)` writes down what the floor's field holds as the team
 * leaves (each marker's item and its own state, or nothing; what a dismissed AI teammate laid down, with where it
 * lies), and `restore(session)` puts it back on the new session of that floor before anything is drawn. A floor
 * never left keeps what its field dealt.
 *
 * Plain data in and out (toJSON / fromJSON), so single player can keep it in sessionStorage across the page load
 * and the server in its room. Each weapon decides what it carries (`carryState` / `restoreCarry`). No DOM.
 */
export class GroundMemory {
  static VERSION = 1;

  /** @param {Object<string, object[]>} [levels]  level name → saved entries, as toJSON wrote them */
  constructor(levels = {}) {
    this.levels = new Map();
    for (const [level, entries] of Object.entries(levels ?? {})) {
      if (Array.isArray(entries)) this.levels.set(level, entries.filter(GroundMemory._valid));
    }
  }

  /** @returns {GroundMemory} what toJSON wrote; anything else is an empty memory */
  static fromJSON(data) {
    return data?.version === GroundMemory.VERSION && data.levels && typeof data.levels === 'object'
      ? new GroundMemory(data.levels) : new GroundMemory();
  }

  toJSON() {
    return { version: GroundMemory.VERSION, levels: Object.fromEntries(this.levels) };
  }

  /** Whether `level` was left with something written down. */
  has(level) {
    return this.levels.has(level);
  }

  /** Writes down what `session`'s level has on the ground now. Returns this. */
  remember(session) {
    const field = session?.pickups?.weaponPickups;
    const level = session?.context?.level?.name;
    if (!field || typeof level !== 'string') return this;
    const entries = [];
    for (const pickup of field.pickups) {
      const dropped = pickup.id.startsWith(PickupField.DROPPED);
      // A dropped weapon someone took leaves nothing to come back to; a marker that was emptied must stay empty.
      if (dropped && pickup.empty) continue;
      const entry = pickup.empty ? { id: pickup.id, item: null }
        : { id: pickup.id, item: pickup.weapon.id, state: { ...pickup.weapon.carryState() } };
      if (dropped) entry.at = { x: pickup.position.x, y: pickup.position.y ?? 0, z: pickup.position.z };
      entries.push(entry);
    }
    this.levels.set(level, entries);
    return this;
  }

  /**
   * Puts back what was written down for `session`'s level on its PickupField. Markers it does not name, and items
   * the catalog cannot build any more, keep what the field dealt.
   * @returns {boolean} whether the level had been left before
   */
  restore(session) {
    const field = session?.pickups?.weaponPickups;
    const entries = this.levels.get(session?.context?.level?.name);
    if (!field || !entries) return false;
    const byId = new Map(field.pickups.map(pickup => [pickup.id, pickup]));
    for (const entry of entries) {
      if (entry.at) {
        const weapon = GroundMemory._build(field.catalog, entry);
        if (weapon) field.place(weapon, entry.at);
        continue;
      }
      const pickup = byId.get(entry.id);
      if (!pickup) continue;
      if (entry.item === null) {
        pickup.swap(null);
        continue;
      }
      const weapon = GroundMemory._build(field.catalog, entry);
      if (weapon) pickup.swap(weapon);
    }
    return true;
  }

  static _build(catalog, entry) {
    if (typeof entry.item !== 'string' || !catalog.has(entry.item)) return null;
    try {
      const weapon = catalog.create(entry.item);
      weapon.restoreCarry(entry.state ?? {});
      return weapon;
    } catch (error) {
      return null;
    }
  }

  static _valid(entry) {
    if (typeof entry?.id !== 'string' || entry.id === '') return false;
    if (entry.item !== null && typeof entry.item !== 'string') return false;
    if (entry.state !== undefined && (typeof entry.state !== 'object' || entry.state === null || Array.isArray(entry.state))) return false;
    return entry.at === undefined || (Number.isFinite(entry.at?.x) && Number.isFinite(entry.at?.z));
  }
}
