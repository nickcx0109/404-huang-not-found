import { TeamTravel } from '../../web/js/game/TeamTravel.js';
import { TeamCarry } from '../../web/js/game/TeamCarry.js';
import { GroundMemory } from '../../web/js/pickups/GroundMemory.js';
import { RoomLevelFlow } from './RoomLevelFlow.js';
import { createWeaponCatalog } from '../../web/js/game/createSession.js';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RoomGame } from '../rooms/RoomGame.js';
import { SHIPPED_LEVELS_DIR } from '../rooms/LevelCatalog.js';
import { createSession } from '../../web/js/game/createSession.js';
import { RemoteController } from './RemoteController.js';
import { InputThrottle } from './InputThrottle.js';
import { EnemyHistory } from './EnemyHistory.js';
import { ShotRewind } from './ShotRewind.js';
import { SnapshotWriter } from './SnapshotWriter.js';
import { EventRelay } from './EventRelay.js';
import { ActionRegistry } from './actions/ActionRegistry.js';
import { ChapterProgression } from '../../web/js/level/ChapterProgression.js';
import { StartGrace } from './StartGrace.js';
import { BotSquad } from './BotSquad.js';
import { RoomSquadOrder } from './RoomSquadOrder.js';

/** Simulation step and snapshot period (docs/tech/NETWORK.md, 手感 5). */
export const STEP_SECONDS = 1 / 30;
export const SNAPSHOT_SECONDS = 1 / 20;
/** A stalled ticker catches up at most this many steps at once, then drops the rest. */
export const MAX_CATCH_UP_STEPS = 5;
const EPSILON = 1e-9;

/** Reads web/levels/<name>.json; `directory` lets tests point elsewhere. */
export function levelFileLoader(directory = SHIPPED_LEVELS_DIR) {
  return name => JSON.parse(readFileSync(join(directory, `${name}.json`), 'utf8'));
}

/**
 * The game a playing Room runs: the same GameSession as single player (built by createSession),
 * stepped 30 times a second, with one RemoteController per member and 20 snapshots a second.
 * One instance per room (RoomServer's `createGame` builds a new one for every room).
 */
export class SessionRoomGame extends RoomGame {
  /**
   * @param {object} [options]
   * @param {(level: string) => object} [options.loadLevel]  parsed level JSON by name
   * @param {() => number} [options.now]  server clock in ms, the same one `pong` reports
   * @param {object} [options.sessionOptions]  passed to createSession (difficulty, rng, ...)
   * @param {number} [options.startGraceSeconds]  seconds without zombies after each start or level change; 0 (tests) means none
   * @param {object} [options.bots]  how the room's AI seats play (BotSquad options: skill, randomFor, pathFinder,
   *   searchesPerStep, maxSightChecks, createBrain)
   */
  constructor({
    loadLevel = levelFileLoader(), now = () => Date.now(), sessionOptions = {},
    actions = ActionRegistry.standard(), writer = new SnapshotWriter(), relay = new EventRelay(),
    history = new EnemyHistory(), progression = new ChapterProgression(), startGraceSeconds = 0, bots = {},
  } = {}) {
    super();
    this.loadLevel = loadLevel;
    this.now = now;
    this.sessionOptions = sessionOptions;
    this.actions = actions;
    this.writer = writer;
    this.relay = relay;
    this.history = history;
    this.startGraceSeconds = startGraceSeconds;
    this.botOptions = bots;
    /** The AI seats' BotSquad (G51), or null while the room has none running. */
    this.squad = null;
    /** What the people told the AI seats (G79, follow me / hold here); a fresh one (follow) for every start. */
    this.squadOrder = new RoomSquadOrder();
    /** The running level's start grace (StartGrace), or null. */
    this.grace = null;
    /** Which chapter follows the one being played (「下一章」). */
    this.progression = progression;
    this.rewind = new ShotRewind(history);
    this.session = null;
    this.cleared = new Set();
    /** What the previous level's objective carried (Objective.carryState), kept while the team stays in the chapter. */
    this.objectiveCarry = null;
    /** What lies on the ground of the chapter's floors the team has left (B45), put back when it walks in again. */
    this.grounds = new GroundMemory();
    this.pendingLevel = null;
    /** Set once the won chapter tried to lead on, so a failed load is not retried every step. */
    this.advanceTried = false;
    /** Seats whose page still shows the previous level: ignored until they rejoin on a new connection. */
    this.reloading = new Set();
    this.controllers = new Map();
    /** One InputThrottle per player in front of their controller (G8n). */
    this.inputs = new Map();
    this.tickCount = 0;
    this._accumulator = 0;
    this._sinceSnapshot = 0;
  }

