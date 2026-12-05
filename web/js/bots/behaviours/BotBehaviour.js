import { State } from '../../core/State.js';

/**
 * One thing a bot can be busy with (G50): advancing, fighting, healing, picking something up, ...
 * A State (web/js/core/StateMachine) whose context is the PlayerBrain. `wants(brain)` says whether this
 * behaviour should take over now; the brain asks its behaviours in priority order and switches to the
 * first that wants to, so adding a behaviour is adding a class to the list, not a case to a switch.
 * `update(dt, brain)` fills `brain.command` for this step.
 */
export class BotBehaviour extends State {
  constructor(name) {
    super();
    if (new.target === BotBehaviour) throw new TypeError('BotBehaviour is abstract');
    this.name = name;
  }

  wants(brain) {
    return false;
  }
}
