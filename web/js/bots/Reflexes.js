import { Loadout } from './Loadout.js';

/**
 * Small habits that run after the current behaviour, whatever it is (G50): taking out the best weapon,
 * reloading. Each is a class with `apply(brain)`; the brain runs its list in order.
 */
export class Reflex {
  apply(brain) {}
}

/** Order a player reaches for weapons: rifle-type gun, pistol, katana/chainsaw, bat. */
const PREFERENCE = [0, 1, 3, 2];

/** Holds the best weapon: switches when the one in hand is empty, an item, or worse than one carried. */
export class WeaponChoiceReflex extends Reflex {
  constructor({ every = 0.6 } = {}) {
    super();
    this.every = every;
    this.nextAt = 0;
  }

  apply(brain) {
    if (brain.command.switchTo !== null || brain.time < this.nextAt || brain.behaviour?.name === 'heal') return;
    const loadout = brain.loadout;
    const best = loadout.bestCombatSlot();
    if (best < 0 || best === loadout.index) return;
    const current = PREFERENCE.indexOf(loadout.index);
    const usable = Loadout.usable(loadout.current);
    // A gun mid-reload is kept: switching away would throw the reload away.
    if (usable && current >= 0 && current <= PREFERENCE.indexOf(best)) return;
    if (usable && loadout.current?.reloading && current >= 0) return;
    brain.command.switchTo = best;
    this.nextAt = brain.time + this.every;
  }
}

/**
 * Reloads an empty magazine (the game also does that by itself after the last shot) and, by skill, tops up a
 * magazine running low while nothing is close.
 */
export class ReloadReflex extends Reflex {
  constructor({ safeDistance = 10, every = 0.5 } = {}) {
    super();
    this.safeDistance = safeDistance;
    this.every = every;
    this.nextAt = 0;
  }

  apply(brain) {
    if (brain.time < this.nextAt || brain.command.fire) return;
    const weapon = brain.loadout.current;
    if (!Loadout.isGun(weapon) || weapon.reloading || weapon.reserve <= 0 || weapon.ammo >= weapon.magazine) return;
    const empty = weapon.ammo === 0;
    const tactical = brain.loadout.magazineShare < brain.skill.tacticalReloadAt &&
      brain.awareness.nearestDistance(brain.time) > this.safeDistance;
    if (!empty && !tactical) return;
    brain.command.reload = true;
    this.nextAt = brain.time + this.every;
  }
}
