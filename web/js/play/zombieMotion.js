import { BOSS_RULES } from '../enemies/boss/BossRules.js';

/**
 * `stride` is how far the body travels per half step (the feet swing about a metre front to back, so it stays
 * under that or the feet slide); the step rate is speed / (2 * stride), kept near a walk or a run by ZombieMotion.test.
 * `scale` (default 1) is how many times a normal zombie's size the body is drawn; the stride is in the body's own
 * metres, so a body twice as big covers twice the ground per step. `reach` (default 1) lengthens the arms from the
 * shoulder.
 */
/** How many times a normal zombie's size the boss is drawn: the same number that sizes its hit volume. */
export const BOSS_SCALE = BOSS_RULES.scale;

const appearances = new Map(Object.entries({
  walker: { width: 1, stature: 1, hunch: 0.18, coat: 0x526254, trousers: 0x343d43, skin: 0x8c9781, stride: 0.9, recoil: 1 },
  runner: { width: 0.8, stature: 0.98, hunch: 0.42, coat: 0x866e4f, trousers: 0x4f403e, skin: 0x9b8f7f, stride: 0.95, recoil: 1.2 },
  tank: { width: 1.38, stature: 1.05, hunch: 0.13, coat: 0x536878, trousers: 0x384556, skin: 0x82938d, stride: 0.75, recoil: 0.3 },
  exploder: { width: 1.08, stature: 0.89, hunch: 0.31, coat: 0x784f4c, trousers: 0x514047, skin: 0x9b8175, stride: 0.9, recoil: 1, abdomen: 1.5 },
  // The final boss on the chapter 3 roof: a hunched giant with long arms, bruised purple rags, bile-green skin and
  // the belly it swallowed Huang into.
  boss: { width: 1.5, stature: 0.96, hunch: 0.38, coat: 0x4a2340, trousers: 0x261d2b, skin: 0x9fae6a, stride: 0.65,
    recoil: 0.15, abdomen: 1.35, reach: 1.3, scale: BOSS_SCALE },
}).map(([type, appearance]) => [type, Object.freeze(appearance)]));

export const zombieAppearance = type => appearances.get(type);

/** How many times a normal zombie's size this type is drawn (1 for an unknown type). */
export const zombieScale = type => appearances.get(type)?.scale ?? 1;

/** Metres the body travels per half step in the world: the look's stride at the size it is drawn. */
export const zombieStride = look => look.stride * (look.scale ?? 1);

export const ZOMBIE_TIMING = Object.freeze({ attack: 0.32, hit: 0.14, fall: 0.38, corpse: 0.85 });

export function advanceZombiePhase(phase, distance, stride) {
  return (phase + distance / stride * Math.PI) % (2 * Math.PI);
}

/**
 * How far a hit has thrown the body, 0..1: it snaps back in the first fifth of `seconds`, then eases
 * out. Zero before the hit (negative age) and once `seconds` have passed.
 */
export function hitEnvelope(age, seconds) {
  if (!(age >= 0) || !(age < seconds)) return 0;
  const rise = seconds * 0.2;
  if (age < rise) return age / rise;
  const left = 1 - (age - rise) / (seconds - rise);
  return left * left;
}

/**
 * @param {number} [hitAge]  seconds since the last hit (Infinity for none)
 * @param {{seconds: number, lean: number, head: number}|null} [hit]  how that hit rocks the body:
 *   how long, how far the body tips back, how far the head does (radians)
 */
export function zombiePose(phase, gait, attackAge, deathAge, hitAge = Infinity, hit = null) {
  const rock = hit ? hitEnvelope(hitAge, hit.seconds) : 0;
  const swing = Math.sin(phase) * gait * (1 - rock * 0.85);
  const strike = attackAge < ZOMBIE_TIMING.attack ? Math.sin(Math.PI * attackAge / ZOMBIE_TIMING.attack) : 0;
  const fall = Math.min(deathAge / ZOMBIE_TIMING.fall, 1);
  return {
    // A hit throws the body back, flings the arms up and makes one foot catch the weight.
    leftLeg: swing * 0.58 * (1 - fall) + (hit ? rock * hit.lean * 0.7 : 0),
    rightLeg: -swing * 0.58 * (1 - fall) - (hit ? rock * hit.lean * 0.4 : 0),
    leftArm: 0.38 - swing * 0.48 + strike * 1.18 + (hit ? rock * hit.lean * 1.3 : 0),
    rightArm: 0.52 + swing * 0.48 + strike * 1.05 + (hit ? rock * hit.lean * 1.1 : 0),
    lean: -strike * 0.21 + (hit ? rock * hit.lean : 0),
    head: hit ? rock * hit.head : 0,
    fall: fall * fall * (3 - 2 * fall) * Math.PI / 2,
  };
}
