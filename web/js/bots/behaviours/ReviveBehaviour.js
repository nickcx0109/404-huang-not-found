import { BotBehaviour } from './BotBehaviour.js';
import { HealBehaviour } from './HealBehaviour.js';
import { yawToward } from '../AimMotor.js';

/**
 * A teammate (person or AI) is down: walk up and hold the revive key, standing still, until the server's
 * ReviveInteraction stands them up three seconds later. Waits for a bandage in progress (switching weapons
 * would cancel it) and for zombies within `threatDistance` to be cleared by EngageBehaviour first; once the
 * key is down it is never let go for a zombie. `reach` is a little inside the server's 2 m so a step of
 * drift does not reset the progress.
 */
export class ReviveBehaviour extends BotBehaviour {
  constructor({ threatDistance = 3, reach = 1.4 } = {}) {
    super('revive');
    this.threatDistance = threatDistance;
    this.reach = reach;
    /** Id of the teammate whose revive key this bot is holding, or null. */
    this.holdingId = null;
  }

  /** The downed teammate to go to, or null. A subclass can narrow which teammates count (LeashedReviveBehaviour). */
  target(brain) {
    return brain.team.nearestDowned(brain.self);
  }

  wants(brain) {
    if (HealBehaviour.applying(brain)) return false;
    const target = this.target(brain);
    if (!target) return false;
    if (this.holdingId === target.id) return true;
    return brain.awareness.nearestDistance(brain.time) > this.threatDistance;
  }

  exit() {
    this.holdingId = null;
  }

  update(dt, brain) {
    const target = this.target(brain);
    if (!target) {
      this.holdingId = null;
      return;
    }
    const self = brain.self;
    const distance = Math.hypot(target.x - self.x, target.z - self.z);
    // The game only stands someone up across a clear line (a hedgehog or a car between blocks it): near but
    // behind cover, walk on round it rather than hold the key for nothing until they bleed out.
    const clear = !brain.perception || brain.perception.clearBetween(self, target);
    if (distance > this.reach || !clear) {
      this.holdingId = null;
      brain.walkTo(target, { sprint: distance > 8 && brain.wantsSprint() });
      return;
    }
    brain.standStill();
    brain.aim.lookAt(yawToward(self, target), -0.5);
    brain.command.revive = true;
    this.holdingId = target.id;
  }
}
