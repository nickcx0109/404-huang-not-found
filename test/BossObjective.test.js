import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { Enemy } from '../web/js/enemies/Enemy.js';
import { Objective } from '../web/js/game/objectives/Objective.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { BossObjective } from '../web/js/game/objectives/BossObjective.js';
import { BOSS_FIGHT_RULES, bossFightRules } from '../web/js/game/objectives/BossFightRules.js';

const STEP = 1 / 30;
const SPAWN = { x: 0, z: 10 };
const PAD = { x: 0, z: -12, r: 2.5 };

const roof = (objective = {}) => ({
  name: 'boss-test',
  bounds: { w: 40, d: 40 },
  colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }, { x: 2, z: 0 }], zombies: [{ x: -15, z: 15, r: 2 }, { x: 15, z: 15, r: 2 }] },
  objective: { type: 'boss', spawn: 'boss', trigger: 'launch_pad', ...objective },
  markers: [
    { id: 'launch_pad', type: 'objective', ...PAD },
    { id: 'boss', type: 'boss_spawn', ...SPAWN, r: 2.5 },
  ],
});

/** Stands in for the real boss (another class): health sized by muster, phase 2 at half health or less. */
class StubBoss extends Enemy {
  constructor(dependencies) {
    super(dependencies, { health: 100, speed: 0, brain: { update() {} } });
    this.mustered = [];
  }
  muster(count) {
    this.mustered.push(count);
    this.damageable.maxHealth = 100 * count;
    this.damageable.reset();
  }
  get maxHealth() { return this.damageable.maxHealth; }
  get phase() { return this.damageable.health <= this.damageable.maxHealth / 2 ? 2 : 1; }
}

function run(level = roof(), { ids = ['p1', 'p2'], events, sturdy = false } = {}) {
  const controllers = new Map(ids.map((id, index) => [id, { x: index * 2, z: 0, yaw: 0 }]));
  const session = createSession(level, { players: ids.map(id => ({ id, controller: controllers.get(id) })), events });
  // createSession registers the real Boss; these tests swap in a small stub with round numbers.
  session.factory.registry.delete('boss');
  session.factory.register('boss', StubBoss);
  // Keeps the players standing however long the test runs.
  if (sturdy) for (const player of session.context.players) player.damageable.takeDamage = () => 0;
  const spawned = [];
  const victories = [];
  session.context.events.on(EVENTS.ENEMY_SPAWNED, ({ enemy }) => spawned.push(enemy));
  session.context.events.on(EVENTS.VICTORY, detail => victories.push(detail));
  session.start();
  session.update(STEP);
  const steps = seconds => { for (let i = 0; i < Math.round(seconds / STEP); i++) session.update(STEP); };
  const go = (id, x, z) => { Object.assign(controllers.get(id), { x, z }); session.update(STEP); };
  const hit = (enemy, amount) => enemy.damageable.takeDamage(new DamageInfo({ amount, sourceId: 'p1', targetId: enemy.id }));
  const down = id => {
    const player = session.playerById(id);
    player.damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'enemy-x', targetId: id, kind: 'melee' }));
  };
  const adds = () => session.context.enemies.filter(enemy => enemy.type === 'walker' && enemy.damageable.alive);
  return { session, objective: session.objective, controllers, spawned, victories, steps, go, hit, down, adds };
}

test('Objectives builds a BossObjective that finds its markers', () => {
  const level = roof();
  const objective = Objectives.standard().create(level.objective, level);
  assert.ok(objective instanceof BossObjective && objective instanceof Objective);
  assert.equal(objective.spawnMarker.id, 'boss');
  assert.equal(objective.triggerMarker.id, 'launch_pad');
  assert.equal(objective.goal, 'chapter.ch3.goal');
  assert.equal(objective.ownsSpawning, true);
  assert.deepEqual({ ...objective.rules }, { ...BOSS_FIGHT_RULES }, 'the table numbers by default');
});

test('a missing spawn or trigger marker is a clear TypeError', () => {
  const level = roof();
  assert.throws(() => new BossObjective({ spawn: 'nowhere' }, level), { name: 'TypeError', message: /spawn marker "nowhere"/ });
  assert.throws(() => new BossObjective({ trigger: 'nowhere' }, level), { name: 'TypeError', message: /trigger marker "nowhere"/ });
  assert.throws(() => Objectives.standard().create({ type: 'boss' }), TypeError, 'no level, no markers');
});

