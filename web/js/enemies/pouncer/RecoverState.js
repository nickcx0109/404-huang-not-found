import { PouncerState } from './PouncerState.js';
import { POUNCER_SETTINGS } from './pouncerSettings.js';

/**
 * After a miss, or after being thrown off a victim: it lies where it landed for a moment, the player's window
 * to shoot it, then goes back to stalking with the next leap `cooldownSeconds` away.
 */
export class RecoverState extends PouncerState {
  constructor(settings = POUNCER_SETTINGS) {
    super('recover');
    this.settings = settings;
    this.endsAt = 0;
  }

  get pose() { return 'recover'; }

  get yieldsToStagger() { return true; }

  enter({ pouncer, game }) {
    this.endsAt = game.time + this.settings.recoverSeconds;
    pouncer.nextLeapAt = this.endsAt + this.settings.cooldownSeconds;
  }

  update(dt, { pouncer, game }) {
    if (game.time + 1e-9 >= this.endsAt) pouncer.go('stalk');
  }
}
