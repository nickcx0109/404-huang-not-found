/**
 * Every number of the chapter 3 final boss in one place (docs/story/final-boss.md): the giant mutated
 * zombie on the roof. Times are seconds, distances metres, damage health points. Pure data, no DOM.
 */
export const BOSS_RULES = Object.freeze({
  /** Health of a full team of three players. */
  health: 26400,
  /**
   * Share of `health` by team size, index = players - 1 (one player 6600, two 13200, three 26400); a bigger team
   * uses the last share.
   */
  healthShares: Object.freeze([0.25, 0.5, 1]),
  /**
   * Walking speed in phase 1 and in phase 2 (m/s). A player walks 4.5 and sprints 7 (PlayerSpeed): phase 1 is
   * 0.8 of walking, phase 2 as fast as walking, so backing away only gains ground while the stamina lasts.
   */
  speed: 3.6,
  phaseTwoSpeed: 4.5,
  /** Phase 2 starts when health falls to this share of the maximum or below. */
  phaseTwoAt: 0.5,
  /** In phase 2 every cooldown between moves is multiplied by this. */
  phaseTwoCooldownScale: 0.65,
  /**
   * Size relative to a normal zombie: its hit volume and head height (the walking column stays normal).
   * 8: about 14 m tall, a body radius of about 2.8 m.
   */
  scale: 8,
  /** How much of a hit's knockback / stop it takes: none, it never reels. */
  pushScale: 0,
  stunScale: 0,
  /** Share of its maximum health one lethal (sniper) hit takes away; other zombies just die (Enemy.lethalHitDamage). */
  lethalHitShare: 0.03,
  /** Seconds after it appears (it has just climbed up onto the roof) before it walks or starts a move. */
  entrance: 2.5,

  /** Swipe: a melee blow on the player it chases, when they are within `swipeReach` of its body's edge. */
  swipeDamage: 40,
  swipeReach: 2,
  swipeWindup: 0.5,
  swipeRecover: 0.5,
  swipeCooldown: 1,

  /** Slam: raises up for `slamWindup`, then hits the ground; every player within `slamRadius` with a clear line is hurt. */
  slamDamage: 50,
  /** Centre to the player's edge: about 4 m past the edge of its body. */
  slamRadius: 7,
  /** It only starts a slam when the player it chases is this close (centre to centre). */
  slamTrigger: 5,
  slamWindup: 1.2,
  slamRecover: 0.8,
  slamCooldown: 4.5,

  /**
   * Charge: after `chargeWindup` dashes straight at where its target stood, `chargeOvershoot` past it. The lane is
   * as wide as its body, so a player on the line has to step about 3.2 m aside: the long wind-up leaves the time.
   */
  chargeDamage: 50,
  chargeWindup: 1.1,
  chargeSpeed: 14,
  /** It only charges at a player this far away (centre to centre) with nothing in between. */
  chargeMinRange: 8,
  chargeMaxRange: 22,
  chargeOvershoot: 3,
  chargeRecover: 0.8,
  chargeCooldown: 5.5,

  /**
   * Summon: it stops and roars for `summonWindup`, then small zombies come: `summonNearShare` of them on a ring
   * `summonRingMin`..`summonRingMax` metres around the player it chases, the rest at the level's zombie spawn areas.
   * The share is 0 (G104): on the roof they all come up the stairs, none out of thin air next to a player.
   * Usable at any distance. Its warning is a ring of `summonRadius` around the boss.
   */
  summonWindup: 1.5,
  summonRecover: 1,
  summonCooldown: 20,
  /** Seconds from the first time the boss could pick a move (the end of its entrance) to its first summon. */
  summonOpening: 3,
  summonCount: 10,
  phaseTwoSummonCount: 14,
  /** Other enemies alive at once on the field, never more (the boss's own and the phase 2 trickle together). */
  summonCap: 24,
  /** Share of each summon that are runners; the rest are walkers. */
  summonRunnerShare: 0.3,
  summonNearShare: 0,
  summonRingMin: 5,
  summonRingMax: 8,
  summonRadius: 8,

  /**
   * Spit: rears back for `spitWindup`, then spits a glob of acid from its mouth at where the player it chases stood
   * when it began; the glob lands `spitFlight` seconds later and leaves a pool of `spitPoolRadius` (to the edge of
   * a player's body) that burns every player in it `spitDamagePerSecond` for `spitPoolSeconds`. Wind-up and flight
   * together (2.1 s) leave a walking player the time to get out of the ring before it lands.
   */
  spitWindup: 0.9,
  spitFlight: 1.2,
  spitRecover: 0.6,
  spitCooldown: 7,
  /** It only spits at a player this far away (centre to centre) with nothing in between. */
  spitMinRange: 9,
  spitMaxRange: 26,
  spitPoolRadius: 3,
  spitPoolSeconds: 6,
  spitDamagePerSecond: 12,
});

