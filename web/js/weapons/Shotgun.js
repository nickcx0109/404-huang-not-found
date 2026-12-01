import { RoundByRoundWeapon } from './RoundByRoundWeapon.js';
import { SpreadFire } from './SpreadFire.js';

// Shells go into the tube one at a time: six take 3.7 s.
const SHOT = Object.freeze({ damage: 15, range: 60, pellets: 9, spread: 0.065 });

export class Shotgun extends RoundByRoundWeapon {
  constructor(fireMode = new SpreadFire()) {
    super({ id: 'shotgun', magazine: 6, reserve: 36, openSeconds: 0.4, roundSeconds: 0.55,
      cooldownSeconds: 0.85, fireMode });
  }

  createShot() {
    return SHOT;
  }
}
