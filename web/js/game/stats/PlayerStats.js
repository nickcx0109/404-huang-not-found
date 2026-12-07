/**
 * What one player did in a run, for the result screens (G66): kills, teammates stood back up,
 * times downed, and how often each weapon was fired or swung. Plain counters, no events and no DOM:
 * MatchStats listens to the game and calls these.
 */
export class PlayerStats {
  constructor(id) {
    this.id = id;
    this.kills = 0;
    /** Teammates this player revived. */
    this.revives = 0;
    /** Times this player fell to zero health. */
    this.downs = 0;
    /** Shots fired or swings made, by weapon id, in the order each weapon was first used. */
    this.uses = new Map();
  }

  /** Adds what this player did earlier in the run (a RunTally record, G98) to the counts. */
  add({ kills, revives, downs, uses }) {
    this.kills += kills;
    this.revives += revives;
    this.downs += downs;
    for (const [weaponId, count] of uses) this.uses.set(weaponId, (this.uses.get(weaponId) ?? 0) + count);
    return this;
  }

  /** Everything needed to go on counting on the next level: a RunTally record. */
  toCarry() {
    return { id: this.id, kills: this.kills, revives: this.revives, downs: this.downs, uses: [...this.uses] };
  }

  addKill() { this.kills++; }
  addRevive() { this.revives++; }
  addDown() { this.downs++; }

  /** One shot, swing or throw with the weapon `weaponId`; an unnamed weapon is not counted. */
  addUse(weaponId) {
    if (typeof weaponId !== 'string' || weaponId === '') return;
    this.uses.set(weaponId, (this.uses.get(weaponId) ?? 0) + 1);
  }

  /** The id of the weapon fired or swung most (the one used first wins a tie), or null if none was used. */
  get favoriteWeapon() {
    let best = null;
    let most = 0;
    for (const [weaponId, count] of this.uses) {
      if (count > most) { best = weaponId; most = count; }
    }
    return best;
  }

  /** The plain record that goes on the wire and into the screens: { id, kills, revives, downs, weapon }. */
  toJSON() {
    return { id: this.id, kills: this.kills, revives: this.revives, downs: this.downs, weapon: this.favoriteWeapon };
  }
}
