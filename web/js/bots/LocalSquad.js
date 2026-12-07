import { BotSquad } from './BotSquad.js';
import { LocalSeatLink } from './LocalSeatLink.js';
import { RemoteController } from '../seat/RemoteController.js';
import { seatPlayer } from '../game/createSession.js';
import { TeamCarry } from '../game/TeamCarry.js';
import { SquadOrder } from './SquadOrder.js';
import { HoldOrder, GoToOrder, FetchOrder } from './orders/MateOrder.js';
import { PointedTarget } from './orders/PointedTarget.js';
import { TeammateBrain } from './TeammateBrain.js';
import { SquadChangeRule } from './SquadChangeRule.js';
import { SoloHeroes } from '../game/heroes/SoloHeroes.js';
import { LeftBehind } from '../game/LeftBehind.js';

const TAU = Math.PI * 2;

/** One AI seat's last two accepted poses and the record handed to the views. */
class SeatTrack {
  constructor(id, controller) {
    this.id = id;
    this.controller = controller;
    this.prev = { x: 0, y: 0, z: 0, yaw: 0 };
    this.cur = { x: 0, y: 0, z: 0, yaw: 0 };
    this.record = { id, x: 0, y: 0, z: 0, yaw: 0, downed: false, pinned: false, alive: true, weapon: '' };
    this.reset();
  }

  reset() {
    this._read(this.prev);
    this._read(this.cur);
  }

  /** The latest accepted pose becomes the previous one. */
  shift() {
    Object.assign(this.prev, this.cur);
  }

  /** Reads the controller's accepted pose as the latest. */
  capture() {
    this._read(this.cur);
  }

  _read(into) {
    const { x, y, z, yaw } = this.controller;
    into.x = x; into.y = y; into.z = z; into.yaw = yaw;
  }

  /** The pose `alpha` of the way from the previous step to the latest, turning the short way round. */
  blend(alpha, player) {
    const { prev, cur, record } = this;
    record.x = prev.x + (cur.x - prev.x) * alpha;
    record.y = prev.y + (cur.y - prev.y) * alpha;
    record.z = prev.z + (cur.z - prev.z) * alpha;
    let turn = (cur.yaw - prev.yaw) % TAU;
    if (turn > Math.PI) turn -= TAU;
    else if (turn < -Math.PI) turn += TAU;
    record.yaw = prev.yaw + turn * alpha;
    record.downed = Boolean(player?.downed);
    record.pinned = Boolean(player?.pinned);
    record.weapon = player?.weapons.current?.id ?? '';
    return record;
  }
}

/**
 * The AI teammates of a single-player run (G70). In the lobby it seats 0..2 extra players (CombatPlayer with a
 * RemoteController) in the page's GameSession and plays them with a BotSquad through a LocalSeatLink; while the
 * game runs it steps the squad at a fixed 30 Hz (at most MAX_STEPS per frame) and keeps each seat's last two
 * accepted poses so the teammate models can be drawn smoothly between steps. With 0 teammates it seats nobody,
 * builds no BotSquad and step() returns at once.
 */
export class LocalSquad {
  static MAX = 2;
  static STEP = 1 / 30;
  static MAX_STEPS = 2;

  /**
   * @param {object} parts
   * @param {import('../game/GameSession.js').GameSession} parts.session  the run's session (state 'lobby' when seats change)
   * @param {number} [parts.humanSpawn]  spawn index the person took; AIs take the others in order
   * @param {object} [parts.botOptions]  BotSquad options (skill, randomFor, searchesPerStep, maxSightChecks, createBrain)
   * @param {() => number} [parts.clock]  ms, only for stats (performance.now in the page)
   * @param {string|null} [parts.hero]  the hero the person chose ('A', 'B', 'C'), or null: not chosen (G73)
   * @param {(ms: number) => void} [parts.onStep]  told how long each BotSquad.update took (the browser bench, G78)
   */
  constructor({ session, humanSpawn = 0, botOptions = {}, clock = () => 0, onStep = null, hero = null }) {
    this.session = session;
    this.humanSpawn = humanSpawn;
    this.botOptions = botOptions;
    this.clock = clock;
    this.onStep = onStep;
    this._hero = hero;
    /** What the person told the AIs to do (G74b, per AI from G81); every brain this squad builds obeys it. */
    this.order = new SquadOrder();
    /** Who the next order is for (G81, the T key): null = every AI, else one AI's slot. */
    this.addressee = null;
    /** Counts changes of hero, so the drawn models know to be made again (RemotePlayerViews keeps the look it was built with). */
    this.heroVersion = 0;
    this.controllers = new Map();
    this.link = new LocalSeatLink({ session, controllers: this.controllers, now: () => this._clockMs });
    this.botSquad = null;
    this.disposed = false;
    this._tracks = [];
    this._poses = [];
    this._acc = 0;
    this._clockMs = 0;
    this._stats = { steps: 0, lastMs: 0, maxMs: 0 };
  }

