/**
 * A level's road as a polyline of [x, z] points (ch1: `horde.route`), measured in metres from the start.
 * The bot walks it and the simulator reports progress along it (0 at the start, 1 at the end).
 */
export class RouteTrack {
  /** @param {Array<[number, number]|{x: number, z: number}>} points  at least two */
  constructor(points) {
    const list = (points ?? []).map(point => Array.isArray(point) ? { x: point[0], z: point[1] } : { x: point.x, z: point.z });
    if (list.length < 2 || list.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.z))) {
      throw new RangeError('A route needs at least two points');
    }
    this.points = list;
    this.starts = [0];
    for (let index = 1; index < list.length; index++) {
      this.starts.push(this.starts[index - 1] + Math.hypot(list[index].x - list[index - 1].x, list[index].z - list[index - 1].z));
    }
    this.length = this.starts[this.starts.length - 1];
    if (!(this.length > 0)) throw new RangeError('A route needs some length');
  }

  /**
   * The route for a level: `horde.route`, extended to the objective marker when there is one beyond it; or
   * spawn → objective marker; or null when the level has neither.
   */
  static forLevel(level) {
    const goal = RouteTrack.goalMarker(level);
    const route = level?.horde?.route;
    if (Array.isArray(route) && route.length >= 2) {
      const points = route.map(([x, z]) => ({ x, z }));
      const last = points[points.length - 1];
      if (goal && Math.hypot(goal.x - last.x, goal.z - last.z) > 0.5) points.push({ x: goal.x, z: goal.z });
      return new RouteTrack(points);
    }
    const spawn = level?.spawns?.players?.[0];
    if (spawn && goal && Math.hypot(goal.x - spawn.x, goal.z - spawn.z) > 0.5) return new RouteTrack([spawn, goal]);
    return null;
  }

  /** The marker the level's objective points at (`objective.marker`), or the first `objective` marker. */
  static goalMarker(level) {
    const markers = level?.markers ?? [];
    const id = level?.objective?.marker;
    return markers.find(marker => id && marker.id === id) ?? markers.find(marker => marker.type === 'objective') ?? null;
  }

  /** Metres along the route of the point on it nearest to (x, z). */
  project(x, z) {
    let best = Infinity;
    let along = 0;
    for (let index = 1; index < this.points.length; index++) {
      const a = this.points[index - 1];
      const b = this.points[index];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lengthSq = abx * abx + abz * abz;
      const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / lengthSq)) : 0;
      const px = a.x + abx * t;
      const pz = a.z + abz * t;
      const distance = Math.hypot(x - px, z - pz);
      if (distance < best) {
        best = distance;
        along = this.starts[index - 1] + t * Math.sqrt(lengthSq);
      }
    }
    return along;
  }

  /** Share of the route (0..1) at (x, z). */
  fraction(x, z) {
    return this.project(x, z) / this.length;
  }

  /** The point `along` metres from the start (clamped to the ends). */
  pointAt(along) {
    const distance = Math.max(0, Math.min(this.length, along));
    for (let index = 1; index < this.points.length; index++) {
      if (distance <= this.starts[index] + 1e-9) {
        const a = this.points[index - 1];
        const b = this.points[index];
        const span = this.starts[index] - this.starts[index - 1];
        const t = span > 0 ? (distance - this.starts[index - 1]) / span : 0;
        return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      }
    }
    const last = this.points[this.points.length - 1];
    return { x: last.x, z: last.z };
  }

  get end() {
    return this.points[this.points.length - 1];
  }
}
