import { BotBehaviour } from './BotBehaviour.js';

/** Standing where pressing E completes the objective (chapter 1: at the car): press E. */
export class BoardBehaviour extends BotBehaviour {
  constructor({ pressEvery = 0.3 } = {}) {
    super('board');
    this.pressEvery = pressEvery;
    this.nextPressAt = 0;
  }

  wants(brain) {
    return brain.goal.canFinish(brain.self);
  }

  update(dt, brain) {
    brain.standStill();
    if (brain.time < this.nextPressAt) return;
    this.nextPressAt = brain.time + this.pressEvery;
    brain.command.interact = true;
  }
}
