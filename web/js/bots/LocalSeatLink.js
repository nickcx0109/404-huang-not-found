import { ActionRegistry } from '../seat/actions/ActionRegistry.js';

/**
 * Where a single-player AI seat's messages go (G70): straight into the page's own GameSession, through the same
 * classes the server uses — RemoteController#accept for `input` (speed, walls, feet, stamina) and
 * ActionRegistry#dispatch for `action`. No socket, no throttle, no shot rewind (the bot sees the present).
 * The clock is the squad's own (seconds of squad steps, in ms), so a paused page earns no walking.
 */
export class LocalSeatLink {
  /** A shot judged against the enemies where they are now. */
  static PRESENT = Object.freeze({ run: (enemies, at, now, shoot) => shoot() });

  /**
   * @param {object} parts
   * @param {import('../game/GameSession.js').GameSession} parts.session
   * @param {Map<string, import('../seat/RemoteController.js').RemoteController>} parts.controllers
   * @param {() => number} parts.now   ms
   * @param {ActionRegistry} [parts.actions]
   */
  constructor({ session, controllers, now, actions = ActionRegistry.standard() }) {
    this.session = session;
    this.controllers = controllers;
    this.actions = actions;
    this._now = now;
  }

  input(id, message) {
    this.controllers.get(id)?.accept(message, this._now());
  }

  action(id, message) {
    const controller = this.controllers.get(id);
    if (!controller || this.session.disposed) return;
    // levelFlow is null: an AI never sends `interact`, and the exit is the person's to take.
    this.actions.dispatch({
      session: this.session, levelFlow: null, playerId: id, controller, message, now: this._now(), rewind: LocalSeatLink.PRESENT,
      isBot: true,
    });
  }

  now() {
    return this._now();
  }
}
