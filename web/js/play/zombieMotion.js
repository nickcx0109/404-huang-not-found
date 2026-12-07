import { BOSS_RULES } from '../enemies/boss/BossRules.js';

/**
 * `stride` is how far the body travels per half step (the feet swing about a metre front to back, so it stays
 * under that or the feet slide); the step rate is speed / (2 * stride), kept near a walk or a run by ZombieMotion.test.
 * `scale` (default 1) is how many times a normal zombie's size the body is drawn; the stride is in the body's own
 * metres, so a body twice as big covers twice the ground per step. `reach` (default 1) lengthens the arms from the
 * shoulder. `swing` (default 1) is how far the legs and arms swing while walking, as a share of a zombie's: a
 * shorter stride needs a shorter swing, or the feet slide. `topple` (default 0, body metres) is how far behind
 * where it stood a body comes to rest when it falls: it goes over backwards past its feet instead of folding up
 * on the spot (scaled with the body like the stride). `armHang` (default 0, radians) swings the arms back from a
 * zombie's reaching pose: a hunched giant's hang straight down to the ground beside it instead of reaching metres
 * ahead (a swing of the claws still lifts them). `haze` (default 0.85, ZombieMeshes) is how much of its
 * distance the fog counts: a 14 m giant looms out of the fog from across a roof a zombie would vanish into.
 * `remains` (default false): the fallen body is never cleared away and lies there until the level ends (the boss,
 * whose corpse Huang bursts out of).
 */
/** How many times a normal zombie's size the boss is drawn: the same number that sizes its hit volume. */
export const BOSS_SCALE = BOSS_RULES.scale;

const appearances = new Map(Object.entries({
  walker: { width: 1, stature: 1, hunch: 0.18, coat: 0x526254, trousers: 0x343d43, skin: 0x8c9781, stride: 0.9, recoil: 1 },
  runner: { width: 0.8, stature: 0.98, hunch: 0.42, coat: 0x866e4f, trousers: 0x4f403e, skin: 0x9b8f7f, stride: 0.95, recoil: 1.2 },
  tank: { width: 1.38, stature: 1.05, hunch: 0.13, coat: 0x536878, trousers: 0x384556, skin: 0x82938d, stride: 0.75, recoil: 0.3 },
  exploder: { width: 1.08, stature: 0.89, hunch: 0.31, coat: 0x784f4c, trousers: 0x514047, skin: 0x9b8175, stride: 0.9, recoil: 1, abdomen: 1.5 },
  // The Pouncer: starved and stooped, the longest arms of any zombie, drawn by its own body (bodies/pouncerBody.js).
  pouncer: { width: 0.78, stature: 1.03, hunch: 0.5, coat: 0x46575c, trousers: 0x2e3338, skin: 0xa5ad98, stride: 0.95,
    recoil: 1.1 },
  // The final boss on the chapter 3 roof (storyboard ch4/07): a hunched mountain of earth-brown rotting flesh, the
  // pale swollen belly it swallowed Huang into, long arms ending in huge hands. Its legs swing short of a zombie's
  // (`swing`) so its slow giant steps match its stride, and it topples back past its feet (`topple`) when it falls.
  boss: { width: 1.6, stature: 0.95, hunch: 0.5, coat: 0x8a734c, trousers: 0x5e4a32, skin: 0x9a8560, stride: 0.55,
    swing: 0.62, recoil: 0.15, abdomen: 1.35, reach: 1.3, topple: 1.15, armHang: 0.95, haze: 0.45, scale: BOSS_SCALE,
    remains: true },
}).map(([type, appearance]) => [type, Object.freeze(appearance)]));

export const zombieAppearance = type => appearances.get(type);

/** How many times a normal zombie's size this type is drawn (1 for an unknown type). */
export const zombieScale = type => appearances.get(type)?.scale ?? 1;

/** Metres the body travels per half step in the world: the look's stride at the size it is drawn. */
export const zombieStride = look => look.stride * (look.scale ?? 1);

