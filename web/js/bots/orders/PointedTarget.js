/**
 * What the person's crosshair points at, for the "go there / pick that up" order (G81): a weapon on the ground
 * (the nearest one whose spot the line of sight passes within `itemRadius` of, before any wall), else the place on
 * the floor where the line comes down, else — looking at a wall or up — the floor just short of the wall. Nothing
 * when it points at the sky or farther than `maxDistance`. Reads only the shared aim (origin = the eye, a unit
 * direction), the level's CollisionWorld and the pickups; no DOM, no three.js.
 */
export class PointedTarget {
  static MAX_DISTANCE = 40;
  /** How near the line must pass a weapon's spot to count as pointing at it (metres). */
  static ITEM_RADIUS = 0.9;
  /** How far back from a wall the floor spot is taken (metres along the ground). */
  static WALL_GAP = 0.6;
  /** The height a weapon on the ground is aimed at (metres above the floor). */
  static ITEM_HEIGHT = 0.3;

  /**
   * @param {{origin: {x: number, y: number, z: number}, direction: {x: number, y: number, z: number}}} aim
   * @param {object} world
   * @param {{raycast(origin: object, direction: object, max: number): number}|null} [world.collision]
   * @param {Iterable<{id: string, position: {x: number, z: number}, radius?: number, empty: boolean}>} [world.pickups]
   * @param {number} [world.floorY]  the height of the floor the person stands on
   * @returns {{item: {id: string, x: number, z: number, radius: number}}|{spot: {x: number, z: number}}|null}
   */
  static find(aim, { collision = null, pickups = [], floorY = 0, maxDistance = PointedTarget.MAX_DISTANCE,
    itemRadius = PointedTarget.ITEM_RADIUS } = {}) {
    const origin = aim?.origin;
    const direction = aim?.direction;
    if (!origin || !direction || ![origin.x, origin.y, origin.z, direction.x, direction.y, direction.z].every(Number.isFinite)) {
      return null;
    }
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (length < 1e-9) return null;
    const d = { x: direction.x / length, y: direction.y / length, z: direction.z / length };
    const wall = collision ? collision.raycast(origin, d, maxDistance) : Infinity;
    const reach = Math.min(wall, maxDistance);

    let best = null;
    let bestAlong = Infinity;
    for (const pickup of pickups) {
      if (pickup.empty) continue;
      const vx = pickup.position.x - origin.x;
      const vy = floorY + PointedTarget.ITEM_HEIGHT - origin.y;
      const vz = pickup.position.z - origin.z;
      const along = vx * d.x + vy * d.y + vz * d.z;
      if (along <= 0 || along > reach + itemRadius || along >= bestAlong) continue;
      const off = Math.hypot(vx - along * d.x, vy - along * d.y, vz - along * d.z);
      if (off > itemRadius) continue;
      best = pickup;
      bestAlong = along;
    }
    if (best) {
      return { item: { id: best.id, x: best.position.x, z: best.position.z, radius: best.radius ?? 1.2 } };
    }

    // Down to the floor, if that comes before any wall (a floor box may be hit at the same place: allow a little).
    if (d.y < -1e-3) {
      const along = (floorY - origin.y) / d.y;
      if (along <= maxDistance && along <= wall + 0.05) return { spot: { x: origin.x + d.x * along, z: origin.z + d.z * along } };
    }
    if (!Number.isFinite(wall) || wall > maxDistance) return null;
    const flat = Math.hypot(d.x, d.z);
    if (flat < 1e-6) return null;
    const ground = Math.max(0, wall * flat - PointedTarget.WALL_GAP);
    return { spot: { x: origin.x + (d.x / flat) * ground, z: origin.z + (d.z / flat) * ground } };
  }
}
