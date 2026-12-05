import { EventPauseEntry } from './PauseEntry.js';
import { EVENTS } from '../../../game/events.js';

/** 「重新開始」: the same level again while the run is going (single player). */
export class RestartRunEntry extends EventPauseEntry {
  constructor() { super('restart', 'pause.restart', EVENTS.PAUSE_RESTART_REQUESTED); }
}
