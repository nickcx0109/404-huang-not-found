/**
 * The numbers of the roof fight that belong to the objective (docs/story/final-boss.md): when the
 * boss comes and how the small zombies join in its second phase. The boss's own combat numbers live
 * with the boss. A level file may override any of them in its `objective` block.
 */
export const BOSS_FIGHT_RULES = Object.freeze({
  /** Metres added to the trigger marker's radius (the shipped roof's trigger, `pad_deck`, already covers the whole pad). */
  triggerReach: 0,
  /** Small zombies that arrive together in phase 2. */
  addsPerWave: 3,
  /** Seconds from one arrival of small zombies to the next in phase 2. */
  addInterval: 12,
  /**
   * The trickle only tops the field up to this many small zombies alive (every enemy but the boss, its own
   * summons included); the boss's summons have their own, higher cap (BossRules.summonCap).
   */
  maxAdds: 6,
  /** Registered enemy type of the small zombies. */
  addType: 'walker',
});

/** BOSS_FIGHT_RULES with the given overrides (unknown keys are ignored); throws on values that make no game. */
export function bossFightRules(overrides = {}) {
  const rules = { ...BOSS_FIGHT_RULES };
  for (const key of Object.keys(BOSS_FIGHT_RULES)) if (overrides[key] !== undefined) rules[key] = overrides[key];
  for (const key of ['triggerReach', 'addsPerWave', 'addInterval', 'maxAdds']) {
    if (!Number.isFinite(rules[key]) || rules[key] < 0) throw new RangeError('Boss fight rule "' + key + '" must be a number of 0 or more');
  }
  if (!Number.isInteger(rules.addsPerWave) || !Number.isInteger(rules.maxAdds)) {
    throw new RangeError('Boss fight adds are counted in whole zombies');
  }
  if (rules.addInterval <= 0) throw new RangeError('Boss fight addInterval must be more than 0 seconds');
  if (typeof rules.addType !== 'string' || rules.addType === '') throw new TypeError('Boss fight addType must be an enemy type name');
  return Object.freeze(rules);
}
