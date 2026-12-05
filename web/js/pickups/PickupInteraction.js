import { InteractionList } from './InteractionList.js';

/**
 * Ground pickups take priority over ammo crates. Views can read each field by name.
 * `extras` are further parts (the level objective's own things to use); they are asked first.
 */
export class PickupInteraction extends InteractionList {
  #weaponPickups;
  #ammoCrates;

  constructor({ weaponPickups, ammoCrates, extras = [] }) {
    super([...extras, weaponPickups, ammoCrates]);
    this.#weaponPickups = weaponPickups;
    this.#ammoCrates = ammoCrates;
  }

  get weaponPickups() { return this.#weaponPickups; }

  get ammoCrates() { return this.#ammoCrates; }
}
