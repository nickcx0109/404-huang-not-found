import { EVENTS } from './events.js';

/**
 * The line 「先救起倒地的隊友」 for a single-player run that cannot leave only because an AI teammate is down
 * (TeamTravel.canLeave). Without it the exit does nothing and the player cannot tell why. It shows while the person
 * stands in an exit that would otherwise take them, and for a few seconds after a lift ride was refused. Anything
 * else that blocks leaving (the person is down themselves, a revive is in reach and already has its own prompt, the
 * game has not started) shows nothing, and with nobody to be down it never emits anything. It only speaks through
 * the HUD's prompt event.
 */
export class ReviveFirstPrompt {
  static ID = 'revive-first';
  static KEY = 'prompt.reviveFirst';
  /** How long the line stays after a refused lift ride. */
  static REFUSED_SECONDS = 3;

  /** @param {EventBus} events */
  constructor(events) {
    this.events = events;
    this.shown = false;
    this._refusedFor = 0;
  }

  /**
   * Whether a downed teammate is the only thing that stops the person leaving: they can move and stand, nobody
   * is within reach to revive (that has its own prompt), and another player lies down.
   * @param {import('./GameSession.js').GameSession} session
   */
  static blockedByTeammate(session) {
    const [local, ...mates] = session.context.players;
    if (!local || !session.canMove || !local.damageable.alive || local.downed) return false;
    if (session.revives.targetFor(local)) return false;
    return mates.some(mate => !mate.damageable.alive);
  }

  /**
   * @param {number} dt  seconds
   * @param {GameSession} session
   * @param {{waitingExit?: boolean, refused?: boolean}} [now]  waitingExit: the person stands in an exit that would
   *   take them; refused: a lift ride was dropped this frame
   */
  update(dt, session, { waitingExit = false, refused = false } = {}) {
    const blocked = ReviveFirstPrompt.blockedByTeammate(session);
    if (blocked && refused) this._refusedFor = ReviveFirstPrompt.REFUSED_SECONDS;
    else this._refusedFor = blocked ? Math.max(0, this._refusedFor - dt) : 0;
    this._show(blocked && (waitingExit || this._refusedFor > 0));
  }

  _show(visible) {
    if (visible === this.shown) return;
    this.shown = visible;
    this.events.emit(EVENTS.PROMPT_CHANGED, visible
      ? { id: ReviveFirstPrompt.ID, key: ReviveFirstPrompt.KEY }
      : { id: ReviveFirstPrompt.ID, text: null });
  }

  dispose() {
    this._show(false);
  }
}
