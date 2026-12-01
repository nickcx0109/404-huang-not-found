import { Weapon } from './Weapon.js';
import { BloomFire } from './BloomFire.js';

// The starting gun is the weakest: 22 a shot (a head shot doubles it), so a walker (68 health) takes four body shots
// or two head shots and a runner (40) two body shots or one head shot.
const SHOT = Object.freeze({ damage: 22, range: 60 });
// One shot every 0.4 s however fast the button is clicked: 2.5 shots a second, about what a shooter can aim.
const COOLDOWN_SECONDS = 0.4;
// Spread is the tangent of the cone's half-angle. The first shot is exact; each one after it adds 0.02
// (about 1.1 degrees) up to 0.06 (3.4 degrees), and 0.04 drains away every second the trigger is left alone,
// so a click every 0.25 s keeps growing and waiting half a second brings the aim back.
const BLOOM = Object.freeze({ perShot: 0.02, max: 0.06, drainPerSecond: 0.04 });

export class Pistol extends Weapon {
  constructor(fireMode = new BloomFire(BLOOM)) {
    super({ id: 'pistol', magazine: 12, reserve: 60, reloadSeconds: 1.1, cooldownSeconds: COOLDOWN_SECONDS, fireMode });
  }

  createShot() {
    return SHOT;
  }
}
