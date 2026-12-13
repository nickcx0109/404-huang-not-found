import { StartLevels } from '../../web/js/level/StartLevels.js';
import { RoomGame } from './RoomGame.js';
import { ErrorCode } from '../protocol/ErrorCodes.js';
import { RejoinTokens } from './RejoinTokens.js';
import { StartGate, GateResult } from './StartGate.js';
import { ReadyCheck } from './ReadyCheck.js';
import { BotMember } from './BotMember.js';
import { Programme, Screening } from './Screening.js';
import { SkillProfile } from '../../web/js/bots/SkillProfile.js';

/**
 * `picking`: the host pressed start and the room's StartGate holds the game until everyone has a hero.
 * `watching`: the team is set and watches the chapter's opening (Programme, Screening) before the game.
 * `regroup`: the team lost and someone pressed 「重新開始」; the level starts over once every member is ready.
 */
export const RoomState = Object.freeze({ LOBBY: 'lobby', PICKING: 'picking', WATCHING: 'watching', PLAYING: 'playing', REGROUP: 'regroup' });

/** Why a room refuses a new member; the values are the protocol's error codes. */
export const AdmitRefusal = Object.freeze({ FULL: 'full', STARTED: 'started' });

/** Outcome of Room.start(). */
export const StartResult = Object.freeze({
  STARTED: 'started', HELD: 'held', ALREADY_PLAYING: 'already-playing', FAILED: 'failed', REGROUPING: 'regrouping',
});

/** Outcome of Room.regroup() and Room.ready(). */
export const RegroupResult = Object.freeze({ OK: 'ok', NOT_OVER: 'not-over', NOT_REGROUPING: 'not-regrouping' });

/** Outcome of Room.addBot(), Room.removeBot() and Room.setBotSkill(); the values are the protocol's error codes where one applies. */
export const BotResult = Object.freeze({ OK: 'ok', FULL: 'full', STARTED: 'started', NOT_BOT: 'not-bot' });

/**
 * One team: up to three members and a lobby that becomes a game on `start()`.
 * A member is anything with `send(message)`; the room knows nothing about sockets.
 *
 * Every seat has a rejoin token, sent only to its own player. When a member's connection drops
 * during a game the seat is held (`drop`): the player stays in the game, standing still, until
 * the deadline; `reclaim(token, member)` gives the seat back, and `expire(now)` frees seats
 * whose deadline passed as if the player had left.
 *
 * The host may fill free seats with AI teammates (`addBot`, G51) while the room is a lobby. An AI seat is a
 * member like any other (it has a player id, a spawn, a hero and a place in the roster) whose member is a
 * BotMember that receives nothing; the game plays it (BotSquad). Only people count for `host` and `isEmpty`,
 * and a person who joins a full lobby takes the seat of the AI that joined last. How well the AI seats play
 * (`botSkill`, a SkillProfile name, 'normal' until the host picks another with `setBotSkill`, G80) is part of
 * every `room` message and is what the game builds their brains with.
 *
 * When a game is lost, a member's `regroup` ends it and brings the team back together in the room
 * (`regroup`), with the same code, members and heroes. Each member says `ready`; when all of them
 * have, the game starts over on the level its `startOver` named (the selected run start). Who leaves or loses their connection is no longer ready.
 */
export class Room {
  static CAPACITY = 3;

  constructor(code, level, game = new RoomGame(), { logger = console, tokens = new RejoinTokens(), gate = new StartGate(), programme = new Programme() } = {}) {
    this.logger = logger;
    this.tokens = tokens;
    /** Decides what happens between start and the game (nothing by default; hero select on the real server). */
    this.gate = gate;
    /** What the team watches before the game (nothing by default; the chapter openings on the real server). */
    this.programme = programme;
    /** The cutscene being watched, only while `watching`. */
    this.screening = null;
    /** True while the team watches a chapter's opening with the next level's game already built: ending the screening resumes it. */
    this.resuming = false;
    this.code = code;
    this.level = level;
    /** The host-selected run start, retained across chapter travel and retries. */
    this.startLevel = level;
    this.game = game;
    this.state = RoomState.LOBBY;
    this.members = new Map();
    /** Who is ready to play again while the room regroups; empty in every other state. */
    this.readiness = new ReadyCheck();
    /** How well the AI seats play: a SkillProfile name (G80). */
    this.botSkill = Room.DEFAULT_BOT_SKILL;
  }

  static DEFAULT_BOT_SKILL = 'normal';

