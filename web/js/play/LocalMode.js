import { GameMode } from '../game/modes/GameMode.js';
import { GameplayLifecycle, RunEntrance, RESULT_ROUTES } from '../game/GameplayLifecycle.js';
import { createGameplayRun } from './installGameplay.js';
import { CarryOverState } from '../game/CarryOverState.js';
import { RunStarts } from './RunStarts.js';
import { ChapterAdvance } from '../level/ChapterAdvance.js';
import { StoryRestart } from '../level/StoryRestart.js';
import { forgetClearedBlocks } from '../level/installLevelFlow.js';
import { CarryOverStore } from '../level/CarryOverStore.js';
import { TeammateCarryStore } from '../level/TeammateCarryStore.js';
import { PartyCarryStore } from '../level/PartyCarryStore.js';
import { RunStatsStore } from '../level/RunStatsStore.js';
import { GroundMemory } from '../pickups/GroundMemory.js';
import { travelTo } from '../level/travelTo.js';
import { PauseExits } from '../game/PauseExits.js';
import { StoryCues } from '../game/story/StoryCues.js';
import { TeamTravel } from '../game/TeamTravel.js';
import { TeamCarry } from '../game/TeamCarry.js';
import { SquadCommands } from './SquadCommands.js';
import { ReviveFirstPrompt } from '../game/ReviveFirstPrompt.js';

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
   * @param {(CarryOverState|null)[]|null} [teammateCarry]  what the AI teammates brought from the previous
   *   level (G70b); only the first run gets it
   * @param {RunTally|null} [runTally]  the run's stats from the floors and chapters before (G98); only the first
   *   run goes on from them, a restart counts from zero
   * @param {string|null} [arrivedFrom]  the level the person walked in from (the URL's `from`); the AI
   *   teammates of the first run join them at the exit when it starts
   * @param {GroundMemory|null} [groundArrival]  what lay on the ground of the floors already left (B45); only the first
   *   run gets it, a restart deals every floor afresh
   */
  constructor(app, starts = new RunStarts(), arrival = null, objectiveCarry = null, arrivedFrom = null, teammateCarry = null,
    runTally = null, groundArrival = null) {
    super();
    this.app = app;
    /** The first run opens with the person on an exit marker: the AIs stand there too once it starts (start()). */
    this._arrived = Boolean(arrivedFrom);
    this._flowHooked = false;
    /** Loads another level of the chapter, the way a level exit does. */
    this.travel = target => travelTo(app, target, app.level.name);
    let carryOver = arrival;
    let arrivedWith = objectiveCarry;
    let matesArrival = teammateCarry;
    let tallyArrival = runTally;
    let groundsArrival = groundArrival;
    /** The running run's GroundMemory: what it arrived with, or a fresh one; this floor is added when the team leaves. */
    this.grounds = new GroundMemory();
    /** What the running session's objective was handed; kept for a level whose objective carries nothing itself. */
    this._objectiveCarry = null;
    /** Ways on that load another page instead of building a run here, by RunEntrance (filled in below). */
    this.departures = new Map();
    this.lifecycle = new GameplayLifecycle(app.events, entrance => {
      const start = starts.for(entrance);
      this.grounds = groundsArrival ?? new GroundMemory();
      groundsArrival = null; // a restart deals every floor afresh
      const run = createGameplayRun(app, {
        grounds: this.grounds,
        lobbyScreen: doc => start.lobbyScreen(doc), carryOver, continueScreen: doc => start.continueScreen(doc),
        menuMusic: start.menuMusic,
        objectiveCarry: arrivedWith, teammateCarry: matesArrival, runTally: tallyArrival,
        // A win that leads on to the next chapter shows no result screen: its cutscene plays straight away (G84).
        leadsOn: () => this.advance?.leadsOn === true,
      });
      this._objectiveCarry = arrivedWith;
      carryOver = null;
      arrivedWith = null;
      matesArrival = null;
      tallyArrival = null; // a restart is a new run: its stats start from zero
      start.opened(app);
      return run;
    }, RESULT_ROUTES, entrance => this.departures.get(entrance)?.leave() ?? false);
    // Winning a chapter goes straight on to the next one (only on a page that knows the story's chapters).
    const chapters = app.chapters;
    this.advance = chapters ? new ChapterAdvance({
      events: app.events, level: app.level.name, progression: chapters.progression, launcher: chapters.launcher,
      intermission: chapters.intermission,
      // Everyone comes along; the fallen arrive in the next chapter revived (G120).
      store: new PartyCarryStore(new CarryOverStore(), new TeammateCarryStore(),
        () => this.squad?.carry({ newChapter: true }) ?? []),
      capture: () => this.chapterCarry(),
      runStats: { save: level => new RunStatsStore().save(level, this.runStats()) },
    }) : null;
    // 「重新開始」 starts the story over (G106): from a later level the page loads the first chapter, with nothing kept.
    if (chapters) {
      this.departures.set(RunEntrance.RETRY, new StoryRestart({
        progression: chapters.progression, currentLevel: app.level.name, launcher: chapters.launcher, forget: forgetClearedBlocks,
      }));
    }
    // The roof's two cutscenes (the boss comes up; the story is won): each plays once while the game stands still.
    this.story = StoryCues.inPage({
      events: app.events,
      finale: () => Boolean(app.game?.objective?.finale),
      release: () => { if (document.pointerLockElement) document.exitPointerLock(); },
    });
    // The pause menu's 「重新開始」／「回到主畫面」 leave a run that is still going; not while the next chapter's cutscene plays.
    this.pauseExits = new PauseExits(app.events, this.lifecycle, { allowed: () => !this.advance?.leaving && !this.story.holding });
    this.reviveFirst = new ReviveFirstPrompt(app.events);
    // G, T and V to the AI teammates: the same vetoes as the pause menu's exits.
    this.squadCommands = new SquadCommands(app.events, {
      squad: () => this.squad, session: () => app.game,
      allowed: () => !this.advance?.leaving && !this.story.holding,
      // V (G81) points with the camera as it is now, the way a shot does (PlayerCombat.updateAim writes ctx.aim).
      aim: () => {
        app.combat?.updateAim();
        return app.game?.context.aim ?? null;
      },
    });
  }

  get session() {
    return this.app.game;
  }

  /** The run's AI teammates (LocalSquad); empty when the person plays alone. */
  get squad() {
    return this.lifecycle.current?.squad ?? null;
  }

  get canMove() {
    return this.app.game.canMove;
  }

  get canRestart() {
    // not while a cutscene plays (the next chapter's, the ending): Enter there must not restart the run underneath it
    return this.app.game.canRestart && !this.advance?.leaving && !this.story.holding;
  }

  /** True while a cutscene plays over the game (the next chapter's after a win, the boss, the ending): the game music makes way. */
  get cutscenePlaying() {
    return Boolean(this.advance?.leaving) || this.story.holding;
  }

  start() {
    const squad = this.squad;
    if (this._arrived) squad?.arriveAt(this.app.player);
    this._arrived = false;
    this._watchBarricades(squad);
    this.app.game.start();
  }

  /**
   * installLevelFlow runs after the first run is built, so its remembered barricades are already gone and its
   * flow is not known yet when the run is made: hook it on the first start. A cleared barricade opens the way
   * for the path search of the zombies and the AIs (LocalSquad#invalidatePaths, seated or not).
   */
  _watchBarricades(squad) {
    const flow = this.app.flow?.flow;
    if (!flow || this._flowHooked) return;
    this._flowHooked = true;
    const previous = flow.onCleared;
    flow.onCleared = box => {
      previous?.(box);
      this.squad?.invalidatePaths();
    };
    squad?.invalidatePaths();
  }

  /** Restarts at once, whatever the state (debug only; the result screen goes through RESTART). */
  restart() {
    return this.lifecycle.restart();
  }

  frame(dt, locked) {
    if (!locked || this.story.holding) return; // Esc pauses the game clock; so does a cutscene
    const app = this.app;
    // Before combat.update: an AI's shot writes the shared aim (ctx.aim), and the person's own aim must be written
    // last so game.update sees it, as it always did.
    this.squad?.step(dt);
    app.combat.update(dt);
    app.game.update(dt);
    const departure = app.game.objective?.takeDeparture?.() ?? null;
    const canLeave = TeamTravel.canLeave(app.game.context.players);
    if (departure && canLeave) this.travel(departure.target);
    // An exit or a lift that does nothing only because an AI teammate is down says so (G74).
    this.reviveFirst.update(dt, app.game, { waitingExit: app.flow?.flow.waitingExit() ?? false, refused: Boolean(departure) && !canLeave });
    app.hud.updateGame(dt, app.game);
    // Views that move every frame (thrown objects, fire, ammo boxes); set up by createGameplayRun.
    for (const view of app.gameViews ?? []) view.update(dt);
  }

  blocksLevelFlow() {
    const game = this.app.game;
    const local = game.context.players[0];
    return !game.canMove || !local?.damageable.alive || Boolean(game.revives.targetFor(local))
      || !TeamTravel.canLeave(game.context.players);
  }

  /** The person for the next chapter: a downed one arrives revived (G120). */
  chapterCarry() {
    return TeamCarry.chapterArrival(this.app.game.context.players[0]);
  }

  carryOver() {
    return CarryOverState.capture(this.app.game.context.players[0]);
  }

  /** The AI teammates' own state, for the level flow (G70b); null when there are none. Everyone is alive when this is asked. */
  teammateCarry() {
    const states = this.squad?.carry({ newChapter: false }) ?? [];
    return states.length > 0 ? states : null;
  }

  /** The whole run's stats so far (a RunTally, G98), for the next floor or chapter. */
  runStats() {
    return this.app.game.carryStats();
  }

  /** What lies on the ground of every floor left so far, this one as it is now (B45). */
  groundCarry() {
    return this.grounds.remember(this.app.game).toJSON();
  }

  /** The objective's own state; on a level whose objective has none (the roof), what it arrived with passes through. */
  objectiveCarry() {
    return this.app.game.objective?.carryState?.() ?? this._objectiveCarry;
  }

  dispose() {
    this.story.dispose();
    this.pauseExits.dispose();
    this.squadCommands.dispose();
    this.reviveFirst.dispose();
    this.advance?.dispose();
    this.lifecycle.dispose();
    this.app.game = null;
  }
}
