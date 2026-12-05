import { HeldDirector } from '../../web/js/game/HeldDirector.js';

/** Seconds without zombies at the start of an online run (docs/tech/NETWORK.md, 開局安全期). */
export const START_GRACE_SECONDS = 5;

/** The start grace of one run: holds the session's director for `seconds`, and says how long is left. */
export class StartGrace {
  constructor(seconds = 0) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError('A start grace needs a length of 0 or more seconds');
    this.seconds = seconds;
    this.held = null;
  }

  /** Call after createSession and before the session's first update. With 0 seconds it changes nothing. Returns this. */
  install(session) {
    if (this.seconds > 0) {
      this.held = new HeldDirector(session.director, session.context.time + this.seconds);
      session.director = this.held;
    }
    return this;
  }

  /** Whole seconds until zombies may come (5..1), 0 when there is no grace or it is over. */
  secondsLeft(session) {
    return this.held && session ? this.held.secondsLeft(session.context) : 0;
  }
}
