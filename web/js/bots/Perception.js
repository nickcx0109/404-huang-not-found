/**
 * What a player can know about the world from the screen and the speakers (G50): a thing is seen when it is
 * inside the camera's view cone, nearer than the fog and not behind a wall; it is heard when it is very close,
 * whichever way the player faces. A bot only ever acts on what this class lets through. No DOM, no three.js.
 *
 * The view cone is the game camera's: 70° vertical field of view at 16:9 gives about 51° to either side
 * (App.js CONFIG.fov). The fog distance is the level's `horde.fogDistance` (the distance the horde director
 * also treats as "out of sight"); levels without one use DEFAULT_FOG_DISTANCE.
 */
export const DEFAULT_VIEW_HALF_ANGLE = 51 * Math.PI / 180;
export const DEFAULT_FOG_DISTANCE = 30;
export const DEFAULT_HEARING_RADIUS = 4;
export const EYE_HEIGHT = 1.7;

export class Perception {
  /**
   * @param {{raycast(origin, direction, maxDistance): number}|null} collision  walls block sight (null: nothing does)
   * @param {{halfAngle?: number, fogDistance?: number, hearingRadius?: number, eyeHeight?: number,
   *   maxSightChecks?: number}} [options]  maxSightChecks: wall checks (raycasts) per scan; only that many of the
   *   zombies inside the view cone, nearest first, are checked, the others count as not seen (still heard)
   */
  constructor(collision, {
    halfAngle = DEFAULT_VIEW_HALF_ANGLE, fogDistance = DEFAULT_FOG_DISTANCE,
    hearingRadius = DEFAULT_HEARING_RADIUS, eyeHeight = EYE_HEIGHT, maxSightChecks = Infinity,
  } = {}) {
    if (!(halfAngle > 0 && halfAngle <= Math.PI) || !(fogDistance > 0) || !(hearingRadius >= 0)) {
      throw new RangeError('Invalid perception settings');
    }
    this.collision = collision;
    this.halfAngle = halfAngle;
    this.cosHalfAngle = Math.cos(halfAngle);
    this.fogDistance = fogDistance;
    this.hearingRadius = hearingRadius;
    this.eyeHeight = eyeHeight;
    this.maxSightChecks = maxSightChecks;
    this._candidates = [];
    this._origin = { x: 0, y: 0, z: 0 };
    this._direction = { x: 0, y: 0, z: 0 };
  }

  /** Perception for one level: its fog distance, the camera's view cone. */
  static forLevel(level, collision, options = {}) {
    const fogDistance = level?.horde?.fogDistance ?? DEFAULT_FOG_DISTANCE;
    return new Perception(collision, { fogDistance, ...options });
  }

