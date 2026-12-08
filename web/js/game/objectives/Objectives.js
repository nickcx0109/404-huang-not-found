import { EndlessObjective } from './EndlessObjective.js';
import { HoldOutObjective } from './HoldOutObjective.js';
import { HackObjective } from './HackObjective.js';
import { ReachObjective } from './ReachObjective.js';
import { FuelObjective } from './FuelObjective.js';
import { FuelKeycardObjective } from './FuelKeycardObjective.js';
import { BoardObjective } from './BoardObjective.js';
import { BossObjective } from './BossObjective.js';
import { RescueObjective } from './RescueObjective.js';

/**
 * Builds a level's objective from its data (`"objective": { "type": ..., ...settings }` in the level file).
 * New kinds register here; nothing else needs to know them.
 */
export class Objectives {
  constructor() {
    this._types = new Map();
  }

  register(type, create) {
    if (this._types.has(type)) throw new Error('Objective type "' + type + '" is already registered');
    this._types.set(type, create);
    return this;
  }

  /**
   * @param {{type: string}|null} data  the level's objective, or null for none
   * @param {object} [level]  the level it belongs to, for kinds that read its markers
   */
  create(data, level = null) {
    if (!data) return new EndlessObjective();
    const create = this._types.get(data.type);
    if (!create) throw new Error('Unknown objective type "' + data.type + '"');
    return create(data, level).withCornerGoal(data.cornerGoal ?? null);
  }

  static standard() {
    return new Objectives()
      .register('hold', data => new HoldOutObjective(data))
      .register('hack', data => new HackObjective(data))
      .register('reach', data => new ReachObjective(data))
      .register('board', data => new BoardObjective(data))
      .register('fuel', (data, level) => new FuelObjective(data, level ?? {}))
      .register('fuel_keycard', (data, level) => new FuelKeycardObjective(data, level ?? {}))
      .register('boss', (data, level) => new BossObjective(data, level ?? {}))
      .register('boss_rescue', (data, level) => new RescueObjective(data, level ?? {}));
  }
}
