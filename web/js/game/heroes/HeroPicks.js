import { HERO_IDS } from './heroes.js';

/** Outcome of HeroPicks.pick(). */
export const PickResult = Object.freeze({ OK: 'ok', TAKEN: 'taken', UNKNOWN: 'unknown' });

/**
 * Who plays which hero. One hero per player and one player per hero: the first to ask gets it,
 * anyone after is told it is taken. A player who picks again gives the earlier hero back.
 * Pure logic; the server's room asks it, so two players clicking the same card at the same
 * moment are decided in one place.
 */
export class HeroPicks {
  #heroOf = new Map();

  /** @param {readonly string[]} [ids]  the heroes that exist */
  constructor(ids = HERO_IDS) {
    this.ids = [...ids];
  }

  /** @returns {string} a PickResult */
  pick(playerId, heroId) {
    if (!this.ids.includes(heroId)) return PickResult.UNKNOWN;
    const owner = this.ownerOf(heroId);
    if (owner !== null && owner !== playerId) return PickResult.TAKEN;
    this.#heroOf.set(playerId, heroId);
    return PickResult.OK;
  }

  /** The player left: their hero is free again. Returns the hero they had, or null. */
  release(playerId) {
    const hero = this.heroOf(playerId);
    this.#heroOf.delete(playerId);
    return hero;
  }

  clear() {
    this.#heroOf.clear();
  }

  heroOf(playerId) {
    return this.#heroOf.get(playerId) ?? null;
  }

  ownerOf(heroId) {
    for (const [playerId, hero] of this.#heroOf) if (hero === heroId) return playerId;
    return null;
  }

  /** Heroes nobody has, in roster order. */
  free() {
    return this.ids.filter(id => this.ownerOf(id) === null);
  }

  /** True when every one of these players has a hero. */
  complete(playerIds) {
    return playerIds.every(id => this.heroOf(id) !== null);
  }

  /** Gives each of these players who has none the first free hero, in the order given. Returns who got what. */
  fill(playerIds) {
    const given = [];
    for (const playerId of playerIds) {
      if (this.heroOf(playerId) !== null) continue;
      const [hero] = this.free();
      if (hero === undefined) break;
      this.#heroOf.set(playerId, hero);
      given.push([playerId, hero]);
    }
    return given;
  }
}
