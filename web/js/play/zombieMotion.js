const appearances = new Map(Object.entries({
  walker: { width: 1, stature: 1, hunch: 0.18, coat: 0x526254, trousers: 0x343d43, skin: 0x8c9781, stride: 0.65 },
  runner: { width: 0.8, stature: 0.98, hunch: 0.42, coat: 0x866e4f, trousers: 0x4f403e, skin: 0x9b8f7f, stride: 0.52 },
  tank: { width: 1.38, stature: 1.05, hunch: 0.13, coat: 0x536878, trousers: 0x384556, skin: 0x82938d, stride: 0.78 },
  exploder: { width: 1.08, stature: 0.89, hunch: 0.31, coat: 0x784f4c, trousers: 0x514047, skin: 0x9b8175, stride: 0.58, abdomen: 1.5 },
}).map(([type, appearance]) => [type, Object.freeze(appearance)]));

export const zombieAppearance = type => appearances.get(type);

export const ZOMBIE_TIMING = Object.freeze({ attack: 0.32, hit: 0.14, fall: 0.38, corpse: 0.85 });

export function advanceZombiePhase(phase, distance, stride) {
  return (phase + distance / stride * Math.PI) % (2 * Math.PI);
}

export function zombiePose(phase, gait, attackAge, deathAge) {
  const swing = Math.sin(phase) * gait;
  const strike = attackAge < ZOMBIE_TIMING.attack ? Math.sin(Math.PI * attackAge / ZOMBIE_TIMING.attack) : 0;
  const fall = Math.min(deathAge / ZOMBIE_TIMING.fall, 1);
  return {
    leftLeg: swing * 0.58 * (1 - fall),
    rightLeg: -swing * 0.58 * (1 - fall),
    leftArm: 0.38 - swing * 0.48 + strike * 1.18,
    rightArm: 0.52 + swing * 0.48 + strike * 1.05,
    lean: -strike * 0.21,
    fall: fall * fall * (3 - 2 * fall) * Math.PI / 2,
  };
}
