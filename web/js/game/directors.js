import { TimedWaveDirector } from './TimedWaveDirector.js';
import { AmbientHordeDirector } from './AmbientHordeDirector.js';
import { StreamDirector } from './StreamDirector.js';
import { SURVIVAL_WAVES } from './waves/survival.js';

/**
 * The ways a level can bring its zombies, tried in order: the first whose level block is present wins, and
 * a level with none uses the wave table. Add a director by adding a row here.
 */
export const DIRECTOR_CHOICES = Object.freeze([
  Object.freeze({ block: 'horde', create: (level, difficulty) => new AmbientHordeDirector(difficulty.horde(level.horde)) }),
  Object.freeze({ block: 'stream', create: (level, difficulty) => new StreamDirector(difficulty.horde(level.stream)) }),
]);

/** Picks and builds the WaveDirector a level asks for. */
export function createDirector(level, difficulty) {
  const choice = DIRECTOR_CHOICES.find(({ block }) => level[block]);
  return choice ? choice.create(level, difficulty) : new TimedWaveDirector(difficulty.waves(SURVIVAL_WAVES));
}
