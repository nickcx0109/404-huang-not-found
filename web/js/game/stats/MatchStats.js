import { EVENTS } from '../events.js';
import { PlayerStats } from './PlayerStats.js';

/**
 * Collects a PlayerStats per player for one run (G66), an Observer of the event bus: it hears
 * kills (KILL_RECORDED), revives (PLAYER_REVIVED), going down (PLAYER_DOWNED) and shots
 * (WEAPON_FIRED) and keeps the counts. The session owns one and disposes it; the result screens
 * read `rows()`. No DOM, and it never reads a game object.
 */
export class MatchStats {
  /**
   * @param {{on(name: string, handler: Function): Function}} events  the context's event bus
   * @param {{isPlayer?: (id: string) => boolean}} [options]  `isPlayer` keeps events from zombies and
   *   effects out (default: every id counts)
   */
  constructor(events, { isPlayer = () => true } = {}) {
    this.isPlayer = isPlayer;
    /** @type {Map<string, PlayerStats>} in the order players were first heard of or asked for */
    this.players = new Map();
    this._unsubscribe = [
      events.on(EVENTS.KILL_RECORDED, ({ killerId }) => this._of(killerId)?.addKill()),
      events.on(EVENTS.PLAYER_REVIVED, ({ ownerId }) => this._of(ownerId)?.addRevive()),
      events.on(EVENTS.PLAYER_DOWNED, ({ ownerId }) => this._of(ownerId)?.addDown()),
      events.on(EVENTS.WEAPON_FIRED, ({ ownerId, weaponId }) => this._of(ownerId)?.addUse(weaponId)),
    ];
  }

  /** The PlayerStats of a player (made on first use), or null for an id that is not a player. */
  _of(id) {
    if (!this.isPlayer(id)) return null;
    let stats = this.players.get(id);
    if (!stats) {
      stats = new PlayerStats(id);
      this.players.set(id, stats);
    }
    return stats;
  }

  /** One plain record { id, kills, revives, downs, weapon } per id, in the order given, zeros for a player who did nothing. */
  rows(ids) {
    return ids.map(id => (this._of(id) ?? new PlayerStats(id)).toJSON());
  }

  dispose() {
    for (const unsubscribe of this._unsubscribe) unsubscribe();
    this._unsubscribe = [];
    this.players.clear();
  }
}
