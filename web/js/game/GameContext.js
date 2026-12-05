import { PathBudget } from './PathBudget.js';
import { ShotTargets } from '../weapons/ShotTargets.js';

export class GameContext {
  constructor({ scene = null, collision, pathFinder, events, level, rng = Math.random }) {
    this.scene = scene;
    this.collision = collision;
    this.pathFinder = pathFinder;
    this.events = events;
    this.level = level;
    this.rng = rng;
    /** Limits how many zombie path searches start per step (createSession sets it for crowded levels). */
    this.pathBudget = new PathBudget();
    this.time = 0;
    this.pools = new Map();
    this.players = [];
    this.enemies = [];
    /** Things living in the world on their own (thrown grenades, fire); see effects/Effect.js. */
    this.effects = [];
    /** Non-zombie things a bullet can hit (fuel barrels); see weapons/ShotTargets.js. */
    this.shotTargets = new ShotTargets();
    this.aim = { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: -1 } };
    this.session = null;
  }
}
