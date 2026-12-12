import { AimedWeapon } from './AimedWeapon.js';
import { BloomFire } from './BloomFire.js';

// The starting gun is the weakest: 22 a shot (a head shot doubles it), so a walker (68 health) takes four body shots
// or two head shots and a runner (40) two body shots or one head shot.
// One shot every 0.4 s however fast the button is clicked: 2.5 shots a second, about what a shooter can aim.
const COOLDOWN_SECONDS = 0.4;
// Bloom adds 0.02 per shot on top of the hip or ADS spread, up to 0.06. It drains at 0.04 per second.
const BLOOM = Object.freeze({ perShot: 0.02, max: 0.06, drainPerSecond: 0.04 });

export class Pistol extends AimedWeapon {
  constructor(fireMode = new BloomFire(BLOOM)) {
    super({ id: 'pistol', magazine: 12, reserve: 60, reloadSeconds: 1.1, cooldownSeconds: COOLDOWN_SECONDS, fireMode,
      shot: { damage: 22, range: 60, spread: 0.008 }, adsSpread: 0.0035, adsZoom: 1.08 });
  }
}