test('the fight rules take overrides and reject numbers that make no game', () => {
  assert.equal(bossFightRules({ addsPerWave: 2, type: 'boss' }).addsPerWave, 2);
  assert.ok(Object.isFrozen(bossFightRules()));
  assert.throws(() => bossFightRules({ addInterval: 0 }), RangeError);
  assert.throws(() => bossFightRules({ maxAdds: -1 }), RangeError);
  assert.throws(() => bossFightRules({ addsPerWave: 1.5 }), RangeError);
  assert.throws(() => bossFightRules({ triggerReach: NaN }), RangeError);
  assert.throws(() => bossFightRules({ addType: '' }), TypeError);
});

test('before anyone reaches the rocket nothing spawns and there is no gauge', t => {
  const { session, objective, spawned, steps } = run();
  t.after(() => session.dispose());
  steps(15);
  assert.equal(session.state, 'playing');
  assert.equal(session.wave, 0, 'no ordinary waves on the roof');
  assert.deepEqual(spawned, []);
  assert.equal(session.context.enemies.length, 0);
  assert.equal(objective.boss, null);
  assert.equal(objective.gauge, null);
  assert.equal(objective.statusLine, 'status.boss.approach');
  assert.equal(objective.focus, 'launch_pad');
  assert.equal(objective.hintTarget(session.context.level), objective.triggerMarker);
});

test('once the boss is up there is nothing to head for', t => {
  const { session, objective, go } = run();
  t.after(() => session.dispose());
  go('p1', PAD.x, PAD.z);
  assert.ok(objective.boss);
  assert.equal(objective.focus, null);
  assert.equal(objective.hintTarget(session.context.level), null);
});

test('a standing player at the rocket brings up exactly one boss, mustered for the players', t => {
  const { session, objective, spawned, go, steps } = run();
  t.after(() => session.dispose());
  go('p1', PAD.x + PAD.r - 0.1, PAD.z);
  assert.equal(spawned.length, 1);
  const [boss] = spawned;
  assert.equal(boss, objective.boss);
  assert.equal(boss.type, 'boss');
  assert.deepEqual([boss.position.x, boss.position.z], [SPAWN.x, SPAWN.z]);
  assert.deepEqual(boss.mustered, [2]);
  steps(2);
  go('p2', PAD.x, PAD.z);
  assert.equal(spawned.length, 1, 'it comes only once');
  assert.equal(objective.statusLine, 'status.boss.fight');
  assert.deepEqual(objective.gauge, { label: 'boss.name', value: 200, max: 200, phase: 1 });
});

test('BOSS_APPEARED is sent once, when the boss comes up', t => {
  const { session, objective, go, steps } = run();
  t.after(() => session.dispose());
  const heard = [];
  session.context.events.on(EVENTS.BOSS_APPEARED, detail => heard.push(detail));
  steps(1);
  assert.deepEqual(heard, [], 'nobody is at the rocket yet');
  go('p1', PAD.x, PAD.z);
  assert.deepEqual(heard, [{ id: objective.boss.id }]);
  steps(2);
  go('p2', PAD.x, PAD.z);
  assert.equal(heard.length, 1, 'it comes only once');
});

test('the trigger reach rule widens the rocket marker', t => {
  const { session, spawned, go } = run(roof({ triggerReach: 3 }));
  t.after(() => session.dispose());
  go('p1', PAD.x, PAD.z + PAD.r + 2.5);
  assert.equal(spawned.length, 1);
});

test('a downed player at the rocket does not bring the boss', t => {
  const { session, objective, go, down } = run();
  t.after(() => session.dispose());
  down('p2');
  go('p2', PAD.x, PAD.z);
  go('p2', PAD.x, PAD.z);
  assert.equal(session.playerById('p2').downed, true);
  assert.equal(objective.boss, null);
  go('p1', PAD.x + 1, PAD.z);
  assert.ok(objective.boss);
});

test('the gauge follows the boss health and phase', t => {
  const { session, objective, go, hit } = run(roof(), { ids: ['p1'] });
  t.after(() => session.dispose());
  go('p1', PAD.x, PAD.z);
  assert.deepEqual(objective.gauge, { label: 'boss.name', value: 100, max: 100, phase: 1 });
  hit(objective.boss, 30);
  assert.deepEqual(objective.gauge, { label: 'boss.name', value: 70, max: 100, phase: 1 });
  hit(objective.boss, 25);
  assert.deepEqual(objective.gauge, { label: 'boss.name', value: 45, max: 100, phase: 2 });
});

