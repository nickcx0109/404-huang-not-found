/**
 * How good a simulated player is (G50): the human limits the bot plays under, in one table so the three
 * levels can be compared side by side and `normal` can be tuned against real play-test numbers
 * (docs/tech/SIM_PLAYTEST.md). Angles are radians, times seconds, distances metres.
 *
 * - reactionSeconds / reactionJitter: from first seeing a zombie to doing something about it
 * - alertReaction: share of the reaction time paid for a new zombie while already fighting one
 * - aimBase / aimPerMeter / movingAimScale: spread (1 sigma) of where the crosshair ends up, growing with
 *   distance and while walking
 * - turnRate: fastest the view can turn (mouse flick limit); aimTolerance: how close the crosshair must
 *   settle before clicking
 * - clicksPerSecond: fastest a semi-automatic trigger is clicked
 * - headshotShare: how often the aim goes for the head instead of the chest
 * - distractionPerSecond / distractionSeconds: chance a second of losing focus, and how long it lasts
 * - engageRange: zombies closer than this get shot at instead of walked past
 * - keepDistance / backpedal: backs away from a zombie closer than keepDistance (when backpedal is on)
 * - pushDistance: keeps walking toward the goal while shooting when the nearest zombie is further than this
 * - sprintFrom: sprints only with at least this much of the stamina bar left (0 sprints until empty)
 * - healAt: health at which a carried bandage is used when nothing is close
 * - lootRadius: how far off the road a seen item is worth a detour
 * - tacticalReloadAt: reloads a magazine below this share when nothing is close (0 never)
 */
export class SkillProfile {
  constructor(name, values) {
    this.name = name;
    for (const key of SkillProfile.KEYS) {
      const value = values[key];
      if (typeof value === 'boolean' ? key !== 'backpedal' : !Number.isFinite(value) || value < 0) {
        throw new RangeError(`Skill ${name}: invalid ${key}`);
      }
      this[key] = value;
    }
    Object.freeze(this);
  }

  /** Seconds this player needs to react to something new; `alert` while already fighting. */
  reactionDelay(random, alert = false) {
    const base = this.reactionSeconds * (alert ? this.alertReaction : 1);
    return Math.max(0.05, base + (random() * 2 - 1) * this.reactionJitter);
  }

  /** One sigma of aim error, in radians, at `distance` metres. */
  aimSigma(distance, moving = false) {
    return (this.aimBase + this.aimPerMeter * Math.max(0, distance)) * (moving ? this.movingAimScale : 1);
  }

  /**
   * A fresh aim error { yaw, pitch } in radians (normal distribution, clamped to three sigma so one bad
   * sample never points backwards).
   */
  sampleAimError(random, distance, moving = false) {
    const sigma = this.aimSigma(distance, moving);
    const limit = 3 * sigma;
    const clamp = value => Math.max(-limit, Math.min(limit, value));
    return { yaw: clamp(gaussian(random) * sigma), pitch: clamp(gaussian(random) * sigma * 0.7) };
  }

  /** Returns a copy with some numbers changed (calibration, tests). */
  with(changes, name = this.name) {
    return new SkillProfile(name, { ...this, ...changes });
  }

  static get(name) {
    const profile = SKILLS[name];
    if (!profile) throw new RangeError(`Unknown skill "${name}" (use ${Object.keys(SKILLS).join(', ')})`);
    return profile;
  }

  static names() {
    return Object.keys(SKILLS);
  }
}

SkillProfile.KEYS = Object.freeze([
  'reactionSeconds', 'reactionJitter', 'alertReaction', 'aimBase', 'aimPerMeter', 'movingAimScale', 'turnRate',
  'aimTolerance', 'clicksPerSecond', 'headshotShare', 'distractionPerSecond', 'distractionSeconds', 'engageRange',
  'keepDistance', 'backpedal', 'pushDistance', 'sprintFrom', 'healAt', 'lootRadius', 'tacticalReloadAt',
]);

/** Box–Muller: one standard normal sample from a uniform `random`. */
export function gaussian(random) {
  const u = Math.max(1e-9, random());
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** The three levels, side by side. `normal` is the one to calibrate against real players. */
const SKILLS = Object.freeze({
  novice: new SkillProfile('novice', {
    reactionSeconds: 0.45, reactionJitter: 0.12, alertReaction: 0.8,
    aimBase: 0.05, aimPerMeter: 0.0025, movingAimScale: 1.8,
    turnRate: 2.6, aimTolerance: 0.07, clicksPerSecond: 2.5, headshotShare: 0,
    distractionPerSecond: 0.08, distractionSeconds: 1.2,
    engageRange: 16, keepDistance: 0, backpedal: false, pushDistance: 18, sprintFrom: 0,
    healAt: 25, lootRadius: 6, tacticalReloadAt: 0,
  }),
  normal: new SkillProfile('normal', {
    reactionSeconds: 0.25, reactionJitter: 0.06, alertReaction: 0.6,
    aimBase: 0.022, aimPerMeter: 0.001, movingAimScale: 1.5,
    turnRate: 5, aimTolerance: 0.035, clicksPerSecond: 4, headshotShare: 0.25,
    distractionPerSecond: 0.03, distractionSeconds: 0.8,
    engageRange: 24, keepDistance: 4, backpedal: true, pushDistance: 9, sprintFrom: 0.35,
    healAt: 45, lootRadius: 12, tacticalReloadAt: 0.3,
  }),
  expert: new SkillProfile('expert', {
    reactionSeconds: 0.18, reactionJitter: 0.04, alertReaction: 0.5,
    aimBase: 0.008, aimPerMeter: 0.0004, movingAimScale: 1.3,
    turnRate: 8, aimTolerance: 0.02, clicksPerSecond: 6, headshotShare: 0.6,
    distractionPerSecond: 0.01, distractionSeconds: 0.5,
    engageRange: 30, keepDistance: 5, backpedal: true, pushDistance: 7, sprintFrom: 0.5,
    healAt: 55, lootRadius: 16, tacticalReloadAt: 0.5,
  }),
});
