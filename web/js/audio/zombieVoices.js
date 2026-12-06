import { Enemy } from '../enemies/Enemy.js';
import { Runner } from '../enemies/Runner.js';
import { Tank } from '../enemies/Tank.js';

/**
 * What each kind of zombie sounds like, for ZombieSounds (see its `register`). A kind that is not here uses
 * the `Enemy` voice. A new kind with its own voice adds a line here.
 */
export const ZOMBIE_VOICES = [
  [Enemy, { groan: 'zombie_groan', death: 'zombie_death' }],
  [Runner, { spawn: 'zombie_scream', groan: 'zombie_groan', death: 'zombie_death' }],
  [Tank, { spawn: 'zombie_windup', groan: 'zombie_windup', death: 'zombie_death' }],
];

export const withZombieVoices = rule => {
  for (const [enemyClass, voice] of ZOMBIE_VOICES) rule.register(enemyClass, voice);
  return rule;
};
