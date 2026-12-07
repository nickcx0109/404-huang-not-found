import { OrderedGoal } from './OrderedGoal.js';
import { FollowOrder, HoldOrder } from './orders/MateOrder.js';

const FOLLOWING = new FollowOrder();

/**
 * What the people told the AI teammates (G74b, per AI from G81). Each AI, by its `slot`, has one MateOrder: follow
 * me (the default, G51's FollowGoal), hold here, go there, pick that up. Holding and going there keep the AI to a
 * spot: it still fights, and walks off the spot only to revive or shoot free a teammate within `leash` metres of it.
 * Shared by the squad's brains: single player's LocalSquad owns one, and an online room's RoomSquadOrder owns one
 * (G79, the squad-wide follow / hold only). A brain without one (the simulator's) behaves exactly as before.
 *
 * The squad-wide G key keeps its two states: `hold(spots)` gives every AI a hold, `follow()` takes every order back.
 * `give(slot, order)` / `follow(slot)` tell one AI only.
 */
export class SquadOrder {
  static FOLLOW = 'follow';
  static HOLD = 'hold';
  static GOTO = 'goto';
  static FETCH = 'fetch';
  /** Metres from its spot an AI still goes to help a teammate. */
  static LEASH = 15;

  constructor({ leash = SquadOrder.LEASH } = {}) {
    this.leash = leash;
    /** slot → MateOrder; a slot with none follows. */
    this._orders = [];
  }

  /**
   * The squad as a whole, for the G key: 'hold' while any AI is under an order other than following (G then calls
   * them all back), else 'follow'. Before G81 every AI always had the same order, so this is that order.
   */
  get kind() {
    return this.holding ? SquadOrder.HOLD : SquadOrder.FOLLOW;
  }

  /** Whether any AI is told something other than to follow. */
  get holding() {
    return this._orders.some(order => order && order !== FOLLOWING);
  }

  /** The order of the AI in `slot` (a FollowOrder when it was told nothing). */
  orderFor(slot) {
    return this._orders[slot] ?? FOLLOWING;
  }

  kindFor(slot) {
    return this.orderFor(slot).kind;
  }

  /** Tells the AI in `slot` to do `order` (a MateOrder), in place of what it did. */
  give(slot, order) {
    this._orders[slot] = order;
  }

  /** @param {{x: number, z: number, yaw: number}[]} spots  spots[slot]: where each AI stands now */
  hold(spots) {
    this._orders = spots.map(spot => new HoldOrder(spot));
  }

  /** Every AI follows again; with a `slot`, only that one. */
  follow(slot) {
    if (slot === undefined) this._orders = [];
    else this._orders[slot] = FOLLOWING;
  }

  /** The spot of the AI in `slot` while it keeps to one (hold, go there), else null. */
  spotFor(slot) {
    return this.orderFor(slot).spot;
  }

  /** What the AI in `slot` is sent to pick up, else null. */
  itemFor(slot) {
    return this.orderFor(slot).item;
  }

  /** Whether `point` ({x, z}) is within the leash of that AI's anchor; always, when it has none. */
  reaches(slot, point) {
    const anchor = this.orderFor(slot).anchor;
    return !anchor || Math.hypot(point.x - anchor.x, point.z - anchor.z) <= this.leash;
  }

  /** Gives `brain` this order: brain.order, and its goal wrapped in an OrderedGoal. Returns the brain. */
  static equip(brain, order) {
    brain.order = order;
    brain.goal = new OrderedGoal(brain.goal, order, brain.slot);
    return brain;
  }
}