  get size() { return this.members.size; }
  /** No person is left; AI seats alone do not keep a room alive. */
  get isEmpty() { return this.humanIds.length === 0; }
  get isFull() { return this.members.size >= Room.CAPACITY; }
  get isPlaying() { return this.state === RoomState.PLAYING; }

  /** Ids of the people (not the AI seats) in join order. */
  get humanIds() {
    return [...this.members.values()].filter(entry => !entry.bot).map(entry => entry.id);
  }

  /** Ids of the AI seats in join order. */
  get botIds() {
    return [...this.members.values()].filter(entry => entry.bot).map(entry => entry.id);
  }

  /** Who has to choose a hero before the game begins: the people, the AI is given what is left. */
  get choosers() {
    return this.humanIds;
  }

  /** Whether `playerId` is an AI seat. (Read from the seat, which keeps the flag when a person's `member` is dropped.) */
  isBot(playerId) {
    return this.members.get(playerId)?.bot === true;
  }

  /**
   * Player list in join order, as sent in `room` messages; a held seat says `away: true`, a picked hero is `hero`,
   * an AI seat says `bot: true` (and is always ready to play again).
   */
  get players() {
    return [...this.members.values()].map(({ id, name, displayId, awayUntil, bot }) => {
      const entry = { id, name };
      if (displayId) entry.displayId = displayId;
      if (bot) entry.bot = true;
      if (awayUntil !== null) entry.away = true;
      const hero = this.gate.heroOf(id);
      if (hero) entry.hero = hero;
      const want = this.gate.wantOf(id);
      if (want) entry.want = want;
      if (this.screening?.hasSkipped(id)) entry.skipped = true;
      if (this.screening?.hasWatched(id)) entry.watched = true;
      if (this.readiness.isReady(id) || (bot && this.state === RoomState.REGROUP)) entry.ready = true;
      return entry;
    });
  }

  /** True while the player's seat is held for a rejoin. */
  isAway(playerId) {
    return (this.members.get(playerId)?.awayUntil ?? null) !== null;
  }

  /**
   * The player id that may press start: the earliest person still in the room (members keep
   * join order), so the creator first and, when the host leaves, whoever joined next. An AI seat is never
   * the host. null when no person is left.
   */
  get host() {
    for (const entry of this.members.values()) if (!entry.bot) return entry.id;
    return null;
  }

  isHost(playerId) {
    return playerId !== null && playerId !== undefined && playerId === this.host;
  }

  /** null when a new member may join, otherwise the refusal code. */
  admitRefusal() {
    // Once start was pressed the team is set, also while it is still choosing heroes.
    if (this.state !== RoomState.LOBBY) return AdmitRefusal.STARTED;
    if (this.isFull && this.botIds.length === 0) return AdmitRefusal.FULL;
    return null;
  }

  /**
   * Adds a member, tells everyone, and returns the new player id ("p1".."p3"). In a full lobby the person
   * takes the seat of the AI that joined last (`admitRefusal` allowed it).
   */
  add(member, name, displayId = null) {
    const refusal = this.admitRefusal();
    if (refusal) throw new Error(`Room ${this.code} refused a member: ${refusal}`);
    if (this.isFull) this.detach(this.botIds.at(-1));
    const id = this.freePlayerId();
    this.members.set(id, { id, name, displayId: displayId ?? null, member, token: this.tokens.issue(), awayUntil: null });
    this.announce();
    return id;
  }

  /** Takes a member out of the room's books without telling anyone; false when the id was not in the room. */
  detach(playerId) {
    if (!this.members.delete(playerId)) return false;
    this.gate.memberLeft(this, playerId);
    this.readiness.remove(playerId);
    this.screening?.remove(playerId);
    this.game.memberLeft(this, playerId);
    return true;
  }

  /** Removes a member; returns false when the id was not in the room. */
  remove(playerId) {
    if (!this.detach(playerId)) return false;
    if (this.isEmpty) this.game.end(this);
    else if (!this.beginWhenReady() && !this.beginWhenWatched() && !this.restartWhenReady()) this.announce();
    return true;
  }

  /**
   * The member's connection is gone. In the lobby that is leaving; once start was pressed (the
   * team is choosing heroes, or playing) the seat is held until `until` (server ms) so the player
   * can come back with their token: a reload must not cost a seat nobody else can take.
   * @returns {boolean} true when the seat is held, false when the player was removed
   */
  drop(playerId, until) {
    const entry = this.members.get(playerId);
    if (!entry) return false;
    if (this.state === RoomState.LOBBY) {
      this.remove(playerId);
      return false;
    }
    entry.member = null;
    entry.awayUntil = until;
    // Nobody can see the team's room from a dropped connection; they say ready again once back.
    this.readiness.remove(playerId);
    this.game.memberAway(this, playerId);
    // A lost connection is not waited for: the others may have been done already.
    if (!this.beginWhenWatched()) this.announce();
    return true;
  }

