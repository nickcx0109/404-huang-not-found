import { Objective } from './Objective.js';

/**
 * Get somewhere (chapter 1: the road to the car). The session never decides this: the level's exit
 * takes the players on when they arrive. This only tells them what to look for: a goal for the start
 * screen, and a line for the top of the HUD in place of a zombie count (the horde has no end to count).
 */
export class ReachObjective extends Objective {
  /** @param {{goal?: string, line?: string}} data  language keys */
  constructor({ goal = 'SURVIVE THE WAVES', line = null } = {}) {
    super();
    this._goal = String(goal);
    this._line = line === null || line === undefined ? null : String(line);
  }

  get goal() { return this._goal; }

  get statusLine() { return this._line; }
}
