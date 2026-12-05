import { RunEntrance } from '../game/GameplayLifecycle.js';
import { ContinueScreen } from '../ui/hud/ContinueScreen.js';
import { FirstInputTrigger } from './FirstInputTrigger.js';

/**
 * How a single-player run begins (Strategy): the start screen it shows, and what happens once it
 * is built. A RunStart with no screen leaves the run its usual one, the main menu.
 */
export class RunStart {
  /** @param {((doc: Document) => object)|null} [screen]  builds the start screen, or null for the main menu */
  constructor(screen = null) {
    this.screen = screen;
  }

  /** The start screen for a new run, or null for the main menu. */
  lobbyScreen(doc) {
    return this.screen?.(doc) ?? null;
  }

  /** The screen of a run that begins with what the player carried in from the previous level: 「點一下繼續」. */
  continueScreen(doc) {
    return new ContinueScreen(doc);
  }

  /** The run is built and its start screen is up. */
  opened(app) {}
}

/**
 * A chapter's start, chosen in the menu or reached by winning the chapter before: its start screen (name and goal)
 * shows even when the player carries things in from the chapter before.
 */
export class ChapterStart extends RunStart {
  continueScreen(doc) {
    return this.lobbyScreen(doc);
  }
}

/**
 * The chapter a player reaches by winning the one before (G42): no start screen to click. Its
 * screen (the chapter's title card) blocks nothing, and the first key or mouse press anywhere
 * takes the mouse, which starts the run the usual way (lock, then mode.start()). Escape does not.
 */
export class ChainStart extends ChapterStart {
  /**
   * @param {((doc: Document) => object)|null} [screen]  builds the title card
   * @param {{target?: object}} [options]  where key and mouse presses are heard (window)
   */
  constructor(screen = null, { target = globalThis.window } = {}) {
    super(screen);
    this.target = target;
    this.trigger = null;
  }

  opened(app) {
    this.trigger?.dispose();
    this.trigger = new FirstInputTrigger(this.target, () => app.player.requestLock(), {
      done: () => app.player.locked || app.game?.state !== 'lobby',
    });
  }
}

/**
 * 「重新開始」: the same level again, with no menu in between. The request came from a click or a
 * key, so the mouse is asked for at once and the game begins as soon as the browser gives it; a
 * browser that wants another click gets the start screen, where one click begins.
 */
export class RetryStart extends RunStart {
  opened(app) {
    app.player.requestLock();
  }
}

/** Which RunStart each RunEntrance uses (registry); an entrance nobody registered gets the main menu's. */
export class RunStarts {
  #starts = new Map();

  register(entrance, start) {
    this.#starts.set(entrance, start);
    return this;
  }

  for(entrance) {
    return this.#starts.get(entrance) ?? this.#starts.get(RunEntrance.MENU) ?? new RunStart();
  }
}
