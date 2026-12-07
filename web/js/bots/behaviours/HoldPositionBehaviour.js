import { BotBehaviour } from './BotBehaviour.js';

/**
 * The squad was told to hold here (G74b): walk back to the spot the AI was given if it was pushed off it, else
 * stand and keep watch, slot 0 looking the way the AI faced when told, slot 1 the other way, so the two cover
 * front and back like FollowBehaviour. Sits above picking things up and following, below fighting, reviving and
 * rescuing, so a holding AI still fights and still helps within its leash. A brain with no order never wants it.
 */
export class HoldPositionBehaviour extends BotBehaviour {
  constructor({ sprintFrom = 8 } = {}) {
    super('hold');
    this.sprintFrom = sprintFrom;
  }

  /** Whenever this AI has a spot to keep: held there (G74b) or sent there (G81, GoToOrder). */
  wants(brain) {
    return Boolean(brain.order?.spotFor(brain.slot));
  }

  update(dt, brain) {
    const self = brain.self;
    const destination = brain.goal.destination(self);
    if (destination) {
      const distance = Math.hypot(destination.x - self.x, destination.z - self.z);
      brain.walkTo(destination, { sprint: distance > this.sprintFrom && brain.wantsSprint() });
      return;
    }
    brain.standStill();
    const spot = brain.order.spotFor(brain.slot);
    brain.aim.lookAt(brain.slot === 0 ? spot.yaw : spot.yaw + Math.PI, 0);
  }
}
