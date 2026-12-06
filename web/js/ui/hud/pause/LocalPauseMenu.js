import { PauseMenu } from './PauseMenu.js';
import { RestartRunEntry } from './RestartRunEntry.js';
import { MainMenuEntry } from './MainMenuEntry.js';

/** The single-player pause: the game really is paused, and the run can be restarted or left. */
export class LocalPauseMenu extends PauseMenu {
  entries() { return [new RestartRunEntry(), new MainMenuEntry()]; }
}
