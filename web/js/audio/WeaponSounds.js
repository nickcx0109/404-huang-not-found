import { EVENTS } from '../game/events.js';
import { WeaponSoundRule } from './WeaponSoundRule.js';

/**
 * The local player's weapons. Each weapon id is registered with what it sounds like:
 * - `fire`: played on every WEAPON_FIRED (a gunshot, a swing);
 * - `hit`: also played when that use hit something (the katana's clang);
 * - `held` + `working`: one loop that plays `held` while the weapon is in hand and switches to `working`
 *   while it keeps firing (the chainsaw idling, then cutting), back to `held` a moment after the last use.
 * - `casing`: a spent case hitting the ground `casingSeconds` after each shot;
 * - `reloadStart`: played when a magazine reload begins;
 * - `round`: played for every round pushed in on a gun loaded one at a time (ROUND_LOADED);
 * - `reload`: played when a reload finishes normally.
 * When the run ends (game over, victory) the loop stops: the result screens keep sounding (PausePolicy),
 * and a chainsaw idling on them would only be noise.
 * Weapons that are not registered make no sound, so a new gun only adds one `register` line.
 */
export class WeaponSounds extends WeaponSoundRule {
  constructor(events, ownerId, { workingSeconds = 0.2, casingSeconds = 0.45 } = {}) {
    super(events);
    this.ownerId = ownerId;
    this.workingSeconds = workingSeconds;
    this.casingSeconds = casingSeconds;
    this.inHand = null;
  }

  register(weaponId, { fire = null, hit = null, held = null, working = null, casing = null,
    reloadStart = null, round = null, reload = null } = {}) {
    this.table.set(weaponId, Object.freeze({ fire, hit, held, working, casing, reloadStart, round, reload }));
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
    this.subscribeReloads((cue, ownerId) => {
      if (ownerId === this.ownerId) this.board.play(cue);
    });
    const putAway = () => this.changeTo(null);
    this.listen(EVENTS.GAME_OVER, putAway);
    this.listen(EVENTS.VICTORY, putAway);
  }

  changeTo(weaponId) {
    if (weaponId === this.inHand) return;
    this.inHand = weaponId;
    this.board.loop('weapon', this.table.get(weaponId)?.held ?? null);
  }
}
