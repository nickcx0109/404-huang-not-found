import { LevelGoal, LevelGoals } from './LevelGoals.js';

/**
 * Where an AI teammate is headed on every level (G51): behind the person it follows. It stands still while
 * within `near` metres of him, starts walking when he is more than `far` away (the gap between the two stops
 * it from flickering), and then aims for a spot `gap` metres behind him and a little to one side (`slot` 0
 * left, 1 right, so two AIs do not stack). The spot is only recomputed every `refreshSeconds` or when he has
 * moved 2 m, so the Navigator does not replan on every step. With a wall behind him it takes its side in front of
 * him, then beside him, and only when all of those are walled off, him.
 *
 * It replaces the level's goal in the brain, so even EngageBehaviour's "keep making ground while shooting"
 * walks toward the person, and an AI never finishes an objective: `canFinish` is always false. `inner` is the
 * level's own goal, kept for `progress` in simulator reports.
 */
export class FollowGoal extends LevelGoal {
  /** Spots tried in order, as [gaps ahead of him, sides out]: behind, in front, beside (twice as far out). */
  static PLACES = Object.freeze([[-1, 1], [1, 1], [0, 2]]);

  /**
   * @param {object} level
   * @param {import('./TeamAwareness.js').TeamAwareness} team
   */
  constructor(level, team, {
    slot = 0, near = 3.5, far = 6, gap = 2.5, side = 1.2, refreshSeconds = 0.5, lineFree = () => true,
    inner = LevelGoals.standard().create(level),
  } = {}) {
    super(level);
    this.team = team;
    this.slot = slot;
    this.near = near;
    this.far = far;
    this.gap = gap;
    this.side = side;
    this.refreshSeconds = refreshSeconds;
    this.lineFree = lineFree;
    this.inner = inner;
    this.following = false;
    this._anchor = null;
    this._anchorAt = -Infinity;
    this._anchorLeader = null;
  }

  destination(self) {
    const leader = this.team.leader;
    if (!leader) {
      this.following = false;
      this._anchor = null;
      return null;
    }
    const distance = Math.hypot(leader.x - self.x, leader.z - self.z);
    if (distance > this.far) this.following = true;
    else if (distance < this.near) this.following = false;
    if (!this.following) {
      this._anchor = null;
      return null;
    }
    const time = this.team.time;
    const stale = !this._anchor || time - this._anchorAt >= this.refreshSeconds || this._anchorLeader.id !== leader.id ||
      Math.hypot(leader.x - this._anchorLeader.x, leader.z - this._anchorLeader.z) > 2;
    if (stale) this._refresh(leader, time);
    return this._anchor;
  }

  _refresh(leader, time) {
    const forwardX = -Math.sin(leader.yaw);
    const forwardZ = -Math.cos(leader.yaw);
    const rightX = Math.cos(leader.yaw);
    const rightZ = -Math.sin(leader.yaw);
    const offset = this.slot === 0 ? -this.side : this.side;
    // Behind him on this slot's side; with a wall there (his back to a gate), the same side in front of him, then
    // beside him. Only when all are walled off, him: two AIs falling back to one spot stood stacked on it.
    let x = leader.x;
    let z = leader.z;
    for (const [along, across] of FollowGoal.PLACES) {
      const spotX = leader.x + forwardX * this.gap * along + rightX * offset * across;
      const spotZ = leader.z + forwardZ * this.gap * along + rightZ * offset * across;
      if (this.lineFree(leader.x, leader.z, spotX, spotZ)) {
        x = spotX;
        z = spotZ;
        break;
      }
    }
    this._anchor = { x, z };
    this._anchorAt = time;
    this._anchorLeader = { id: leader.id, x: leader.x, z: leader.z };
  }

  canFinish() {
    return false;
  }

  progress(x, z) {
    return this.inner.progress(x, z);
  }
}
