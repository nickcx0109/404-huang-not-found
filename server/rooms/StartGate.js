import { HeroPicks, PickResult } from '../../web/js/game/heroes/HeroPicks.js';

/** What `pick` can answer, beyond HeroPicks' own results. */
export const GateResult = Object.freeze({ ...PickResult, CLOSED: 'closed' });

/**
 * What stands between the host pressing start and the game beginning (Strategy).
 * The default gate is always open: start begins the game, as rooms did before heroes existed.
 * A gate never touches sockets; the room tells members what changed.
 */
export class StartGate {
  /**
   * The host pressed start in the lobby.
   * @returns {boolean} true to begin the game now, false to hold the room until the gate says so
   */
  open(room) {
    return true;
  }

  /** The host pressed start again while the room is held: settle whatever is undecided so the game can begin. */
  force(room) {}

  /** May the held room begin now (asked after every change)? */
  ready(room) {
    return true;
  }

  /** A member asked for a hero. @returns {string} a GateResult */
  pick(room, playerId, hero) {
    return GateResult.CLOSED;
  }

  /** The hero a member plays, or null. Sent with the roster. */
  heroOf(playerId) {
    return null;
  }

  /** A member left the room. */
  memberLeft(room, playerId) {}

  /** The room went back to the lobby (the game failed to start). */
  reset(room) {}
}

/**
 * Every member picks one of the three heroes before the game begins; no two get the same one.
 * The game begins by itself once everyone in the room has picked. The host may press start again
 * to begin at once: members who have not picked are given the heroes that are left.
 */
export class HeroSelectGate extends StartGate {
  constructor(picks = new HeroPicks()) {
    super();
    this.picks = picks;
    this.opened = false;
  }

  open(room) {
    this.opened = true;
    return false;
  }

  force(room) {
    this.picks.fill(room.players.map(player => player.id));
  }

  ready(room) {
    return this.picks.complete(room.players.map(player => player.id));
  }

  pick(room, playerId, hero) {
    // Picks are taken while the room chooses, not in the lobby and not once the game runs.
    if (!this.opened || room.isPlaying) return GateResult.CLOSED;
    return this.picks.pick(playerId, hero);
  }

  heroOf(playerId) {
    return this.picks.heroOf(playerId);
  }

  memberLeft(room, playerId) {
    this.picks.release(playerId);
  }

  reset(room) {
    this.opened = false;
    this.picks.clear();
  }
}
