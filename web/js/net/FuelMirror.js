import { FUEL_MARKER } from '../game/fuel/FuelField.js';
import { FuelBarrel, BARREL_STATE } from '../game/fuel/FuelBarrel.js';

const STATES = new Set(Object.values(BARREL_STATE));

/**
 * The fuel barrels as the server last listed them (`snapshot.fuel`, `[{id, state, by}]`), shaped like
 * the part of a FuelField that FuelBarrelViews reads: `barrels` with `id`, `home`, `state`,
 * `carrierId` and `visiting`. Where each barrel stands comes from the level's markers; what has
 * happened to it comes only from the server. A barrel the level does not know (carried in from
 * another floor) joins the list as a visitor and leaves it when the server stops listing it.
 */
export class FuelMirror {
  /** @param {Array<{id: string, x: number, z: number}>} spots */
  constructor(spots = []) {
    this.barrels = spots.map(spot => new FuelBarrel(spot.id, { x: spot.x, y: 0, z: spot.z }));
    /**
     * Barrels in the lift on every floor together, as the server counts them (its `tally`), or undefined until it
     * has said. The list alone cannot tell: a barrel from another floor loaded on an earlier visit is not in it.
     */
    this.delivered = undefined;
  }

  static fromLevel(level) {
    return new FuelMirror((level.markers ?? []).filter(marker => marker.type === FUEL_MARKER));
  }

  /**
   * Takes one whole snapshot: its barrel list (`fuel`, see apply) and the objective's count (`tally.count`, the same
   * number the HUD shows). A snapshot without either changes nothing.
   * @returns {string[]} ids whose state or carrier changed
   */
  applySnapshot(snapshot) {
    const count = snapshot?.tally?.count;
    if (Number.isFinite(count)) this.delivered = count;
    return this.apply(snapshot?.fuel);
  }

  /**
   * Takes one snapshot's list; a snapshot without one changes nothing.
   * @returns {string[]} ids whose state or carrier changed
   */
  apply(records) {
    const changed = [];
    if (!Array.isArray(records)) return changed;
    const listed = new Set();
    for (const record of records) {
      if (typeof record?.id !== 'string' || !STATES.has(record.state)) continue;
      listed.add(record.id);
      let barrel = this.barrels.find(candidate => candidate.id === record.id);
      if (!barrel) {
        barrel = new FuelBarrel(record.id, { x: 0, y: 0, z: 0 }, { visiting: true });
        this.barrels.push(barrel);
      }
      const carrierId = record.state === BARREL_STATE.CARRIED && typeof record.by === 'string' ? record.by : null;
      const moved = this._place(barrel, record);
      if (barrel.state === record.state && barrel.carrierId === carrierId && !moved) continue;
      barrel.state = record.state;
      barrel.carrierId = carrierId;
      changed.push(barrel.id);
    }
    for (let index = this.barrels.length - 1; index >= 0; index--) {
      const barrel = this.barrels[index];
      if (!barrel.visiting || listed.has(barrel.id)) continue;
      this.barrels.splice(index, 1);
      changed.push(barrel.id);
    }
    return changed;
  }

  /**
   * Where a barrel on the ground lies: the record's `x`, `z` when its carrier set it down somewhere, else where the
   * level put it. A carried barrel keeps its place (the views put it in its carrier's hands).
   * @returns {boolean} whether it moved
   */
  _place(barrel, record) {
    if (record.state !== BARREL_STATE.GROUND) return false;
    const set = Number.isFinite(record.x) && Number.isFinite(record.z);
    const x = set ? record.x : barrel.home.x;
    const z = set ? record.z : barrel.home.z;
    if (barrel.position.x === x && barrel.position.z === z) return false;
    barrel.follow({ x, z });
    return true;
  }
}