  /**
   * The host adds an AI teammate to a free seat of the lobby.
   * @returns {string} a BotResult: 'ok', 'started' outside the lobby, 'full' with no free seat
   */
  addBot() {
    if (this.state !== RoomState.LOBBY) return BotResult.STARTED;
    if (this.isFull) return BotResult.FULL;
    const id = this.freePlayerId();
    this.members.set(id, { id, name: this.botName(), displayId: null, member: new BotMember(), token: null, awayUntil: null, bot: true });
    this.announce();
    return BotResult.OK;
  }

  /**
   * The host removes an AI teammate from the lobby.
   * @returns {string} a BotResult: 'ok', 'not-bot' for a seat that is not an AI, 'started' outside the lobby
   */
  removeBot(playerId) {
    if (!this.isBot(playerId)) return BotResult.NOT_BOT;
    if (this.state !== RoomState.LOBBY) return BotResult.STARTED;
    this.remove(playerId);
    return BotResult.OK;
  }

  /**
   * The host chooses how well the AI seats play (G80); everyone hears the new `room`. Like the seats themselves
   * it is settled in the lobby: once start was pressed the team plays with what was chosen.
   * @param {string} skill  a SkillProfile name ('novice', 'normal', 'expert')
   * @returns {string} a BotResult: 'ok', or 'started' outside the lobby
   */
  setBotSkill(skill) {
    if (!SkillProfile.names().includes(skill)) throw new RangeError(`Unknown AI skill "${skill}"`);
    if (this.state !== RoomState.LOBBY) return BotResult.STARTED;
    this.botSkill = skill;
    this.announce();
    return BotResult.OK;
  }

  /** Choose the run's starting point before starting; ongoing and regrouped runs keep it. */
  setStartLevel(level) {
    if (this.state !== RoomState.LOBBY) return ErrorCode.STARTED;
    if (!new StartLevels().has(level)) return ErrorCode.BAD_LEVEL;
    this.startLevel = level;
    this.level = level;
    this.announce();
    return 'ok';
  }

  /** "AI 1", "AI 2": the smallest number no AI seat has. Not translated, the HUD shows it as it is. */
  botName() {
    const used = new Set(this.botIds.map(id => this.members.get(id).name));
    for (let number = 1; ; number++) if (!used.has(`AI ${number}`)) return `AI ${number}`;
  }

  /** May `token` take a seat back? */
  canReclaim(token) {
    return this.seatOf(token) !== null;
  }

  /**
   * Gives the seat that owns `token` to `member`: a held seat comes back, and a seat whose old
   * connection the server has not noticed is dead yet is taken over.
   * @returns {{id: string, previous: object|null}|null}  `previous` is the member it replaced; null on a bad token
   */
  reclaim(token, member) {
    const entry = this.seatOf(token);
    if (!entry) return null;
    const previous = entry.member;
    const wasAway = entry.awayUntil !== null;
    entry.member = member;
    entry.awayUntil = null;
    // A takeover is a new connection too: the old one's held keys end and the new one numbers its inputs from 1.
    if (!wasAway && previous !== member) this.game.memberAway(this, entry.id);
    if (wasAway || previous !== member) this.game.memberBack(this, entry.id);
    this.announce();
    return { id: entry.id, previous };
  }

  /** Frees every held seat whose deadline is at or before `now`; returns their player ids. */
  expire(now) {
    const expired = [...this.members.values()]
      .filter(({ awayUntil }) => awayUntil !== null && awayUntil <= now)
      .map(({ id }) => id);
    for (const id of expired) this.remove(id);
    return expired;
  }

  seatOf(token) {
    if (typeof token !== 'string' || token.length === 0) return null;
    for (const entry of this.members.values()) if (entry.token === token) return entry;
    return null;
  }

