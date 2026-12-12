/**
 * What one player did in a run, for the result screens (G66): kills, teammates stood back up,
 * times downed, how often each weapon was fired or swung and, for the result grade (G124), gun shots and hits,
 * health taken from teammates and times this player was revived. Plain counters, no events and no DOM:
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
    /** Gun trigger pulls (weapons that use ammo). */
    this.shots = 0;
    /** Gun pulls that struck a zombie. */
    this.hits = 0;
    /** Health this player took from teammates (after the friendly-fire multiplier), a float. */
    this.friendlyDamage = 0;
    /** Times this player was revived by someone else. */
    this.rescued = 0;
  }

  /** Adds what this player did earlier in the run (a RunTally record, G98) to the counts. */
  add({ kills, revives, downs, uses, shots, hits, friendlyDamage, rescued }) {
    this.kills += kills;
    this.revives += revives;
    this.downs += downs;
    this.shots += shots ?? 0;
    this.hits += hits ?? 0;
    this.friendlyDamage += friendlyDamage ?? 0;
    this.rescued += rescued ?? 0;
    for (const [weaponId, count] of uses) this.uses.set(weaponId, (this.uses.get(weaponId) ?? 0) + count);
    return this;
  }

  /** Everything needed to go on counting on the next level: a RunTally record. */
  toCarry() {
    return {
      id: this.id, kills: this.kills, revives: this.revives, downs: this.downs, uses: [...this.uses],
      shots: this.shots, hits: this.hits, friendlyDamage: this.friendlyDamage, rescued: this.rescued,
    };
  }

  addKill() { this.kills++; }
  addRevive() { this.revives++; }
  addDown() { this.downs++; }
  addRescued() { this.rescued++; }

  /** One gun trigger pull; `hit` is true when it struck a zombie. */
  addShot(hit) {
    this.shots++;
    if (hit) this.hits++;
  }

  /** Health removed from a teammate by this player; ignored unless a positive finite number. */
  addFriendlyDamage(amount) {
    if (Number.isFinite(amount) && amount > 0) this.friendlyDamage += amount;
  }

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

  /** The plain record for the screens: { id, kills, revives, downs, weapon, shots, hits, friendlyDamage, rescued }. */
  toJSON() {
    return {
      id: this.id, kills: this.kills, revives: this.revives, downs: this.downs, weapon: this.favoriteWeapon,
      shots: this.shots, hits: this.hits, friendlyDamage: this.friendlyDamage, rescued: this.rescued,
    };
  }
}
