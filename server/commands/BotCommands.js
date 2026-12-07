import { Command } from './Command.js';
import { ErrorCode } from '../protocol/ErrorCodes.js';
import { BotResult } from '../rooms/Room.js';

/**
 * `add-bot`: the host fills a free seat of the lobby with an AI teammate (G51). Everyone hears the new
 * roster (the AI is a player with `bot: true`). Errors: `no-room`, `not-host`, `full`, `started`.
 */
export class AddBotCommand extends Command {
  constructor() { super('add-bot'); }

  execute(server, client) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    const room = client.room;
    if (!room.isHost(client.playerId)) return server.fail(client, ErrorCode.NOT_HOST);
    const result = room.addBot();
    if (result !== BotResult.OK) server.fail(client, result);
  }
}

/**
 * `remove-bot {id}`: the host sends an AI teammate away again while the room is a lobby.
 * Errors: `no-room`, `not-host`, `not-bot` (the seat is a person or empty), `started`.
 */
export class RemoveBotCommand extends Command {
  constructor() { super('remove-bot'); }

  execute(server, client, { id }) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    const room = client.room;
    if (!room.isHost(client.playerId)) return server.fail(client, ErrorCode.NOT_HOST);
    const result = room.removeBot(id);
    if (result !== BotResult.OK) server.fail(client, result);
  }
}

/**
 * `bot-skill {skill}`: the host chooses how well the room's AI teammates play (G80), 'novice', 'normal' or
 * 'expert' (the schema refuses anything else as `bad-message`). Everyone hears the new `room.botSkill`.
 * Errors: `no-room`, `not-host`, `started` (only the lobby may change it).
 */
export class BotSkillCommand extends Command {
  constructor() { super('bot-skill'); }

  execute(server, client, { skill }) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    const room = client.room;
    if (!room.isHost(client.playerId)) return server.fail(client, ErrorCode.NOT_HOST);
    const result = room.setBotSkill(skill);
    if (result !== BotResult.OK) server.fail(client, result);
  }
}
