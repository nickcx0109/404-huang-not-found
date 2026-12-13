import { angle, coord, wireRounds } from './wire.js';
import { PlayerStatus } from '../../web/js/ui/hud/PlayerStatus.js';
import { TeamPresentation } from '../../web/js/ui/hud/logic/TeamPresentation.js';

/** Zombies further than this from every player are left out of snapshots (docs/tech/NETWORK.md, 手感 5). */
export const SNAPSHOT_RANGE = 60;

/** The ammo crates' list is sent when a crate turns ready or not, and otherwise once every this many snapshots (1 s). */
export const CRATE_REFRESH_FRAMES = 20;

/**
 * Builds `snapshot` messages from a GameSession in exactly the shape web/js/net/protocol.js
 * accepts. `frame()` copies the shared part once per snapshot; `forViewer()` adds each
 * member's own `ack`. Positions come from the controllers, which are the server's truth.
 */
export class SnapshotWriter {
  constructor({ range = SNAPSHOT_RANGE } = {}) {
    this.range = range;
    /** Last facing sent per enemy id, kept while an enemy has nobody to face. */
    this._yaw = new Map();
    /** Reads each player's pickup offer and timed action exactly as the single-player HUD would. */
    this._status = new PlayerStatus();
    /** Wire id per live effect (effects have no id of their own); numbers keep the snapshot small. */
    this._effectIds = new WeakMap();
    this._nextEffectId = 1;
    /** The fuel barrels' states as last sent, and snapshots since then. */
    this._fuelKey = null;
    this._fuelFrames = 0;
    /** The crates' ready flags as last sent, and snapshots since then. */
    this._crateKey = null;
    this._crateFrames = 0;
  }

  /** The part every member shares. */
  frame(session, { tick, time }) {
    const ctx = session.context;
    const players = ctx.players.map(player => this.player(player, session));
    const enemies = [];
    const seen = new Set();
    for (const enemy of ctx.enemies) {
      if (!enemy.active || !this.nearAnyPlayer(enemy, ctx.players)) continue;
      enemies.push(this.enemy(enemy));
      seen.add(enemy.id);
    }
    for (const id of this._yaw.keys()) if (!seen.has(id)) this._yaw.delete(id);
    const message = {
      t: 'snapshot', tick, time: Math.round(time), ack: -1,
      state: session.state ?? 'lobby', wave: session.wave, kills: session.runKills ?? session.kills, players, enemies,
      goal: session.objective?.goal ?? 'SURVIVE THE WAVES',
      objective: this.objective(session),
      line: session.objective?.statusLine ?? null,
      focus: SnapshotWriter.focusOf(session),
      tally: this.tally(session),
      gauge: this.gauge(session),
      finale: session.objective?.finale === true,
      breakSeconds: session.state === 'wave-break' ? Math.max(0, Math.ceil(session.breakEndsAt - ctx.time)) : 0,
    };
    const pickups = this.pickups(session);
    if (pickups) message.pickups = pickups;
    const crates = this.crates(session);
    if (crates) message.crates = crates;
    const fuel = this.fuel(session);
    if (fuel) message.fuel = fuel;
    const access = this.access(session);
    if (access) message.access = access;
    const huang = this.huang(session);
    if (huang) message.huang = huang;
    const stats = this.stats(session);
    if (stats) message.stats = stats;
    const effects = this.effects(session);
    if (effects) message.effects = effects;
    return message;
  }

  /** The frame as one member receives it. */
  forViewer(frame, ack) {
    return { ...frame, ack };
  }

  player(player, session) {
    const controller = player.controller;
    const weapon = player.weapons.current;
    const { ammo, reserve } = wireRounds(weapon?.ammoSnapshot());
    const record = {
      id: player.id,
      x: coord(controller.x), y: coord(controller.y ?? 0), z: coord(controller.z),
      yaw: angle(controller.yaw ?? 0), pitch: angle(controller.pitch ?? 0),
      health: coord(player.damageable.health),
      downed: player.downed === true, alive: player.damageable.alive,
      weapon: weapon?.id ?? '', ammo, reserve,
    };
    return session ? Object.assign(record, this.hud(player, session)) : record;
  }

