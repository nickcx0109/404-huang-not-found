/**
 * Finds the way around wrecks and walls for a bot (G50): a straight line when it is clear, otherwise a route
 * from the level's PathFinder (the same walkable grid a player sees as "the road"), cut short to the furthest
 * point that can be walked to in a straight line. Replans now and then, and sooner when the bot stops getting
 * anywhere. It only chooses where to walk; the moves still go through the seat's movement check.
 */
export class Navigator {
  /**
   * @param {import('../PathFinder.js').PathFinder} pathFinder  shared by every bot of a level is fine
   * @param {{replanSeconds?: number, stuckSeconds?: number, stuckDistance?: number, random?: () => number,
   *   budget?: {take(): boolean}|null}} [options]  budget: a game/PathBudget shared by several bots; a search it
   *   refuses is tried again on the next step while the bot keeps walking its old route (null: no limit)
   */
  constructor(pathFinder, {
    replanSeconds = 1, stuckSeconds = 1.2, stuckDistance = 0.4, random = Math.random, budget = null,
  } = {}) {
    this.pathFinder = pathFinder;
    this.replanSeconds = replanSeconds;
    this.stuckSeconds = stuckSeconds;
    this.stuckDistance = stuckDistance;
    this.random = random;
    this.budget = budget;
    this.route = pathFinder?.createRoute() ?? null;
    this.index = 0;
    this.goal = null;
    this.plannedAt = -Infinity;
    this._checkAt = 0;
    this._checkFrom = null;
    /** Seconds of sidestepping left after getting stuck, and which way. */
    this.sidestepUntil = -Infinity;
    this.sidestep = 1;
    this.stuckCount = 0;
  }

  /**
   * The point to walk toward next on the way from `from` to `goal` ({x, z}), at game time `time`.
   * Returns `goal` itself when the way is straight.
   */
  waypoint(from, goal, time) {
    this._watch(from, time);
    const finder = this.pathFinder;
    if (!finder || finder.lineFree(from.x, from.z, goal.x, goal.z)) {
      this.goal = null;
      return goal;
    }
    const moved = !this.goal || Math.hypot(goal.x - this.goal.x, goal.z - this.goal.z) > 2;
    if (moved || time - this.plannedAt >= this.replanSeconds) this._plan(from, goal, time);
    if (!this.route || this.route.length === 0) return goal;
    // Furthest route point (a few ahead) that can be walked to straight.
    const points = this.route.points;
    let best = Math.min(this.index, this.route.length - 1);
    for (let index = this.route.length - 1; index > this.index; index--) {
      if (index - this.index > 40) continue;
      if (finder.lineFree(from.x, from.z, points[index * 2], points[index * 2 + 1])) {
        best = index;
        break;
      }
    }
    this.index = best;
    return { x: points[best * 2], z: points[best * 2 + 1] };
  }

  /** True while the bot should step sideways to get off whatever it is stuck on; `sidestep` says which side. */
  sidestepping(time) {
    return time < this.sidestepUntil;
  }

  _plan(from, goal, time) {
    if (this.budget && !this.budget.take()) return;
    this.goal = { x: goal.x, z: goal.z };
    this.plannedAt = time;
    this.index = 0;
    if (!this.pathFinder.findPathInto(from.x, from.z, goal.x, goal.z, this.route)) this.route.length = 0;
  }

  /** Notices when the bot has hardly moved for a while although it is trying to walk. */
  _watch(from, time) {
    if (!this._checkFrom || time < this._checkAt - this.stuckSeconds) {
      this._checkFrom = { x: from.x, z: from.z };
      this._checkAt = time + this.stuckSeconds;
      return;
    }
    if (time < this._checkAt) return;
    if (Math.hypot(from.x - this._checkFrom.x, from.z - this._checkFrom.z) < this.stuckDistance) {
      this.stuckCount++;
      this.sidestepUntil = time + 0.6;
      this.sidestep = this.random() < 0.5 ? -1 : 1;
      this.plannedAt = -Infinity;
    }
    this._checkFrom = { x: from.x, z: from.z };
    this._checkAt = time + this.stuckSeconds;
  }

  /** Forgets the stuck watch (the bot stopped on purpose: fighting, healing). */
  pause() {
    this._checkFrom = null;
  }
}
