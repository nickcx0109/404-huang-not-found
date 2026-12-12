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
   * @param {number} now  server clock, ms
   * @returns {boolean} true to begin the game now, false to hold the room until the gate says so
   */
  open(room, now) {
    return true;
  }

  /** May the host's next start cut the hold short at `now`? A gate can ask for a moment first. */
  canForce(room, now) {
    return true;
  }

  /** Has the room been held long enough at `now` that the game should begin without waiting? */
  overdue(room, now) {
    return false;
  }

  /** How long the hold lasts at most, in seconds, for the players to read; null when there is no limit. */
  get holdSeconds() {
    return null;
  }

  /** The hold ends now (the host pressed start again, or it ran out): settle whatever is undecided so the game can begin. */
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

  /** A member is looking at a hero without taking it. @returns {boolean} true when the roster changed */
  want(room, playerId, hero) {
    return false;
  }

  /** The hero a member is looking at and has not taken, or null. Sent with the roster. */
  wantOf(playerId) {
    return null;
  }

  /** A member gives their hero back. @returns {string} a GateResult */
  unpick(room, playerId) {
    return GateResult.CLOSED;
  }

  /** A member left the room. */
  memberLeft(room, playerId) {}

  /** The room went back to the lobby (the game failed to start). */
  reset(room) {}
}

/** A second start this soon after the first is the same press (a double click, a held Enter), not a decision. */
export const FORCE_DELAY_MS = 1500;
/** Hero select never holds a team longer than this; then the undecided get what is left. */
export const HERO_SELECT_LIMIT_MS = 60_000;

/** How long a full team has on the real server to take a pick back before the game begins. */
export const HERO_CONFIRM_MS = 3000;

/**
 * Every member picks one of the three heroes before the game begins; no two get the same one.
 * Until then a member can say which one they are looking at (`want`) and give a pick back (`unpick`).
 * The game begins by itself once everyone in the room has picked, after `confirmMs` (0: at once). The host may press start again
 * to begin at once, and after `limitMs` the room begins anyway: in both cases members who have
 * not picked are given the heroes that are left. So no member, and no host who went away, can
 * hold the team for ever.
 */
export class HeroSelectGate extends StartGate {
  /** @param {HeroPicks} [picks]  @param {{forceDelayMs?: number, limitMs?: number, confirmMs?: number}} [options] */
  constructor(picks = new HeroPicks(), { forceDelayMs = FORCE_DELAY_MS, limitMs = HERO_SELECT_LIMIT_MS, confirmMs = 0 } = {}) {
    super();
    this.picks = picks;
    this.confirmMs = confirmMs;
    /** Player id -> the hero they are looking at. */
    this.wants = new Map();
    /** When the whole team was first seen to have picked, or null. */
    this.completedAt = null;
    this.forceDelayMs = forceDelayMs;
    this.limitMs = limitMs;
    this.opened = false;
    this.openedAt = 0;
  }

  open(room, now) {
    this.opened = true;
    this.openedAt = now;
    return false;
  }

  canForce(room, now) {
    return this.opened && now - this.openedAt >= this.forceDelayMs;
  }

  overdue(room, now) {
    if (!this.opened) return false;
    if (this.confirmMs > 0) {
      if (!this.complete(room)) this.completedAt = null;
      else if (this.completedAt === null) this.completedAt = now;
      else if (now - this.completedAt >= this.confirmMs) return true;
    }
    return now - this.openedAt >= this.limitMs;
  }

  get holdSeconds() {
    return Math.round(this.limitMs / 1000);
  }

  force(room) {
    this.picks.fill(room.players.map(player => player.id));
  }

  /** Has everyone who has to choose chosen? */
  complete(room) {
    return this.picks.complete(room.choosers ?? room.players.map(player => player.id));
  }

  /** With a confirm time the game never begins on the pick itself: `overdue` begins it a moment later. */
  ready(room) {
    return this.confirmMs === 0 && this.complete(room);
  }

  pick(room, playerId, hero) {
    // Picks are taken while the room chooses, not in the lobby and not once the game runs.
    if (!this.opened || room.isPlaying) return GateResult.CLOSED;
    const result = this.picks.pick(playerId, hero);
    if (result === GateResult.OK) this.completedAt = null;
    return result;
  }

  unpick(room, playerId) {
    if (!this.opened || room.isPlaying) return GateResult.CLOSED;
    const hero = this.picks.release(playerId);
    if (hero === null) return GateResult.UNKNOWN;
    // They are still looking at the hero they gave back.
    this.wants.set(playerId, hero);
    this.completedAt = null;
    return GateResult.OK;
  }

  want(room, playerId, hero) {
    if (!this.opened || room.isPlaying || this.picks.heroOf(playerId) !== null) return false;
    if (!this.picks.ids.includes(hero) || this.wants.get(playerId) === hero) return false;
    this.wants.set(playerId, hero);
    return true;
  }

  wantOf(playerId) {
    return this.picks.heroOf(playerId) === null ? this.wants.get(playerId) ?? null : null;
  }

  heroOf(playerId) {
    return this.picks.heroOf(playerId);
  }

  memberLeft(room, playerId) {
    this.picks.release(playerId);
    this.wants.delete(playerId);
    this.completedAt = null;
  }

  reset(room) {
    this.opened = false;
    this.picks.clear();
    this.wants.clear();
    this.completedAt = null;
  }
}