  /** Lost or won: the session shows its result screen and the team may regroup. */
  get finished() {
    return this.session?.canRestart === true;
  }

  /**
   * A team that regroups retries its selected story start, with every barricade standing again.
   * A level outside the story is played again where it is.
   */
  startOver(room) {
    this.cleared = new Set();
    const first = this.progression.first();
    return first && this.progression.chapterOf(room.level) ? (room.startLevel ?? first.level) : room.level;
  }

  start(room) {
    const level = this.loadLevel(room.level);
    const spawns = level?.spawns?.players;
    if (!Array.isArray(spawns) || spawns.length === 0) throw new Error(`Level ${room.level} has no player spawns`);
    const now = this.now();
    const controllers = new Map();
    const players = room.players.map(({ id, name }, order) => {
      const spawn = spawns[Math.min(this.slotOf(id, order), spawns.length - 1)];
      const controller = new RemoteController({ x: spawn.x, z: spawn.z, yaw: (spawn.yaw ?? 0) * Math.PI / 180 }, { now });
      controllers.set(id, controller);
      return { id, name, controller };
    });
    const session = createSession(level, { ...this.sessionOptions, players });
    this.grace = new StartGrace(this.startGraceSeconds).install(session);
    for (const [id, controller] of controllers) controller.attach(session, id);
    this.session = session;
    this.controllers = controllers;
    // A team that regrouped starts over: nothing is pending, every page is on the level it starts on.
    this.pendingLevel = null;
    this.objectiveCarry = null;
    this.grounds = new GroundMemory();
    this.advanceTried = false;
    this.reloading = new Set();
    this.inputs = new Map([...controllers].map(([id, controller]) => [id, new InputThrottle(controller)]));
    this.relay.attach(session.context.events, message => room.broadcast(message));
    this.levelFlow = new RoomLevelFlow(session, controllers, this.cleared,
      (target, from) => { this.pendingLevel ??= { target, from }; }, this.now);
    this.levelFlow.notify = message => room.broadcast(message);
    this.squad?.dispose();
    // A start, a regroup or a new level: the AI seats follow again, as on a new single-player page.
    this.squadOrder = new RoomSquadOrder();
    this.squad = BotSquad.forRoom(room, session, controllers, this.squadOrder.botOptions(this.botOptionsFor(room)));
    this.squad.connect(this._botLink(room));
    session.start();
    return true;
  }

  /**
   * The BotSquad options for `room`: the game's own, with the skill the room's host chose (room.botSkill, G80).
   * A room that says none (the simulator's stand-in) keeps the game's `bots.skill`.
   */
  botOptionsFor(room) {
    return typeof room.botSkill === 'string' ? { ...this.botOptions, skill: room.botSkill } : this.botOptions;
  }

  /** Where the AI seats send their `input` / `action`: the same entry points a browser's messages come in by. */
  _botLink(room) {
    return {
      input: (id, message) => this.input(room, id, message),
      action: (id, message) => this.action(room, id, message),
      now: () => this.now(),
    };
  }

  /** Spawn index for a player id: p1 → 0, p2 → 1, ...; join order for any other id. */
  slotOf(id, order) {
    const match = /^p(\d+)$/.exec(id);
    return match ? Math.max(0, Number(match[1]) - 1) : order;
  }

  tick(room, dt) {
    if (!this.session) return;
    this._accumulator += dt;
    let steps = Math.floor((this._accumulator + EPSILON) / STEP_SECONDS);
    this._accumulator = Math.max(0, this._accumulator - steps * STEP_SECONDS);
    if (steps > MAX_CATCH_UP_STEPS) {
      steps = MAX_CATCH_UP_STEPS;
      this._accumulator = 0;
    }
    const now = this.now();
    // Inputs that came too fast were held back; the newest of each player's lands before the step.
    for (const throttle of this.inputs.values()) throttle.flush(now);
    for (let step = 0; step < steps; step++) {
      // Steps that catch up are spread back over the time they stand for, one step apart.
      this.step(room, now - (steps - 1 - step) * STEP_SECONDS * 1000);
    }
  }

