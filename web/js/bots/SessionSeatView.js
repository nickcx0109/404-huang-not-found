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
   * @param {{isBot?: (id: string) => boolean}} [options]  which seats are AI teammates (G51), for `mates()`
   */
  constructor(session, playerId, pose, seat, { isBot = () => false } = {}) {
    this.session = session;
    this.playerId = playerId;
    this.pose = pose;
    this.seat = seat;
    this.isBot = isBot;
    this._self = {};
    this._mates = [];
    this._offer = {};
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
      radius: player?.body?.radius ?? 0,
      alive: Boolean(player?.damageable.alive), downed: Boolean(player?.downed), pinned: Boolean(player?.pinned),
      stamina: this.seat.stamina.ratio, canSprint: this.seat.stamina.canSprint,
    });
  }

  /** The things a bullet can set off (fuel barrels): see ShotTargets#hazards. Read only. */
  hazards() {
    return this.session.context.shotTargets?.hazards() ?? [];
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

  /**
   * The other seats, as the team list and the teammate models show them: where they are, which way they look,
   * whether they are a person, standing, downed or pinned (and by which zombie). The array and its records are
   * reused from one call to the next.
   */
  mates() {
    const list = this._mates;
    let count = 0;
    for (const mate of this.session.context.players) {
      if (mate.id === this.playerId) continue;
      const alive = Boolean(mate.damageable?.alive);
      const downed = Boolean(mate.downed);
      const record = list[count] ?? (list[count] = {});
      record.id = mate.id;
      record.x = mate.position.x;
      record.z = mate.position.z;
      record.y = mate.position.y ?? 0;
      record.radius = mate.body?.radius ?? 0;
      record.yaw = mate.controller?.yaw ?? 0;
      record.human = !this.isBot(mate.id);
      record.standing = alive && !downed;
      record.downed = downed;
      record.pinned = Boolean(mate.pinned);
      record.holderId = mate.pin?.holder?.id ?? null;
      count++;
    }
    list.length = count;
    return list;
  }

  /** Whether E would do something for a part of the level objective right now (the car, a keycard, the lift). */
  objectiveOffered() {
    const player = this.player;
    if (!player) return false;
    const time = this.session.context.time;
    for (const part of this.session.objective?.interactions ?? []) {
      if (part.offerFor(player, this._offer, time)) return true;
    }
    return false;
  }
}
