import { Client } from './Client.js';
import { Room } from './rooms/Room.js';
import { RoomGame } from './rooms/RoomGame.js';
import { StartGate } from './rooms/StartGate.js';
import { RoomCodes } from './rooms/RoomCodes.js';
import { RejoinTokens } from './rooms/RejoinTokens.js';
import { Programme } from './rooms/Screening.js';
import { LevelCatalog } from './rooms/LevelCatalog.js';
import { MessageParser } from './protocol/ClientMessages.js';
import { ErrorCode } from './protocol/ErrorCodes.js';
import { defaultCommands } from './commands/index.js';

/** How long a dropped player's seat is held during a game (docs/tech/NETWORK.md, 斷線重連). */
export const REJOIN_GRACE_MS = 60_000;

/** The most rooms a server holds at once, so a flood of `create` messages cannot grow memory without bound. */
export const MAX_ROOMS = 100;

/**
 * Owns every room and routes client messages to commands.
 * Transport-agnostic: a transport calls `connect`, `receive` and `disconnect`
 * with any connection object that has `send(text)`.
 */
export class RoomServer {
  /**
   * @param {{
   *   codes?: RoomCodes,
   *   createGame?: (info: { code: string, level: string }) => RoomGame,
   *   createGate?: () => StartGate,  what a room does between start and the game; default: nothing (no hero select)
   *   createProgramme?: () => Programme,  what a team watches before the game; default: nothing
   *   parser?: MessageParser,
   *   commands?: import('./commands/Command.js').Command[],
   *   now?: () => number,
   *   logger?: { error: (...args: unknown[]) => void },
   *   levels?: LevelCatalog,  which `create.level` names exist; defaults to web/levels/*.json read once
   *   rejoinGraceMs?: number,  how long a dropped player's seat is held during a game
   *   tokens?: RejoinTokens,
   *   maxRooms?: number,  `create` is refused (server-busy) while this many rooms exist
   * }} [options]
   */
  constructor({
    codes = new RoomCodes(),
    createGame = () => new RoomGame(),
    createGate = () => new StartGate(),
    createProgramme = () => new Programme(),
    parser = new MessageParser(),
    commands = defaultCommands(),
    now = () => Date.now(),
    logger = console,
    levels = LevelCatalog.fromDirectory(),
    rejoinGraceMs = REJOIN_GRACE_MS,
    tokens = new RejoinTokens(),
    maxRooms = MAX_ROOMS,
  } = {}) {
    if (!Number.isInteger(maxRooms) || maxRooms < 1) throw new RangeError('maxRooms must be a whole number, 1 or more');
    this.maxRooms = maxRooms;
    this.rejoinGraceMs = rejoinGraceMs;
    this.tokens = tokens;
    this.logger = logger;
    this.levels = levels;
    this.codes = codes;
    this.createGame = createGame;
    this.createGate = createGate;
    this.createProgramme = createProgramme;
    this.parser = parser;
    this.commands = new Map(commands.map(command => [command.type, command]));
    this.now = now;
    this.rooms = new Map();
    this.clients = new Map();
  }

  connect(connection) {
    const client = new Client(connection);
    this.clients.set(connection, client);
    return client;
  }

  receive(connection, text) {
    const client = this.clients.get(connection);
    if (!client) return;
    const message = this.parser.parse(text);
    const command = message && this.commands.get(message.t);
    if (!command) return this.fail(client, ErrorCode.BAD_MESSAGE);
    try {
      command.execute(this, client, message);
    } catch (error) {
      // One bad command must not take the process (and every other room) down.
      this.logger.error(`[room-server] ${message.t} failed:`, error);
      this.fail(client, ErrorCode.SERVER_ERROR);
    }
  }

  /** The connection closed: a game holds the seat for a rejoin, a lobby lets the player go. */
  disconnect(connection) {
    const client = this.clients.get(connection);
    if (!client) return;
    this.clients.delete(connection);
    const { room, playerId } = client;
    if (!room) return;
    client.exit();
    room.drop(playerId, this.now() + this.rejoinGraceMs);
    if (room.isEmpty) this.rooms.delete(room.code);
  }

  /** Advances every room by one fixed step and frees seats held past their rejoin deadline. */
  tick(dt) {
    const now = this.now();
    for (const room of this.rooms.values()) {
      try {
        room.expire(now);
        if (room.isEmpty) {
          this.rooms.delete(room.code);
          continue;
        }
        room.settle(now);
        room.tick(dt);
      } catch (error) {
        this.logger.error(`[room-server] tick failed in room ${room.code}:`, error);
      }
    }
  }

  /** Whether no more rooms may be opened. */
  get atCapacity() {
    return this.rooms.size >= this.maxRooms;
  }

  openRoom(level) {
    const code = this.codes.next(candidate => this.rooms.has(candidate));
    const room = new Room(code, level, this.createGame({ code, level }), { logger: this.logger, tokens: this.tokens, gate: this.createGate(), programme: this.createProgramme() });
    this.rooms.set(code, room);
    return room;
  }

  findRoom(code) {
    return this.rooms.get(code) ?? null;
  }

  seat(client, room, name, displayId = null) {
    client.enter(room, room.add(client, name, displayId));
  }

  /**
   * Seats the client in the seat `token` belongs to. A connection still holding that seat (one
   * the server has not seen close yet) loses it quietly. Returns false on a bad token.
   */
  reclaim(client, room, token) {
    if (!room.canReclaim(token)) return false;
    this.leaveRoom(client);
    const { id, previous } = room.reclaim(token, client);
    if (previous && previous !== client) previous.exit?.();
    client.enter(room, id);
    return true;
  }

  /** Takes the client out of its room, deleting the room when it empties. */
  leaveRoom(client) {
    const { room, playerId } = client;
    if (!room) return;
    client.exit();
    room.remove(playerId);
    if (room.isEmpty) this.rooms.delete(room.code);
  }

  fail(client, code) {
    client.send({ t: 'error', code });
  }
}