  /**
   * The host pressed start. In the lobby the room's gate may hold the game (`picking`); pressed
   * again while held, the gate settles what is undecided and the game begins.
   * The game begins only if it starts: if it refuses (returns false) or throws, the room goes
   * back to the lobby and every member gets `error` `start-failed`.
   * @param {number} [now]  server clock, ms
   * @returns {string} a StartResult value
   */
  start(now = Date.now()) {
    if (this.isPlaying) return StartResult.ALREADY_PLAYING;
    // After a lost game everyone says ready; the host cannot start for them.
    if (this.state === RoomState.REGROUP) return StartResult.REGROUPING;
    // Pressed again while the opening plays: skipping it takes everyone (`skipCutscene`).
    if (this.state === RoomState.WATCHING) return StartResult.HELD;
    if (this.state === RoomState.LOBBY && !this.gate.open(this, now)) {
      this.state = RoomState.PICKING;
      this.announce();
      return StartResult.HELD;
    }
    if (this.state === RoomState.PICKING) {
      // The same press arriving twice (a double click, a held Enter) must not skip the choosing.
      if (!this.gate.canForce(this, now)) return StartResult.HELD;
      this.gate.force(this);
    }
    return this.proceed();
  }

  /**
   * The team is set: it watches the level's opening first where the programme has one, otherwise the game begins.
   * @returns {string} a StartResult value
   */
  proceed() {
    const cutscene = this.programme.cutsceneFor(this.level);
    if (!cutscene) return this.begin();
    this.state = RoomState.WATCHING;
    this.screening = new Screening(cutscene);
    this.announce();
    return StartResult.HELD;
  }

  /**
   * A won chapter led on (the game has already moved to `level` and is paused, a room only steps a `playing` game):
   * the team watches that chapter's opening, and the game goes on once everyone has watched or skipped it.
   * @returns {boolean} false when the programme has nothing for `level`, so the room just carries on
   */
  watchOpening(level) {
    const cutscene = this.programme.cutsceneFor(level);
    if (!cutscene) return false;
    this.state = RoomState.WATCHING;
    this.screening = new Screening(cutscene);
    this.resuming = true;
    this.announce();
    return true;
  }

  /** Called every server tick: a room held past its gate's or its screening's limit stops waiting. Returns true when it did. */
  settle(now) {
    if (this.state === RoomState.WATCHING) {
      if (this.isEmpty || !this.screening.overdue(now)) return false;
      this.begin();
      return true;
    }
    if (this.state !== RoomState.PICKING || this.isEmpty || !this.gate.overdue(this, now)) return false;
    this.gate.force(this);
    this.proceed();
    return true;
  }

  /**
   * A member asks to play `hero`. Everyone is told the new roster; when that was the last pick
   * the game begins.
   * @returns {string} a GateResult: 'ok', 'taken', 'unknown', or 'closed' when the room is not choosing
   */
  pick(playerId, hero) {
    if (this.state !== RoomState.PICKING || !this.members.has(playerId)) return GateResult.CLOSED;
    const result = this.gate.pick(this, playerId, hero);
    if (result === GateResult.OK && !this.beginWhenReady()) this.announce();
    return result;
  }

  /** A member is looking at `hero` while the room chooses; the others see it. Anything else is ignored. */
  want(playerId, hero) {
    if (this.state !== RoomState.PICKING || !this.members.has(playerId)) return false;
    if (!this.gate.want(this, playerId, hero)) return false;
    this.announce();
    return true;
  }

  /**
   * A member gives their hero back while the room chooses.
   * @returns {string} a GateResult: 'ok', 'unknown' when they had none, 'closed' when the room is not choosing
   */
  unpick(playerId) {
    if (this.state !== RoomState.PICKING || !this.members.has(playerId)) return GateResult.CLOSED;
    const result = this.gate.unpick(this, playerId);
    if (result === GateResult.OK) this.announce();
    return result;
  }

  /** Begins the game when the room is held and its gate has nothing left to wait for. Returns true when it tried. */
  beginWhenReady() {
    if (this.state !== RoomState.PICKING || this.isEmpty || !this.gate.ready(this)) return false;
    // The people have chosen: the AI seats get the heroes that are left (a plain gate does nothing here).
    this.gate.force(this);
    this.proceed();
    return true;
  }

  /** A member asks to skip the opening; it is skipped once everyone has asked or watched it. Ignored otherwise. */
  skipCutscene(playerId) {
    if (this.state !== RoomState.WATCHING || !this.members.has(playerId) || !this.screening.skip(playerId)) return false;
    if (!this.beginWhenWatched()) this.announce();
    return true;
  }

  /** A member's page has finished showing the opening. Ignored otherwise. */
  watchedCutscene(playerId) {
    if (this.state !== RoomState.WATCHING || !this.members.has(playerId) || !this.screening.watched(playerId)) return false;
    if (!this.beginWhenWatched()) this.announce();
    return true;
  }

  /** Begins the game when every connected person has skipped or watched the opening. Returns true when it tried. */
  beginWhenWatched() {
    if (this.state !== RoomState.WATCHING || this.isEmpty) return false;
    if (!this.screening.complete(this.humanIds.filter(id => !this.isAway(id)))) return false;
    this.begin();
    return true;
  }

