/**
 * Reads the bot's own weapons the way the HUD shows them (G50): what is in each slot, the rounds left,
 * whether it is reloading. Slot order is LoadoutHolder's: 0 primary, 1 sidearm, 2 melee, 3 special,
 * 4 throwable, 5 healing, 6 booster. Read only: the bot changes weapons by pressing keys.
 */
export const SLOT = Object.freeze({ primary: 0, sidearm: 1, melee: 2, special: 3, throwable: 4, healing: 5, booster: 6 });

/** How far a weapon reaches in metres (its shot's range), or 0 for items that do not hit. */
export function weaponReach(weapon) {
  if (!weapon) return 0;
  try {
    const range = weapon.createShot?.()?.range;
    return Number.isFinite(range) ? range : 0;
  } catch {
    return 0;
  }
}

export class Loadout {
  /** @param {{weapons: Array<object|null>, index: number}} holder  the player's LoadoutHolder */
  constructor(holder) {
    this.holder = holder;
  }

  get slots() {
    return this.holder?.weapons ?? [];
  }

  get index() {
    return this.holder?.index ?? -1;
  }

  get current() {
    return this.slots[this.index] ?? null;
  }

  at(slot) {
    return this.slots[slot] ?? null;
  }

  /** A gun with rounds in it or in reserve, or a melee weapon (never runs dry), or a charged special. */
  static usable(weapon) {
    if (!weapon || weaponReach(weapon) <= 0 || weapon.depleted) return false;
    if (weapon.charge !== null && weapon.charge !== undefined) return weapon.charge > 0;
    return !weapon.usesAmmo || weapon.ammo + weapon.reserve > 0;
  }

  /** A gun (a weapon that uses rounds). */
  static isGun(weapon) {
    return Boolean(weapon?.usesAmmo) && weaponReach(weapon) > 0;
  }

  /** Slot of the weapon a player would fight with now: primary, then pistol, then special, then bat. */
  bestCombatSlot() {
    for (const slot of [SLOT.primary, SLOT.sidearm, SLOT.special, SLOT.melee]) {
      if (Loadout.usable(this.at(slot))) return slot;
    }
    return -1;
  }

  /** Share of the current gun's magazine still loaded (1 for weapons without rounds). */
  get magazineShare() {
    const weapon = this.current;
    return Loadout.isGun(weapon) ? weapon.ammo / weapon.magazine : 1;
  }

  /** Share of the reserve rounds left over every gun carried (1 with no guns). */
  get reserveShare() {
    let reserve = 0;
    let max = 0;
    for (const weapon of this.slots) {
      if (!Loadout.isGun(weapon) || !Number.isFinite(weapon.maxReserve)) continue;
      reserve += weapon.reserve;
      max += weapon.maxReserve;
    }
    return max > 0 ? reserve / max : 1;
  }

  /** How many uses of the healing item are carried. */
  get bandages() {
    const item = this.at(SLOT.healing);
    return item && !item.depleted ? item.count ?? 1 : 0;
  }
}
