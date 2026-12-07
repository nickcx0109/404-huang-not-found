import { CarryOverState } from './CarryOverState.js';

/**
 * What the team takes to the next level: one CarryOverState per player id. Moving between floors takes everyone
 * (the caller checks TeamTravel.canLeave first); moving on to the next chapter (`freshFallen`) takes only
 * those standing, and the fallen start the chapter fresh. The server's changeLevel and the single-player
 * AI teammates use this one rule.
 */
export class TeamCarry {
  /**
   * @param {{id: string, downed?: boolean, damageable: {alive: boolean}}[]} players
   * @param {{freshFallen?: boolean}} [options]
   * @returns {Map<string, CarryOverState>}
   */
  static capture(players, { freshFallen = false } = {}) {
    const carried = freshFallen ? players.filter(player => player.damageable.alive && !player.downed) : players;
    return new Map(carried.map(player => [player.id, CarryOverState.capture(player)]));
  }
}
