import { EventPauseEntry } from './PauseEntry.js';
import { EVENTS } from '../../../game/events.js';
import { SquadChangeRule } from '../../../bots/SquadChangeRule.js';

/** 「請一位 AI 隊友離開」 (single player, G74): enabled only while an AI is there and the rule lets it go. */
export class SquadLeaveEntry extends EventPauseEntry {
  constructor() { super('squad-leave', 'pause.squad.leave', EVENTS.SQUAD_LEAVE_REQUESTED); }

  enabled(status) { return SquadChangeRule.canLeave(SquadChangeRule.fromStatus(status)); }
}
