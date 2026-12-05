import { RouteTrack } from './RouteTrack.js';

/**
 * What a bot is trying to do on a level, chosen by the level's objective type (G50). Each goal answers the
 * same three questions, so the brain never asks which level it is on:
 * - destination(self): where to walk now ({x, z}), or null to hold where it stands
 * - canFinish(self): whether pressing E here would complete the objective
 * - progress(x, z): how far along the level a spot is (0..1), for the simulator's reports
 */
export class LevelGoal {
  constructor(level) {
    this.level = level;
  }

  destination(self) {
    return null;
  }

  canFinish(self) {
    return false;
  }

  progress(x, z) {
    return 0;
  }
}

/** Follow the road and get in at the end (chapter 1 `board`, also `reach`). */
export class RouteGoal extends LevelGoal {
  constructor(level, { lookAhead = 18 } = {}) {
    super(level);
    this.track = RouteTrack.forLevel(level);
    if (!this.track) throw new RangeError(`Level ${level?.name}: no route to follow`);
    this.marker = RouteTrack.goalMarker(level);
    this.lookAhead = lookAhead;
    /** Furthest metres along the road this bot has been. */
    this.reached = 0;
  }

  destination(self) {
    this.reached = Math.max(this.reached, this.track.project(self.x, self.z));
    if (this.track.length - this.reached <= this.lookAhead && this.marker) return { x: this.marker.x, z: this.marker.z };
    return this.track.pointAt(this.reached + this.lookAhead);
  }

  canFinish(self) {
    if (!this.marker) return false;
    // Well inside the marker, so the server's own check (ReachObjective#isInside) agrees.
    return Math.hypot(self.x - this.marker.x, self.z - this.marker.z) <= Math.max(0.5, (this.marker.r ?? 1) - 0.6);
  }

  progress(x, z) {
    return this.track.fraction(x, z);
  }
}

/** Stay by the thing being defended (chapter 2 `hack`, `hold`): walk there, then hold. */
export class HoldGoal extends LevelGoal {
  constructor(level, { holdRadius = 3 } = {}) {
    super(level);
    this.spot = RouteTrack.goalMarker(level) ?? level?.spawns?.players?.[0] ?? { x: 0, z: 0 };
    this.holdRadius = holdRadius;
  }

  destination(self) {
    return Math.hypot(self.x - this.spot.x, self.z - this.spot.z) > this.holdRadius ? { x: this.spot.x, z: this.spot.z } : null;
  }
}

/** Objectives the bot does not know how to play yet (chapter 3 fuel): it only survives where it starts. */
export class SurviveGoal extends LevelGoal {}

/** Registry: objective type → goal factory. Unknown types fall back to SurviveGoal. */
export class LevelGoals {
  constructor() {
    this.factories = new Map();
  }

  register(type, create) {
    this.factories.set(type, create);
    return this;
  }

  create(level) {
    const create = this.factories.get(level?.objective?.type);
    return create ? create(level) : new SurviveGoal(level);
  }

  static standard() {
    return new LevelGoals()
      .register('board', level => new RouteGoal(level))
      .register('reach', level => new RouteGoal(level))
      .register('hack', level => new HoldGoal(level))
      .register('hold', level => new HoldGoal(level));
  }
}
