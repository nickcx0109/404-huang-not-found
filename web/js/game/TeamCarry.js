import { CarryOverState } from './CarryOverState.js';
import { REVIVE_HEALTH } from '../pickups/ReviveInteraction.js';

/**
 * What the team takes to the next level: one CarryOverState per player id. Moving between floors takes everyone
 * as they are (the caller checks TeamTravel.canLeave first). Moving on to the next chapter (`newChapter`) also
 * takes everyone: the fallen arrive with REVIVE_HEALTH and what they carried, as if a teammate had stood them
 * up (G120). The server's changeLevel and the single-player AI teammates use this one rule.
 */
export class TeamCarry {
  /**
   * How one player arrives in the next chapter: standing keeps their own health, the fallen get REVIVE_HEALTH.
   * @returns {CarryOverState}
   */
  static chapterArrival(player) {
    const standing = player.damageable.alive && !player.downed;
    return standing ? CarryOverState.capture(player) : CarryOverState.capture(player, { health: REVIVE_HEALTH });
  }

  /**
   * @param {{id: string, downed?: boolean, damageable: {alive: boolean}}[]} players
   * @param {{newChapter?: boolean}} [options]
   * @returns {Map<string, CarryOverState>}
   */
  static capture(players, { newChapter = false } = {}) {
    const read = newChapter ? TeamCarry.chapterArrival : CarryOverState.capture;
    return new Map(players.map(player => [player.id, read(player)]));
  }
}
