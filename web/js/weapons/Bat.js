import { MeleeSweep } from './MeleeSweep.js';
import { WindupMeleeWeapon } from './WindupMeleeWeapon.js';

/** The starting melee weapon trades speed and reach for a heavy shove. */
export class Bat extends WindupMeleeWeapon {
  constructor(fireMode = new MeleeSweep(4)) {
    super({ id: 'bat', damage: 110, range: 2.3, arcDegrees: 110, windupSeconds: 0.7, cooldownSeconds: 0.35, fireMode });
  }
}
