import { EventPauseEntry } from './PauseEntry.js';
import { EVENTS } from '../../../game/events.js';

/** 「離開隊伍」: reuses the event OnlineMode maps to leave(); LocalMode ignores it unless the result screen is up. */
export class LeaveTeamEntry extends EventPauseEntry {
  constructor() { super('leave-team', 'pause.leaveTeam', EVENTS.MENU_REQUESTED); }
}
