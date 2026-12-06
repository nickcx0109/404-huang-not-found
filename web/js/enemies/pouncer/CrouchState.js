import { PouncerState } from './PouncerState.js';
import { POUNCER_SETTINGS } from './pouncerSettings.js';

/**
 * The warning: it stops, drops low and stares at its prey for a moment, then aims the leap. A hit knocks it out
 * of the crouch (the player's chance to stop a pounce); losing sight of the prey, or the prey stepping out of
 * range, sends it back to stalking.
 */
export class CrouchState extends PouncerState {
  constructor(settings = POUNCER_SETTINGS) {
    super('crouch');
    this.settings = settings;
    this.endsAt = 0;
  }

  get pose() { return 'crouch'; }

  get yieldsToStagger() { return true; }

  enter({ game }) {
    this.endsAt = game.time + this.settings.crouchSeconds;
  }

  update(dt, { pouncer, game }) {
    const target = pouncer.chaseTarget;
    const { leapMax, corneredMin } = this.settings;
    if (!target || pouncer.distanceTo(target) > leapMax + 1 || !pouncer.sees(target, game)) {
      pouncer.nextLeapAt = game.time + 1;
      pouncer.go('stalk');
      return;
    }
    if (game.time + 1e-9 < this.endsAt) return;
    if (pouncer.distanceTo(target) < corneredMin) { pouncer.go('stalk'); return; }
    pouncer.aimLeap(target);
    pouncer.go('leap');
  }

  onStaggered({ pouncer, game }) {
    pouncer.nextLeapAt = game.time + this.settings.cooldownSeconds / 2;
    pouncer.go('stalk');
  }
}