test('small zombies come only in phase 2, at the interval, never above the cap', t => {
  const { session, objective, spawned, go, steps, hit, adds } =
    run(roof({ addsPerWave: 3, addInterval: 2, maxAdds: 4 }), { sturdy: true });
  t.after(() => session.dispose());
  go('p1', PAD.x, PAD.z);
  steps(6);
  assert.equal(adds().length, 0, 'phase 1 is the boss alone');
  hit(objective.boss, 120);
  session.update(STEP);
  assert.equal(adds().length, 3, 'the first arrival is due as phase 2 begins');
  steps(1.5);
  assert.equal(adds().length, 3, 'nothing more before the interval');
  steps(0.6);
  assert.equal(adds().length, 4, 'the next arrival fills up to the cap only');
  steps(2.1);
  assert.equal(adds().length, 4, 'a full field gets no more');
  for (const walker of adds()) hit(walker, 1000);
  steps(2.1);
  assert.equal(adds().length, 3, 'room again: another arrival');
  assert.ok(spawned.every(enemy => enemy === objective.boss || enemy.type === 'walker'), 'no ordinary zombies');
  assert.equal(session.state, 'playing');
  assert.equal(session.wave, 0);
});

test('the phase 2 trickle shares its cap with every other small zombie on the field (the boss summons count)', t => {
  const { session, objective, go, steps, hit, adds } =
    run(roof({ addsPerWave: 3, addInterval: 2, maxAdds: 4 }), { sturdy: true });
  t.after(() => session.dispose());
  go('p1', PAD.x, PAD.z);
  // Three zombies the boss brought in itself, through the same request its summon uses.
  for (let i = 0; i < 3; i++) {
    session.context.events.emit(EVENTS.ENEMY_SPAWN_REQUESTED, { type: 'runner', x: -15, z: 15 + i, enemy: null });
  }
  hit(objective.boss, 120);
  session.update(STEP);
  assert.equal(adds().length, 1, 'the trickle only tops the field up to maxAdds');
  assert.equal(session.context.enemies.filter(enemy => enemy !== objective.boss && enemy.damageable.alive).length, 4);
  steps(2.1);
  assert.equal(adds().length, 1, 'a full field gets no more');
});

test('the boss dead wins the level once', t => {
  const { session, objective, victories, go, hit, steps } = run();
  t.after(() => session.dispose());
  go('p1', PAD.x, PAD.z);
  hit(objective.boss, 1000);
  session.update(STEP);
  assert.equal(session.state, 'victory');
  assert.equal(objective.complete, true);
  assert.equal(objective.gauge, null);
  steps(1);
  assert.equal(victories.length, 1);
  assert.equal(session.kills, 1);
});

test('everyone down is game over, not victory', t => {
  const { session, objective, victories, go, down } = run();
  t.after(() => session.dispose());
  go('p1', PAD.x, PAD.z);
  down('p1');
  down('p2');
  session.update(STEP);
  assert.equal(session.state, 'game-over');
  assert.equal(objective.complete, false);
  assert.deepEqual(victories, []);
});

test('dispose leaves no subscriptions and a new session starts clean', () => {
  const events = new EventBus();
  const first = run(roof(), { events });
  first.go('p1', PAD.x, PAD.z);
  assert.ok(first.objective.boss);
  first.session.dispose();
  assert.equal(first.objective.boss, null);
  assert.equal(first.objective.gauge, null);
  // The test's own two listeners are the only ones left on the bus.
  let listeners = 0;
  for (const entries of events._listeners.values()) listeners += entries.size;
  assert.equal(listeners, 2);

  const second = run(roof(), { events: new EventBus() });
  assert.notEqual(second.objective, first.objective);
  assert.equal(second.objective.boss, null);
  assert.equal(second.objective.gauge, null);
  assert.equal(second.session.context.enemies.length, 0);
  second.go('p1', PAD.x, PAD.z);
  assert.equal(second.spawned.length, 1);
  second.session.dispose();
});

test('the boss dead is handed to bossDown, which a subclass may keep from winning', () => {
  class Recording extends BossObjective {
    constructor(...args) {
      super(...args);
      this.downed = [];
    }
    bossDown(session) { this.downed.push(session); }
  }
  const { session, objective, go, hit, victories } = run();
  Object.setPrototypeOf(objective, Recording.prototype);
  objective.downed = [];
  go('p1', PAD.x, PAD.z);
  hit(objective.boss, 1e6);
  session.update(STEP);
  assert.equal(objective.downed.length, 1);
  assert.equal(objective.downed[0], session);
  assert.equal(session.state, 'playing');
  assert.equal(objective.defeated, true);
  assert.deepEqual(victories, []);
  session.update(STEP);
  assert.equal(objective.downed.length, 1);
});