  /**
   * A member pressed 「重新開始」 after the game was lost. The first press ends the game and brings
   * the team back to the room, nobody ready yet, on the level the next game starts on; a later press (a teammate) is told the room as it is.
   * @returns {string} a RegroupResult: 'ok', or 'not-over' while the game is still being played
   */
  regroup(playerId) {
    if (!this.members.has(playerId)) return RegroupResult.NOT_OVER;
    if (this.state === RoomState.REGROUP) {
      this.sendTo(playerId, this.describeFor(playerId));
      return RegroupResult.OK;
    }
    if (!this.isPlaying || !this.game.finished) return RegroupResult.NOT_OVER;
    this.game.end(this);
    // The game clears the old run and returns the selected starting point.
    this.level = this.game.startOver(this);
    this.state = RoomState.REGROUP;
    this.readiness.clear();
    this.announce();
    return RegroupResult.OK;
  }

  /**
   * A member says they are ready to play again (or takes it back) while the team regroups. When
   * every member is ready the level starts over.
   * @returns {string} a RegroupResult: 'ok', or 'not-regrouping' in any other state
   */
  ready(playerId, ready) {
    if (this.state !== RoomState.REGROUP || !this.members.has(playerId)) return RegroupResult.NOT_REGROUPING;
    this.readiness.set(playerId, ready);
    if (!this.restartWhenReady()) this.announce();
    return RegroupResult.OK;
  }

  /** Starts the level over when the team regroups and every member is ready. Returns true when it tried. */
  restartWhenReady() {
    if (this.state !== RoomState.REGROUP || this.isEmpty || !this.readiness.complete(this.humanIds)) return false;
    this.begin();
    return true;
  }

  /**
   * Starts the game and moves the room to playing. On failure members get `start-failed`: a team
   * that was starting from the lobby goes back to it, a team that regrouped stays and is asked again.
   */
  begin() {
    this.screening = null;
    // A paused game (watchOpening) already holds its level: it only goes on.
    const resuming = this.resuming;
    this.resuming = false;
    let started;
    try {
      started = resuming || this.game.start(this) !== false;
    } catch (error) {
      this.logger.error(`[room ${this.code}] game failed to start:`, error);
      started = false;
    }
    if (!started) {
      const wasHeld = this.state !== RoomState.LOBBY;
      this.readiness.clear();
      if (this.state !== RoomState.REGROUP) {
        this.state = RoomState.LOBBY;
        this.gate.reset(this);
      }
      this.broadcast({ t: 'error', code: ErrorCode.START_FAILED });
      if (wasHeld) this.announce();
      return StartResult.FAILED;
    }
    this.readiness.clear();
    this.state = RoomState.PLAYING;
    this.announce();
    return StartResult.STARTED;
  }

  tick(dt) {
    if (this.isPlaying) this.game.tick(this, dt);
  }

  receiveInput(playerId, message) {
    if (this.isPlaying && this.members.has(playerId)) this.game.input(this, playerId, message);
  }

  receiveAction(playerId, message) {
    if (this.isPlaying && this.members.has(playerId)) this.game.action(this, playerId, message);
  }

  sendTo(playerId, message) {
    const entry = this.members.get(playerId);
    if (!entry?.member) return false;
    entry.member.send(message);
    return true;
  }

  /** Sends to every connected member (held seats have nobody to send to). */
  broadcast(message) {
    for (const { member } of this.members.values()) member?.send(message);
  }

  /** The `room` message as one member sees it, with that member's own rejoin token. */
  describeFor(playerId) {
    const message = { t: 'room', code: this.code, you: playerId, host: this.host, players: this.players, level: this.level,
      state: this.state, startLevel: this.startLevel, botSkill: this.botSkill, token: this.members.get(playerId)?.token ?? null };
    // While the room is held, how long the hold lasts at most, so the screen can say so.
    const hold = this.state === RoomState.PICKING ? this.gate.holdSeconds : null;
    if (hold) message.pickSeconds = hold;
    if (this.screening) message.cutscene = this.screening.cutscene;
    return message;
  }

  /** Sends every member the current roster with their own `you`. */
  announce() {
    for (const id of this.members.keys()) this.sendTo(id, this.describeFor(id));
  }

  freePlayerId() {
    for (let slot = 1; slot <= Room.CAPACITY; slot++) {
      const id = `p${slot}`;
      if (!this.members.has(id)) return id;
    }
    throw new Error('Room is full');
  }
}
