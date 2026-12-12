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

  /** True when the run opens on the main menu, so the menu's music plays until the game starts; false plays the level's at once. */
  get menuMusic() {
    return true;
  }

  /** The screen of a run that begins with what the player carried in from the previous level: 「點一下繼續」. */
  continueScreen(doc) {
    return new ContinueScreen(doc);
  }

  /** The run is built and its start screen is up. */
  opened(app) {}
}

/**
 * A chapter's or floor's start, whether chosen in the menu, reached by winning the one before, or walked into (G108):
 * no start screen to click. The level is on screen at once with its goal line in the corner, and the first key or mouse
 * press anywhere takes the mouse (the browser wants one gesture for it), which starts the run the usual way (lock, then
 * mode.start()). Escape does not. Its screen (QuietStart, G111) shows nothing and blocks nothing; it is the same even
 * when the player carries things in from the level before.
 */
export class ChapterStart extends RunStart {
  /**
   * @param {((doc: Document) => object)|null} [screen]  builds the hint widget
   * @param {{target?: object}} [options]  where key and mouse presses are heard (window)
   */
  constructor(screen = null, { target = globalThis.window } = {}) {
    super(screen);
    this.target = target;
    this.trigger = null;
  }

  continueScreen(doc) {
    return this.lobbyScreen(doc);
  }

  /** The level is on screen from the start, so its music plays from the start too (B51). */
  get menuMusic() {
    return false;
  }

  opened(app) {
    this.trigger?.dispose();
    this.trigger = null;
    if (!this.target) return;
    this.trigger = new FirstInputTrigger(this.target, () => app.player.requestLock(), {
      done: () => app.player.locked || app.game?.state !== 'lobby',
    });
  }
}

/**
 * 「重新開始」: the same level again, with no menu in between. The request came from a click or a
 * key, so the mouse is asked for at once and the game begins as soon as the browser gives it; a
 * browser that wants another click gets the first key or click (ChapterStart), as on any chapter start.
 */
export class RetryStart extends ChapterStart {
  opened(app) {
    app.player.requestLock();
    super.opened(app);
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
