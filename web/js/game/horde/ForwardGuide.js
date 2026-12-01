/**
 * Which way is "ahead" for a player (Strategy): the horde puts most zombies there, so a player who
 * keeps going meets more of them. Answers as a unit vector { x, z } written into `out`.
 */
export class ForwardGuide {
  constructor() {
    if (new.target === ForwardGuide) throw new TypeError('ForwardGuide is abstract');
  }

  /**
   * @param {number} x  player position (metres)
   * @param {number} z
   * @param {number} yaw  where the player looks (radians, 0 looks toward -Z, positive turns left)
   * @param {{x: number, z: number}} out
   */
  forward(x, z, yaw, out) { throw new Error('Implement ForwardGuide.forward'); }
}

/** No map to follow: ahead is wherever the player looks. */
export class FacingGuide extends ForwardGuide {
  forward(x, z, yaw, out) {
    out.x = -Math.sin(yaw);
    out.z = -Math.cos(yaw);
    return out;
  }
}

/**
 * Ahead is the way along a road to its end, taken `lookAhead` metres further than where the player
 * stands, so the direction swings round a corner before the player reaches it. Facing does not matter:
 * a player turning round to shoot still has the road ahead of them.
 */
export class RouteGuide extends ForwardGuide {
  /** @param {ReadonlyArray<readonly [number, number]>} points  the road from its start to its end, at least two points */
  constructor(points, { lookAhead = 25 } = {}) {
    super();
    if (!Array.isArray(points) || points.length < 2) throw new TypeError('A route needs at least two points');
    this.lookAhead = lookAhead;
    this.points = points.map(point => ({ x: point[0], z: point[1] }));
    this._start = [0];
    for (let index = 1; index < this.points.length; index++) {
      const a = this.points[index - 1];
      const b = this.points[index];
      this._start.push(this._start[index - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    this.length = this._start[this._start.length - 1];
    if (!(this.length > 0)) throw new RangeError('A route needs some length');
    this._point = { x: 0, z: 0 };
  }

  /** How far along the road (metres from its start) the point nearest to (x, z) is. */
  progress(x, z) {
    let best = Infinity;
    let along = 0;
    for (let index = 1; index < this.points.length; index++) {
      const a = this.points[index - 1];
      const b = this.points[index];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const segment = dx * dx + dz * dz;
      const t = segment === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / segment));
      const distance = Math.hypot(x - (a.x + dx * t), z - (a.z + dz * t));
      if (distance < best) {
        best = distance;
        along = this._start[index - 1] + Math.sqrt(segment) * t;
      }
    }
    return along;
  }

  /** The point `distance` metres along the road, held to its two ends. */
  pointAt(distance, out) {
    const wanted = Math.min(this.length, Math.max(0, distance));
    let index = 1;
    while (index < this.points.length - 1 && this._start[index] < wanted) index++;
    const a = this.points[index - 1];
    const b = this.points[index];
    const span = this._start[index] - this._start[index - 1];
    const t = span === 0 ? 0 : (wanted - this._start[index - 1]) / span;
    out.x = a.x + (b.x - a.x) * t;
    out.z = a.z + (b.z - a.z) * t;
    return out;
  }

  forward(x, z, yaw, out) {
    const along = this.progress(x, z);
    const target = this.pointAt(along + this.lookAhead, this._point);
    let dx = target.x - x;
    let dz = target.z - z;
    let length = Math.hypot(dx, dz);
    if (length < 1) {
      // At the end of the road: keep the direction of its last stretch.
      const a = this.points[this.points.length - 2];
      const b = this.points[this.points.length - 1];
      dx = b.x - a.x;
      dz = b.z - a.z;
      length = Math.hypot(dx, dz);
    }
    out.x = dx / length;
    out.z = dz / length;
    return out;
  }
}

/** The guide a level's `horde` settings ask for: along their route when there is one, otherwise where the player looks. */
export function createGuide(settings) {
  return settings.route ? new RouteGuide(settings.route, { lookAhead: settings.lookAhead }) : new FacingGuide();
}
