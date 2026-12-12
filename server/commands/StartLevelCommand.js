import { Command } from './Command.js';
import { ErrorCode } from '../protocol/ErrorCodes.js';

/** Only the host may choose a known story starting point while the room is a lobby. */
export class StartLevelCommand extends Command {
  constructor() { super('start-level'); }

  execute(server, client, { level }) {
    if (!client.inRoom) return server.fail(client, ErrorCode.NO_ROOM);
    if (!client.room.isHost(client.playerId)) return server.fail(client, ErrorCode.NOT_HOST);
    if (!server.levels.has(level)) return server.fail(client, ErrorCode.BAD_LEVEL);
    const result = client.room.setStartLevel(level);
    if (result !== 'ok') server.fail(client, result);
  }
}
