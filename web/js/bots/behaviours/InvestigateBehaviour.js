import { BotBehaviour } from './BotBehaviour.js';
import { yawToward } from '../AimMotor.js';

/**
 * Something is heard close by but not seen (behind, or around a corner): stop and turn toward it, at the
 * player's turn rate. Once it comes into view the reaction time runs and EngageBehaviour takes over.
 */
export class InvestigateBehaviour extends BotBehaviour {
  constructor() {
    super('investigate');
  }

  wants(brain) {
    return Boolean(brain.awareness.heardOnly(brain.time));
  }

  update(dt, brain) {
    const contact = brain.awareness.heardOnly(brain.time);
    if (!contact) return;
    brain.standStill();
    brain.aim.lookAt(yawToward(brain.self, contact), 0);
  }
}