  /**
   * What the player's own HUD needs beyond the protocol core (docs/tech/NETWORK.md, HUD fields):
   * the loadout, the magazine size, reloading, whether they carry healing, and the pickup offer
   * and timed action text the single-player HUD would show, `carrying` (language key of what they carry
   * for the objective, e.g. a fuel barrel, or null; PlayerStatus.carrying); `rooted` (the server will not move
   * them: downed, dead, pinned or bandaging, GameSession.isRooted) and `speed` (their speed multiplier,
   * e.g. 1.3 under adrenaline) let the browser predict its own walking the way the server checks it.
   */
  hud(player, session) {
    const weapon = player.weapons.current;
    const status = this._status.read(session, player.id);
    const record = {
      maxHealth: coord(player.damageable.maxHealth),
      magazine: weapon && weapon.usesAmmo !== false && Number.isFinite(weapon.magazine) ? weapon.magazine : null,
      reloading: Boolean(weapon?.reloading),
      slots: status.slots.map(slot => ({ id: slot.id, count: slot.count, charge: slot.charge })),
      slot: status.selected,
      healing: TeamPresentation.carriesHealing(player.weapons.weapons),
      offer: status.pickup === null ? null : { name: status.pickup, nameKey: status.pickupKey,
        swap: status.pickupSwap, full: status.pickupFull, verb: status.pickupVerb, note: status.pickupNote },
      action: status.action === null ? null : {
        text: status.action, fraction: angle(status.actionProgress), key: status.actionKey, name: status.actionName,
      },
      carrying: status.carrying,
      rooted: session.isRooted(player.id),
      speed: coord(player.controller.speedMultiplier ?? 1),
    };
    const windupLeft = weapon?.windupSecondsLeft?.(session.context.time);
    if (windupLeft != null && session.canUseWeapon(player)) record.windupLeft = angle(windupLeft);
    // Only while a zombie holds them down, like an enemy's `fusing`: the HUD line and the blocked weapons follow it.
    if (player.pinned) record.pinned = true;
    // An AI seat's order (G79) once anyone gave one: 'hold' or 'follow', the label SquadOrderLine reads.
    if (typeof player.order === 'string') record.order = player.order;
    return record;
  }

  /** The level's objective status as the HUD reads it ({ label, seconds } or { label, progress }), otherwise null. */
  objective(session) {
    const status = session.objective?.status;
    return status ? { ...status } : null;
  }

  /** The level's count toward a target { label, count, target } while it has one, otherwise null. */
  tally(session) {
    const tally = session.objective?.tally;
    return tally ? { label: tally.label, count: tally.count, target: tally.target } : null;
  }

  /** A boss's health bar { label, value, max, phase } while the objective has one, otherwise null. */
  gauge(session) {
    const gauge = session.objective?.gauge ?? null;
    return gauge ? { label: gauge.label, value: coord(gauge.value), max: coord(gauge.max), phase: gauge.phase } : null;
  }

  enemy(enemy) {
    const record = {
      id: enemy.id, type: enemy.type ?? 'enemy',
      x: coord(enemy.position.x), z: coord(enemy.position.z),
      yaw: angle(this.facing(enemy)),
      health: coord(enemy.damageable.health),
      state: !enemy.damageable.alive ? 'dead' : enemy.chaseTarget ? 'chase' : 'idle',
    };
    if (enemy.fusing) record.fusing = true;
    // What a Pouncer is doing ('crouch', 'leap', 'pin', 'recover') and how high it is in the air, only while set.
    if (enemy.pose) record.pose = enemy.pose;
    if (enemy.lift > 0) record.lift = coord(enemy.lift);
    if (enemy.telegraph) record.cast = this.cast(enemy.telegraph);
    return record;
  }

  /**
   * The warning of an attack winding up, from an enemy that has one (`enemy.telegraph`):
   * { kind, x, z, radius, progress, toX?, toZ? }, metres, progress 0..1; toX/toZ only for an attack
   * that travels (a charge).
   */
  cast(telegraph) {
    const record = {
      kind: telegraph.kind,
      x: coord(telegraph.x), z: coord(telegraph.z),
      radius: coord(telegraph.radius), progress: angle(telegraph.progress),
    };
    if (Number.isFinite(telegraph.toX) && Number.isFinite(telegraph.toZ)) {
      record.toX = coord(telegraph.toX);
      record.toZ = coord(telegraph.toZ);
    }
    return record;
  }

  /** Enemies have no facing of their own: they look at the player they chase (yaw 0 is −Z). */
  facing(enemy) {
    const target = enemy.chaseTarget;
    if (target) {
      const dx = target.position.x - enemy.position.x;
      const dz = target.position.z - enemy.position.z;
      if (Math.abs(dx) > 1e-6 || Math.abs(dz) > 1e-6) this._yaw.set(enemy.id, Math.atan2(-dx, -dz));
    }
    return this._yaw.get(enemy.id) ?? 0;
  }

  nearAnyPlayer(enemy, players) {
    for (const player of players) {
      const controller = player.controller;
      if (Math.hypot(controller.x - enemy.position.x, controller.z - enemy.position.z) <= this.range) return true;
    }
    return false;
  }

  /** What lies on each weapon spot: [{id, item}] with item null once taken; undefined when the level has none. */
  pickups(session) {
    const field = session.pickups?.weaponPickups;
    if (!field) return undefined;
    return field.pickups.map(pickup => ({ id: pickup.id, item: pickup.weapon?.id ?? null }));
  }

