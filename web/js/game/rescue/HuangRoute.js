/** Huang's way from where the boss fell to the rocket: the session's PathFinder route, pulled straight. */
export class HuangRoute {
  /**
   * Huang's legs from `from` to `goal` around the colliders: [{x, z}, ...], the last exactly `goal`.
   * `pathFinder` is the session's PathFinder (findPath, lineFree) or null; without one, or when findPath
   * returns null, the route is the straight line [goal].
   */
  static plan(pathFinder, from, goal) {
    const cells = pathFinder?.findPath(from.x, from.z, goal.x, goal.z) ?? null;
    const lineFree = pathFinder ? (a, b, c, d) => pathFinder.lineFree(a, b, c, d) : () => true;
    return HuangRoute.straighten(from, cells, goal, lineFree);
  }

  /**
   * String-pulls `cells` (PathFinder.findPath output, start cell first): the result skips every point
   * that a straight walk can pass (lineFree), drops the snapped start cell and ends at the exact goal.
   * @param {(x0: number, z0: number, x1: number, z1: number) => boolean} lineFree
   */
  static straighten(from, cells, goal, lineFree) {
    if (!cells || cells.length === 0) return [{ x: goal.x, z: goal.z }];
    const nodes = [...cells.slice(1, -1), goal];
    const legs = [];
    let anchor = from;
    let i = 0;
    while (i < nodes.length) {
      let j = i;
      for (let k = nodes.length - 1; k > i; k--) {
        if (lineFree(anchor.x, anchor.z, nodes[k].x, nodes[k].z)) { j = k; break; }
      }
      legs.push({ x: nodes[j].x, z: nodes[j].z });
      anchor = nodes[j];
      i = j + 1;
    }
    return legs;
  }
}
