import { EVENTS } from '../game/events.js';

/**
 * One single-player key for the AI teammates' orders, while the mouse is locked: by default G, follow me / hold here
 * (G74b). `standard()` makes the three keys of G81: G, T (who the next order is for) and V (go there / pick that up);
 * each instance owns one key and one event. It only announces the request; SquadCommands decides. Not part of
 * PlayerCombat because that class is shared with online play, where these keys do nothing.
 */
export class SquadOrderKey {
  static CODE = 'KeyG';
  static ADDRESSEE_CODE = 'KeyT';
  static POINT_CODE = 'KeyV';

  /**
   * @param {{addEventListener: Function, removeEventListener: Function}} target  usually window
   * @param {{locked: boolean}} controller  the player's controller: the key counts only while it holds the mouse
   * @param {EventBus} events
   * @param {string} ownerId
   * @param {{code?: string, event?: string}} [binding]  the key (KeyboardEvent.code) and the event it sends
   */
  constructor(target, controller, events, ownerId, { code = SquadOrderKey.CODE, event = EVENTS.SQUAD_ORDER_REQUESTED } = {}) {
    this.target = target;
    this.code = code;
    this._request = Object.freeze({ ownerId });
    this._onKeyDown = keyEvent => {
      if (keyEvent.repeat || !controller.locked || keyEvent.code !== code) return;
      events.emit(event, this._request);
    };
    target.addEventListener('keydown', this._onKeyDown);
  }

  /** G, T and V (G81), in that order. */
  static standard(target, controller, events, ownerId) {
    return [
      { code: SquadOrderKey.CODE, event: EVENTS.SQUAD_ORDER_REQUESTED },
      { code: SquadOrderKey.ADDRESSEE_CODE, event: EVENTS.SQUAD_ADDRESSEE_REQUESTED },
      { code: SquadOrderKey.POINT_CODE, event: EVENTS.SQUAD_POINT_REQUESTED },
    ].map(binding => new SquadOrderKey(target, controller, events, ownerId, binding));
  }

  dispose() {
    this.target.removeEventListener('keydown', this._onKeyDown);
  }
}
