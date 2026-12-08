import { BotBehaviour } from './BotBehaviour.js';
import { yawToward } from '../AimMotor.js';

/**
 * Something is heard close by but not seen (behind, or around a corner): stop and turn toward it, at the
 * player's turn rate. Once it comes into view the reaction time runs and EngageBehaviour takes over.
 *
 * A zombie that stays heard and never shows (caught on the far side of a wall) is given up after `patience`
 * seconds: before, the bot stood turned to the wall for as long as it was there, and an AI teammate let the person
 * it follows walk away. The same zombie only holds it again once it has been out of earshot or in view.
 */
export class InvestigateBehaviour extends BotBehaviour {
  constructor({ patience = 2.5 } = {}) {
    super('investigate');
    this.patience = patience;
    this._id = null;
    this._since = 0;
  }

  wants(brain) {
    const contact = brain.awareness.heardOnly(brain.time);
    if (!contact) {
      this._id = null;
      return false;
    }
    if (contact.id !== this._id) {
      this._id = contact.id;
      this._since = brain.time;
    }
    return brain.time - this._since < this.patience;
  }

  update(dt, brain) {
    const contact = brain.awareness.heardOnly(brain.time);
    if (!contact) return;
    brain.standStill();
    brain.aim.lookAt(yawToward(brain.self, contact), 0);
  }
}
