import { EVENTS } from '../game/events.js';
import { SoundRule } from './SoundRule.js';

/**
 * The local player's weapons. Each weapon id is registered with what it sounds like:
 * - `fire`: played on every WEAPON_FIRED (a gunshot, a swing);
 * - `hit`: also played when that use hit something (the katana's clang);
 * - `held` + `working`: one loop that plays `held` while the weapon is in hand and switches to `working`
 *   while it keeps firing (the chainsaw idling, then cutting), back to `held` a moment after the last use.
 * - `casing`: a spent case hitting the ground `casingSeconds` after each shot;
 * - `round`: played for every round pushed in on a gun loaded one at a time (ROUND_LOADED);
 * - `reload`: played when a reload is done (default `reload`); a reload cut short by the trigger is silent.
 * Weapons that are not registered make no sound, so a new gun only adds one `register` line.
 */
export class WeaponSounds extends SoundRule {
  constructor(events, ownerId, { workingSeconds = 0.2, casingSeconds = 0.45 } = {}) {
    super(events);
    this.ownerId = ownerId;
    this.workingSeconds = workingSeconds;
    this.casingSeconds = casingSeconds;
    this.table = new Map();
    this.inHand = null;
  }

  register(weaponId, { fire = null, hit = null, held = null, working = null, casing = null, round = null, reload = 'reload' } = {}) {
    this.table.set(weaponId, Object.freeze({ fire, hit, held, working, casing, round, reload }));
    return this;
  }

  subscribe() {
    this.listen(EVENTS.WEAPON_FIRED, detail => {
      if (detail.ownerId !== this.ownerId) return;
      const sound = this.table.get(detail.weaponId);
      if (!sound) return;
      if (sound.working) this.board.hold('weapon', sound.working, this.workingSeconds, { then: sound.held });
      if (sound.fire) this.board.play(sound.fire);
      if (sound.hit && detail.hit) this.board.play(sound.hit);
      if (sound.casing) this.board.later(this.casingSeconds, sound.casing);
    });
    this.listen(EVENTS.WEAPON_CHANGED, detail => {
      if (detail.ownerId === this.ownerId) this.changeTo(detail.weaponId);
    });
    this.listen(EVENTS.ROUND_LOADED, detail => {
      const cue = detail.ownerId === this.ownerId ? this.table.get(detail.weaponId)?.round : null;
      if (cue) this.board.play(cue);
    });
    this.listen(EVENTS.WEAPON_RELOADED, detail => {
      if (detail.ownerId !== this.ownerId || detail.interrupted) return;
      const cue = this.table.has(detail.weaponId) ? this.table.get(detail.weaponId).reload : 'reload';
      if (cue) this.board.play(cue);
    });
  }

  changeTo(weaponId) {
    if (weaponId === this.inHand) return;
    this.inHand = weaponId;
    this.board.loop('weapon', this.table.get(weaponId)?.held ?? null);
  }
}
