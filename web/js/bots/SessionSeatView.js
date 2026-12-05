import { Loadout } from './Loadout.js';

/**
 * What one seat's screen shows, read from a running GameSession (G50): the player's own pose, health, stamina
 * bar and weapons (the HUD), the game clock, and the zombies and items in the world — which the brain only
 * ever looks at through Perception. Read only: nothing here changes the session.
 */
export class SessionSeatView {
  /**
   * @param {import('../game/GameSession.js').GameSession} session
   * @param {string} playerId
   * @param {{x: number, y?: number, z: number, yaw?: number, pitch?: number}} pose  the seat's accepted position
   * @param {{stamina: {ratio: number, canSprint: boolean}}} seat  the BotSeat (its own stamina bar)
   */
  constructor(session, playerId, pose, seat) {
    this.session = session;
    this.playerId = playerId;
    this.pose = pose;
    this.seat = seat;
    this._self = {};
  }

  get player() {
    return this.session.playerById(this.playerId) ?? null;
  }

  get time() {
    return this.session.context.time;
  }

  get enemies() {
    return this.session.context.enemies;
  }

  get loadout() {
    return new Loadout(this.player?.weapons ?? null);
  }

  self() {
    const player = this.player;
    const pose = this.pose;
    return Object.assign(this._self, {
      x: pose.x, y: pose.y ?? 0, z: pose.z, yaw: pose.yaw ?? 0, pitch: pose.pitch ?? 0,
      health: player?.damageable.health ?? 0, maxHealth: player?.damageable.maxHealth ?? 100,
      alive: Boolean(player?.damageable.alive), downed: Boolean(player?.downed),
      stamina: this.seat.stamina.ratio, canSprint: this.seat.stamina.canSprint,
    });
  }

  /** Every item spot of the level: guns, melee, healing and throwables on the ground, and ammo boxes. */
  items() {
    const pickups = this.session.pickups;
    if (!pickups) return [];
    const list = [];
    for (const pickup of pickups.weaponPickups?.pickups ?? []) {
      list.push({ id: pickup.id, kind: 'weapon', position: pickup.position, radius: pickup.radius,
        weapon: pickup.weapon, empty: pickup.empty });
    }
    for (const crate of pickups.ammoCrates?.crates ?? []) {
      list.push({ id: crate.id, kind: 'ammo', position: crate.position, radius: crate.radius, crate, empty: false });
    }
    return list;
  }
}
