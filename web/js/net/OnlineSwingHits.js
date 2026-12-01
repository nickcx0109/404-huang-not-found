import { NET_EVENTS } from './NetEventTranslator.js';
import { SWING_EVENTS } from '../views/weapons/views/swingEvents.js';

/** Passes authoritative hits to the local swing presentation. */
export class OnlineSwingHits {
  constructor(events, playerId) {
    this.unsubscribe = events.on(NET_EVENTS.SHOT_CONFIRMED, detail => {
      if (detail.ownerId === playerId && detail.hit != null) {
        events.emit(SWING_EVENTS.HIT_CONFIRMED, detail);
      }
    });
  }

  dispose() {
    this.unsubscribe();
  }
}
