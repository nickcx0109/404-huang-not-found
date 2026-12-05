import { BotBehaviour } from './BotBehaviour.js';

/** Nothing else to do: walk on toward the level goal (sprinting when the bar allows), or hold and look around. */
export class AdvanceBehaviour extends BotBehaviour {
  constructor() {
    super('advance');
  }

  wants() {
    return true;
  }

  update(dt, brain) {
    const destination = brain.goal.destination(brain.self);
    if (!destination || Math.hypot(destination.x - brain.self.x, destination.z - brain.self.z) < 1) {
      brain.holdAndScan();
      return;
    }
    brain.walkTo(destination, { sprint: brain.wantsSprint() });
  }
}
