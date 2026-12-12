import { FirstInputTrigger } from './FirstInputTrigger.js';

/**
 * How an online level starts (G121): no start screen. The first key or click (not Esc) takes the mouse,
 * as in single player (G108), but only while the game is in play with an open connection, so the team
 * room, hero select, cutscene and result screens never grab it.
 * Once the mouse really is locked (`enter()`), this lets go: later clicks in the pause menu do not lock.
 * Pure logic: the event target is injected.
 */
export class OnlineEntry {
  /**
   * @param {{addEventListener: Function, removeEventListener: Function}} target  usually `window`
   * @param {{canEnter: () => boolean, lock: () => void}} hooks
   */
  constructor(target, { canEnter, lock }) {
    this._entered = false;
    this.trigger = new FirstInputTrigger(target, () => { if (canEnter()) lock(); }, { done: () => this._entered });
  }

  /** True once the player has taken the mouse on this page. */
  get entered() {
    return this._entered;
  }

  /** The mouse was locked: no more asking. Safe to call again. */
  enter() {
    this._entered = true;
    this.trigger.dispose();
  }

  dispose() {
    this.trigger.dispose();
  }
}