  /** Whether `point` ({x, z}) lies inside the view cone of `viewer` ({x, z, yaw}); yaw 0 looks toward −Z. */
  inView(viewer, point) {
    const dx = point.x - viewer.x;
    const dz = point.z - viewer.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 1e-6) return true;
    const forward = (-Math.sin(viewer.yaw) * dx - Math.cos(viewer.yaw) * dz) / distance;
    return forward >= this.cosHalfAngle;
  }

  /** True when no wall stands between the viewer's eyes and `point` at height `height` above its feet. */
  clearLine(viewer, point, height = 1.2) {
    if (!this.collision) return true;
    const ox = viewer.x;
    const oy = (viewer.y ?? 0) + this.eyeHeight;
    const oz = viewer.z;
    const dx = point.x - ox;
    const dy = (point.y ?? 0) + height - oy;
    const dz = point.z - oz;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 1e-6) return true;
    Object.assign(this._origin, { x: ox, y: oy, z: oz });
    Object.assign(this._direction, { x: dx / distance, y: dy / distance, z: dz / distance });
    return this.collision.raycast(this._origin, this._direction, distance) >= distance;
  }

  /**
   * True when no wall stands between two bodies at `height` above each one's feet: the line the game's revive
   * needs (ReviveInteraction with LineOfSight, 0.9 m), so a hedgehog or a car between two people blocks it.
   */
  clearBetween(a, b, height = 0.9) {
    if (!this.collision) return true;
    const oy = (a.y ?? 0) + height;
    const dx = b.x - a.x;
    const dy = (b.y ?? 0) + height - oy;
    const dz = b.z - a.z;
    const distance = Math.hypot(dx, dy, dz);
    if (distance < 1e-6) return true;
    Object.assign(this._origin, { x: a.x, y: oy, z: a.z });
    Object.assign(this._direction, { x: dx / distance, y: dy / distance, z: dz / distance });
    return this.collision.raycast(this._origin, this._direction, distance) >= distance;
  }

  /** Seen: in the view cone, nearer than the fog and with a clear line to its chest (or its head over low cover). */
  canSee(viewer, point, height = 1.8) {
    const distance = Math.hypot(point.x - viewer.x, point.z - viewer.z);
    if (distance >= this.fogDistance || !this.inView(viewer, point)) return false;
    return this.clearLine(viewer, point, height * 0.6) || this.clearLine(viewer, point, height * 0.9);
  }

  /** Heard: close enough, in any direction (footsteps, growls, the hit itself). */
  canHear(viewer, point) {
    return Math.hypot(point.x - viewer.x, point.z - viewer.z) <= this.hearingRadius;
  }

  /**
   * Every living zombie the viewer sees or hears, nearest first, as plain sightings
   * { id, type, x, y, z, height, distance, seen, heard, fusing, blastRadius } (type: the registered enemy type
   * name, e.g. 'exploder'; fusing and blastRadius: a lit fuse is something the player can see and hear, and the
   * blast radius is the enemy's own number, 0 for a zombie that does not blow up). Two passes: the cheap tests (fog, view cone) pick the
   * candidates, then only the nearest `maxSightChecks` of them get the wall check.
   */
  scanEnemies(viewer, enemies) {
    const sightings = [];
    const candidates = this._candidates;
    candidates.length = 0;
    for (const enemy of enemies) {
      if (!enemy.active || !enemy.damageable?.alive) continue;
      const point = enemy.position;
      const distance = Math.hypot(point.x - viewer.x, point.z - viewer.z);
      if (distance < this.fogDistance && this.inView(viewer, point)) {
        candidates.push(enemy);
        continue;
      }
      this._addSighting(sightings, viewer, enemy, distance, false);
    }
    if (candidates.length > this.maxSightChecks) {
      candidates.sort((a, b) => this._distance(viewer, a) - this._distance(viewer, b));
    }
    for (let index = 0; index < candidates.length; index++) {
      const enemy = candidates[index];
      const distance = this._distance(viewer, enemy);
      const seen = index < this.maxSightChecks && this._lineSeen(viewer, enemy.position, enemy.height ?? 1.8);
      this._addSighting(sightings, viewer, enemy, distance, seen);
    }
    candidates.length = 0;
    return sightings.sort((a, b) => a.distance - b.distance);
  }

  _distance(viewer, enemy) {
    return Math.hypot(enemy.position.x - viewer.x, enemy.position.z - viewer.z);
  }

  _lineSeen(viewer, point, height) {
    return this.clearLine(viewer, point, height * 0.6) || this.clearLine(viewer, point, height * 0.9);
  }

  _addSighting(sightings, viewer, enemy, distance, seen) {
    const point = enemy.position;
    const heard = !seen && distance <= this.hearingRadius;
    if (!seen && !heard) return;
    const height = enemy.height ?? 1.8;
    sightings.push({
      id: enemy.id, type: enemy.type ?? null, x: point.x, y: point.y ?? 0, z: point.z, height, headHeight: enemy.headHeight ?? height - 0.4,
      distance, seen, heard, fusing: Boolean(enemy.fusing), blastRadius: enemy.blastRadius ?? 0,
    });
  }

  /** The items on the ground (`{id, position}`) the viewer can see now. */
  scanItems(viewer, items) {
    return items.filter(item => this.canSee(viewer, item.position, 0.6));
  }
}
