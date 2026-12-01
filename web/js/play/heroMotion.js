import { HERO_APPEARANCES } from './heroAppearances.js';

const WALK_STRIDE = 0.63;
const TAU = 2 * Math.PI;

/**
 * Which look each player wears: the hero they picked, or, where nobody picked (a server without
 * hero select), one per seat in join order. Room membership is ordered by join time, even if a
 * former member's ID was reused.
 */
export function assignHeroes(players = []) {
  return new Map(players.slice(0, HERO_APPEARANCES.length)
    .map(({ id, hero }, index) => [id, HERO_APPEARANCES.find(look => look.id === hero) ?? HERO_APPEARANCES[index]]));
}

export class HeroMotion {
  constructor(arms) {
    this.arms = arms;
    this.previous = null;
    this.phase = 0;
    this.gait = 0;
    this.fall = 0;
  }

  update(dt, { x, z, downed }) {
    const distance = this.previous ? Math.hypot(x - this.previous.x, z - this.previous.z) : 0;
    this.previous = { x, z };
    const moving = dt > 0 && !downed && distance < 2;
    const speed = moving ? Math.min(distance / dt, 6) : 0;
    this.phase = (this.phase + speed * dt / WALK_STRIDE * Math.PI) % TAU;
    this.gait += (Math.min(speed / 2.3, 1) - this.gait) * Math.min(1, dt * 12);
    this.fall = Math.max(0, Math.min(1, this.fall + dt * (downed ? 5 : -5)));
    const fallAngle = this.fall ** 2 * (3 - 2 * this.fall) * Math.PI / 2;
    const swing = Math.sin(this.phase) * this.gait * (1 - this.fall);

    return {
      fallAngle,
      hipHeight: 0.86 - Math.sin(fallAngle) * 0.72,
      chest: -0.11 * this.gait * (1 - this.fall),
      leftLeg: 0.52 * swing,
      rightLeg: -0.52 * swing,
      leftArm: this.arms[0] * (1 - this.fall) - 0.14 * swing + 0.28 * this.fall,
      rightArm: this.arms[1] * (1 - this.fall) + 0.1 * swing + 0.38 * this.fall,
    };
  }
}
