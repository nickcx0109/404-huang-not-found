import { PauseMenu } from './PauseMenu.js';
import { RestartRunEntry } from './RestartRunEntry.js';
import { MainMenuEntry } from './MainMenuEntry.js';

/**
 * The single-player pause: the game really is paused, and the run can be restarted or left. How many AI
 * teammates come along is chosen before the run only (G122): a teammate called in while playing arrived at
 * full health, so sending one away and calling one back brought a fallen AI back for free.
 */
export class LocalPauseMenu extends PauseMenu {
  entries() { return [new RestartRunEntry(), new MainMenuEntry()]; }
}
