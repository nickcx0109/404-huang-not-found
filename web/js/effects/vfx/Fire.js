import { FireEffect } from './fire/FireEffect.js';

/** Create a ground fire. `duration` and `update(dt)` are in seconds. */
export function createEffect({ THREE, scene, position, radius = 3, duration = 6, quality = 'high', resources }) {
  return new FireEffect(THREE, scene, position, radius, duration, quality, resources);
}
