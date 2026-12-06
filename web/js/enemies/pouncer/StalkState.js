import { PouncerState } from './PouncerState.js';
import { POUNCER_SETTINGS } from './pouncerSettings.js';

/**
 * Keeps its distance: walks up to a player who is far, backs away from one who is close, and crouches once
 * it stands in leaping range with a clear line to them and its last leap is long enough ago.
 */
export class StalkState extends PouncerState {
  constructor(settings = POUNCER_SETTINGS) {
    super('stalk');
    this.settings = settings;
  }

  get yieldsToStagger() { return true; }

  update(dt, { pouncer, game }) {
    const target = pouncer.chaseTarget;
    if (!target) return;
    const { leapMin, leapMax, corneredMin } = this.settings;
    const distance = pouncer.distanceTo(target);
    const ready = game.time >= pouncer.nextLeapAt;
    const sees = distance <= leapMax && pouncer.sees(target, game);
    if (distance < leapMin) {
      const backed = pouncer.retreatFrom(target, dt, game);
      if (!backed && ready && sees && distance >= corneredMin) pouncer.go('crouch');
    } else if (!sees) {
      pouncer.moveToward(target, dt, game);
    } else if (ready) {
      pouncer.go('crouch');
    }
  }
}
