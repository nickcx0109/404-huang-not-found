import { BotBehaviour } from './BotBehaviour.js';

/** How close (centre to centre) the bot walks before pressing E, as LootBehaviour: the pickup takes its edge within its radius. */
const REACH_MARGIN = 0.1;

/**
 * The person said "pick that up" (G81, a FetchOrder): walk to that weapon on the ground — sprinting from afar — and
 * press E beside it once, then follow again (the order is done whether E took it or not: someone else may have, or
 * the slot was full). An errand that takes longer than `giveUpSeconds` is dropped too, so an AI never stays stuck on
 * one it cannot reach. Sits under fighting and helping, so an AI on its way still fights and still helps; a brain
 * with no order (the server's) never wants it. The weapon need not have been seen: the person pointed at it.
 */
export class FetchBehaviour extends BotBehaviour {
  constructor({ sprintFrom = 8, giveUpSeconds = 20 } = {}) {
    super('fetch');
    this.sprintFrom = sprintFrom;
    this.giveUpSeconds = giveUpSeconds;
    this._item = null;
    this._since = 0;
  }

  wants(brain) {
    return Boolean(brain.order?.itemFor?.(brain.slot));
  }

  update(dt, brain) {
    const item = brain.order.itemFor(brain.slot);
    if (!item) return;
    // A new errand starts its own clock.
    if (item !== this._item) {
      this._item = item;
      this._since = brain.time;
    }
    if (brain.time - this._since > this.giveUpSeconds) {
      this._done(brain);
      return;
    }
    const self = brain.self;
    const distance = Math.hypot(item.x - self.x, item.z - self.z);
    if (distance > item.radius + 0.35 - REACH_MARGIN) {
      brain.walkTo(item, { sprint: distance > this.sprintFrom && brain.wantsSprint() });
      return;
    }
    brain.standStill();
    brain.command.interact = true;
    brain.knownItems?.delete(item.id);
    this._done(brain);
  }

  _done(brain) {
    this._item = null;
    brain.order.follow(brain.slot);
  }
}
