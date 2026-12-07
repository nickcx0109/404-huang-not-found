import { PouncerState } from './PouncerState.js';
import { POUNCER_SETTINGS } from './pouncerSettings.js';
import { DamageInfo } from '../../entities/DamageInfo.js';
import { EVENTS } from '../../game/events.js';

/**
 * On top of the player it caught (the Pouncer has already pinned them, PinnedState): claws at them every
 * `pinInterval` seconds until something frees them. The pin ends by itself after `escapeSeconds`, when the
 * player is downed, or when this zombie dies; taking `shakeOffDamage` in a few shots also throws it off. It
 * then lands in `recover`.
 */
export class PinState extends PouncerState {
  constructor(settings = POUNCER_SETTINGS) {
    super('pin');
    this.settings = settings;
    this.nextClawAt = 0;
    this.healthAtStart = 0;
  }

  get pose() { return 'pin'; }

  enter({ pouncer, game }) {
    pouncer.chaseTarget = pouncer.victim;
    pouncer.settleOn(pouncer.victim, game);
    this.nextClawAt = game.time + this.settings.pinInterval;
    this.healthAtStart = pouncer.damageable.health;
  }

  update(dt, { pouncer, game }) {
    const victim = pouncer.victim;
    if (victim?.pin?.holder !== pouncer
      || this.healthAtStart - pouncer.damageable.health >= this.settings.shakeOffDamage) {
      pouncer.go('recover');
      return;
    }
    pouncer.chaseTarget = victim;
    while (game.time + 1e-9 >= this.nextClawAt) {
      this.nextClawAt += this.settings.pinInterval;
      game.events.emit(EVENTS.DAMAGE_REQUESTED, new DamageInfo({
        amount: pouncer.attackDamage, sourceId: pouncer.id, targetId: victim.id, kind: 'melee',
      }));
    }
  }

  /** Letting go, by any road: the victim is freed (a short grace against the next pin) and it is thrown back. */
  exit({ pouncer, game }) {
    const victim = pouncer.victim;
    pouncer.victim = null;
    if (!victim) return;
    if (victim.pin?.holder === pouncer) victim.releasePin(game?.time ?? null);
    if (game) pouncer.throwBackFrom(victim, game);
  }
}
