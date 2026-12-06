import { ATTACK_REACH_SETTINGS } from './attackReachSettings.js';

/**
 * The height rule of a melee attack: whether a target's feet are close enough in height to the
 * attacker's feet to be hit. Pure numbers, shared by the browser and the server (same Enemy code).
 */
export class AttackReach {
  /** @param {{up: number, down: number}} [settings] */
  constructor({ up, down } = ATTACK_REACH_SETTINGS) {
    if (!Number.isFinite(up) || up < 0) throw new RangeError('AttackReach up must be a number of metres, 0 or more');
    if (!Number.isFinite(down) || down < 0) throw new RangeError('AttackReach down must be a number of metres, 0 or more');
    this.up = up;
    this.down = down;
  }

  /**
   * @param {number} attackerY  feet height of the attacker
   * @param {number} targetY    feet height of the target
   */
  allows(attackerY, targetY) {
    const rise = targetY - attackerY;
    return rise <= this.up && -rise <= this.down;
  }
}
