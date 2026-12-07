import { Objective } from './Objective.js';
import { EVENTS } from '../events.js';
import { BossAdds } from './BossAdds.js';
import { bossFightRules } from './BossFightRules.js';

/**
 * Chapter 3, the roof (docs/story/final-boss.md): beat the final boss. It is not there at first;
 * the first time a standing player (alive, not downed) comes within reach of the trigger marker
 * (the rocket's launch pad; on the shipped roof a marker covering the whole pad) it climbs up at the spawn marker, sized for the number of players. From
 * then on the HUD shows its health (`gauge`). The boss summons hordes itself (SummonMove); in its second
 * phase small zombies also trickle in from the level's zombie spawn areas while the field is quiet (BossAdds;
 * both count every enemy but the boss against their cap). Small zombies still alive when the boss dies stay. The boss dead wins the level at once (bossDown; RescueObjective does more first).
 *
 * The objective brings every enemy itself (`ownsSpawning`), so the roof has no ordinary waves.
 * Losing stays the session's job: everyone down is game over.
 */
export class BossObjective extends Objective {
  /** Enemy type the boss is registered under in the EnemyFactory. */
  static BOSS_TYPE = 'boss';

  /**
   * @param {object} [data]  the level's `objective` block
   * @param {string} [data.spawn]  id of the marker the boss appears at
   * @param {string} [data.trigger]  id of the marker that calls the boss when a standing player reaches it
   * @param {string} [data.goal]  language key of the start screen line
   * @param {string} [data.approachLine]  language key of the top line before the boss is there
   * @param {string} [data.fightLine]  language key of the top line during the fight
   * @param {string} [data.label]  language key of the boss's name on its health bar
   * @param {number} [data.triggerReach]  @param {number} [data.addsPerWave]  @param {number} [data.addInterval]
   * @param {number} [data.maxAdds]  @param {string} [data.addType]  BOSS_FIGHT_RULES overrides
   * @param {{markers?: object[]}} [level]  the level, for its markers
   */
  constructor({ spawn = 'boss', trigger = 'launch_pad', goal = 'chapter.ch3.goal',
    approachLine = 'status.boss.approach', fightLine = 'status.boss.fight', label = 'boss.name', ...overrides } = {},
  level = {}) {
    super();
    this.rules = bossFightRules(overrides);
    this.spawnMarker = BossObjective.marker(level, spawn, 'spawn');
    this.triggerMarker = BossObjective.marker(level, trigger, 'trigger');
    this._goal = String(goal);
    this._approachLine = String(approachLine);
    this._fightLine = String(fightLine);
    this._gauge = { label: String(label), value: 0, max: 0, phase: 1 };
    this.adds = new BossAdds(this.rules);
    /** The boss once it has appeared, otherwise null. */
    this.boss = null;
    /** True once the boss is dead. */
    this.defeated = false;
  }

  /** The marker `{id, x, z, r}` with this id in `level`; throws a TypeError when it is not there. */
  static marker(level, id, role) {
    const found = (level?.markers ?? []).find(marker => marker.id === String(id));
    if (!found) throw new TypeError('Boss ' + role + ' marker "' + id + '" is not in the level');
    return found;
  }

  get goal() { return this._goal; }

  get statusLine() { return this.boss ? this._fightLine : this._approachLine; }

  /** The boss is dead. */
  get complete() { return this.defeated; }

  /** The roof has no ordinary waves: the boss and its small zombies come from here only. */
  get ownsSpawning() { return true; }

  /** Beating the final boss finishes the story: the victory is the game cleared. */
  get finale() { return true; }

  get gauge() {
    const boss = this.boss;
    if (!boss || this.defeated || !boss.damageable.alive) return null;
    const gauge = this._gauge;
    gauge.max = boss.maxHealth ?? boss.damageable.maxHealth;
    gauge.value = Math.min(gauge.max, Math.max(0, boss.damageable.health));
    gauge.phase = boss.phase ?? 1;
    return gauge;
  }

  update(dt, session) {
    if (this.defeated) return;
    if (!this.boss) {
      if (this.reached(session.context.players)) this.summon(session);
      return;
    }
    if (!this.boss.damageable.alive) {
      this.defeated = true;
      this.bossDown(session);
      return;
    }
    if (this.boss.phase === 2) this.adds.update(dt, session, this.boss);
  }

  /** True when a standing player (alive, not downed) is within reach of the trigger marker. */
  reached(players) {
    const { x, z, r = 0 } = this.triggerMarker;
    const reach = r + this.rules.triggerReach;
    for (const player of players) {
      if (!player.damageable.alive || player.downed) continue;
      if (Math.hypot(player.position.x - x, player.position.z - z) <= reach) return true;
    }
    return false;
  }

  /** Brings the boss up at the spawn marker, sized for everyone in the run. */
  summon(session) {
    const { x, z } = this.spawnMarker;
    this.boss = session.spawnEnemy(BossObjective.BOSS_TYPE, { x, y: 0, z });
    this.boss.muster?.(session.context.players.length);
    session.context.events.emit(EVENTS.BOSS_APPEARED, { id: this.boss.id });
  }

  /**
   * Called once, on the step the boss is found dead (`defeated` is already true). The plain boss fight is
   * won here; a roof with more to do after the boss (RescueObjective) overrides it.
   */
  bossDown(session) {
    session.win();
  }

  dispose() {
    this.boss = null;
    this.adds.clear();
  }

  /** Before the boss: the trigger (the launch pad). During the fight: nothing to walk to. */
  focusMarker() { return this.boss ? null : this.triggerMarker; }
}
