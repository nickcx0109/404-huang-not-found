import {
  CreateCommand, JoinCommand, LeaveCommand, StartCommand, PickCommand, HoverCommand, UnpickCommand, RegroupCommand, ReadyCommand,
  SkipCutsceneCommand, WatchedCommand,
} from './RoomCommands.js';
import { StartLevelCommand } from './StartLevelCommand.js';
import { AddBotCommand, RemoveBotCommand, BotSkillCommand } from './BotCommands.js';
import { PingCommand, InputCommand, ActionCommand } from './GameCommands.js';

/** Every command the room server understands. */
export function defaultCommands() {
  return [
    new CreateCommand(), new JoinCommand(), new LeaveCommand(), new StartCommand(), new PickCommand(),
    new HoverCommand(), new UnpickCommand(),
    new SkipCutsceneCommand(), new WatchedCommand(),
    new RegroupCommand(), new ReadyCommand(), new StartLevelCommand(), new AddBotCommand(), new RemoveBotCommand(), new BotSkillCommand(),
    new PingCommand(), new InputCommand(), new ActionCommand(),
  ];
}