  /** One fixed simulation step, recorded for shot rewind; sends snapshots when one is due. */
  step(room, time) {
    // The AI seats send their input first, then the world moves, as a browser's input arrives before a step.
    this.squad?.update(STEP_SECONDS);
    this.session.update(STEP_SECONDS);
    // A won chapter leads on at once; on the last one (or if the next fails to load) the result screen stays.
    if (this.session.state === 'victory' && !this.advanceTried) {
      this.advanceTried = true;
      if (this.nextChapter(room)) return;
    }
    this.levelFlow.update(STEP_SECONDS, room);
    // An objective may send the whole team on (the elevator); the block below moves them like a level exit does.
    const departure = this.session.objective?.takeDeparture?.() ?? null;
    if (departure) this.pendingLevel ??= { target: departure.target, from: room.level };
    if (this.pendingLevel) {
      const next = this.pendingLevel;
      this.pendingLevel = null;
      if (!this.changeLevel(room, next)) {
        for (const flow of this.levelFlow.flows.values()) {
          flow.cancelDeparture();
        }
      }
    }
    this.tickCount++;
    this.history.record(time, this.session.context.enemies);
    this._sinceSnapshot += STEP_SECONDS;
    if (this._sinceSnapshot + EPSILON >= SNAPSHOT_SECONDS) {
      this._sinceSnapshot -= SNAPSHOT_SECONDS;
      this.sendSnapshots(room, time);
    }
  }

  sendSnapshots(room, time) {
    const frame = this.writer.frame(this.session, { tick: this.tickCount, time });
    frame.level = room.level;
    // The first seconds of a run bring no zombies (StartGrace); the browsers count them down.
    const grace = this.grace?.secondsLeft(this.session) ?? 0;
    if (grace > 0) frame.grace = grace;
    frame.cleared = [...this.cleared].filter(key => key.startsWith(this.session.context.level.name + ':'));

    for (const [id, controller] of this.controllers) {
      if (this.squad?.has(id)) continue; // an AI seat has no screen
      room.sendTo(id, { ...this.writer.forViewer(frame, controller.ack), flow: this.levelFlow.status.get(id) ?? null });
    }
  }

  /**
   * After a won chapter the team goes straight on to the next chapter's first level. Who is standing keeps
   * what they carry; a player who was down or dead when the chapter was won arrives as if revived, with REVIVE_HEALTH.
   * @returns {boolean} false unless the game was won and there is a next chapter that loaded
   */
  nextChapter(room) {
    if (this.session?.state !== 'victory') return false;
    const next = this.progression.next(room.level);
    if (!next) return false;
    return this.changeLevel(room, { target: next.level, from: null }, { freshFallen: true });
  }

