import { EVENTS } from './events.js';
import { LOADOUT_SLOTS, LoadoutHolder } from '../weapons/LoadoutHolder.js';

/**
 * What a player who leaves the run lays on the ground (G81: an AI teammate the person sent away). Every weapon
 * someone else could take — all slots but the pistol and the bat, which everybody keeps for good — leaves the
 * player's loadout and becomes a pickup of the level's PickupField, spread round where the player stood, so the
 * person (or the AI who stays) can walk over and press E. Each one is announced with WEAPON_DROPPED, which the
 * ground views listen to like WEAPON_PICKED_UP. No DOM.
 */
export class LeftBehind {
  /** How far from where the player stood the things land (metres). */
  static SPREAD = 0.6;

  /**
   * @param {{lineFree?: (ax: number, az: number, bx: number, bz: number) => boolean}} [options]  a place the line from
   *   the player to it does not cross a wall; without it every place is fine
   */
  constructor({ lineFree = () => true, spread = LeftBehind.SPREAD } = {}) {
    this.lineFree = lineFree;
    this.spread = spread;
  }

  /**
   * Lays down what `player` carries. `field` is the session's PickupField; `events` its EventBus.
   * @returns {import('../pickups/WeaponPickup.js').WeaponPickup[]} the new pickups, in slot order
   */
  drop(player, field, events) {
    const holder = player?.weapons;
    if (!field || typeof holder?.release !== 'function') return [];
    const slots = LOADOUT_SLOTS.filter(slot => !LoadoutHolder.keeps(slot) && holder.inSlot(slot)
      && field.catalog.has(holder.inSlot(slot).id));
    const placed = [];
    slots.forEach((slot, index) => {
      const weapon = holder.release(slot);
      const pickup = field.place(weapon, this._spot(player.position, index, slots.length));
      placed.push(pickup);
      events?.emit(EVENTS.WEAPON_DROPPED, { ownerId: player.id, pickupId: pickup.id, weaponId: weapon.id });
    });
    return placed;
  }

  /** The `index`th of `count` places on a small circle round `at`, or `at` itself when a wall is in the way. */
  _spot(at, index, count) {
    if (count <= 1) return { x: at.x, y: at.y ?? 0, z: at.z };
    const angle = (index / count) * Math.PI * 2;
    const x = at.x + Math.sin(angle) * this.spread;
    const z = at.z + Math.cos(angle) * this.spread;
    return this.lineFree(at.x, at.z, x, z) ? { x, y: at.y ?? 0, z } : { x: at.x, y: at.y ?? 0, z: at.z };
  }
}
