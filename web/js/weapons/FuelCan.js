import { CarriedItem } from './CarriedItem.js';

/**
 * A chapter 3 fuel barrel held in both hands (G92). It sits in its own loadout slot ('carry') and,
 * while it is in hand, the hands are taken: the player cannot switch to another weapon, shoot or
 * reload until the barrel leaves (loaded into the lift, set down when its carrier goes down, or
 * blown up). FuelField puts it in the hands and takes it away; the barrel's place in the world is
 * still its FuelBarrel, this is only what the carrier holds.
 */
export class FuelCan extends CarriedItem {
  static ID = 'fuel_barrel';

  /** @param {string|null} [barrelId]  the FuelBarrel this stands for */
  constructor(barrelId = null) {
    super({ id: FuelCan.ID, count: 1, maxCount: 1 });
    this.barrelId = barrelId;
  }

  get slot() {
    return 'carry';
  }

  get locksHands() {
    return true;
  }

  /** Both hands are on the barrel: nothing to shoot. */
  fire(ctx) {
    return false;
  }

  /** One barrel at a time: another one is never taken into the same hands. */
  refuses(other) {
    return other?.id === this.id;
  }

  canAbsorb(other) {
    return false;
  }
}
