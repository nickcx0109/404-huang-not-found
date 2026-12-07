import { LevelGoal } from './LevelGoals.js';

/**
 * A goal that obeys a SquadOrder (G74b): while the squad follows, it is its `inner` goal (FollowGoal) exactly;
 * while it holds, the AI's destination is the spot it was told to keep, walked back to when it is more than `far`
 * metres off and left alone once within `near` (the gap between the two stops the walking from flickering, as in
 * FollowGoal). EngageBehaviour asks the goal where to make ground while shooting, so a holding AI that fights also
 * only drifts toward its spot, never toward the person.
 */
export class OrderedGoal extends LevelGoal {
  constructor(inner, order, slot, { near = 0.8, far = 2 } = {}) {
    super(inner.level);
    this.inner = inner;
    this.order = order;
    this.slot = slot;
    this.near = near;
    this.far = far;
    this.returning = false;
  }

  destination(self) {
    const spot = this.order.spotFor(this.slot);
    if (!spot) {
      this.returning = false;
      return this.inner.destination(self);
    }
    const distance = Math.hypot(spot.x - self.x, spot.z - self.z);
    if (distance > this.far) this.returning = true;
    else if (distance < this.near) this.returning = false;
    return this.returning ? spot : null;
  }

  /** An AI never finishes an objective. */
  canFinish() {
    return false;
  }

  progress(x, z) {
    return this.inner.progress(x, z);
  }
}
