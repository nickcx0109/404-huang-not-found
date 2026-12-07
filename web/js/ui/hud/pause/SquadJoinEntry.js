import { EventPauseEntry } from './PauseEntry.js';
import { EVENTS } from '../../../game/events.js';
import { SquadChangeRule } from '../../../bots/SquadChangeRule.js';

/** 「加入一位 AI 隊友」 (single player, G74): enabled only while the rule lets an AI join. */
export class SquadJoinEntry extends EventPauseEntry {
  constructor() { super('squad-join', 'pause.squad.join', EVENTS.SQUAD_JOIN_REQUESTED); }

  enabled(status) { return SquadChangeRule.canJoin(SquadChangeRule.fromStatus(status)); }
}
