import { RoomGame } from './RoomGame.js';
import { ErrorCode } from '../protocol/ErrorCodes.js';
import { RejoinTokens } from './RejoinTokens.js';
import { StartGate, GateResult } from './StartGate.js';

/** `picking`: the host pressed start and the room's StartGate holds the game until everyone has a hero. */
export const RoomState = Object.freeze({ LOBBY: 'lobby', PICKING: 'picking', PLAYING: 'playing' });

/** Why a room refuses a new member; the values are the protocol's error codes. */
export const AdmitRefusal = Object.freeze({ FULL: 'full', STARTED: 'started' });

/** Outcome of Room.start(). */
export const StartResult = Object.freeze({ STARTED: 'started', HELD: 'held', ALREADY_PLAYING: 'already-playing', FAILED: 'failed' });

/**
 * One team: up to three members and a lobby that becomes a game on `start()`.
 * A member is anything with `send(message)`; the room knows nothing about sockets.
 *
 * Every seat has a rejoin token, sent only to its own player. When a member's connection drops
 * during a game the seat is held (`drop`): the player stays in the game, standing still, until
 * the deadline; `reclaim(token, member)` gives the seat back, and `expire(now)` frees seats
 * whose deadline passed as if the player had left.
 */
export class Room {
  static CAPACITY = 3;

  constructor(code, level, game = new RoomGame(), { logger = console, tokens = new RejoinTokens(), gate = new StartGate() } = {}) {
    this.logger = logger;
    this.tokens = tokens;
    /** Decides what happens between start and the game (nothing by default; hero select on the real server). */
    this.gate = gate;
    this.code = code;
    this.level = level;
    this.game = game;
    this.state = RoomState.LOBBY;
    this.members = new Map();
  }

  get size() { return this.members.size; }
  get isEmpty() { return this.members.size === 0; }
  get isFull() { return this.members.size >= Room.CAPACITY; }
  get isPlaying() { return this.state === RoomState.PLAYING; }

  /** Player list in join order, as sent in `room` messages; a held seat says `away: true`, a picked hero is `hero`. */
  get players() {
    return [...this.members.values()].map(({ id, name, displayId, awayUntil }) => {
      const entry = { id, name };
      if (displayId) entry.displayId = displayId;
      if (awayUntil !== null) entry.away = true;
      const hero = this.gate.heroOf(id);
      if (hero) entry.hero = hero;
      return entry;
    });
  }

  /** True while the player's seat is held for a rejoin. */
  isAway(playerId) {
    return (this.members.get(playerId)?.awayUntil ?? null) !== null;
  }

  /**
   * The player id that may press start: the earliest member still in the room (members keep
   * join order), so the creator first and, when the host leaves, whoever joined next. null when empty.
   */
  get host() {
    for (const id of this.members.keys()) return id;
    return null;
  }

  isHost(playerId) {
    return playerId !== null && playerId !== undefined && playerId === this.host;
  }

  /** null when a new member may join, otherwise the refusal code. */
  admitRefusal() {
    // Once start was pressed the team is set, also while it is still choosing heroes.
    if (this.state !== RoomState.LOBBY) return AdmitRefusal.STARTED;
    if (this.isFull) return AdmitRefusal.FULL;
    return null;
  }

  /** Adds a member, tells everyone, and returns the new player id ("p1".."p3"). */
  add(member, name, displayId = null) {
    const refusal = this.admitRefusal();
    if (refusal) throw new Error(`Room ${this.code} refused a member: ${refusal}`);
    const id = this.freePlayerId();
    this.members.set(id, { id, name, displayId: displayId ?? null, member, token: this.tokens.issue(), awayUntil: null });
    this.announce();
    return id;
  }

  /** Removes a member; returns false when the id was not in the room. */
  remove(playerId) {
    if (!this.members.delete(playerId)) return false;
    this.gate.memberLeft(this, playerId);
    this.game.memberLeft(this, playerId);
    if (this.isEmpty) this.game.end(this);
    else if (!this.beginWhenReady()) this.announce();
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
    this.game.memberAway(this, playerId);
    this.announce();
    return true;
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
    if (wasAway) this.game.memberBack(this, entry.id);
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
    return this.begin();
  }

  /** Called every server tick: a room held past its gate's limit begins without waiting. Returns true when it did. */
  settle(now) {
    if (this.state !== RoomState.PICKING || this.isEmpty || !this.gate.overdue(this, now)) return false;
    this.gate.force(this);
    this.begin();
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

  /** Begins the game when the room is held and its gate has nothing left to wait for. Returns true when it tried. */
  beginWhenReady() {
    if (this.state !== RoomState.PICKING || this.isEmpty || !this.gate.ready(this)) return false;
    this.begin();
    return true;
  }

  /** Starts the game and moves the room to playing; on failure back to the lobby with `start-failed`. */
  begin() {
    let started;
    try {
      started = this.game.start(this) !== false;
    } catch (error) {
      this.logger.error(`[room ${this.code}] game failed to start:`, error);
      started = false;
    }
    if (!started) {
      const wasHeld = this.state === RoomState.PICKING;
      this.state = RoomState.LOBBY;
      this.gate.reset(this);
      this.broadcast({ t: 'error', code: ErrorCode.START_FAILED });
      if (wasHeld) this.announce();
      return StartResult.FAILED;
    }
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
      state: this.state, token: this.members.get(playerId)?.token ?? null };
    // While the room is held, how long the hold lasts at most, so the screen can say so.
    const hold = this.state === RoomState.PICKING ? this.gate.holdSeconds : null;
    if (hold) message.pickSeconds = hold;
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
