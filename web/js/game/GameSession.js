import { ReviveInteraction } from '../pickups/ReviveInteraction.js';
import { DownedHelp } from './DownedHelp.js';
import { LineOfSight } from '../pickups/LineOfSight.js';
import { StateMachine } from '../core/StateMachine.js';
import { DamageInfo } from '../entities/DamageInfo.js';
import { DamagePipeline, HeadshotRule } from '../entities/DamagePipeline.js';
import { FriendlyFireRule } from '../entities/FriendlyFireRule.js';
import { LobbyState } from './states/LobbyState.js';
import { PlayingState } from './states/PlayingState.js';
import { WaveBreakState } from './states/WaveBreakState.js';
import { GameOverState } from './states/GameOverState.js';
import { VictoryState } from './states/VictoryState.js';
import { EVENTS } from './events.js';
import { EndlessObjective } from './objectives/EndlessObjective.js';
import { HitReactionSystem } from '../enemies/HitReactionSystem.js';
import { AutoReload } from '../weapons/AutoReload.js';
import { MatchStats } from './stats/MatchStats.js';
import { gradeTeam } from './stats/Grade.js';
import { FriendlyHitTally } from './stats/FriendlyHitTally.js';

const friendlyFire = new FriendlyFireRule();

export class GameSession {
  constructor(ctx, { factory, director, breakSeconds = 8,
    damagePipeline = new DamagePipeline([new HeadshotRule()]), separation = null, pickups = null,
    objective = new EndlessObjective(), hitReactions = null, lod = null }) {
    if (ctx.session) throw new Error('Context already has an authority');
    if (!Number.isFinite(breakSeconds) || breakSeconds < 0) throw new RangeError('Invalid break duration');
    this.context = ctx;
    ctx.session = this;
    this.factory = factory;
    this.director = director;
    this.separation = separation;
    /** Puts far-behind zombies to rest and wakes them when the players return (HordeLod), or null. */
    this.lod = lod;
    /** Ground pickups and ammo crate interactions, or null when the level has none. */
    this.pickups = pickups;
    const sight = new LineOfSight(ctx.collision);
    this.revives = new ReviveInteraction(ctx.players, { canReach: (rescuer, downed) => sight.clear(rescuer, downed), events: ctx.events });
    const downedHelp = new DownedHelp(this);
    /** How this level is won (an Objective); the default never wins. */
    this.objective = objective;
    this.damagePipeline = damagePipeline;
    /** Rocks a zombie back when a player's hit lands (HitReactionSystem); `hitReactions` swaps the table. */
    this.staggering = new HitReactionSystem(ctx, hitReactions ?? undefined);
    /** Reloads by itself when a shot empties the magazine, on the host and in single player alike. */
    this.autoReload = new AutoReload(ctx.events);
    this.breakSeconds = breakSeconds;
    this.wave = 0;
    this.kills = 0;
    /** Per-player kills, revives, downs and weapon uses for the result screens (MatchStats). */
    this.stats = new MatchStats(ctx.events, { isPlayer: id => Boolean(this.playerById(id)) });
    /** Display-only count of teammate hits for the result screens; feeds no grade (FriendlyHitTally). */
    this.friendlyHits = new FriendlyHitTally(ctx.events, { isPlayer: id => Boolean(this.playerById(id)), now: () => ctx.time });
    this.startRequested = false;
    this.disposed = false;
    this._spawn = { type: '', x: 0, y: 0, z: 0 };
    this.states = { lobby: new LobbyState(), playing: new PlayingState(),
      waveBreak: new WaveBreakState(), gameOver: new GameOverState(), victory: new VictoryState() };
    this.machine = new StateMachine(ctx);
    this._subscriptions = [
      ctx.events.on(EVENTS.START_REQUESTED, () => { if (this.state === 'lobby') this.startRequested = true; }),
      ctx.events.on(EVENTS.HELP_REQUESTED, ({ ownerId }) => downedHelp.request(ownerId)),
      ctx.events.on(EVENTS.FIRE_REQUESTED, request => {
        const player = this.playerById(request.ownerId);
        if (!this.canUseWeapon(player)) return;
        const weapon = player.weapons.current;
        if (!weapon) return;
        const aiming = request.aiming === true && weapon.adsZoom > 0 && !weapon.reloading && !player.downed;
        weapon.fire(ctx, { aiming });
      }),
      ctx.events.on(EVENTS.RELOAD_REQUESTED, request => {
        const player = this.playerById(request.ownerId);
        if (this.canUseWeapon(player)) player.weapons.current?.reload(ctx);
      }),
      ctx.events.on(EVENTS.SECONDARY_REQUESTED, request => {
        const player = this.playerById(request.ownerId);
        if (this.canUseWeapon(player)) player.weapons.current?.secondary(ctx);
      }),
      ctx.events.on(EVENTS.SWITCH_REQUESTED, request => {
        const player = this.playerById(request.ownerId);
        if (this.canHandleWeapons(player)) player.weapons.switchTo(request.index);
      }),
      ctx.events.on(EVENTS.CYCLE_REQUESTED, request => {
        const player = this.playerById(request.ownerId);
        if (this.canHandleWeapons(player)) player.weapons.cycle?.(request.step);
      }),
      ctx.events.on(EVENTS.PICKUP_REQUESTED, request => this.pickUp(request.ownerId)),
      ctx.events.on(EVENTS.OBJECTIVE_REQUESTED, request => {
        // The same E starts a revive (PICKUP_REQUESTED): a downed teammate in reach comes first, so the
        // press does not, say, drive the jeep off without them.
        if (this.canMove && !this.revives.targetFor(this.playerById(request.ownerId))) this.objective.request(request.ownerId, this);
      }),
      ctx.events.on(EVENTS.PLAYER_DOWNED, ({ ownerId }) => this.playerById(ownerId)?.weapons.cancelReloads(ctx)),
      ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => this.resolveDamage(info)),
      ctx.events.on(EVENTS.ENEMY_SPAWN_REQUESTED, request => this.answerSpawn(request)),
      ctx.events.on(EVENTS.ENTITY_DIED, detail => this.recordDeath(detail)),
    ];
    this.objective.begin?.(this);
    this.changeState(this.states.lobby);
  }

  get state() { return this.machine.current?.name ?? null; }

  get canRestart() { return this.machine.current?.canRestart === true; }

  get canMove() {
    return (this.state === 'playing' || this.state === 'wave-break') && this.anyPlayerAlive;
  }

  get anyPlayerAlive() {
    for (const player of this.context.players) if (player.damageable.alive) return true;
    return false;
  }

  start() {
    if (this.disposed) return;
    this.context.events.emit(EVENTS.START_REQUESTED);
  }

  win() {
    if (!this.canMove || this.disposed) return false;
    this.changeState(this.states.victory);
    return true;
  }

  /** The objective can no longer be met: the run is lost although players still stand. */
  lose() {
    if (!this.canMove || this.disposed) return false;
    this.changeState(this.states.gameOver);
    return true;
  }

  /** True when this player may not walk: the item in their hand keeps them still, or a zombie holds them down. */
  isRooted(playerId) {
    const player = this.playerById(playerId);
    return Boolean(player && (player.downed || player.pinned || !player.damageable.alive || player.weapons.current?.holdsOwnerStill));
  }

  /** Whether this player may do things that touch the world (pick up, revive, interact): alive, the game runs, not pinned down. */
  canAct(player) {
    return this.canHandleWeapons(player) && !player.pinned;
  }

  /** Whether this player may switch or cycle their weapons: the game runs and they are alive (a pin does not stop it). */
  canHandleWeapons(player) {
    return this.canMove && Boolean(player?.damageable.alive);
  }

  /**
   * Whether this player may use `weapon` (what they hold by default): they handle weapons and, pinned
   * to the ground, the weapon is one that works lying down (not a carried item).
   */
  canUseWeapon(player, weapon = player?.weapons.current) {
    return this.canHandleWeapons(player) && (!player.pinned || weapon?.usableWhilePinned !== false);
  }

  playerById(id) {
    return this.context.players.find(player => player.id === id);
  }

  update(dt) {
    if (this.disposed) return;
    if (!Number.isFinite(dt) || dt < 0 || dt > 0.05 + 1e-9) throw new RangeError('Use simulation steps of 0..0.05 seconds');
    this.context.time += dt;
    this.machine.update(dt);
    this.revives.update(this.canMove ? dt : 0);
  }

  changeState(state) {
    this.machine.change(state);
    this.context.events.emit(EVENTS.STATE_CHANGED, { state: this.state, wave: this.wave });
  }

  updateLobby() {
    if (this.startRequested && this.context.players.length > 0) this.changeState(this.states.playing);
  }

  beginWave() {
    if (this.objective.ownsSpawning) return; // no waves: the objective brings its enemies itself
    const ctx = this.context;
    this.wave++;
    this.director.start(this.wave, ctx);
    this.breakSeconds = this.director.breakSeconds ?? this.breakSeconds;
    ctx.events.emit(EVENTS.WAVE_STARTED, { wave: this.wave, count: this.director.remaining });
    this.spawnDue(0);
  }

  spawnDue(dt) {
    const ctx = this.context;
    this.director.update(dt, ctx);
    while (this.director.nextSpawn(ctx, this._spawn)) {
      this.spawnEnemy(this._spawn.type, this._spawn);
      // A director may ask for this zombie to stand guard (AmbushDirector); the request holds for this one only.
      this._spawn.guard = null;
    }
    // Plain duck-typed directors (tests) may not have the hook.
    for (let stray = this.director.nextReclaim?.(ctx); stray; stray = this.director.nextReclaim(ctx)) this.despawn(stray);
  }

  /**
   * Puts one enemy of a registered `type` into the field at `spot` ({x, y?, z}) and announces it
   * (ENEMY_SPAWNED). The director's spawns come through here, and so may an objective's own.
   * @returns {import('../enemies/Enemy.js').Enemy}
   */
  spawnEnemy(type, spot) {
    const ctx = this.context;
    const enemy = this.factory.create(type, spot);
    // A guard post asked for by the spot (AmbushDirector), else none: pooled enemies must not keep an old one.
    enemy.guard = spot.guard ?? null;
    ctx.enemies.push(enemy);
    ctx.events.emit(EVENTS.ENEMY_SPAWNED, { enemy, wave: this.wave });
    return enemy;
  }

  /**
   * An enemy's request for another enemy (ENEMY_SPAWN_REQUESTED, `{ type, x, y?, z, enemy }`): spawned only while
   * playing; the new enemy is written into `request.enemy` (null when refused).
   * @returns {import('../enemies/Enemy.js').Enemy|null}
   */
  answerSpawn(request) {
    request.enemy = null;
    if (this.state !== 'playing') return null;
    request.enemy = this.spawnEnemy(request.type, { x: request.x, y: request.y ?? 0, z: request.z });
    return request.enemy;
  }

  /** Takes a living zombie out of the field without a death: no kill, no event. It goes back to its pool. */
  despawn(enemy) {
    const enemies = this.context.enemies;
    const index = enemies.indexOf(enemy);
    if (index < 0) return false;
    enemies[index] = enemies[enemies.length - 1];
    enemies.pop();
    this.factory.release(enemy);
    return true;
  }

  simulate(dt) {
    const ctx = this.context;
    ctx.pathBudget.refill();
    for (const player of ctx.players) player.update(dt, ctx);
    for (let index = ctx.enemies.length - 1; index >= 0; index--) {
      const enemy = ctx.enemies[index];
      if (enemy.damageable.alive) enemy.update(dt, ctx);
      else {
        this.factory.release(enemy);
        ctx.enemies[index] = ctx.enemies[ctx.enemies.length - 1];
        ctx.enemies.pop();
      }
    }
  }

  /** Moves every effect in the world one step and drops the ones that are over. */
  updateEffects(dt) {
    const effects = this.context.effects;
    for (let index = 0; index < effects.length; index++) {
      if (effects[index].update(dt, this.context)) continue;
      effects.splice(index, 1);
      index--;
    }
  }

  updatePlaying(dt) {
    this.simulate(dt);
    this.updateEffects(dt);
    this.separation?.apply(this.context);
    this.lod?.update(dt, this);
    if (!this.anyPlayerAlive) this.changeState(this.states.gameOver);
    else if (!this.advanceObjective(dt) && !this.objective.ownsSpawning) {
      this.spawnDue(dt);
      if (!this.director.openEnded && this.director.remaining === 0 && this.context.enemies.length === 0) this.changeState(this.states.waveBreak);
    }
  }

  beginBreak() {
    this.breakEndsAt = this.context.time + this.breakSeconds;
    this.context.events.emit(EVENTS.WAVE_CLEARED, { wave: this.wave, kills: this.kills });
  }

  updateBreak(dt) {
    for (const player of this.context.players) player.update(dt, this.context);
    this.updateEffects(dt);
    if (!this.anyPlayerAlive) { this.changeState(this.states.gameOver); return; }
    if (this.advanceObjective(dt)) return;
    if (this.context.time + 1e-9 >= this.breakEndsAt) this.changeState(this.states.playing);
  }

  /** Runs the objective for one step; true when it ended the game (the state changed). */
  advanceObjective(dt) {
    if (!this.anyPlayerAlive) return false;
    const before = this.machine.current;
    this.objective.update(dt, this);
    return this.machine.current !== before;
  }

  /** Whether hits count: during a wave and in the break after it (a grenade or fire left over still works). */
  get inCombat() {
    return this.state === 'playing' || this.state === 'wave-break';
  }

  resolveDamage(info) {
    if (!this.inCombat || !(info instanceof DamageInfo)) return 0;
    const ctx = this.context;
    const sourcePlayer = this.playerById(info.sourceId);
    const targetPlayer = this.playerById(info.targetId);
    const sourceEnemy = ctx.enemies.find(enemy => enemy.id === info.sourceId && enemy.active);
    const targetEnemy = ctx.enemies.find(enemy => enemy.id === info.targetId && enemy.active);
    const source = sourcePlayer || sourceEnemy;
    const target = targetPlayer || targetEnemy;
    if (!source || !target?.damageable.alive) return 0;
    // Area effects can outlive their source, and are the only player attacks that can hit their owner.
    if (!info.friendlyFire && (!source.damageable.alive || sourcePlayer === target ||
        (sourceEnemy && targetEnemy && sourceEnemy !== targetEnemy))) return 0;
    const damage = sourcePlayer && targetPlayer && sourcePlayer !== targetPlayer ? friendlyFire.handle(info) : info;
    return target.damageable.takeDamage(this.damagePipeline.apply(damage));
  }

  recordDeath({ entity, info }) {
    if (!this.inCombat || entity.damageable.alive || entity.deathRecorded ||
        !this.context.enemies.includes(entity)) return;
    entity.deathRecorded = true;
    if (!this.playerById(info.sourceId)) return;
    this.kills++;
    this.context.events.emit(EVENTS.KILL_RECORDED, { killerId: info.sourceId, weaponId: info.weaponId ?? null, enemyId: entity.id });
  }

  /** Takes the nearest weapon on the ground, swapping it with the one in that slot. Allowed whenever players can move. */
  pickUp(ownerId) {
    const player = this.playerById(ownerId);
    if (!this.canAct(player)) return false;
    if (this.revives.take(player)) return true;
    if (!this.pickups) return false;
    return this.pickups.take(player, this.context);
  }

  /**
   * One record per player, in seat order: { id, kills, revives, downs, weapon, shots, hits, friendlyDamage, rescued }
   * (MatchStats.rows). Once the run has ended (game-over or victory) each also has `grade` and `score` (G124).
   */
  get results() {
    const rows = this.stats.rows(this.context.players.map(player => player.id));
    const ended = this.state === 'game-over' || this.state === 'victory';
    // The teammate-hit count is added after grading, so it can never reach a grade.
    return this.friendlyHits.annotate(ended ? gradeTeam(rows, { won: this.state === 'victory' }) : rows);
  }

  /** The team's kills over the whole run (G98): the earlier floors and chapters plus this level's. */
  get runKills() {
    return this.stats.earlierKills + this.kills;
  }

  /** The whole run's stats so far (a RunTally), handed to the next floor or chapter (G98). */
  carryStats() {
    return this.friendlyHits.stamp(this.stats.carry(this.kills));
  }

  /** Goes on counting from the earlier floors and chapters of the run (a RunTally, or null for a new run). */
  continueStats(tally) {
    this.stats.seed(tally);
    this.friendlyHits.seed(tally);
  }

  finish() {
    this.context.events.emit(EVENTS.GAME_OVER, { wave: this.wave, kills: this.kills });
  }

  finishVictory() {
    this.context.events.emit(EVENTS.VICTORY, { wave: this.wave, kills: this.kills });
  }

  /** Takes a player out of the run (they left, or an AI seat was removed); false when nobody has that id. */
  removePlayer(id) {
    this.revives.hold(id, false);
    const player = this.playerById(id);
    if (!player) return false;
    this.context.players.splice(this.context.players.indexOf(player), 1);
    player.dispose();
    return true;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsubscribe of this._subscriptions) unsubscribe();
    this.staggering.dispose();
    this.autoReload.dispose();
    this.stats.dispose();
    this.friendlyHits.dispose();
    this.objective.dispose?.();
    this.machine.change(null);
    this.revives.dispose();
    this.factory.dispose();
    for (const player of this.context.players) player.dispose();
    this.context.players.length = 0;
    this.context.enemies.length = 0;
    this.context.effects.length = 0;
    this.context.session = null;
  }
}
