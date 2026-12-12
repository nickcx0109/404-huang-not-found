import { EVENTS } from '../game/events.js';
import { SoundRule } from './SoundRule.js';

const HELP_RANGE = 45;

/** Plays accepted shouts in both modes, centered for the caller and positional for teammates. */
export class DownedHelpSounds extends SoundRule {
  constructor(events, localId) {
    super(events);
    this.localId = localId;
  }

  subscribe() {
    this.listen(EVENTS.PLAYER_SHOUTED_HELP, ({ ownerId, x, z }) => {
      if (typeof ownerId !== 'string') return;
      if (ownerId === this.localId) this.board.play('help_shout');
      else if (Number.isFinite(x) && Number.isFinite(z)) {
        this.board.play('help_shout', { position: { x, z }, range: HELP_RANGE });
      }
    });
  }
}
