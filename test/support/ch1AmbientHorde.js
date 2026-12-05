import { readFileSync } from 'node:fs';

/**
 * Chapter 1's ambient horde as it was before G54 (the whole road spawned at random, thick ahead of the players).
 * Chapter 1 now keeps only a thin trickle of it and puts most zombies in fixed groups (`ambush`), but the
 * classes behind it (FrontDensity, HordeLod, HordeRamp, AmbientHordeDirector) still run on a horde like this one,
 * so their tests keep using it as a realistic full-strength level.
 */
export const LEGACY_CH1_HORDE = Object.freeze({
  maxAlive: 26,
  perExtraPlayer: 4,
  spawnInterval: 0.8,
  minDistance: 18,
  maxDistance: 50,
  reclaimDistance: 60,
  fogDistance: 38,
  viewHalfAngle: 70,
  maxPathRatio: 2.2,
  lookAhead: 25,
  maxAwake: 40,
  pathSearchesPerStep: 3,
  front: { target: 14, minDistance: 15, maxDistance: 50, halfAngle: 45, interval: 1.5 },
  rest: { sleepDistance: 40, wakeDistance: 24, aheadAngle: 75, maxDormant: 120, drift: 1, interval: 0.25, wakePerCheck: 3 },
  directions: { front: 0.6, sides: 0.4, back: 0 },
  arcs: { front: 90, back: 180 },
  types: { walker: 55, runner: 33, tank: 4, exploder: 8 },
  route: [[0, 8], [0, -100], [90, -100], [90, -194]],
  sight: { verticalHalfAngle: 45, eyeHeight: 1.7, heights: [0.1, 0.9, 1.4, 1.85], halfWidth: 0.55, cover: [], trunkScale: 0.8, boxCover: false },
  woods: { inner: 6.6, outer: 8.1 },
  ramp: {
    points: [
      { at: 0, strength: 0.35, types: { runner: 0.3 } },
      { at: 0.2, strength: 0.35, types: { runner: 0.3 } },
      { at: 0.6, strength: 1 },
    ],
  },
});

/** The shipped chapter 1 with the pre-G54 ambient horde and no fixed groups: an AmbientHordeDirector level. */
export function ambientChapterOne() {
  const level = JSON.parse(readFileSync(new URL('../../web/levels/ch1.json', import.meta.url), 'utf8'));
  const { ambush, ...rest } = level; // eslint-disable-line no-unused-vars
  return { ...rest, horde: LEGACY_CH1_HORDE };
}