  get size() {
    return this._tracks.length;
  }

  get ids() {
    return this._tracks.map(track => track.id);
  }

  /** The hero the person chose, or null. */
  get hero() {
    return this._hero;
  }

  /** The person's hero changed (the solo setup screen, in the lobby): the AIs take the others. */
  setHero(chosen) {
    this._hero = chosen ?? null;
    this._tagHeroes();
    this.heroVersion++;
  }

  /**
   * Writes the heroes on the players, as a label for the views like `name` (it changes no rule). Until the person
   * has chosen nobody carries one, which is how single player always looked.
   */
  _tagHeroes() {
    const { players } = this.session.context;
    const tagged = SoloHeroes.tags(this._hero);
    if (players[0]) players[0].hero = tagged ? this._hero : null;
    this._tracks.forEach((track, index) => {
      const player = this.session.playerById(track.id);
      if (player) player.hero = tagged ? SoloHeroes.ai(this._hero, index) : null;
    });
  }

  heroOf(id) {
    return this.session.playerById(id)?.hero ?? null;
  }

  /** The seats in drawing order for RemotePlayerViews: the person first, then each AI, with the hero each wears. */
  roster(localId) {
    return [{ id: localId, hero: this.session.context.players[0]?.hero ?? null },
      ...this.ids.map(id => ({ id, hero: this.heroOf(id) }))];
  }

  nameOf(id) {
    const index = this._tracks.findIndex(track => track.id === id);
    return index < 0 ? null : `AI ${index + 1}`;
  }

  get stats() {
    return { ...this._stats };
  }

  /** Seats or removes AI players to make `count`; only in the lobby. Returns whether it did. */
  resize(count) {
    if (this.disposed || this.session.disposed || this.session.state !== 'lobby') return false;
    if (!Number.isInteger(count) || count < 0 || count > LocalSquad.MAX) return false;
    const ctx = this.session.context;
    while (this._tracks.length > count) {
      const { id } = this._tracks.pop();
      this.session.removePlayer(id);
      this.controllers.delete(id);
    }
    while (this._tracks.length < count) {
      const index = this._tracks.length;
      const id = `p${index + 2}`;
      const spawn = this._spawnFor(index);
      const controller = new RemoteController(
        { x: spawn.x, z: spawn.z, yaw: (spawn.yaw ?? 0) * Math.PI / 180 }, { now: this._clockMs },
      );
      seatPlayer(ctx, ctx.events, { id, name: `AI ${index + 1}`, controller });
      controller.attach(this.session, id);
      this.controllers.set(id, controller);
      this._tracks.push(new SeatTrack(id, controller));
    }
    this._tagHeroes();
    this._rebuildSquad();
    return true;
  }

  /**
   * Plays how well the AIs play from now on (G74): a SkillProfile name. Only the lobby builds the brains anew; at any
   * other time the choice waits for the next build.
   */
  setSkill(name) {
    this.botOptions = { ...this.botOptions, skill: name };
    if (this.botSquad && !this.disposed && !this.session.disposed && this.session.state === 'lobby') this._rebuildSquad();
  }

