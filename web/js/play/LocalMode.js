import { GameMode } from '../game/modes/GameMode.js';
import { GameplayLifecycle } from '../game/GameplayLifecycle.js';
import { createGameplayRun } from './installGameplay.js';
import { CarryOverState } from '../game/CarryOverState.js';
import { RunStarts } from './RunStarts.js';
import { ChapterAdvance } from '../level/ChapterAdvance.js';
import { CarryOverStore } from '../level/CarryOverStore.js';

/**
 * Single player: the GameSession runs in this page, exactly as before online play existed.
 * The run (session, HUD, views, audio, first-person weapon) is built by createGameplayRun and
 * rebuilt in place by GameplayLifecycle when the result screen asks; `app.game` stays the running
 * session. How each new run begins (its start screen) comes from RunStarts, by RunEntrance.
 */
export class LocalMode extends GameMode {
  /**
   * @param {App} app
   * @param {RunStarts} [starts]  how the first run, a retry and a run behind the menu begin
   * @param {CarryOverState|null} [arrival]  what the player brought from the previous level; only the
   *   first run gets it, a restart starts fresh
   */
  constructor(app, starts = new RunStarts(), arrival = null) {
    super();
    this.app = app;
    let carryOver = arrival;
    this.lifecycle = new GameplayLifecycle(app.events, entrance => {
      const start = starts.for(entrance);
      const run = createGameplayRun(app, {
        lobbyScreen: doc => start.lobbyScreen(doc), carryOver, continueScreen: doc => start.continueScreen(doc),
      });
      carryOver = null;
      start.opened(app);
      return run;
    });
    // Winning a chapter goes straight on to the next one (only on a page that knows the story's chapters).
    const chapters = app.chapters;
    this.advance = chapters ? new ChapterAdvance({
      events: app.events, level: app.level.name, progression: chapters.progression, launcher: chapters.launcher,
      intermission: chapters.intermission,
      store: new CarryOverStore(), capture: () => this.carryOver(),
    }) : null;
  }

  get session() {
    return this.app.game;
  }

  get canMove() {
    return this.app.game.canMove;
  }

  get canRestart() {
    // not while the cutscene to the next chapter plays: Enter there must not restart the run underneath it
    return this.app.game.canRestart && !this.advance?.leaving;
  }

  start() {
    this.app.game.start();
  }

  /** Restarts at once, whatever the state (debug only; the result screen goes through RESTART). */
  restart() {
    return this.lifecycle.restart();
  }

  frame(dt, locked) {
    if (!locked) return; // Esc pauses the game clock
    const app = this.app;
    app.combat.update(dt);
    app.game.update(dt);
    app.hud.updateGame(dt, app.game);
    // Views that move every frame (thrown objects, fire, ammo boxes); set up by createGameplayRun.
    for (const view of app.gameViews ?? []) view.update(dt);
  }

  blocksLevelFlow() {
    const game = this.app.game;
    const local = game.context.players[0];
    return !game.canMove || !local?.damageable.alive || Boolean(game.revives.targetFor(local));
  }

  carryOver() {
    return CarryOverState.capture(this.app.game.context.players[0]);
  }

  dispose() {
    this.advance?.dispose();
    this.lifecycle.dispose();
    this.app.game = null;
  }
}
