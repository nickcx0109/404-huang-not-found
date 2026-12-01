import { EVENTS } from '../game/events.js';
import { SoundRule } from './SoundRule.js';

const RELOAD_CUES = [
  [EVENTS.WEAPON_RELOAD_STARTED, 'reloadStart'],
  [EVENTS.ROUND_LOADED, 'round'],
  [EVENTS.WEAPON_RELOADED, 'reload'],
];

/** Shared reload cue routing for local and spatial weapon sounds. */
export class WeaponSoundRule extends SoundRule {
  constructor(events) {
    super(events);
    this.table = new Map();
  }

  subscribeReloads(play) {
    for (const [event, key] of RELOAD_CUES) {
      this.listen(event, detail => {
        if (detail.interrupted) return;
        const cue = this.table.get(detail.weaponId)?.[key];
        if (cue) play(cue, detail.ownerId);
      });
    }
  }
}
