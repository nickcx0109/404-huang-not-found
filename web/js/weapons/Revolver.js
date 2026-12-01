import { RoundByRoundWeapon } from './RoundByRoundWeapon.js';
import { HitscanFire } from './HitscanFire.js';

// High damage per round (a body shot kills a walker), slow to fire. The cylinder swings out, then each
// chamber is loaded by hand: six rounds take 3.8 s.
const SHOT = Object.freeze({ damage: 90, range: 70 });

export class Revolver extends RoundByRoundWeapon {
  constructor(fireMode = new HitscanFire()) {
    super({ id: 'revolver', magazine: 6, reserve: 36, openSeconds: 0.8, roundSeconds: 0.5,
      cooldownSeconds: 0.75, fireMode });
  }

  createShot() {
    return SHOT;
  }
}
