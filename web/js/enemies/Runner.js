import { Enemy } from './Enemy.js';
import { ChaseBrain } from './Brain.js';

export class Runner extends Enemy {
  constructor(dependencies) {
    super(dependencies, { health: 40, speed: 5.4, pushScale: 1.25, stunScale: 0.8, brain: new ChaseBrain() });
  }
}
