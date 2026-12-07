import { EVENTS } from '../game/events.js';

/**
 * G while the mouse is locked: asks the single-player AI teammates to switch between following and holding (G74b).
 * It only announces the request; SquadCommands decides. Not part of PlayerCombat because that class is shared with
 * online play, where this key does nothing.
 */
export class SquadOrderKey {
  static CODE = 'KeyG';

  /**
   * @param {{addEventListener: Function, removeEventListener: Function}} target  usually window
   * @param {{locked: boolean}} controller  the player's controller: the key counts only while it holds the mouse
   * @param {EventBus} events
   * @param {string} ownerId
   */
  constructor(target, controller, events, ownerId) {
    this.target = target;
    this._request = Object.freeze({ ownerId });
    this._onKeyDown = event => {
      if (event.repeat || !controller.locked || event.code !== SquadOrderKey.CODE) return;
      events.emit(EVENTS.SQUAD_ORDER_REQUESTED, this._request);
    };
    target.addEventListener('keydown', this._onKeyDown);
  }

  dispose() {
    this.target.removeEventListener('keydown', this._onKeyDown);
  }
}
