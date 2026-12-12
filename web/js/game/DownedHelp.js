import { EVENTS } from './events.js';

const COOLDOWN_SECONDS = 3;

/** Authorizes help shouts on the simulation clock, in solo play and on the room server. */
export class DownedHelp {
  #nextShout = new WeakMap();

  constructor(session) {
    this.session = session;
  }

  request(ownerId) {
    const session = this.session;
    if (session.disposed || !session.canMove) return false;
    const player = session.playerById(ownerId);
    if (player?.downed !== true) return false;

    const { events, time } = session.context;
    if (time < (this.#nextShout.get(player) ?? 0) - 1e-9) return false;
    this.#nextShout.set(player, time + COOLDOWN_SECONDS);
    const { x, z } = player.position;
    events.emit(EVENTS.PLAYER_SHOUTED_HELP, { ownerId, x, z });
    return true;
  }
}