  /**
   * Brains for the AIs seated now, from the current botOptions. The old squad goes first; the page clock (`_clockMs`)
   * is kept, because RemoteController.accept earns its movement allowance from it.
   */
  _rebuildSquad() {
    this._resetOrder();
    this.botSquad?.dispose();
    this.botSquad = this._tracks.length > 0 ? this._createSquad() : null;
    this._poses.length = 0;
    this._acc = 0;
    for (const track of this._tracks) track.reset();
  }

  /** A BotSquad for the AIs seated now, whose brains obey this squad's order. */
  _createSquad() {
    return new BotSquad({
      session: this.session, controllers: this.controllers, botIds: this.ids,
      createBrain: options => SquadOrder.equip(TeammateBrain.create(options), this.order), ...this.botOptions,
    }).connect(this.link);
  }

  /** The seats changed, so a held spot means nothing any more: the squad follows again, and orders go to all. */
  _resetOrder() {
    this.order.follow();
    this.addressee = null;
    this._tagOrders();
  }

  /**
   * Writes each AI's order name, and whether the next order is for it, on its player for the HUD to read (labels like
   * `hero`; they change no rule). Seat order is slot order: AIs only ever leave from the end.
   */
  _tagOrders() {
    this._tracks.forEach((track, slot) => {
      const player = this.session.playerById(track.id);
      if (!player) return;
      player.order = this.order.kindFor(slot);
      player.addressed = this.addressee === slot;
    });
  }

  /** Whether there is anyone to give an order to, in a running game. */
  _canOrder() {
    return !this.disposed && this._tracks.length > 0 && SquadChangeRule.ACTIVE.includes(this.session.state);
  }

  /**
   * T (G81): the next order goes to every AI → AI 1 → AI 2 → every AI again. Returns whether it changed (not with
   * nobody to tell, nor outside a running game).
   */
  cycleAddressee() {
    if (!this._canOrder()) return false;
    const next = this.addressee === null ? 0 : this.addressee + 1;
    this.addressee = next < this._tracks.length ? next : null;
    this._tagOrders();
    return true;
  }

  /**
   * G: follow me <-> hold here (G74b). For every AI, exactly as before G81, while the order is for all of them: if
   * anyone is under an order they all follow, else each holds where it stands now. For one AI (T chose it, G81) the
   * same for that one alone. Returns the new order's name, or null when there is nobody to tell or the game is not
   * running.
   */
  toggleOrder() {
    if (!this._canOrder()) return null;
    const slot = this.addressee;
    if (slot === null) {
      if (this.order.holding) this.order.follow();
      else this.order.hold(this._tracks.map(({ controller }) => ({ x: controller.x, z: controller.z, yaw: controller.yaw })));
    } else if (this.order.kindFor(slot) !== SquadOrder.FOLLOW) {
      this.order.follow(slot);
    } else {
      const { controller } = this._tracks[slot];
      this.order.give(slot, new HoldOrder({ x: controller.x, z: controller.z, yaw: controller.yaw }));
    }
    this._tagOrders();
    return slot === null ? this.order.kind : this.order.kindFor(slot);
  }

  /**
   * V (G81): "pick that up" when the crosshair is on a weapon on the ground — the AI the order is for, or with the
   * order for all the nearest standing AI, walks there and presses E — else "go there": the AI (or each AI, side by
   * side) walks to where the crosshair meets the floor and holds that spot. Returns 'fetch', 'goto' or null (nobody
   * to tell, no running game, or the crosshair points at nothing within reach).
   * @param {{origin: object, direction: object}} aim  the person's (ctx.aim, written by PlayerCombat every frame)
   */
  pointAt(aim) {
    if (!this._canOrder()) return null;
    const ctx = this.session.context;
    const target = PointedTarget.find(aim, {
      collision: ctx.collision, pickups: this.session.pickups?.weaponPickups?.pickups ?? [],
      floorY: ctx.players[0]?.position.y ?? 0,
    });
    if (!target) return null;
    if (target.item) {
      const slot = this.addressee ?? this._nearestStanding(target.item);
      if (slot === null) return null;
      this.order.give(slot, new FetchOrder(target.item));
    } else {
      const yaw = Math.atan2(-aim.direction.x, -aim.direction.z);
      const slots = this.addressee === null ? this._tracks.map((_, slot) => slot) : [this.addressee];
      for (const slot of slots) {
        this.order.give(slot, new GoToOrder({ ...this._sideBySide(target.spot, yaw, slot, slots.length), yaw }));
      }
    }
    this._tagOrders();
    return target.item ? SquadOrder.FETCH : SquadOrder.GOTO;
  }

