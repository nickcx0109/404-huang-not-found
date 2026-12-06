import { EventPauseEntry } from './PauseEntry.js';
import { EVENTS } from '../../../game/events.js';

/** 「回到主畫面」: drop the running run for the main menu (single player). */
export class MainMenuEntry extends EventPauseEntry {
  constructor() { super('main-menu', 'pause.mainMenu', EVENTS.PAUSE_MENU_REQUESTED); }
}
