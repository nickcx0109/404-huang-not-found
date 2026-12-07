/**
 * What the run did on the floors and chapters already left behind (G98): the team's kill count and, per player
 * id, kills, revives, downs and how often each weapon was used. Plain JSON-safe data, made by
 * MatchStats#carry when the team changes level and handed to the next level's MatchStats (MatchStats#seed), so
 * the result screens show the whole run from chapter 1 on. No DOM, no events.
 */
export class RunTally {
  /**
   * @param {number} [kills]  the team's kills on the earlier levels
   * @param {{id: string, kills: number, revives: number, downs: number, uses: [string, number][]}[]} [players]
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
      .map(record => ({
        id: record.id, kills: record.kills, revives: record.revives, downs: record.downs,
        uses: record.uses
          .filter(use => Array.isArray(use) && typeof use[0] === 'string' && use[0] !== '' && RunTally._count(use[1]))
          .map(([weaponId, count]) => [weaponId, count]),
      }));
    return new RunTally(data.kills, players);
  }

  static _count(value) {
    return Number.isInteger(value) && value >= 0;
  }
}