  /** The slot of the standing AI nearest `point`, or null when none stands. */
  _nearestStanding(point) {
    let best = null;
    let bestDistance = Infinity;
    this._tracks.forEach((track, slot) => {
      const player = this.session.playerById(track.id);
      if (!player?.damageable.alive || player.downed) return;
      const distance = Math.hypot(track.controller.x - point.x, track.controller.z - point.z);
      if (distance < bestDistance) {
        best = slot;
        bestDistance = distance;
      }
    });
    return best;
  }

  /** With two AIs sent to one place, slot 0 stands 0.8 m to its left and slot 1 to its right (facing `yaw`), if no wall is between. */
  _sideBySide(spot, yaw, slot, count) {
    if (count < 2) return { x: spot.x, z: spot.z };
    const side = slot === 0 ? -0.8 : 0.8;
    const x = spot.x + Math.cos(yaw) * side;
    const z = spot.z - Math.sin(yaw) * side;
    const pathFinder = this.session.context.pathFinder;
    return !pathFinder || pathFinder.lineFree(spot.x, spot.z, x, z) ? { x, z } : { x: spot.x, z: spot.z };
  }

  /**
   * Seats one more AI while the game runs (G74), beside `near` ({x, z, yaw, y?}: the person). Only whether a seat can
   * be made is checked here; whether anyone is down is the caller's rule (SquadChangeRule).
   */
  join(near) {
    if (this.disposed || this.session.disposed || !SquadChangeRule.ACTIVE.includes(this.session.state)) return false;
    if (this._tracks.length >= LocalSquad.MAX) return false;
    const index = this._tracks.length;
    const id = `p${index + 2}`;
    const spot = this._besideSpot(near);
    const controller = new RemoteController({ x: spot.x, y: near.y ?? 0, z: spot.z, yaw: near.yaw ?? 0 }, { now: this._clockMs });
    const ctx = this.session.context;
    seatPlayer(ctx, ctx.events, { id, name: `AI ${index + 1}`, controller });
    controller.attach(this.session, id);
    this.controllers.set(id, controller);
    this._tracks.push(new SeatTrack(id, controller));
    this._tagHeroes();
    // The AI already here keeps its brain (G81): it does not have to find the zombies again.
    if (this.botSquad) this.botSquad.add(id);
    else this.botSquad = this._createSquad();
    this._resetOrder();
    return true;
  }

  /**
   * Sends the last AI away while the game runs (G74). What it carried that someone else could take is left on the
   * ground where it stood (G81, LeftBehind); its pistol and bat go with it. Whether anyone is down is the caller's
   * rule (SquadChangeRule). The AI that stays keeps its brain (G81).
   */
  leave() {
    if (this.disposed || this.session.disposed || !SquadChangeRule.ACTIVE.includes(this.session.state)) return false;
    if (this._tracks.length === 0) return false;
    const { id } = this._tracks.pop();
    const { context } = this.session;
    const pathFinder = context.pathFinder;
    new LeftBehind({ lineFree: pathFinder ? (ax, az, bx, bz) => pathFinder.lineFree(ax, az, bx, bz) : undefined })
      .drop(this.session.playerById(id), this.session.pickups?.weaponPickups, context.events);
    this.session.removePlayer(id);
    this.controllers.delete(id);
    this.botSquad?.remove(id);
    if (this._tracks.length === 0) {
      this.botSquad?.dispose();
      this.botSquad = null;
    }
    this._resetOrder();
    return true;
  }

  /** The first free place behind the person on the left, behind on the right, left, right (1.5 m); the person's own place if none. */
  _besideSpot(near) {
    const yaw = near.yaw ?? 0;
    const backX = Math.sin(yaw);
    const backZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const offsets = [[1.5, -1], [1.5, 1], [0, -1.5], [0, 1.5]];
    const pathFinder = this.session.context.pathFinder;
    for (const [back, right] of offsets) {
      const x = near.x + backX * back + rightX * right;
      const z = near.z + backZ * back + rightZ * right;
      if (!pathFinder || pathFinder.lineFree(near.x, near.z, x, z)) return { x, z };
    }
    return { x: near.x, z: near.z };
  }

