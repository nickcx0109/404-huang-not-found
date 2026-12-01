/**
 * Blood from a hit: a puff of mist and a few droplets thrown the way the bullet went, and stains left
 * where the droplets land that fade after a few seconds. Pure numbers (no Three.js, no DOM);
 * BloodSprayViews draws them and `listens` to the game's events.
 *
 * Everything lives in fixed pools, so the cost has a ceiling however much shooting there is:
 * `maxDrops` droplets and mist puffs together and `maxStains` stains (PERFORMANCE_PLAN: effects have a
 * budget). When a pool is full the oldest entry is reused.
 */

const GRAVITY = 9.8;

/** One droplet or puff of mist. `mist` ones are big, slow, soft and short-lived. */
class Particle {
  constructor() {
    this.alive = false;
    this.mist = false;
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.age = 0;
    this.life = 0;
    this.floorY = 0;
  }
}

class Stain {
  constructor() {
    this.alive = false;
    this.x = 0; this.y = 0; this.z = 0;
    this.radius = 0;
    this.age = 0;
    this.life = 0;
  }

  /** 1 while fresh, fading to 0 over the last 40 % of its life. */
  get opacity() {
    return Math.min(1, (this.life - this.age) / (this.life * 0.4));
  }
}

export class BloodSpray {
  /**
   * @param {{rng?: () => number, maxDrops?: number, maxStains?: number, stainSeconds?: number}} [options]
   */
  constructor({ rng = Math.random, maxDrops = 160, maxStains = 28, stainSeconds = 6 } = {}) {
    this.rng = rng;
    this.stainSeconds = stainSeconds;
    this.particles = Array.from({ length: maxDrops }, () => new Particle());
    this.stains = Array.from({ length: maxStains }, () => new Stain());
    this._nextParticle = 0;
    this._nextStain = 0;
  }

  /** Droplets for a hit: more for more damage, and a headshot sprays nearly twice as much. */
  static dropsFor(amount, head = false) {
    const base = Math.min(9, Math.max(2, Math.round(2 + amount / 10)));
    return Math.round(base * (head ? 1.8 : 1));
  }

  get liveParticles() {
    return this.particles.reduce((count, particle) => count + (particle.alive ? 1 : 0), 0);
  }

  get liveStains() {
    return this.stains.reduce((count, stain) => count + (stain.alive ? 1 : 0), 0);
  }

  /**
   * One hit.
   * @param {{x: number, y: number, z: number}} at  where the blood leaves the body
   * @param {{x: number, z: number}|null} direction  the way the bullet or blade was going (any length on
   *   the ground plane); null sprays all round, as an explosion does
   * @param {{amount: number, head?: boolean, floorY?: number}} hit
   */
  splash(at, direction, { amount, head = false, floorY = 0 }) {
    const rng = this.rng;
    let dx = 0;
    let dz = 0;
    const length = direction ? Math.hypot(direction.x, direction.z) : 0;
    if (length > 1e-6) {
      dx = direction.x / length;
      dz = direction.z / length;
    }
    const drops = BloodSpray.dropsFor(amount, head);
    for (let index = 0; index < drops; index++) {
      const particle = this._take(this.particles, '_nextParticle');
      // Mostly along the blow, fanned out a little; with no direction, all round.
      const angle = rng() * Math.PI * 2;
      const fan = length > 1e-6 ? 0.45 : 1.6;
      const speed = (head ? 3.2 : 2.4) * (0.5 + rng());
      particle.mist = false;
      particle.x = at.x; particle.y = at.y; particle.z = at.z;
      particle.vx = (dx + Math.cos(angle) * fan * rng()) * speed;
      particle.vz = (dz + Math.sin(angle) * fan * rng()) * speed;
      particle.vy = (0.4 + rng() * 1.6) * (head ? 1.3 : 1);
      particle.age = 0;
      particle.life = 1.2;
      particle.floorY = floorY;
      particle.alive = true;
    }
    const puffs = Math.max(1, Math.round(drops / 2));
    for (let index = 0; index < puffs; index++) {
      const particle = this._take(this.particles, '_nextParticle');
      const speed = 0.6 + rng() * 1.2;
      particle.mist = true;
      particle.x = at.x; particle.y = at.y; particle.z = at.z;
      particle.vx = (dx + (rng() - 0.5) * 0.8) * speed;
      particle.vz = (dz + (rng() - 0.5) * 0.8) * speed;
      particle.vy = (rng() - 0.3) * 0.8;
      particle.age = 0;
      particle.life = 0.25 + rng() * 0.25;
      particle.floorY = floorY;
      particle.alive = true;
    }
  }

  update(dt) {
    for (const particle of this.particles) {
      if (!particle.alive) continue;
      particle.age += dt;
      if (particle.age >= particle.life) {
        particle.alive = false;
        continue;
      }
      if (particle.mist) {
        // Mist drags to a stop and drifts down slowly.
        const drag = Math.exp(-4 * dt);
        particle.vx *= drag;
        particle.vz *= drag;
        particle.vy = particle.vy * drag - 0.4 * dt;
      } else {
        particle.vy -= GRAVITY * dt;
      }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.z += particle.vz * dt;
      if (!particle.mist && particle.y <= particle.floorY) {
        particle.alive = false;
        // Not every droplet leaves a mark.
        if (this.rng() < 0.4) this._stain(particle.x, particle.floorY, particle.z);
      }
    }
    for (const stain of this.stains) {
      if (!stain.alive) continue;
      stain.age += dt;
      if (stain.age >= stain.life) stain.alive = false;
    }
  }

  clear() {
    for (const particle of this.particles) particle.alive = false;
    for (const stain of this.stains) stain.alive = false;
  }

  _stain(x, y, z) {
    const stain = this._take(this.stains, '_nextStain');
    stain.x = x; stain.y = y; stain.z = z;
    stain.radius = 0.05 + this.rng() * 0.13;
    stain.age = 0;
    stain.life = this.stainSeconds * (0.8 + this.rng() * 0.4);
    stain.alive = true;
  }

  /** The next free entry, or the oldest one when the pool is full. */
  _take(pool, cursor) {
    for (let step = 0; step < pool.length; step++) {
      const index = (this[cursor] + step) % pool.length;
      if (!pool[index].alive) {
        this[cursor] = (index + 1) % pool.length;
        return pool[index];
      }
    }
    const index = this[cursor];
    this[cursor] = (index + 1) % pool.length;
    return pool[index];
  }
}
