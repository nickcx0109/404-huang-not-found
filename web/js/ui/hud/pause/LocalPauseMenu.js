import { PauseMenu } from './PauseMenu.js';
import { SquadJoinEntry } from './SquadJoinEntry.js';
import { SquadLeaveEntry } from './SquadLeaveEntry.js';
import { RestartRunEntry } from './RestartRunEntry.js';
import { MainMenuEntry } from './MainMenuEntry.js';
import { SquadChangeRule } from '../../../bots/SquadChangeRule.js';

/**
 * The single-player pause: the game really is paused, the AI teammates can be called or sent away (G74), and the
 * run can be restarted or left.
 */
export class LocalPauseMenu extends PauseMenu {
  entries() { return [new SquadJoinEntry(), new SquadLeaveEntry(), new RestartRunEntry(), new MainMenuEntry()]; }

  /** While the game runs and someone is down or pinned, say why the two squad buttons are grey. */
  noteFor(status) {
    const { state, anyoneDown } = SquadChangeRule.fromStatus(status);
    return SquadChangeRule.ACTIVE.includes(state) && anyoneDown ? 'pause.squad.blocked' : null;
  }
}
