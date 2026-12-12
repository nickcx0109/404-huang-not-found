import { Command } from './Command.js';
import { ErrorCode } from '../protocol/ErrorCodes.js';
import { StartResult, RegroupResult } from '../rooms/Room.js';
import { GateResult } from '../rooms/StartGate.js';

/**
 * `create`: open a new room and seat the sender as its first player.
 * The new room is opened before the sender leaves the old one, so a failure
 * (no free code, game factory error) leaves the sender where it was.
 */
export class CreateCommand extends Command {
  constructor() { super('create'); }

  execute(server, client, { name, level, displayId }) {
    if (!server.levels.has(level)) return server.fail(client, ErrorCode.BAD_LEVEL);
    if (server.atCapacity) return server.fail(client, ErrorCode.SERVER_BUSY);
    const room = server.openRoom(level);
    server.leaveRoom(client);
    server.seat(client, room, name, displayId);
  }
}

/**
 * `join`: enter an existing lobby by code, or, with the `token` of a seat in the room, take
 * that seat back (also during a game). A refused join keeps the sender where it was.
 */
export class JoinCommand extends Command {
  constructor() { super('join'); }

  execute(server, client, { name, code, token, displayId }) {
    const room = server.findRoom(code);
    if (!room) return server.fail(client, ErrorCode.NO_ROOM);
    if (client.room === room) return client.send(room.describeFor(client.playerId));
    if (server.reclaim(client, room, token)) return;
    const refusal = room.admitRefusal();
    if (refusal) return server.fail(client, refusal);
    server.leaveRoom(client);
    server.seat(client, room, name, displayId);
  }
}

/** `leave`: quit the current room; harmless when not in one. */
export class LeaveCommand extends Command {
  constructor() { super('leave'); }

  execute(server, client) {
    server.leaveRoom(client);
  }
}

/**
 * `start`: only the room's host may start the game; anyone else gets not-host. Where the room
 * holds the game for hero select, the host's second `start` begins it with the heroes that are left.
 */
export class StartCommand extends Command {
  constructor() { super('start'); }

  execute(server, client) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    const room = client.room;
    if (!room.isPlaying && !room.isHost(client.playerId)) return server.fail(client, ErrorCode.NOT_HOST);
    // A failed start already told every member start-failed.
    const result = room.start(server.now());
    if (result === StartResult.ALREADY_PLAYING) server.fail(client, ErrorCode.STARTED);
    if (result === StartResult.REGROUPING) server.fail(client, ErrorCode.REGROUPING);
  }
}

/**
 * `pick`: ask for one of the heroes while the room chooses. The room answers everyone with the
 * new roster; the sender alone hears `hero-taken` when someone was faster, `not-picking` outside
 * hero select.
 */
export class PickCommand extends Command {
  constructor() { super('pick'); }

  execute(server, client, { hero }) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    const result = client.room.pick(client.playerId, hero);
    if (result === GateResult.TAKEN) return server.fail(client, ErrorCode.HERO_TAKEN);
    if (result !== GateResult.OK) server.fail(client, result === GateResult.CLOSED ? ErrorCode.NOT_PICKING : ErrorCode.BAD_MESSAGE);
  }
}

/**
 * `hover`: the sender is looking at a hero while the room chooses. It changes nothing but what the
 * team sees, so it is never answered with an error (it may arrive just as the game begins).
 */
export class HoverCommand extends Command {
  constructor() { super('hover'); }

  execute(server, client, { hero }) {
    if (client.inRoom) client.room.want(client.playerId, hero);
  }
}

/**
 * `skip`: ask to skip the opening the team is watching. It is skipped once everyone has asked or watched it,
 * and the message is never answered with an error (it may arrive just as the game begins).
 */
export class SkipCutsceneCommand extends Command {
  constructor() { super('skip'); }

  execute(server, client) {
    if (client.inRoom) client.room.skipCutscene(client.playerId);
  }
}

/** `watched`: the sender's page has finished showing the opening. Never answered with an error either. */
export class WatchedCommand extends Command {
  constructor() { super('watched'); }

  execute(server, client) {
    if (client.inRoom) client.room.watchedCutscene(client.playerId);
  }
}

/** `unpick`: give the hero back while the room chooses. `not-picking` outside hero select. */
export class UnpickCommand extends Command {
  constructor() { super('unpick'); }

  execute(server, client) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    if (client.room.unpick(client.playerId) === GateResult.CLOSED) server.fail(client, ErrorCode.NOT_PICKING);
  }
}

/**
 * `regroup`: 「重新開始」 after a lost game. The team goes back to its room (same code, members and
 * heroes), where everyone says `ready`; the sender gets the `room` message either way, and
 * `not-over` while the game is still being played.
 */
export class RegroupCommand extends Command {
  constructor() { super('regroup'); }

  execute(server, client) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    if (client.room.regroup(client.playerId) !== RegroupResult.OK) server.fail(client, ErrorCode.NOT_OVER);
  }
}

/**
 * `ready`: say ready to play again (`ready: true`) or take it back while the team regroups. Every
 * member hears the new roster; when everyone is ready the level starts over. `not-regrouping` otherwise.
 */
export class ReadyCommand extends Command {
  constructor() { super('ready'); }

  execute(server, client, { ready }) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    if (client.room.ready(client.playerId, ready) !== RegroupResult.OK) server.fail(client, ErrorCode.NOT_REGROUPING);
  }
}
