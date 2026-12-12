import { Audience } from '../cutscenes/Audience.js';

/**
 * A team watching together: holding Space asks to skip, and only the server, once everyone has asked or
 * watched to the end, moves the team on. Next to the hint it says who has asked and, on the last
 * picture, who is still watching.
 */
export class PartyAudience extends Audience {
  /**
   * @param {{vote: () => void, report: () => void, i18n: import('../i18n/I18n.js').I18n}} options
   *   vote: ask to skip; report: tell the server this page has finished
   */
  constructor({ vote, report, i18n }) {
    super();
    this.vote = vote;
    this.report = report;
    this.i18n = i18n;
    this.room = null;
    this.overlay = null;
    this.ended = false;
    this._leave = new AbortController();
  }

  get signal() {
    return this._leave.signal;
  }

  attach(overlay) {
    this.overlay = overlay;
    this._draw();
  }

  skipHeld() {
    if (this._me?.skipped) return; // one vote each; if the server never heard it, the room says so and the next hold asks again
    this.vote();
  }

  finished() {
    if (this.signal.aborted) return Promise.resolve();
    this.over();
    return new Promise(resolve => this.signal.addEventListener('abort', () => resolve(), { once: true }));
  }

  /** This page has nothing left to show. */
  over() {
    if (this.signal.aborted) return;
    this.ended = true;
    this.report();
    this._draw();
  }

  /** The newest `room` message. */
  show(room) {
    this.room = room;
    // A report sent while the connection was down never arrived: say it again.
    if (this.ended && this._me && !this._me.watched) this.report();
    this._draw();
  }

  /** The team has moved on (or this page has): close the cutscene. */
  leave() {
    this._leave.abort();
  }

  get _me() {
    return this.room?.players.find(player => player.id === this.room.you) ?? null;
  }

  _draw() {
    if (!this.overlay || !this.room) return;
    const people = this.room.players.filter(player => !player.bot);
    const names = list => list.map(player => player.name).join('、');
    const skipped = people.filter(player => player.skipped);
    const note = skipped.length ? this.i18n.t('cutscene.skipped', { names: names(skipped) }) : '';
    let hint = this.i18n.t(this._me?.skipped ? 'cutscene.voted' : 'cutscene.skip');
    if (this.ended) {
      const watching = people.filter(player => player.id !== this.room.you && !player.away && !player.skipped && !player.watched);
      hint = watching.length ? this.i18n.t('cutscene.waiting', { names: names(watching) }) : '';
    }
    this.overlay.setSkipText(hint, note);
  }
}