  /**
   * Prepare the destination before replacing the live run; a failed load leaves this room intact.
   * Moving between floors needs everyone alive (`freshFallen` false); `freshFallen` true means a new
   * chapter: the fallen come along and arrive as if revived, with REVIVE_HEALTH.
   */
  changeLevel(room, { target, from }, { freshFallen = false } = {}) {
    const players = this.session.context.players;
    if (!freshFallen && !TeamTravel.canLeave(players)) return false;
    let next;
    // What the objective carries (the fuel run); a level whose objective has none passes on what it was handed.
    const objectiveCarry = this.session.objective?.carryState?.() ?? this.objectiveCarry;
    // The floor being left is written down (B45); a new chapter starts with every floor dealt afresh.
    const grounds = freshFallen ? new GroundMemory() : GroundMemory.fromJSON(this.grounds.toJSON()).remember(this.session);
    try {
      const level = this.loadLevel(target);
      const carry = TeamCarry.capture(players, { newChapter: freshFallen });
      next = new SessionRoomGame({ loadLevel: () => level, now: this.now, sessionOptions: this.sessionOptions, progression: this.progression, startGraceSeconds: this.startGraceSeconds, bots: this.botOptions });
      next.cleared = this.cleared;
      next.start({ level: target, players: room.players, botSkill: room.botSkill, broadcast: () => {} });
      next.levelFlow.arriveFrom(from);
      const catalog = createWeaponCatalog();
      for (const player of next.session.context.players) carry.get(player.id)?.applyTo(player, id => catalog.create(id));
      if (objectiveCarry) next.session.objective.restoreCarry?.(objectiveCarry, next.session);
      grounds.restore(next.session);
      // The result screens count the whole run (G98): the next floor or chapter goes on from this one's numbers.
      next.session.continueStats(this.session.carryStats());
    } catch (error) {
      next?.end();
      room.broadcast({ t: 'error', code: 'level-failed' });
      return false;
    }
    this.relay.detach();
    this.session.dispose();
    this.history.clear();
    this.session = next.session;
    this.controllers = next.controllers;
    this.inputs = next.inputs;
    this.levelFlow = next.levelFlow;
    this.grace = next.grace;
    this.squad?.dispose();
    this.squad = next.squad;
    this.squadOrder = next.squadOrder;
    next.squad = null;
    this.squad?.connect(this._botLink(room));
    this.objectiveCarry = objectiveCarry;
    this.grounds = grounds;
    for (const flow of this.levelFlow.flows.values()) flow.navigate = (target, from) => { this.pendingLevel ??= { target, from }; };
    next.relay.detach();
    this.relay.attach(this.session.context.events, message => room.broadcast(message));
    this.writer = new SnapshotWriter();
    this.levelFlow.notify = message => room.broadcast(message);
    // The old pages keep sending poses for the previous floor until they reload.
    // An AI seat has no page that could still show the old floor, so it is never held back.
    this.reloading = new Set([...this.controllers.keys()].filter(id => !this.squad?.has(id)));
    room.level = target;
    this.advanceTried = false;
    room.broadcast({ t: 'event', name: 'level.changed', detail: { level: target, from } });
    // A chapter's opening is watched first (the room pauses this game until then); a floor or a level without one goes on.
    if (!(freshFallen && room.watchOpening?.(target))) room.announce();
    return true;
  }

  input(room, playerId, message) {
    if (this.reloading.has(playerId)) return;
    this.inputs.get(playerId)?.offer(message, this.now());
  }

  action(room, playerId, message) {
    const controller = this.controllers.get(playerId);
    if (!controller || !this.session || this.reloading.has(playerId)) return;
    // The browser sends its pose right before an action; aim with it, not with an older one.
    this.inputs.get(playerId)?.flush(this.now());
    this.actions.dispatch({
      session: this.session, levelFlow: this.levelFlow, playerId, controller, message, now: this.now(), rewind: this.rewind,
      squad: this.squad, controllers: this.controllers, squadOrder: this.squadOrder,
    });
  }

  /**
   * The player's connection dropped: they stay in the run where they stood (no inputs come, so
   * they do not move) and let go of a revive; the seat waits for a rejoin.
   */
  memberAway(room, playerId) {
    this.session?.revives.hold(playerId, false);
    this.levelFlow?.hold(playerId, false);
  }

  /** The player is back on a new connection, which numbers its inputs from scratch. */
  memberBack(room, playerId) {
    this.reloading.delete(playerId);
    this.controllers.get(playerId)?.resume(this.now());
    this.inputs.get(playerId)?.reset();
  }

  /** The player leaves the run (or their held seat expired); everyone else keeps playing. */
  memberLeft(room, playerId) {
    this.reloading.delete(playerId);
    this.inputs.delete(playerId);
    this.squad?.remove(playerId);
    if (!this.controllers.delete(playerId) || !this.session) return;
    this.session.removePlayer(playerId);
  }

  end(room) {
    this.squad?.dispose();
    this.squad = null;
    this.relay.detach();
    this.session?.dispose();
    this.session = null;
    this.levelFlow = null;
    this.grace = null;
    // The next start (a regrouped team) sends every page a fresh first snapshot.
    this.writer = new SnapshotWriter();
    this.controllers.clear();
    this.inputs.clear();
    this.history.clear();
  }
}
