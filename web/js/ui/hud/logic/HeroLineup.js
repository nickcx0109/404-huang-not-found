/**
 * What the hero select shows, worked out from the team roster: for each hero whether it is free,
 * yours or someone else's, and who the team is still waiting for. Pure logic.
 * A roster entry is { id, name, displayId?, you, hero } (SnapshotStatus.roster).
 */
export class HeroLineup {
  /**
   * @param {Array<{name?: string, displayId?: string, you?: boolean, hero?: string|null}>} roster
   * @param {readonly string[]} heroIds
   * @returns {Array<{hero: string, state: 'free'|'mine'|'taken', owner: string}>}  `owner` is who has it, '' when free
   */
  static cards(roster, heroIds) {
    return heroIds.map(hero => {
      const owner = (roster ?? []).find(player => player.hero === hero) ?? null;
      return {
        hero,
        state: !owner ? 'free' : owner.you ? 'mine' : 'taken',
        owner: owner ? HeroLineup.nameOf(owner) : '',
      };
    });
  }

  /** The hero this page's player has, or null. */
  static mine(roster) {
    return (roster ?? []).find(player => player.you)?.hero ?? null;
  }

  /** The names of the teammates who have not chosen yet (never this page's player). */
  static waitingFor(roster) {
    return (roster ?? []).filter(player => !player.hero && !player.you).map(HeroLineup.nameOf);
  }

  /** True when everyone in the roster has a hero. */
  static complete(roster) {
    return (roster ?? []).length > 0 && roster.every(player => Boolean(player.hero));
  }

  static nameOf(player) {
    return String(player.displayId || player.name || '');
  }
}