  /**
   * Whether each ammo crate can be used now: [{id, ready}]. Sent on the first snapshot, when any crate
   * changes, and every CRATE_REFRESH_FRAMES snapshots (so a page that missed one catches up);
   * undefined otherwise and when the level has no crates.
   */
  crates(session) {
    const crates = session.pickups?.ammoCrates?.crates;
    if (!crates || crates.length === 0) return undefined;
    const time = session.context.time;
    const list = crates.map(crate => ({ id: crate.id, ready: crate.ready(time) }));
    const key = list.map(crate => (crate.ready ? '1' : '0')).join('');
    this._crateFrames++;
    if (key === this._crateKey && this._crateFrames < CRATE_REFRESH_FRAMES) return undefined;
    this._crateKey = key;
    this._crateFrames = 0;
    return list;
  }

  /** Id of the marker the team should head for (Objective.focus), or null; every frame, like `line`. */
  static focusOf(session) {
    const focus = session.objective?.focus;
    return typeof focus === 'string' ? focus : null;
  }

  /** The team's key card and whether the elevator is open, { keycard, open }; undefined when the objective has no such state. */
  access(session) {
    const status = session.objective?.accessStatus;
    return status ? { keycard: status.keycard, open: status.open } : undefined;
  }

  /**
   * Each player's part of a finished run, [{id, kills, revives, downs, weapon, grade, score, shots, hits, friendlyDamage,
   * rescued, friendlyIncidents}] (GameSession.results), for the result screens: only while the state is game-over or
   * victory (every snapshot until the team leaves it), undefined otherwise. The last five are display numbers (the damage
   * rounded to one decimal; `friendlyIncidents` null when the run's count is not known).
   */
  stats(session) {
    if (session.state !== 'game-over' && session.state !== 'victory') return undefined;
    return session.results.map(({ id, kills, revives, downs, weapon, grade, score, shots, hits, friendlyDamage, rescued, friendlyIncidents, friendlyHits }) => ({
      id, kills, revives, downs, weapon, grade, score, shots, hits,
      friendlyDamage: Number.isFinite(friendlyDamage) ? Math.round(friendlyDamage * 10) / 10 : friendlyDamage,
      rescued, friendlyIncidents: friendlyIncidents ?? null,
      ...(Number.isFinite(friendlyHits) ? { friendlyHits } : {}),
    }));
  }

  /** Huang on the roof after the boss, { state, x, z, yaw, rise }; undefined when the objective has no Huang. */
  huang(session) {
    const status = session.objective?.huangStatus;
    return status ? { state: status.state, x: coord(status.x), z: coord(status.z), yaw: angle(status.yaw), rise: angle(status.rise) } : undefined;
  }

  /**
   * What has become of each fuel barrel of an objective that has them: [{id, state, by}], `by` the
   * carrier's id while it is in their hands, and `x`, `z` while it lies on the ground somewhere other than where
   * the level put it (its carrier went down there). Sent like the crates: on the first snapshot, when anything
   * changes, and every CRATE_REFRESH_FRAMES snapshots; undefined otherwise and without barrels.
   */
  fuel(session) {
    const barrels = session.objective?.field?.barrels;
    if (!Array.isArray(barrels) || barrels.length === 0) return undefined;
    const list = barrels.map(barrel => {
      const record = { id: barrel.id, state: barrel.state };
      if (barrel.carrierId !== null) record.by = barrel.carrierId;
      if (barrel.displaced) {
        record.x = coord(barrel.position.x);
        record.z = coord(barrel.position.z);
      }
      return record;
    });
    const key = list.map(record => record.id + ':' + record.state + ':' + (record.by ?? '') + ':' + (record.x ?? '') + ':' + (record.z ?? '')).join('|');
    this._fuelFrames++;
    if (key === this._fuelKey && this._fuelFrames < CRATE_REFRESH_FRAMES) return undefined;
    this._fuelKey = key;
    this._fuelFrames = 0;
    return list;
  }

  /**
   * What lives in the world on its own (grenades and fire bottles in flight, burning ground):
   * [{id, kind, x, y, z, radius?}], `radius` only for effects that have one. Undefined when there is none.
   */
  effects(session) {
    const live = session.context.effects;
    if (!live || live.length === 0) return undefined;
    return live.map(effect => this.effect(effect));
  }

  effect(effect) {
    const record = {
      id: this.effectId(effect), kind: effect.kind,
      x: coord(effect.position.x), y: coord(effect.position.y), z: coord(effect.position.z),
    };
    if (Number.isFinite(effect.radius)) record.radius = coord(effect.radius);
    return record;
  }

  /** The same number for the same effect object in every snapshot. */
  effectId(effect) {
    let id = this._effectIds.get(effect);
    if (id === undefined) {
      id = this._nextEffectId++;
      this._effectIds.set(effect, id);
    }
    return id;
  }
}
