import { Objective } from './Objective.js';
import { FuelField } from '../fuel/FuelField.js';
import { FuelBarrelTargets } from '../fuel/FuelBarrelTargets.js';
import { FuelProgress } from '../fuel/FuelProgress.js';
import { FuelSetDown } from '../fuel/FuelSetDown.js';

/**
 * Chapter 3: carry fuel barrels to the freight lift until it has what the rocket needs
 * (docs/story/chapter-3.md). The barrels and the carry rules live in a FuelField, which this
 * objective hands to the session as something to use with E; this class is what the session and
 * the HUD see: the goal, the count, the line at the top, and when the run can no longer be won.
 *
 * Filling the lift does not win the level: the chapter goes on (key card, lift to the roof).
 * `complete`, and FuelProgress.complete in what carryState returns, tell those later steps.
 */
export class FuelObjective extends Objective {
  /**
   * @param {object} [data]  the level's `objective` block
   * @param {string} [data.goal]  language key of the start screen line
   * @param {string} [data.line]  language key of the top line while collecting
   * @param {string} [data.doneLine]  language key of the top line once the lift is full
   * @param {string} [data.label]  language key in front of the count
   * @param {string} [data.carry]  language key the HUD shows while a player has a barrel on their back
   * @param {string|null} [data.depot]  id of the marker where barrels are loaded; none on a floor without the lift
   * @param {number} [data.required]  @param {number} [data.total]  FUEL_RULES overrides
   * @param {{markers?: object[]}} [level]  the level, for its fuel markers
   */
  constructor({ goal = 'chapter.ch3.goal', line = 'status.fuel.collect', doneLine = 'status.fuel.done',
    label = 'tally.fuel', carry = 'carry.fuel', depot = null, required, total } = {}, level = {}) {
    super();
    this._goal = String(goal);
    this._line = String(line);
    this._doneLine = String(doneLine);
    this._tally = { label: String(label), count: 0, target: 0 };
    this._carry = String(carry);
    this.field = FuelField.fromLevel(level, { depot, required, total });
    this._targets = new FuelBarrelTargets(this.field);
    this._setDown = new FuelSetDown(this.field);
    this._unsubscribe = null;
  }

  get goal() { return this._goal; }

  /** The lift has all it needs. */
  get complete() { return this.field.complete; }

  get statusLine() { return this.complete ? this._doneLine : this._line; }

  get tally() {
    this._tally.count = Math.min(this.field.delivered, this.field.required);
    this._tally.target = this.field.required;
    return this._tally;
  }

  /** The carry line while that player has a barrel on their back; null once it is loaded, blown up or set back. */
  carriedBy(playerId) {
    return this.field.barrelOf(playerId) ? this._carry : null;
  }

  get interactions() { return [this.field]; }

  /** E with a barrel on the back and nothing else to use sets it down in front (G107). */
  get lastInteractions() { return [this._setDown]; }

  begin(session) {
    // Bullets set a barrel off; a zombie hurting its carrier does not.
    this._unsubscribe = session.context.shotTargets?.add(this._targets) ?? null;
  }

  update(dt, session) {
    this.field.update(session.context);
    if (this.field.failed) session.lose();
  }

  carryState() {
    return this.field.capture().toJSON();
  }

  restoreCarry(state, session) {
    const progress = FuelProgress.fromJSON(state);
    if (progress) this.field.restore(progress, session.context.players);
  }

  dispose() {
    this._unsubscribe?.();
    this._unsubscribe = null;
  }
}
