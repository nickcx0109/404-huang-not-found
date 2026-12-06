import { GameMode } from '../game/modes/GameMode.js';
import { GameplayLifecycle } from '../game/GameplayLifecycle.js';
import { createGameplayRun } from './installGameplay.js';
import { CarryOverState } from '../game/CarryOverState.js';
import { RunStarts } from './RunStarts.js';
import { ChapterAdvance } from '../level/ChapterAdvance.js';
import { CarryOverStore } from '../level/CarryOverStore.js';
import { travelTo } from '../level/travelTo.js';
import { PauseExits } from '../game/PauseExits.js';
import { StoryCues } from '../game/story/StoryCues.js';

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
   * @param {object|null} [objectiveCarry]  what the previous level's objective carried
   *   (Objective.carryState); the same: only the first run continues it
   */
  constructor(app, starts = new RunStarts(), arrival = null, objectiveCarry = null) {
    super();
    this.app = app;
    /** Loads another level of the chapter, the way a level exit does. */
    this.travel = target => travelTo(app, target, app.level.name);
    let carryOver = arrival;
    let arrivedWith = objectiveCarry;
    /** What the running session's objective was handed; kept for a level whose objective carries nothing itself. */
    this._objectiveCarry = null;
    this.lifecycle = new GameplayLifecycle(app.events, entrance => {
      const start = starts.for(entrance);
      const run = createGameplayRun(app, {
        lobbyScreen: doc => start.lobbyScreen(doc), carryOver, continueScreen: doc => start.continueScreen(doc),
        objectiveCarry: arrivedWith,
      });
      this._objectiveCarry = arrivedWith;
      carryOver = null;
      arrivedWith = null;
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
    // The roof's two cutscenes (the boss comes up; the story is won): each plays once while the game stands still.
    this.story = StoryCues.inPage({
      events: app.events,
      finale: () => Boolean(app.game?.objective?.finale),
      release: () => { if (document.pointerLockElement) document.exitPointerLock(); },
    });
    // The pause menu's 「重新開始」／「回到主畫面」 leave a run that is still going; not while the next chapter's cutscene plays.
    this.pauseExits = new PauseExits(app.events, this.lifecycle, { allowed: () => !this.advance?.leaving && !this.story.holding });
  }

  get session() {
    return this.app.game;
  }

  get canMove() {
    return this.app.game.canMove;
  }

  get canRestart() {
    // not while a cutscene plays (the next chapter's, the ending): Enter there must not restart the run underneath it
    return this.app.game.canRestart && !this.advance?.leaving && !this.story.holding;
  }

  start() {
    this.app.game.start();
  }

  /** Restarts at once, whatever the state (debug only; the result screen goes through RESTART). */
  restart() {
    return this.lifecycle.restart();
  }

  frame(dt, locked) {
    if (!locked || this.story.holding) return; // Esc pauses the game clock; so does a cutscene
    const app = this.app;
    app.combat.update(dt);
    app.game.update(dt);
    const departure = app.game.objective?.takeDeparture?.() ?? null;
    if (departure) this.travel(departure.target);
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

  /** The objective's own state; on a level whose objective has none (the roof), what it arrived with passes through. */
  objectiveCarry() {
    return this.app.game.objective?.carryState?.() ?? this._objectiveCarry;
  }

  dispose() {
    this.story.dispose();
    this.pauseExits.dispose();
    this.advance?.dispose();
    this.lifecycle.dispose();
    this.app.game = null;
  }
}
