/** Grid cell size in metres for looking trees up along a sight line. */
const CELL = 4;
const OFFSET = 1 << 15;

function cellKey(i, j) {
  return (i + OFFSET) * 65536 + (j + OFFSET);
}

/**
 * The tree trunks of a level as something sight cannot pass through. Trees in a level file carry no
 * collider (only a few near the road do), so the collision world does not know a zombie standing behind
 * one is hidden; this does. Each trunk is an upright circle on the ground plane, taller than anybody's eye,
 * so whether it hides a point is a question in two dimensions. Pure arithmetic, no Three.js.
 *
 * It is conservative on purpose: only trunks count, never leaves, so a sight line that misses every trunk
 * is open even when the canopy might have hidden it.
 */
export class FoliageCover {
  /** @param {{x: number, z: number, radius: number}[]} trunks */
  constructor(trunks = []) {
    this.trunks = trunks.map(({ x, z, radius }) => {
      if (![x, z, radius].every(Number.isFinite) || radius <= 0) throw new RangeError('FoliageCover trunk needs x, z and a positive radius');
      return Object.freeze({ x, z, radius });
    });
    Object.freeze(this.trunks);
    /** Cell key -> trunks whose circle reaches into that cell. */
    this._cells = new Map();
    for (const trunk of this.trunks) {
      for (let i = Math.floor((trunk.x - trunk.radius) / CELL); i <= Math.floor((trunk.x + trunk.radius) / CELL); i++) {
        for (let j = Math.floor((trunk.z - trunk.radius) / CELL); j <= Math.floor((trunk.z + trunk.radius) / CELL); j++) {
          const key = cellKey(i, j);
          if (!this._cells.has(key)) this._cells.set(key, []);
          this._cells.get(key).push(trunk);
        }
      }
    }
  }

  /**
   * The trunks of every prop named in `names` (e.g. ['tree']) in a level, radius half the prop's narrower
   * width times `scale` (a trunk tapers and bends, so a little less than its foot). Props with no size are skipped.
   * @param {{props?: {name: string, x: number, z: number, size: ?{w: number, d: number}, scale?: number}[]}} level
   */
  static fromLevel(level, names, scale = 1) {
    const wanted = new Set(names);
    const trunks = [];
    for (const prop of level?.props ?? []) {
      if (!wanted.has(prop.name) || !prop.size) continue;
      const radius = Math.min(prop.size.w, prop.size.d) / 2 * (prop.scale ?? 1) * scale;
      if (radius > 0 && Number.isFinite(prop.x) && Number.isFinite(prop.z)) trunks.push({ x: prop.x, z: prop.z, radius });
    }
    return new FoliageCover(trunks);
  }

  get size() { return this.trunks.length; }

  /** True when a trunk stands across the ground line from (ax, az) to (bx, bz). */
  blocks(ax, az, bx, bz) {
    if (this.trunks.length === 0) return false;
    const dx = bx - ax;
    const dz = bz - az;
    const lengthSq = dx * dx + dz * dz;
    const i0 = Math.floor(Math.min(ax, bx) / CELL);
    const i1 = Math.floor(Math.max(ax, bx) / CELL);
    const j0 = Math.floor(Math.min(az, bz) / CELL);
    const j1 = Math.floor(Math.max(az, bz) / CELL);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const trunks = this._cells.get(cellKey(i, j));
        if (!trunks) continue;
        for (const trunk of trunks) {
          const t = lengthSq > 0 ? Math.min(1, Math.max(0, ((trunk.x - ax) * dx + (trunk.z - az) * dz) / lengthSq)) : 0;
          const px = ax + dx * t - trunk.x;
          const pz = az + dz * t - trunk.z;
          if (px * px + pz * pz < trunk.radius * trunk.radius) return true;
        }
      }
    }
    return false;
  }
}
