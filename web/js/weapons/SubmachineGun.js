import { AimedWeapon } from './AimedWeapon.js';
import { SpreadFire } from './SpreadFire.js';

// Low damage per round, very high rate of fire (about 1000 rounds a minute), loose spread.
export class SubmachineGun extends AimedWeapon {
  constructor(fireMode = new SpreadFire()) {
    super({ id: 'smg', magazine: 40, reserve: 240, reloadSeconds: 2.4, cooldownSeconds: 0.06, fireMode,
      shot: { damage: 13, range: 45, pellets: 1, spread: 0.027 }, adsSpread: 0.017, adsZoom: 1.10 });
    this.automatic = true;
  }
}
