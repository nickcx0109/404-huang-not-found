import { InteractionList } from './InteractionList.js';

/**
 * Ground pickups take priority over ammo crates. Views can read each field by name.
 * `extras` are further parts (the level objective's own things to use); they are asked first.
 * `lasts` are asked after everything else (setting a carried fuel barrel down).
 */
export class PickupInteraction extends InteractionList {
  #weaponPickups;
  #ammoCrates;

  constructor({ weaponPickups, ammoCrates, extras = [], lasts = [] }) {
    super([...extras, weaponPickups, ammoCrates, ...lasts]);
    this.#weaponPickups = weaponPickups;
    this.#ammoCrates = ammoCrates;
  }

  get weaponPickups() { return this.#weaponPickups; }

  get ammoCrates() { return this.#ammoCrates; }
}
