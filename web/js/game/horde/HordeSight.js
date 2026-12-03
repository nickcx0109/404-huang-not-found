import { LineOfSight } from '../../pickups/LineOfSight.js';
import { DirectionMix } from './DirectionMix.js';
import { FoliageCover } from './FoliageCover.js';

const DEGREES = Math.PI / 180;
/** The widest gap between the evenly spaced columns a zombie's body is sampled in. */
const COLUMN_SPACING = 0.12;
/** How far beside the edge of a trunk's or a box's shadow the extra column goes: 2 mm, well under a pixel. */
const EDGE_STEP = 0.002;

/**
 * Whether the players could see a zombie at a point on the ground: the horde only lets a zombie appear
 * (or vanish) where nobody sees it happen. Strategy: `LegacySight` is the first, rough answer every horde
 * had; `CameraSight` asks what the camera really draws, for a level whose `horde.sight` block says how.
 */
export class HordeSight {
  /** Called once the session's collision world and level are known. */
  bind(ctx) { this.ctx = ctx; return this; }

  /**
   * The players whose eyes count, written into `into` (reused). `standing` is the alive players
   * who are not down; `players` everybody in the session.
   */
  watchers(players, standing, into) { // eslint-disable-line no-unused-vars
    throw new Error('Implement HordeSight.watchers');
  }

  /** True when this player (its controller) cannot see a zombie standing at (x, z). */
  unseenBy(controller, x, z) { // eslint-disable-line no-unused-vars
    throw new Error('Implement HordeSight.unseenBy');
  }

  /** True when none of `watchers` can see (x, z). */
  unseen(watchers, x, z) {
    for (const player of watchers) if (!this.unseenBy(player.controller, x, z)) return false;
    return true;
  }
}

/**
 * The original test, kept as it was for levels that do not describe their camera: a point is unseen when
 * it is at least `fogDistance` away, when any collider (visible or not) crosses the line at chest height,
 * or when it is more than `viewHalfAngle` off the way the player looks. Only standing players count.
 */
export class LegacySight extends HordeSight {
  constructor(settings) {
    super();
    this.fogDistance = settings.fogDistance;
    this.viewHalfAngle = settings.viewHalfAngle * DEGREES;
    this._line = null;
    this._from = { position: { x: 0, y: 0, z: 0 } };
    this._to = { position: { x: 0, y: 0, z: 0 } };
  }

  bind(ctx) {
    this._line = new LineOfSight(ctx.collision);
    return super.bind(ctx);
  }

  watchers(players, standing, into) {
    into.length = 0;
    for (const player of standing) into.push(player);
    return into;
  }

  unseenBy(controller, x, z) {
    const dx = x - controller.x;
    const dz = z - controller.z;
    if (Math.hypot(dx, dz) >= this.fogDistance) return true;
    this._from.position.x = controller.x;
    this._from.position.y = controller.y ?? 0;
    this._from.position.z = controller.z;
    this._to.position.x = x;
    this._to.position.z = z;
    if (!this._line.clear(this._from, this._to)) return true;
    if (!Number.isFinite(controller.yaw)) return false;
    const toPoint = Math.atan2(-dx, -dz);
    return Math.abs(DirectionMix.wrap(toPoint - controller.yaw)) > this.viewHalfAngle;
  }
}

/**
 * What the camera really shows. A zombie is a grid of sample points: its feet, chest and head (`sight.heights`),
 * in columns across its body from one hand to the other (`sight.halfWidth`). The columns are no more than 12 cm
 * apart, plus one just either side of every edge of a trunk's or a box's shadow on the body, so a sliver of it
 * seen through a gap of any width counts. It is seen when any one of the points is
 *   - inside the view: within `viewHalfAngle` across and `sight.verticalHalfAngle` up and down of where
 *     the player looks (yaw and pitch), both wider than the real field of view so a wide screen is covered;
 *   - nearer than `fogDistance` in view depth, the distance along the line of sight: the renderer fogs (and
 *     cuts off at its far plane) by depth, not by straight distance, so a point off to the side is clearer
 *     than its distance says;
 *   - and on an open line from the player's eye (`sight.eyeHeight` above their feet): only boxes the player
 *     can see block it (the invisible walls at the edge of the road do not), and so do tree trunks (FoliageCover).
 *     A level can turn both off (`sight.cover: []`, `sight.boxCover: false`) when what it draws does not match
 *     its colliders closely enough to hide a zombie behind them.
 * A player who is down still has eyes, so everybody alive watches.
 */
