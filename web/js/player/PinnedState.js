/**
 * A status effect on a player: held to the ground by a zombie (the Pouncer). While it lasts the player cannot
 * walk, pick up, revive or interact (GameSession.isRooted and canAct); the gun or blade in hand still works
 * (canUseWeapon), carried items do not; it ends when the holder lets go, when the holder
 * dies or leaves the field, when the player is downed (CombatPlayer.clearEffects), or by itself after
 * `seconds`, so a lone player never stays stuck. Pure data and numbers, no DOM.
 */
export class PinnedState {
  /**
   * @param {{id: string, active: boolean, damageable: {alive: boolean}}} holder  the zombie on top of the player
   * @param {number} time  simulation time the pin began
   * @param {number} seconds  how long until the player frees themselves
   * @param {number} [grace]  seconds after being freed in which the player cannot be pinned again
   */
  constructor(holder, time, seconds, grace = 0) {
    if (!holder) throw new TypeError('A pin needs a holder');
    if (!Number.isFinite(seconds) || seconds <= 0) throw new RangeError('Pin seconds must be positive');
    this.holder = holder;
    this.startedAt = time;
    this.escapeAt = time + seconds;
    this.grace = grace;
  }

  /** Whether the pin is over by now: the escape time has passed or the holder is gone. */
  over(time) {
    return time + 1e-9 >= this.escapeAt || !this.holder.active || !this.holder.damageable.alive;
  }

  /** How far the player is toward breaking free by themselves, 0..1 (the HUD can draw it). */
  progress(time) {
    return Math.min(1, Math.max(0, (time - this.startedAt) / (this.escapeAt - this.startedAt)));
  }
}
