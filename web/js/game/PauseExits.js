import { EVENTS } from './events.js';
import { RunEntrance } from './GameplayLifecycle.js';

/** Which pause-menu request enters the next run how. */
export const PAUSE_ROUTES = Object.freeze(new Map([
  [EVENTS.PAUSE_RESTART_REQUESTED, RunEntrance.RETRY],
  [EVENTS.PAUSE_MENU_REQUESTED, RunEntrance.MENU],
]));

/**
 * Lets the pause menu leave a single-player run that is still going. Unlike the result screen's
 * routes in GameplayLifecycle it has no canRestart guard: that is the point of these exits.
 * `allowed` lets the owner veto a request (not while the next chapter's cutscene plays).
 */
export class PauseExits {
  /**
   * @param {EventBus} events
   * @param {{restart: (entrance: string) => unknown}} lifecycle
   */
  constructor(events, lifecycle, { routes = PAUSE_ROUTES, allowed = () => true } = {}) {
    this.disposed = false;
    this.unsubscribe = [...routes].map(([event, entrance]) => events.on(event, () => {
      if (!this.disposed && allowed()) lifecycle.restart(entrance);
    }));
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.unsubscribe = [];
  }
}
