import { Enemy } from './Enemy.js';
import { ChaseBrain } from './Brain.js';

export class Tank extends Enemy {
  constructor(dependencies) {
    super(dependencies, { health: 240, speed: 2.0, attackDamage: 30, pushScale: 0.1, stunScale: 0.35, brain: new ChaseBrain() });
  }
}
