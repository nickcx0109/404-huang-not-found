import { Enemy } from '../Enemy.js';
import { EVENTS } from '../../game/events.js';
import { bossRules, bossHealth } from './BossRules.js';
import { BossBrain } from './BossBrain.js';
import { SlamMove } from './SlamMove.js';
import { SwipeMove } from './SwipeMove.js';
import { ChargeMove } from './ChargeMove.js';
import { SummonMove } from './SummonMove.js';
import { SpitMove } from './SpitMove.js';

/**
 * The chapter 3 final boss (docs/story/final-boss.md): a giant mutated zombie with five moves (summon, slam,
 * swipe, charge, acid spit) and two phases. Registered as type 'boss'. Every number comes from BossRules.
 *
 * Size: it walks and finds its way with the normal zombie column (`radius`, `height` from the shared
 * PathFinder, so routes still work), but its body is `scale` times bigger: `hitRadius`, `hitHeight`,
 * `headHeight` and the `hitVolume` that bullets test.
 *
 * Difficulty.tune composes: it multiplies `speed` (both phases keep that factor) and `attackDamage`
 * (every move's damage is scaled by `attackDamage / rules.swipeDamage`). It does not touch health.
 */
export class Boss extends Enemy {
  /** @param {object} [overrides]  changes to BOSS_RULES (tests); the factory passes none */
  constructor(dependencies, overrides = {}) {
    const rules = bossRules(overrides);
    // Priority order: the summon first (it waits out a long cooldown), then the close-up moves, then the charge,
    // and the acid spit at range while the charge cools down.
    const moves = [new SummonMove(rules), new SlamMove(rules), new SwipeMove(rules), new ChargeMove(rules),
      new SpitMove(rules)];
    super(dependencies, {
      health: bossHealth(1, rules), speed: rules.speed, attackDamage: rules.swipeDamage,
      pushScale: rules.pushScale, stunScale: rules.stunScale, brain: new BossBrain(moves),
    });
    this.rules = rules;
    this.moves = moves;
    /** 1, then 2 once health falls to `rules.phaseTwoAt` of the maximum. */
    this.phase = 1;
    this.chaseTarget = null;
    this.hitRadius = this.radius * rules.scale;
    this.hitHeight = this.height * rules.scale;
    this.headHeight = this.hitHeight - (this.height - this.headHeight) * rules.scale;
    this._telegraph = { kind: null, x: 0, z: 0, toX: 0, toZ: 0, radius: 0, progress: 0 };
  }

  /**
   * Walking speed: the phase 1 speed (as Difficulty left it), raised by the phase 2 ratio in phase 2.
   * An accessor so Enemy's constructor and Difficulty.tune can keep assigning `speed` as for any zombie.
   */
  get speed() {
    return this._phaseOneSpeed * this._speedRatio();
  }

  set speed(value) {
    this._phaseOneSpeed = value / this._speedRatio();
  }

  _speedRatio() {
    return this.phase === 2 ? this.rules.phaseTwoSpeed / this.rules.speed : 1;
  }

  get maxHealth() {
    return this.damageable.maxHealth;
  }

  /** A lethal hit only takes `rules.lethalHitShare` of the maximum health (which grows with the team, see muster). */
  lethalHitDamage() {
    return this.damageable.maxHealth * this.rules.lethalHitShare;
  }

  /** Multiplies every move's cooldown: shorter in phase 2. */
  get cooldownScale() {
    return this.phase === 2 ? this.rules.phaseTwoCooldownScale : 1;
  }

  /** Multiplies every move's damage: 1 unless Difficulty changed `attackDamage`. */
  get damageScale() {
    return this.attackDamage / this.rules.swipeDamage;
  }

  /**
   * The warning of the move winding up, or null: `{ kind: 'slam'|'charge'|'summon'|'spit', x, z, toX, toZ, radius, progress }`.
   * Spit: the boss at (x, z), the acid pool of `radius` that will land at (toX, toZ).
   * Slam: a ring of `radius` around (x, z), toX/toZ equal to x/z. Charge: a lane from (x, z), where the boss
   * stands, to (toX, toZ), where it will stop; `radius` is half the lane's width. Summon: the boss roaring, a ring
   * of `radius` around it (toX/toZ equal to x/z); it hurts nobody. `progress` runs 0 to 1.
   * The same object is reused every frame; copy it to keep it.
   */
  get telegraph() {
    return this.active ? this.brain.telegraph(this, this._telegraph) : null;
  }

  activate(id, spawn, ctx) {
    super.activate(id, spawn, ctx);
    this.phase = 1;
    this.chaseTarget = null;
    this.brain.reset();
    // It has just climbed up: it looks round for `entrance` seconds before its first step or move.
    this.brain.rest((ctx?.time ?? 0) + this.rules.entrance);
    this.damageable.maxHealth = bossHealth(1, this.rules);
    this.damageable.reset();
  }

  /** Health for the team that came: sets maximum and current health to `bossHealth(playerCount)` (its `healthShares`). */
  muster(playerCount) {
    const health = bossHealth(playerCount, this.rules);
    this.damageable.maxHealth = health;
    this.damageable.health = health;
    this.phase = 1;
    return this;
  }

  update(dt, ctx) {
    if (this.active && this.damageable.alive) this.checkPhase(ctx);
    super.update(dt, ctx);
  }

  /** Enters phase 2 once health is at or below the threshold; tells everyone once. */
  checkPhase(ctx) {
    if (this.phase !== 1 || this.damageable.health > this.damageable.maxHealth * this.rules.phaseTwoAt) return;
    this.phase = 2;
    ctx.events.emit(EVENTS.BOSS_PHASE_CHANGED, { id: this.id, phase: this.phase });
  }

  /** The base column for walls, a body `scale` times bigger for bullets. */
  syncView() {
    super.syncView();
    const position = this.position;
    const box = this.hitVolume;
    box.minX = position.x - this.hitRadius;
    box.maxX = position.x + this.hitRadius;
    box.maxY = position.y + this.hitHeight;
    box.minZ = position.z - this.hitRadius;
    box.maxZ = position.z + this.hitRadius;
  }

  deactivate() {
    super.deactivate();
    this.brain.reset();
    this.chaseTarget = null;
  }
}
