import { EVENTS } from '../game/events.js';

/** The primary button becomes a single help request while the player is downed. */
export class DownedHelpInput {
  constructor(context, ownerId) {
    this.context = context;
    this.request = Object.freeze({ ownerId });
  }

  get active() {
    const player = this.context.players?.find(candidate => candidate.id === this.request.ownerId);
    return player?.downed === true;
  }

  press() {
    if (!this.active) return false;
    this.context.events.emit(EVENTS.HELP_REQUESTED, this.request);
    return true;
  }
}
