import { NetworkedSession } from '../../../net/NetworkedSession.js';

/**
 * What the hero select shows, worked out from the team roster: for each hero whether it is free,
 * yours or someone else's, where each player's name tag points, and who the team is still waiting
 * for. Pure logic. A roster entry is { id, name, you, hero, want? } (SnapshotStatus.roster).
 */
export class HeroLineup {
  /**
   * @param {Array<{id?: string, name?: string, you?: boolean, hero?: string|null}>} roster
   * @param {readonly string[]} heroIds
   * @returns {Array<{hero: string, state: 'free'|'mine'|'taken', owner: string, slot: number|null}>}
   *   `owner` is who has it ('' when free), `slot` their seat 1..3, which is their colour
   */
  static cards(roster, heroIds) {
    return heroIds.map(hero => {
      const owner = (roster ?? []).find(player => player.hero === hero) ?? null;
      return {
        hero,
        state: !owner ? 'free' : owner.you ? 'mine' : 'taken',
        owner: owner ? HeroLineup.nameOf(owner) : '',
        slot: owner ? HeroLineup.slotOf(owner) : null,
      };
    });
  }

  /**
   * One name tag per person who is on a hero: over the one they took (`locked`), else the one they are looking at.
   * @returns {Array<{id: string, name: string, slot: number, you: boolean, hero: string, locked: boolean}>}
   */
  static cursors(roster) {
    return (roster ?? []).filter(player => !player.bot && (player.hero || player.want)).map(player => ({
      id: player.id,
      name: HeroLineup.nameOf(player),
      slot: HeroLineup.slotOf(player),
      you: Boolean(player.you),
      hero: player.hero || player.want,
      locked: Boolean(player.hero),
    }));
  }

  /** A player's seat 1..3, the same number (and colour) as their team-room seat. */
  static slotOf(player) {
    return NetworkedSession.slotOf(player.id) + 1;
  }

  /** The hero this page's player has, or null. */
  static mine(roster) {
    return (roster ?? []).find(player => player.you)?.hero ?? null;
  }

  /** The names of the teammates who have not chosen yet (never this page's player, never an AI: it gets what is left). */
  static waitingFor(roster) {
    return (roster ?? []).filter(player => !player.hero && !player.you && !player.bot).map(HeroLineup.nameOf);
  }

  /** True when every person in the roster has a hero (the AI seats are given theirs when the game starts). */
  static complete(roster) {
    const people = (roster ?? []).filter(player => !player.bot);
    return people.length > 0 && people.every(player => Boolean(player.hero));
  }

  static nameOf(player) {
    return String(player.name || '');
  }
}