export class CameraSight extends HordeSight {
  constructor(settings) {
    super();
    const sight = settings.sight;
    this.fogDepth = settings.fogDistance;
    this.tanAcross = Math.tan(settings.viewHalfAngle * DEGREES);
    this.tanUp = Math.tan(sight.verticalHalfAngle * DEGREES);
    this.eyeHeight = sight.eyeHeight;
    this.heights = sight.heights;
    this.halfWidth = sight.halfWidth;
    const gaps = Math.max(2, Math.ceil(2 * sight.halfWidth / COLUMN_SPACING));
    /** Offsets across the body, from one shoulder to the other. */
    this.columns = Array.from({ length: gaps + 1 }, (_, index) => -sight.halfWidth + 2 * sight.halfWidth * index / gaps);
    this.coverNames = sight.cover;
    this.trunkScale = sight.trunkScale;
    /** Whether visible boxes hide a zombie (`sight.boxCover`, true unless a level says false). */
    this.boxCover = sight.boxCover !== false;
    this.cover = new FoliageCover();
    this._boxes = [];
    this._boxCount = -1;
    this._origin = { x: 0, y: 0, z: 0 };
    this._direction = { x: 0, y: 0, z: 0 };
    this._edges = [];
    this._offsets = [];
  }

  bind(ctx) {
    this.cover = FoliageCover.fromLevel(ctx.level, this.coverNames, this.trunkScale);
    this._boxCount = -1;
    return super.bind(ctx);
  }

  watchers(players, standing, into) {
    into.length = 0;
    for (const player of players) if (player.damageable.alive) into.push(player);
    return into;
  }

