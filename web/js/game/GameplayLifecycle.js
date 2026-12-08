import { EVENTS } from './events.js';

/** How a new run is entered; createRun gets one of these and picks its start screen by it. */
export const RunEntrance = Object.freeze({
  /** The page's first run: the main menu, or the start screen of the chapter the player chose. */
  FIRST: 'first',
  /** 「重新開始」 on the result screen: a new run at once, no menu, no cutscene (the story starts over, G106). */
  RETRY: 'retry',
  /** 「回到主畫面」: a fresh run behind the main menu. */
  MENU: 'menu',
});

/** Which request on the result screen enters the next run how. */
export const RESULT_ROUTES = Object.freeze(new Map([
  [EVENTS.RESTART_REQUESTED, RunEntrance.RETRY],
  [EVENTS.MENU_REQUESTED, RunEntrance.MENU],
]));

/**
 * Owns the single-player run: builds it, and on a request from the result screen throws it away
 * and builds a fresh one. The requests and how each enters the next run are a table (routes), so
 * a new way on is one more entry, not another branch here. Requests while the run is still going
 * (session.canRestart false) are ignored.
 */
export class GameplayLifecycle {
  /**
   * @param {EventBus} events
   * @param {(entrance: string) => {session: object, dispose: () => void}} createRun  builds a run; entrance is a RunEntrance
   * @param {Map<string, string>} [routes]  event name -> RunEntrance
   * @param {(entrance: string) => boolean} [leave]  asked before a requested run is built: true when the page
   *   goes somewhere else instead (「重新開始」 on a later chapter loads the first one), so the run here stays as it is
   */
  constructor(events, createRun, routes = RESULT_ROUTES, leave = () => false) {
    this.createRun = createRun;
    this.leave = leave;
    this.current = null;
    this.disposed = false;
    this.unsubscribe = [...routes].map(([event, entrance]) => events.on(event, () => {
      if (this.current?.session.canRestart) this.enter(entrance);
    }));
    this.restart(RunEntrance.FIRST);
  }

  /**
   * A way on the player asked for (the result screen, the pause menu): the page may leave for it instead of
   * building a run here.
   * @returns {object|null} the new run's session, or null when the page is leaving
   */
  enter(entrance) {
    if (this.disposed || this.leave(entrance)) return null;
    return this.restart(entrance);
  }

  /** Builds a fresh run at once, whatever the state of the current one. */
  restart(entrance = RunEntrance.MENU) {
    if (this.disposed) return null;
    this.current?.dispose();
    this.current = null;
    this.current = this.createRun(entrance);
    return this.current.session;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsubscribe of this.unsubscribe) unsubscribe();
    this.current?.dispose();
    this.current = null;
  }
}
