import { EVENTS } from '../events.js';

/**
 * Offers the objective's key while the local player stands at its beacon (chapter 1: 「按 Enter 上車」
 * beside the jeep) and takes the line away when they step off, fall or the run ends. Emits
 * EVENTS.PROMPT_CHANGED only when that changes. Pure logic: where the player is comes from `locate`.
 */
export class ObjectivePrompt {
  static ID = 'objective';

  /**
   * @param {object} parts
   * @param {EventBus} parts.events
   * @param {import('./ReachObjective.js').ReachObjective} parts.objective  one with a beacon
   * @param {LevelData} parts.level
   * @param {() => ({position: {x: number, z: number}, damageable: {alive: boolean}, downed?: boolean}|null)} parts.locate
   *   the local player as the objective sees it, or null while they cannot act
   * @param {string} [parts.key]  language key of the line
   */
  constructor({ events, objective, level, locate, key = 'prompt.board' }) {
    this.events = events;
    this.objective = objective;
    this.level = level;
    this.locate = locate;
    this.key = key;
    this.shown = false;
  }

  update() {
    const show = this.objective.isInside(this.locate(), this.level);
    if (show === this.shown) return;
    this.shown = show;
    this.events.emit(EVENTS.PROMPT_CHANGED, show ? { id: ObjectivePrompt.ID, key: this.key } : { id: ObjectivePrompt.ID, text: null });
  }

  dispose() {
    if (this.shown) this.events.emit(EVENTS.PROMPT_CHANGED, { id: ObjectivePrompt.ID, text: null });
    this.shown = false;
  }
}
