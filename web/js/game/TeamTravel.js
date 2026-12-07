/**
 * Moving between floors needs everyone alive (a downed player counts as not alive); the server's changeLevel and
 * single-player level exits use this one rule.
 */
export class TeamTravel {
  /** @param {{damageable: {alive: boolean}}[]} players */
  static canLeave(players) {
    return players.every(player => player.damageable.alive);
  }
}
