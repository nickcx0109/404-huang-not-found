import { EVENTS } from '../events.js';

/**
 * How many times each player hit a teammate (shown on the result screens as 「誤擊隊友」). A display-only Observer of
 * the event bus, separate from MatchStats / PlayerStats / Grade: it feeds no grade and no rule, and deleting it (and its
 * four lines in GameSession) leaves the game as it was.
 *
 * One count is one *incident*, not one damage event: damage from the same shooter to the same teammate that follows the
 * previous such damage within `windowSeconds` (default 1 s, measured from the previous hit, so a burst or a burning
 * floor ticking every half second chain into one incident) belongs to the incident already open. A new incident starts
 * after a longer gap, or against another teammate. Self damage, zombie damage, hits on anything that is not a player and
 * zero damage never count. A teammate who is already downed can still be hit (DownedHealth reports it as damage too), and
 * that counts like any other hit.
 *
 * `null` means "no reliable data": this player's earlier floors/chapters were counted by something that did not keep
 * the number (an old tally). The screen then says so instead of showing a count that covers only the last level.
 * It counts the whole run (like MatchStats): `stamp` writes the totals onto the RunTally that goes to the next level,
 * `seed` reads them back. The clock is injected (the session's `ctx.time`), so tests need no timers. Run it only where
 * the game is authoritative (GameSession): a client re-emitting the server's damage events would count twice.
 */
export class FriendlyHitTally {
  static WINDOW_SECONDS = 1;

  /**
   * @param {{on(name: string, handler: Function): Function}} events
   * @param {{isPlayer?: (id: string) => boolean, now?: () => number, windowSeconds?: number}} [options]
   */
  constructor(events, { isPlayer = () => true, now = () => 0, windowSeconds = FriendlyHitTally.WINDOW_SECONDS } = {}) {
    this.isPlayer = isPlayer;
    this.now = now;
    this.windowSeconds = windowSeconds;
    /** Incidents on this level, by shooter id. */
    this.counts = new Map();
    /** When each `shooter>target` pair was last hurt. */
    this._last = new Map();
    /** What the earlier levels of the run counted, by player id: a number, or null for "not known". */
    this.earlier = new Map();
    this._unsubscribe = [
      events.on(EVENTS.ENTITY_DAMAGED, ({ entity, info, amount }) => this._damaged(entity?.id, info?.sourceId, amount)),
    ];
  }

  _damaged(targetId, sourceId, amount) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    if (!(amount > 0) || !this.isPlayer(sourceId) || !this.isPlayer(targetId)) return;
    const time = this.now();
    const key = sourceId + '>' + targetId;
    const last = this._last.get(key);
    this._last.set(key, time);
    if (last !== undefined && time - last <= this.windowSeconds) return; // still the same incident
    this.counts.set(sourceId, (this.counts.get(sourceId) ?? 0) + 1);
  }

  /** The player's incidents over the whole run so far, or null when part of the run was not counted. */
  hitsOf(id) {
    const before = this.earlier.has(id) ? this.earlier.get(id) : 0;
    return before === null ? null : before + (this.counts.get(id) ?? 0);
  }

  /**
   * Goes on from the earlier levels (a RunTally, or null for a new run). A player who has a record without the number
   * (made before this existed) is unknown; a player with no record did nothing before and starts at 0.
   */
  seed(tally) {
    this.earlier.clear();
    for (const record of tally?.players ?? []) {
      this.earlier.set(record.id, Number.isInteger(record.friendlyIncidents) && record.friendlyIncidents >= 0 ? record.friendlyIncidents : null);
    }
    return this;
  }

  /** Writes each record's run total (`friendlyIncidents`) onto the RunTally for the next level, and returns it. */
  stamp(tally) {
    for (const record of tally.players) record.friendlyIncidents = this.hitsOf(record.id);
    return tally;
  }

  /**
   * The result rows with `friendlyIncidents` added (a number or null). A row that already has a finite `friendlyHits`
   * (a count the game itself keeps) is left alone, so a native count always wins over this Observer's.
   */
  annotate(rows) {
    return rows.map(row => (Number.isFinite(row.friendlyHits) ? row : { ...row, friendlyIncidents: this.hitsOf(row.id) }));
  }

  dispose() {
    for (const unsubscribe of this._unsubscribe) unsubscribe();
    this._unsubscribe = [];
    this.counts.clear();
    this._last.clear();
    this.earlier.clear();
  }
}
