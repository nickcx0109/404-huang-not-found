import { AimedWeapon } from './AimedWeapon.js';
import { SpreadFire } from './SpreadFire.js';

export class Rifle extends AimedWeapon {
  constructor(fireMode = new SpreadFire()) {
    super({ id: 'rifle', magazine: 30, reserve: 210, reloadSeconds: 2.5, cooldownSeconds: 0.095, fireMode,
      shot: { damage: 24, range: 60, pellets: 1, spread: 0.012 }, adsSpread: 0.006, adsZoom: 1.13 });
    this.automatic = true;
  }
}
