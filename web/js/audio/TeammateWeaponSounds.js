import { EVENTS } from '../game/events.js';
import { WeaponSoundRule } from './WeaponSoundRule.js';

/**
 * Teammates' weapons, heard from where each teammate stands: online the other people and AI seats,
 * in single player the AI teammates (G70). Each weapon id is registered with its `fire` cue (the gunshot, a swing) and an optional
 * `hit` cue, the same table WeaponSounds uses for reloads. Held/working cues drive independent
 * chainsaw loops. WeaponSounds handles events from `localId`.
 *
 * Gunshots carry further than groans, so these play out to `range` metres instead of the board's
 * default earshot.
 */
export class TeammateWeaponSounds extends WeaponSoundRule {
  /**
   * @param {EventBus} events
   * @param {string} localId  the player listening; their own shots are not played here
   * @param {(ownerId: string) => ({x: number, z: number} | null)} positionOf  where a teammate is now
   */
  constructor(events, localId, positionOf, { range = 60, workingSeconds = 0.2, teammates = () => [] } = {}) {
    super(events);
    if (typeof positionOf !== 'function') throw new TypeError('TeammateWeaponSounds needs positionOf');
    this.localId = localId;
    this.positionOf = positionOf;
    this.range = range;
    this.teammates = teammates;
    this.workingSeconds = workingSeconds;
    this.cutting = new Map();
    this.active = new Set();
  }

  register(weaponId, { fire = null, hit = null, held = null, working = null,
    reloadStart = null, round = null, reload = null } = {}) {
    this.table.set(weaponId, Object.freeze({ fire, hit, held, working, reloadStart, round, reload }));
    return this;
  }

  subscribe() {
    this.listen(EVENTS.WEAPON_FIRED, detail => {
      if (detail.ownerId === undefined || detail.ownerId === this.localId) return;
      const sound = this.table.get(detail.weaponId);
      const position = sound ? this.positionOf(detail.ownerId) : null;
      if (!position) return;
      const where = { position: { x: position.x, z: position.z }, range: this.range };
      if (sound.working) this.cutting.set(detail.ownerId, {
        weaponId: detail.weaponId, until: this.board.time + this.workingSeconds,
      });
      if (sound.fire) this.board.play(sound.fire, where);
      if (sound.hit && detail.hit) this.board.play(sound.hit, where);
    });
    this.subscribeReloads((cue, ownerId) => {
      if (!ownerId || ownerId === this.localId) return;
      const position = this.positionOf(ownerId);
      if (position) this.board.play(cue, { position, range: this.range });
    });
  }

  update() {
    const seen = new Set();
    for (const mate of this.teammates()) {
      if (mate.id === this.localId || mate.away || mate.downed || mate.alive === false) continue;
      const sound = this.table.get(mate.weapon);
      const position = this.positionOf(mate.id);
      if (!sound?.held || !position) continue;
      seen.add(mate.id);
      const cut = this.cutting.get(mate.id);
      const working = sound.working && cut?.weaponId === mate.weapon && this.board.time < cut.until;
      if (!working) this.cutting.delete(mate.id);
      const cue = working ? sound.working : sound.held;
      this.board.loop('teammate:' + mate.id, cue, { position, range: this.range });
    }
    for (const id of this.active) if (!seen.has(id)) {
      this.board.loop('teammate:' + id, null);
    }
    for (const id of this.cutting.keys()) if (!seen.has(id)) this.cutting.delete(id);
    this.active = seen;
  }

  dispose() {
    super.dispose();
    this.resetLoops();
  }

  resetLoops() {
    for (const id of this.active) this.board.loop('teammate:' + id, null);
    this.active.clear();
    this.cutting.clear();
  }
}
