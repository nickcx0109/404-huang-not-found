import { Weapon } from './Weapon.js';
import { PiercingHitscanFire } from './PiercingHitscanFire.js';
import { LethalShotDamage } from './ShotDamage.js';

const SCOPE_ZOOM = 3.5;
/** Nominal body damage. The sniper's default strategy uses lethal damage for enemies (G97). */
const SHOT = Object.freeze({ damage: 150, range: 120 });

export class Sniper extends Weapon {
  constructor(fireMode = new PiercingHitscanFire({ damage: new LethalShotDamage() })) {
    super({ id: 'sniper', magazine: 5, reserve: 25, reloadSeconds: 2.8, cooldownSeconds: 1.2, fireMode });
  }

  get scopeZoom() {
    return SCOPE_ZOOM;
  }

  createShot() {
    return SHOT;
  }
}
