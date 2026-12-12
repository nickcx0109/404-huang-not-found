import { EVENTS } from '../../game/events.js';
import { RequestAction } from './ActionHandlers.js';

/** Uses the same help request as a local click, under the authenticated seat's id. */
export class HelpAction extends RequestAction {
  constructor() {
    super('help', EVENTS.HELP_REQUESTED);
  }

  handle(seat) {
    if (seat.isBot || seat.squad?.has(seat.playerId)) return;
    super.handle(seat);
  }
}