/**
 * How many times as long a body of this size takes to fall and to lie there as a life-size zombie: a body N times
 * as tall topples like a pendulum N times as long, sqrt(N) times as slowly (a 14 m giant does not drop in 0.4 s).
 */
export const zombieTempo = scale => Math.sqrt(scale > 0 ? scale : 1);

/** How far over a body is `deathAge` seconds (at life-size tempo) after it died: 0 standing .. 1 flat. */
export function zombieFall(deathAge) {
  const fall = Math.min(Math.max(deathAge, 0) / ZOMBIE_TIMING.fall, 1);
  return fall * fall * (3 - 2 * fall);
}

/**
 * How a body holds itself in a phase of a special attack (the `pose` a Pouncer's record carries): joint angles in
 * radians plus `drop` (metres the hips sink) and `pitch` (the whole body tipping forward when negative). A zombie
 * easing into one swaps its walking swing for these.
 */
const stances = new Map(Object.entries({
  // Coiled low, arms hanging forward: the warning before it springs.
  crouch: { drop: 0.34, pitch: -0.1, lean: -0.55, head: -0.25, leftArm: 0.5, rightArm: 0.5, leftLeg: 0.95, rightLeg: 0.95 },
  // Stretched out in the air, arms reaching ahead, legs trailing.
  leap: { drop: 0, pitch: -1.15, lean: -0.1, head: 0.5, leftArm: 2.7, rightArm: 2.7, leftLeg: -0.5, rightLeg: -0.8 },
  // Sprawled over its victim, the claws going.
  pin: { drop: 0.5, pitch: -0.55, lean: -0.6, head: -0.1, leftArm: 1.2, rightArm: 1.0, leftLeg: 1.1, rightLeg: 0.8 },
  // Knocked to its knees after a miss, shaking itself.
  recover: { drop: 0.52, pitch: -0.2, lean: -0.45, head: -0.4, leftArm: 0.1, rightArm: 0.25, leftLeg: 1.2, rightLeg: 1.1 },
}).map(([name, stance]) => [name, Object.freeze(stance)]));

export const zombieStance = name => stances.get(name) ?? null;

/**
 * Mixes a walking pose toward a stance: `weight` 0 is the pose as it is, 1 the stance (plus what a swing of the
 * claws or a hit adds on top). Returns the same object with `drop` and `pitch` set.
 */
export function blendStance(pose, stance, weight) {
  if (!stance || weight <= 0) {
    pose.drop = 0;
    pose.pitch = 0;
    return pose;
  }
  const mix = (walk, held, extra = 0) => walk + (held + extra - walk) * weight;
  pose.leftLeg = mix(pose.leftLeg, stance.leftLeg);
  pose.rightLeg = mix(pose.rightLeg, stance.rightLeg);
  // A swing of the claws (a pin's every scratch) still lifts the arms on top of the held pose.
  pose.leftArm = mix(pose.leftArm, stance.leftArm, pose.strike * 1.1);
  pose.rightArm = mix(pose.rightArm, stance.rightArm, pose.strike * 1.0);
  pose.lean = mix(pose.lean, stance.lean);
  pose.head = mix(pose.head, stance.head);
  pose.drop = stance.drop * weight;
  pose.pitch = stance.pitch * weight;
  return pose;
}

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
  const fallen = zombieFall(deathAge);
  return {
    // A hit throws the body back, flings the arms up and makes one foot catch the weight.
    leftLeg: swing * 0.58 * (1 - fall) + (hit ? rock * hit.lean * 0.7 : 0),
    rightLeg: -swing * 0.58 * (1 - fall) - (hit ? rock * hit.lean * 0.4 : 0),
    leftArm: 0.38 - swing * 0.48 + strike * 1.18 + (hit ? rock * hit.lean * 1.3 : 0),
    rightArm: 0.52 + swing * 0.48 + strike * 1.05 + (hit ? rock * hit.lean * 1.1 : 0),
    lean: -strike * 0.21 + (hit ? rock * hit.lean : 0),
    head: hit ? rock * hit.head : 0,
    strike,
    fall: fallen * Math.PI / 2,
  };
}
