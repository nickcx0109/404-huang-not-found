import { EVENTS } from '../game/events.js';
import { SoundRule } from './SoundRule.js';

/** How loud getting hurt is: a little over a gunshot, and the rest of the mix ducks under it. */
const HURT = Object.freeze({ volume: 1.35, duck: true });

/** What happens to the local player: getting hurt, healed, running out of breath, throwing. Pickups are PickupSounds. */
export class PlayerSounds extends SoundRule {
  constructor(events, playerId, { hurt = HURT } = {}) {
    super(events);
    this.playerId = playerId;
    this.hurt = hurt;
  }

  subscribe() {
    this.listen(EVENTS.ENTITY_DAMAGED, ({ entity, amount }) => {
      if (entity.id === this.playerId && amount > 0) this.board.play('hurt', this.hurt);
    });
    this.listen(EVENTS.ENTITY_HEALED, ({ entity }) => {
      if (entity.id === this.playerId) this.board.play('heal');
    });
    this.listen(EVENTS.PLAYER_EXHAUSTED, ({ ownerId }) => {
      if (ownerId === this.playerId) this.board.play('gasp');
    });
    this.listen(EVENTS.ITEM_THROWN, ({ ownerId }) => {
      if (ownerId === this.playerId) this.board.play('throw');
    });
  }
}
