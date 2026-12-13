/**
 * What the run did on the floors and chapters already left behind (G98): the team's kill count and, per player
 * id, kills, revives, downs, how often each weapon was used, and the grade counters (G124: shots, hits,
 * friendlyDamage, rescued). Plain JSON-safe data, made by
 * MatchStats#carry when the team changes level and handed to the next level's MatchStats (MatchStats#seed), so
 * the result screens show the whole run from chapter 1 on. No DOM, no events.
 */
export class RunTally {
  /**
   * @param {number} [kills]  the team's kills on the earlier levels
   * @param {{id: string, kills: number, revives: number, downs: number, uses: [string, number][],
   *   shots: number, hits: number, friendlyDamage: number, rescued: number}[]} [players]
   */
  constructor(kills = 0, players = []) {
    this.kills = kills;
    this.players = players;
  }

  /** The record of one player id, or null when that player did nothing earlier in the run. */
  of(id) {
    return this.players.find(record => record.id === id) ?? null;
  }

  toJSON() {
    return { kills: this.kills, players: this.players.map(record => ({ ...record, uses: record.uses.map(use => [...use]) })) };
  }

  /** Reads back what toJSON wrote; null when it is not a tally, and a malformed player record is dropped. */
  static fromJSON(data) {
    if (!data || typeof data !== 'object' || !RunTally._count(data.kills) || !Array.isArray(data.players)) return null;
    const players = data.players
      .filter(record => record && typeof record.id === 'string' && record.id !== ''
        && ['kills', 'revives', 'downs'].every(key => RunTally._count(record[key])) && Array.isArray(record.uses))
      .map(record => {
        const shots = RunTally._count(record.shots) ? record.shots : 0;
        return {
        id: record.id, kills: record.kills, revives: record.revives, downs: record.downs,
        uses: record.uses
          .filter(use => Array.isArray(use) && typeof use[0] === 'string' && use[0] !== '' && RunTally._count(use[1]))
          .map(([weaponId, count]) => [weaponId, count]),
        shots,
        hits: Math.min(shots, RunTally._count(record.hits) ? record.hits : 0),
        friendlyDamage: Number.isFinite(record.friendlyDamage) && record.friendlyDamage >= 0 ? record.friendlyDamage : 0,
        rescued: RunTally._count(record.rescued) ? record.rescued : 0,
        // Optional, display only (FriendlyHitTally): a count, or null for "not known"; absent when the tally has none.
        ...(RunTally._count(record.friendlyIncidents) || record.friendlyIncidents === null ? { friendlyIncidents: record.friendlyIncidents } : {}),
        };
      });
    return new RunTally(data.kills, players);
  }

  static _count(value) {
    return Number.isInteger(value) && value >= 0;
  }
}
