import { EVENTS } from '../game/events.js';

/**
 * Who may be asked, per kind of action: weapon actions follow canUseWeapon / canHandleWeapons (a pinned player keeps
 * them), a revive is always sent (the server judges it), everything else touches the world (canAct).
 */
const RULES = Object.freeze({
  reload: (view, spec) => view.canUseWeapon(spec),
  secondary: (view, spec) => view.canUseWeapon(spec),
  switch: view => view.canHandleWeapons,
  cycle: view => view.canHandleWeapons,
  revive: () => true,
});
const TOUCHES_WORLD = view => view.canAct;

/**
 * Online, the player's requests (PlayerCombat emits *_REQUESTED on the bus, as in single
 * player) become `action` messages instead of reaching a local GameSession.
 *
 * Instant attacks are paced by FireCadence. A shot of a predicted weapon is also played at
 * once: a local weapon.fired with `hit: null` drives the gun sound, muzzle flash, recoil and the
 * first-person animation without waiting for the server. Damage and kills still come only from
 * the server's events.
 */
export class ActionForwarder {
  /**
   * @param {object} options
   * @param {EventBus} options.events
   * @param {{action(kind: string, extra?: object): boolean}} options.client  usually a NetClient
   * @param {string} options.ownerId
   * @param {RemoteLoadout} options.loadout
   * @param {FireCadence} options.cadence
   * @param {NetworkedSession} options.view
   * @param {() => number} options.now  client seconds
   * @param {(kind: string) => void} [options.beforeAction]  called just before an action is sent; the
   *   server aims shots and pickups from the last pose it received, so OnlineMode sends the pose here
   * @param {() => void} [options.onSwitch]  called after sending a request to change slots
   */
  constructor({ events, client, ownerId, loadout, cadence, view, now, beforeAction = () => {}, onSwitch = () => {} }) {
    this.beforeAction = beforeAction;
    this.events = events;
    this.client = client;
    this.ownerId = ownerId;
    this.loadout = loadout;
    this.cadence = cadence;
    this.view = view;
    this.now = now;
    this.reviving = false;
    const mine = handler => request => {
      if (request?.ownerId === ownerId) handler(request);
    };
    const simple = kind => mine(() => this._send(kind));
    this._unsubscribe = [
      events.on(EVENTS.FIRE_REQUESTED, mine(({ aiming }) => this.fire(aiming))),
      events.on(EVENTS.HELP_REQUESTED, mine(() => this.client.action('help'))),
      events.on(EVENTS.RELOAD_REQUESTED, simple('reload')),
      events.on(EVENTS.SECONDARY_REQUESTED, simple('secondary')),
      events.on(EVENTS.PICKUP_REQUESTED, simple('pickup')),
      events.on(EVENTS.OBJECTIVE_REQUESTED, simple('board')),
      // G (SquadOrderKey): follow me / hold here for the room's AI teammates (G79); the server decides.
      events.on(EVENTS.SQUAD_ORDER_REQUESTED, simple('order')),
      events.on(EVENTS.SWITCH_REQUESTED, mine(({ index }) => {
        const slots = this.view.local?.slots;
        if (this._send('switch', { index }) && index !== loadout.index && (!slots || slots[index]?.id)) onSwitch();
      })),
      events.on(EVENTS.CYCLE_REQUESTED, mine(({ step }) => {
        if (this._send('cycle', { step })) onSwitch();
      })),
    ];
  }

  /** One trigger pull, or one more shot of a held automatic weapon. */
  fire(aiming = false) {
    const weapon = this.loadout.current;
    if (!weapon || !this.view.canUseWeapon(weapon.spec)) return false;
    // The server decides whether a new wind-up is allowed, including after a cancellation.
    if (weapon.windupSeconds > 0) return this._send('fire');
    const now = this.now();
    if (!this.cadence.tryFire(now, weapon, { ammo: this.view.ammo, reloading: weapon.reloading })) return false;
    // Send the aim for this shot before the predicted shot event kicks the aim for the next one.
    this.beforeAction('fire');
    const extra = aiming === true && weapon.adsZoom > 0 ? { aiming: true } : undefined;
    if (!this.client.action('fire', extra)) {
      this.cadence.pending.pop();
      return false;
    }
    if (weapon.spec?.predicted !== false) {
      this.events.emit(EVENTS.WEAPON_FIRED, {
        ownerId: this.ownerId, weaponId: weapon.id,
        ammo: weapon.usesAmmo ? this.cadence.predictedAmmo(this.view.ammo, now) : null,
        reserve: weapon.usesAmmo ? this.view.reserve : null, hit: null, predicted: true,
      });
    }
    return true;
  }

  /** Holding E next to a downed teammate; only changes are sent. */
  revive(holding) {
    const next = Boolean(holding);
    if (next === this.reviving) return;
    this.reviving = next;
    this._send('revive', { holding: next });
  }

  _send(kind, extra) {
    if (!(RULES[kind] ?? TOUCHES_WORLD)(this.view, this.loadout.current?.spec)) return false;
    this.beforeAction(kind);
    return this.client.action(kind, extra);
  }

  dispose() {
    if (this.reviving) this.revive(false);
    for (const unsubscribe of this._unsubscribe) unsubscribe();
    this._unsubscribe.length = 0;
  }
}
