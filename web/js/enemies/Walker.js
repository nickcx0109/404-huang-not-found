import { Enemy } from './Enemy.js';
import { ChaseBrain } from './Brain.js';

export class Walker extends Enemy {
  constructor(dependencies) {
    super(dependencies, { health: 68, speed: 3.8, brain: new ChaseBrain() });
  }
}