/** Rules counted in whole zombies. */
const WHOLE = ['summonCount', 'phaseTwoSummonCount', 'summonCap'];

/** BOSS_RULES with the given overrides; throws on numbers that make no game. */
export function bossRules(overrides = {}) {
  const rules = { ...BOSS_RULES };
  for (const key of Object.keys(BOSS_RULES)) if (overrides[key] !== undefined) rules[key] = overrides[key];
  for (const [key, value] of Object.entries(rules)) {
    if (key === 'healthShares') continue;
    if (!Number.isFinite(value) || value < 0) throw new RangeError('Boss rule "' + key + '" must be a number of 0 or more');
  }
  for (const key of ['health', 'speed', 'phaseTwoSpeed', 'scale', 'slamRadius', 'slamWindup', 'chargeWindup', 'chargeSpeed']) {
    if (rules[key] <= 0) throw new RangeError('Boss rule "' + key + '" must be more than 0');
  }
  const shares = rules.healthShares;
  if (!Array.isArray(shares) || shares.length < 1 || shares.some(share => !Number.isFinite(share) || share <= 0)) {
    throw new RangeError('Boss health shares must be a list of numbers above 0');
  }
  if (shares.some((share, index) => index > 0 && share < shares[index - 1])) {
    throw new RangeError('A bigger team never makes the boss weaker (health shares must not decrease)');
  }
  rules.healthShares = Object.freeze([...shares]);
  if (rules.phaseTwoAt <= 0 || rules.phaseTwoAt >= 1) throw new RangeError('Phase 2 starts at a share of health (0..1)');
  if (rules.phaseTwoCooldownScale <= 0 || rules.phaseTwoCooldownScale > 1) {
    throw new RangeError('Phase 2 cooldowns are a share of the phase 1 cooldowns (0..1]');
  }
  if (rules.scale < 1) throw new RangeError('The boss is not smaller than a normal zombie');
  if (rules.pushScale > 1 || rules.stunScale > 1) throw new RangeError('Push and stun scales are shares (0..1)');
  if (rules.slamTrigger > rules.slamRadius) throw new RangeError('A slam must start with its target inside the radius');
  if (rules.chargeMinRange >= rules.chargeMaxRange) throw new RangeError('Charge range is empty');
  for (const key of WHOLE) if (!Number.isInteger(rules[key])) throw new RangeError('Boss rule "' + key + '" counts whole zombies');
  if (rules.summonWindup <= 0) throw new RangeError('A summon needs a wind-up players can see');
  if (rules.summonRunnerShare > 1 || rules.summonNearShare > 1) throw new RangeError('Summon shares are shares (0..1)');
  if (rules.summonRingMin > rules.summonRingMax) throw new RangeError('Summon ring is empty');
  for (const key of ['spitWindup', 'spitFlight', 'spitPoolRadius', 'spitPoolSeconds']) {
    if (rules[key] <= 0) throw new RangeError('Boss rule "' + key + '" must be more than 0');
  }
  if (rules.spitMinRange >= rules.spitMaxRange) throw new RangeError('Spit range is empty');
  return Object.freeze(rules);
}

/**
 * The boss's health for this many players: `health` times the share for the team size (`healthShares`, the last
 * share for any bigger team).
 * @param {number} playerCount  whole number, 1 or more
 */
export function bossHealth(playerCount, rules = BOSS_RULES) {
  if (!Number.isInteger(playerCount) || playerCount < 1) throw new RangeError('Boss health needs a player count of 1 or more');
  const shares = rules.healthShares;
  return Math.round(rules.health * shares[Math.min(playerCount, shares.length) - 1]);
}