  unseenBy(controller, x, z) {
    const eyeX = controller.x;
    const eyeY = (controller.y ?? 0) + this.eyeHeight;
    const eyeZ = controller.z;
    const dx = x - eyeX;
    const dz = z - eyeZ;
    const flat = Math.hypot(dx, dz);
    // Across the line of sight, a metre long: columns are offsets along it.
    const acrossX = flat > 1e-6 ? -dz / flat : 1;
    const acrossZ = flat > 1e-6 ? dx / flat : 0;
    const looks = Number.isFinite(controller.yaw);
    const yaw = looks ? controller.yaw : 0;
    const pitch = Number.isFinite(controller.pitch) ? controller.pitch : 0;
    // The camera's axes: forward (yaw 0 looks toward -Z, pitch up is positive), right, up.
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);
    const fx = -Math.sin(yaw) * cosPitch;
    const fy = sinPitch;
    const fz = -Math.cos(yaw) * cosPitch;
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const ux = Math.sin(yaw) * sinPitch;
    const uy = cosPitch;
    const uz = Math.cos(yaw) * sinPitch;
    const boxes = this._visibleBoxes();
    for (const column of this._columnsFor(eyeX, eyeZ, x, z, acrossX, acrossZ, boxes)) {
      const px = x + acrossX * column;
      const pz = z + acrossZ * column;
      for (const height of this.heights) {
        const vx = px - eyeX;
        const vy = (controller.y ?? 0) + height - eyeY;
        const vz = pz - eyeZ;
        const depth = vx * fx + vy * fy + vz * fz;
        if (depth >= this.fogDepth) continue; // fogged out, or past the far plane
        if (looks) {
          if (depth <= 0) continue; // behind the camera
          const across = vx * rx + vz * rz;
          const up = vx * ux + vy * uy + vz * uz;
          if (Math.abs(across) > depth * this.tanAcross || Math.abs(up) > depth * this.tanUp) continue;
        }
        if (this._blocked(eyeX, eyeY, eyeZ, vx, vy, vz, boxes)) continue;
        return false;
      }
    }
    return true;
  }

  /**
   * The offsets across the body to sample for a viewer at (eyeX, eyeZ): the even columns, then a pair either side
   * of each place a trunk's or a box's shadow starts or ends on the body.
   */
  _columnsFor(eyeX, eyeZ, x, z, acrossX, acrossZ, boxes) {
    const offsets = this._offsets;
    offsets.length = 0;
    for (const column of this.columns) offsets.push(column);
    const edges = this.cover.shadowEdges(eyeX, eyeZ, x, z, this.halfWidth, this._edges);
    this._boxEdges(eyeX, eyeZ, x, z, acrossX, acrossZ, boxes, edges);
    for (const edge of edges) {
      for (const offset of [edge - EDGE_STEP, edge + EDGE_STEP]) {
        if (Math.abs(offset) <= this.halfWidth) offsets.push(offset);
      }
    }
    return offsets;
  }

  /**
   * Adds where each box between the eye and the body starts and ends hiding it, seen from above: a box's
   * upright sides cast the same edges at any height (its top is the heights' business).
   */
  _boxEdges(eyeX, eyeZ, x, z, acrossX, acrossZ, boxes, into) {
    const flat = Math.hypot(x - eyeX, z - eyeZ);
    if (flat < 1e-6) return;
    const alongX = acrossZ;
    const alongZ = -acrossX;
    const reach = this.halfWidth;
    const minX = Math.min(eyeX, x) - reach;
    const maxX = Math.max(eyeX, x) + reach;
    const minZ = Math.min(eyeZ, z) - reach;
    const maxZ = Math.max(eyeZ, z) + reach;
    for (const box of boxes) {
      if (box.maxX < minX || box.minX > maxX || box.maxZ < minZ || box.minZ > maxZ) continue;
      let low = Infinity;
      let high = -Infinity;
      for (const cornerX of [box.minX, box.maxX]) {
        for (const cornerZ of [box.minZ, box.maxZ]) {
          const qx = cornerX - eyeX;
          const qz = cornerZ - eyeZ;
          const along = qx * alongX + qz * alongZ;
          if (along <= 1e-6) { low = -Infinity; high = Infinity; continue; } // a corner beside or behind the eye
          const offset = (qx * acrossX + qz * acrossZ) * flat / along;
          low = Math.min(low, offset);
          high = Math.max(high, offset);
        }
      }
      for (const edge of [low, high]) if (Math.abs(edge) <= reach) into.push(edge);
    }
  }

  /** True when a visible box or a tree trunk stands between the eye and eye + (vx, vy, vz). */
  _blocked(eyeX, eyeY, eyeZ, vx, vy, vz, boxes) {
    if (this.cover.blocks(eyeX, eyeZ, eyeX + vx, eyeZ + vz)) return true;
    const distance = Math.hypot(vx, vy, vz);
    if (distance < 1e-6) return false;
    this._origin.x = eyeX;
    this._origin.y = eyeY;
    this._origin.z = eyeZ;
    this._direction.x = vx / distance;
    this._direction.y = vy / distance;
    this._direction.z = vz / distance;
    for (const box of boxes) if (box.rayDistance(this._origin, this._direction, distance) < distance) return true;
    return false;
  }

  /** The boxes a player can see (an invisible wall hides nothing), refreshed if boxes were added. */
  _visibleBoxes() {
    const all = this.ctx?.collision?.boxes ?? [];
    if (all.length !== this._boxCount) {
      this._boxes = this.boxCover ? all.filter(box => box.climbable) : [];
      this._boxCount = all.length;
    }
    return this._boxes;
  }
}

/** Nobody is ever looking: the Null Object for resting and waking in a level with no `sight` block. */
export class BlindSight extends HordeSight {
  watchers(players, standing, into) { into.length = 0; return into; }
  unseenBy() { return true; }
}

/** The sight the spawner uses: the camera's when the level describes it, otherwise the original test. */
export function createSight(settings) {
  return settings.sight ? new CameraSight(settings) : new LegacySight(settings);
}

/** The sight resting and waking use: the camera's when the level describes it, otherwise nobody looks (as before). */
export function createRestSight(settings) {
  return settings.sight ? new CameraSight(settings) : new BlindSight();
}