  _spawnFor(index) {
    const spawns = this.session.context.level.spawns.players;
    const others = spawns.filter((_, i) => i !== this.humanSpawn);
    return others.length > 0 ? others[Math.min(index, others.length - 1)] : spawns[0];
  }

  /** Stands every AI at `pose` ({x, z, yaw}, the person arriving from an exit). */
  arriveAt(pose) {
    for (const track of this._tracks) {
      const { controller } = track;
      controller.x = pose.x;
      controller.z = pose.z;
      controller.yaw = pose.yaw ?? 0;
      controller.resume(this._clockMs);
      const player = this.session.playerById(track.id);
      if (player) {
        player.position.x = pose.x;
        player.position.z = pose.z;
      }
      track.reset();
    }
  }

  /** Advances the squad by `dt` seconds of page time in fixed steps. */
  step(dt) {
    if (!this.botSquad || this.disposed) return;
    this._acc += dt;
    let steps = Math.floor((this._acc + 1e-9) / LocalSquad.STEP);
    if (steps > LocalSquad.MAX_STEPS) {
      steps = LocalSquad.MAX_STEPS;
      this._acc = 0;
    } else {
      this._acc = Math.max(0, this._acc - steps * LocalSquad.STEP);
    }
    for (let i = 0; i < steps; i++) {
      for (const track of this._tracks) track.shift();
      this._clockMs += LocalSquad.STEP * 1000;
      const t0 = this.clock();
      this.botSquad.update(LocalSquad.STEP);
      const took = this.clock() - t0;
      for (const track of this._tracks) track.capture();
      this._stats.steps++;
      this._stats.lastMs = took;
      this._stats.maxMs = Math.max(this._stats.maxMs, took);
      this.onStep?.(took);
    }
    // A brain finishes an errand by itself (FetchBehaviour, G81): the HUD's labels follow.
    if (steps > 0) this._tagOrders();
  }

  /** How far the page is from the last step to the next, 0..1. */
  get alpha() {
    return Math.min(1, this._acc / LocalSquad.STEP);
  }

  /** One record per AI { id, x, y, z, yaw, downed, pinned, alive, weapon }, between the last two steps; the same array every call. */
  poses() {
    const alpha = this.alpha;
    this._poses.length = 0;
    for (const track of this._tracks) {
      this._poses.push(track.blend(alpha, this.session.playerById(track.id)));
    }
    return this._poses;
  }

  poseOf(id) {
    const track = this._tracks.find(candidate => candidate.id === id);
    return track ? track.blend(this.alpha, this.session.playerById(id)) : null;
  }

  /**
   * What each AI carries, in seat order (G70b): a CarryOverState, or null for one who may not come along
   * (`freshFallen`: the next chapter takes those standing; the fallen start fresh).
   * @returns {(CarryOverState|null)[]}
   */
  carry({ freshFallen = false } = {}) {
    const players = this._tracks.map(track => this.session.playerById(track.id)).filter(Boolean);
    const carried = TeamCarry.capture(players, { freshFallen });
    return this._tracks.map(track => carried.get(track.id) ?? null);
  }

  /** Puts `states` (from carry(), through the page load) on the AIs in seat order; extra or missing ones are skipped. */
  applyCarry(states, createWeapon) {
    this._tracks.forEach((track, index) => {
      const player = this.session.playerById(track.id);
      if (player) states?.[index]?.applyTo(player, createWeapon);
    });
  }

  /**
   * A cleared barricade opens the way: the path finder has that ground cached as blocked, and the zombies
   * search with it as well as the AIs, so this runs with or without anyone seated (G75).
   */
  invalidatePaths() {
    this.session.context.pathFinder?.invalidate?.();
  }

  dispose() {
    this.disposed = true;
    this.botSquad?.dispose();
    this.botSquad = null;
  }
}
