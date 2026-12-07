import { EVENTS } from '../events.js';
import { PlayerStats } from './PlayerStats.js';
import { RunTally } from './RunTally.js';

/**
 * Collects a PlayerStats per player for one run (G66), an Observer of the event bus: it hears
 * kills (KILL_RECORDED), revives (PLAYER_REVIVED), going down (PLAYER_DOWNED) and shots
 * (WEAPON_FIRED) and keeps the counts. The session owns one and disposes it; the result screens
 * read `rows()`. No DOM, and it never reads a game object.
 * The counts cover the whole run, from chapter 1 on (G98): when the team changes floor or chapter the level being
 * left `carry`s a RunTally and the next level's MatchStats is `seed`ed with it, so every player goes on from what
 * they did before. A restart is a new run: its MatchStats is never seeded.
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
    /** What the earlier levels of the run did (RunTally); empty on the run's first level. */
    this.earlier = new RunTally();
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
      stats = this._fresh(id);
      this.players.set(id, stats);
    }
    return stats;
  }

  /** A player's counter, starting from what they did on the earlier levels of the run. */
  _fresh(id) {
    const stats = new PlayerStats(id);
    const record = this.earlier.of(id);
    return record ? stats.add(record) : stats;
  }

  /**
   * Goes on from the earlier levels of the run (a RunTally, or null for none). Called once, when the level is set up;
   * a player already counted here gets the earlier numbers added.
   */
  seed(tally) {
    if (this.earlier.players.length > 0 || this.earlier.kills > 0) throw new Error('MatchStats is already seeded');
    this.earlier = tally ?? new RunTally();
    for (const [id, stats] of this.players) this.players.set(id, this._fresh(id).add(stats.toCarry()));
  }

  /** The team's kills on the earlier levels of the run. */
  get earlierKills() {
    return this.earlier.kills;
  }

  /**
   * The whole run so far, for the next level. `kills` is this level's team kill count (GameSession.kills), added to
   * the earlier levels'; every player counted here or earlier is kept.
   */
  carry(kills = 0) {
    const records = new Map(this.earlier.players.map(record => [record.id, record]));
    for (const [id, stats] of this.players) records.set(id, stats.toCarry());
    return new RunTally(this.earlier.kills + kills, [...records.values()]);
  }

  /** One plain record { id, kills, revives, downs, weapon } per id, in the order given, zeros for a player who did nothing. */
  rows(ids) {
    return ids.map(id => (this._of(id) ?? this._fresh(id)).toJSON());
  }

  dispose() {
    for (const unsubscribe of this._unsubscribe) unsubscribe();
    this._unsubscribe = [];
    this.players.clear();
  }
}
