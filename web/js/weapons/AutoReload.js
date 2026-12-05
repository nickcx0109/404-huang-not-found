import { EVENTS } from '../game/events.js';

/**
 * Starts a reload by itself when a shot empties the magazine, so nobody has to press R.
 *
 * Listens to WEAPON_FIRED. When the shot left `ammo` at 0 and there is still `reserve` (an endless
 * reserve counts), it asks for the reload with RELOAD_REQUESTED; the session decides whether the owner
 * can reload right now (alive, game running), and the weapon itself starts the right kind of reload
 * (a whole magazine, or round by round). Melee weapons report no ammunition, so they never trigger it.
 * Shots a client only predicted (`predicted: true`, online) are skipped: the server runs its own
 * AutoReload and the client sees that reload start, so the request is not sent twice.
 */
export class AutoReload {
  /** @param {EventBus} events */
  constructor(events) {
    this.events = events;
    this._unsubscribe = events.on(EVENTS.WEAPON_FIRED, shot => this._onFired(shot));
  }

  _onFired({ ownerId, ammo, reserve, predicted }) {
    if (predicted || ammo !== 0 || reserve === null || reserve === undefined || reserve <= 0) return;
    this.events.emit(EVENTS.RELOAD_REQUESTED, { ownerId });
  }

  dispose() {
    this._unsubscribe();
    this._unsubscribe = () => {};
  }
}
