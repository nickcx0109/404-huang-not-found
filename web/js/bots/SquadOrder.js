import { OrderedGoal } from './OrderedGoal.js';

/**
 * The one order a single-player person gives the AI teammates (G74b): follow me (the default, G51's FollowGoal) or
 * hold here — each AI keeps to the spot where it stood when told, still fights, and walks off it only to revive or
 * shoot free a teammate within `leash` metres of that spot. Shared by the squad's brains; a brain without one (the
 * server's) behaves exactly as before.
 */
export class SquadOrder {
  static FOLLOW = 'follow';
  static HOLD = 'hold';
  /** Metres from its spot an AI still goes to help a teammate. */
  static LEASH = 15;

  constructor({ leash = SquadOrder.LEASH } = {}) {
    this.leash = leash;
    this._kind = SquadOrder.FOLLOW;
    this._spots = [];
  }

  get kind() {
    return this._kind;
  }

  get holding() {
    return this._kind === SquadOrder.HOLD;
  }

  /** @param {{x: number, z: number, yaw: number}[]} spots  spots[slot]: where each AI stands now */
  hold(spots) {
    this._kind = SquadOrder.HOLD;
    this._spots = spots.map(spot => ({ x: spot.x, z: spot.z, yaw: spot.yaw ?? 0 }));
  }

  follow() {
    this._kind = SquadOrder.FOLLOW;
    this._spots = [];
  }

  /** The spot of the AI in `slot` while holding, else null. */
  spotFor(slot) {
    return this.holding ? this._spots[slot] ?? null : null;
  }

  /** Whether `point` ({x, z}) is within the leash of that AI's spot; always, when it is not holding there. */
  reaches(slot, point) {
    const spot = this.spotFor(slot);
    return !spot || Math.hypot(point.x - spot.x, point.z - spot.z) <= this.leash;
  }

  /** Gives `brain` this order: brain.order, and its goal wrapped in an OrderedGoal. Returns the brain. */
  static equip(brain, order) {
    brain.order = order;
    brain.goal = new OrderedGoal(brain.goal, order, brain.slot);
    return brain;
  }
}
