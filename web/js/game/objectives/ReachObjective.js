import { Objective } from './Objective.js';

/**
 * Get somewhere. It gives the start screen a goal and the top
 * of the HUD a line in place of a zombie count (the horde has no end to count). With `marker`, the id
 * of one of the level's `objective` markers, the level is won as soon as a player who is still standing
 * is inside that marker's radius; without one it never wins by itself.
 */
export class ReachObjective extends Objective {
  static MARKER_TYPE = 'objective';

  /** @param {{goal?: string, line?: string, marker?: string}} data  goal and line are language keys */
  constructor({ goal = 'SURVIVE THE WAVES', line = null, marker = null } = {}) {
    super();
    this._goal = String(goal);
    this._line = line === null || line === undefined ? null : String(line);
    this.marker = marker === null || marker === undefined ? null : String(marker);
    /** The marker found in the level, looked up once. */
    this._target = undefined;
  }

  get goal() { return this._goal; }

  get statusLine() { return this._line; }

  update(dt, session) {
    for (const player of session.context.players) {
      if (this.isInside(player, session.context.level)) {
        session.win();
        return;
      }
    }
  }

  /** The marker the top line points to: where the players have to go. */
  hintTarget(level) { return this.targetIn(level); }

  /** The marker's id (what a snapshot sends as `focus`), or null when there is none. */
  get focus() { return this.marker; }

  /** True when `player` is standing (alive, not downed) inside the marker. */
  isInside(player, level) {
    const target = this.targetIn(level);
    if (!target || !player || !player.damageable.alive || player.downed) return false;
    return Math.hypot(player.position.x - target.x, player.position.z - target.z) <= target.r;
  }

  /** The marker `{x, z, r}` in `level`, or null when this objective names none. */
  targetIn(level) {
    if (this._target !== undefined) return this._target;
    if (!this.marker) return (this._target = null);
    const found = level?.markersOfType?.(ReachObjective.MARKER_TYPE).find(marker => marker.id === this.marker);
    if (!found) throw new Error('Objective marker "' + this.marker + '" is not in the level');
    return (this._target = found);
  }
}
