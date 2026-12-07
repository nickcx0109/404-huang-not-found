import { ReachObjective } from './ReachObjective.js';

/**
 * Get to a vehicle and get in (chapter 1: the jeep at the end of the road). Walking up to it is not
 * enough: its edge glows blue like a weapon on the ground (`outline`), the HUD offers E beside it, and the level is won when a
 * standing player inside the marker presses E (EVENTS.OBJECTIVE_REQUESTED → request()).
 */
export class BoardObjective extends ReachObjective {
  /**
   * @param {{goal?: string, line?: string, marker: string, outline?: string}} data
   *   outline: id of the collider whose prop (the vehicle) gets the glowing edge, like a weapon on the ground
   */
  constructor(data = {}) {
    super(data);
    if (!this.marker) throw new TypeError('A board objective needs the id of its marker');
    this.outline = typeof data.outline === 'string' && data.outline ? data.outline : null;
  }

  get beacon() { return this.marker; }

  /** Nothing happens by standing there. */
  update() {}

  /**
   * Getting in takes free hands: a player held down by a pouncer (`pinned`) cannot board, and is not
   * offered E, until a teammate frees them.
   */
  isInside(player, level) {
    return !player?.pinned && super.isInside(player, level);
  }

  request(playerId, session) {
    const player = session.playerById(playerId);
    if (this.isInside(player, session.context.level)) session.win();
  }
}
