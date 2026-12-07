import { SquadOrder } from '../../web/js/bots/SquadOrder.js';
import { SquadChangeRule } from '../../web/js/bots/SquadChangeRule.js';
import { TeammateBrain } from '../../web/js/bots/TeammateBrain.js';

/**
 * The one order of an online room's AI seats (G79): G74b's follow me / hold here, given by any person in the run
 * to the whole squad. It owns the room's SquadOrder, hands every brain the room's BotSquad builds that order
 * (SquadOrder.equip, as LocalSquad does in single player) and toggles it on an `order` action.
 *
 * A toggle is refused (null) when the room has no AI seats, when an AI sent it, while the game is not running,
 * from a person who is dead, down or pinned (the actions a browser does not send then), and within COOLDOWN_MS of
 * the last one: two people pressing G together, or a page that sends it every frame, cannot flip it back and forth.
 * Each AI player carries the order's name as `order` once the first order is given (a label like LocalSquad's,
 * which SnapshotWriter sends and the browsers' HUD reads); a room that is never told anything sends nothing new.
 */
export class RoomSquadOrder {
  /** Shortest time between two accepted toggles of one room. */
  static COOLDOWN_MS = 500;

  constructor({ order = new SquadOrder(), cooldownMs = RoomSquadOrder.COOLDOWN_MS } = {}) {
    this.order = order;
    this.cooldownMs = cooldownMs;
    this._lastAt = -Infinity;
  }

  get kind() {
    return this.order.kind;
  }

  /** BotSquad options whose brains obey this order; `options.createBrain` (or TeammateBrain.create) builds them. */
  botOptions(options = {}) {
    const create = options.createBrain ?? (brainOptions => TeammateBrain.create(brainOptions));
    return { ...options, createBrain: brainOptions => SquadOrder.equip(create(brainOptions), this.order) };
  }

  /**
   * Follow <-> hold for every AI of `squad`. Holding keeps each AI where its controller stands now.
   * @param {{session: object, squad: object|null, controllers: Map<string, object>, playerId: string, now: number}} seat
   * @returns {string|null} the new order's name, or null when refused
   */
  toggle({ session, squad, controllers, playerId, now }) {
    if (!session || !squad || squad.ids.length === 0 || squad.has(playerId)) return null;
    if (!SquadChangeRule.ACTIVE.includes(session.state)) return null;
    const sender = session.playerById(playerId);
    if (!sender || !sender.damageable.alive || sender.downed || sender.pinned) return null;
    if (now - this._lastAt < this.cooldownMs) return null;
    this._lastAt = now;
    if (this.order.holding) this.order.follow();
    else this.order.hold(RoomSquadOrder.spots(squad, controllers));
    this._tag(session, squad);
    return this.order.kind;
  }

  /** Where each AI stands now, by its brain's slot (an AI that left keeps its slot empty). */
  static spots(squad, controllers) {
    const spots = [];
    for (const [id, brain] of squad.brains) {
      const controller = controllers.get(id);
      if (controller) spots[brain.slot] = { x: controller.x, z: controller.z, yaw: controller.yaw ?? 0 };
    }
    return spots;
  }

  _tag(session, squad) {
    for (const id of squad.ids) {
      const player = session.playerById(id);
      if (player) player.order = this.order.kind;
    }
  }
}
