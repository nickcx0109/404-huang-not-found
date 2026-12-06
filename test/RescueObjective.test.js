import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { Enemy } from '../web/js/enemies/Enemy.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { BossObjective } from '../web/js/game/objectives/BossObjective.js';
import { RescueObjective } from '../web/js/game/objectives/RescueObjective.js';

const STEP = 1 / 30;
const SPAWN = { x: 0, z: 10 };
const PAD = { x: 0, z: -12, r: 2.5 };

const HUANG_SPOT = { x: 0, z: -9 };

const roof = (objective = {}, markers = []) => ({
  name: 'boss-test',
  bounds: { w: 40, d: 40 },
  colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }, { x: 2, z: 0 }], zombies: [{ x: -15, z: 15, r: 2 }, { x: 15, z: 15, r: 2 }] },
  objective: { type: 'boss_rescue', spawn: 'boss', trigger: 'launch_pad', huang: 'huang_launch', launch: 'launch_pad', ...objective },
  markers: [
    { id: 'launch_pad', type: 'objective', ...PAD },
    { id: 'boss', type: 'boss_spawn', ...SPAWN, r: 2.5 },
    { id: 'huang_launch', type: 'huang_launch', ...HUANG_SPOT, r: 0.6, yaw: 0 },
    ...markers,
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

/** Runs the fight to the boss's death: a player on the pad, one lethal hit, one update. */
function felled(options) {
  const r = run(roof(), { sturdy: true, ...options });
  r.go('p1', PAD.x, PAD.z);
  r.rescued = [];
  r.launched = [];
  r.session.context.events.on(EVENTS.HUANG_RESCUED, detail => r.rescued.push(detail));
  r.session.context.events.on(EVENTS.ROCKET_LAUNCHED, detail => r.launched.push(detail));
  r.boss = r.objective.boss;
  r.hit(r.boss, 1e6);
  r.session.update(STEP);
  r.offer = id => r.session.pickups.offerFor(r.session.playerById(id), {}, r.session.context.time);
  r.pressE = id => r.session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: id });
  r.walk = () => { for (let i = 0; i < 30 * 30 && !r.objective.huang.arrived; i++) r.session.update(STEP); };
  return r;
}

test('Objectives builds a RescueObjective, a BossObjective with one launch interaction', () => {
  const level = roof();
  const objective = Objectives.standard().create(level.objective, level);
  assert.ok(objective instanceof RescueObjective);
  assert.ok(objective instanceof BossObjective);
  assert.equal(objective.finale, true);
  assert.equal(objective.ownsSpawning, true);
  assert.equal(objective.interactions.length, 1);
  assert.equal(objective.interactions, objective.interactions);
  assert.equal(objective.huangStatus.state, 'hidden');
});

test('a missing Huang or launch marker is a TypeError', () => {
  const level = roof();
  assert.throws(() => new RescueObjective({ ...level.objective, huang: 'nowhere' }, level), TypeError);
  assert.throws(() => new RescueObjective({ ...level.objective, launch: 'nowhere' }, level), TypeError);
});

test('before and during the fight Huang is hidden and the launch spot offers nothing', () => {
  const { session, objective, go, hit } = run(roof(), { sturdy: true });
  assert.equal(objective.huangStatus.state, 'hidden');
  go('p1', PAD.x, PAD.z);
  const player = session.playerById('p1');
  assert.ok(objective.boss);
  assert.equal(objective.launchCall.offerFor(player), null);
  assert.equal(session.pickUp('p1'), false);
  assert.equal(session.state, 'playing');
  hit(objective.boss, 10);
  session.update(STEP);
  assert.equal(objective.huangStatus.state, 'hidden');
  assert.equal(objective.statusLine, 'status.boss.fight');
  assert.equal(objective.focus, null);
});

test('the boss dead brings Huang out at its spot instead of winning', () => {
  const r = felled();
  const { session, objective, victories } = r;
  assert.equal(session.state, 'playing');
  assert.equal(objective.defeated, true);
  assert.equal(objective.complete, false);
  assert.equal(objective.gauge, null);
  assert.equal(objective.statusLine, 'status.rescue.escort');
  assert.equal(objective.focus, 'huang_launch');
  assert.equal(objective.huangStatus.state, 'rising');
  assert.equal(objective.huangStatus.x, r.boss.position.x);
  assert.equal(objective.huangStatus.z, r.boss.position.z);
  assert.deepEqual(r.rescued, [{ x: r.boss.position.x, z: r.boss.position.z }]);
  assert.deepEqual(victories, []);
});

test('while Huang gets up and walks, the launch spot says to wait and E does nothing', () => {
  const r = felled();
  for (const seconds of [0.5, 2.5]) {
    r.steps(seconds);
    assert.equal(r.objective.huang.arrived, false);
    assert.equal(r.offer('p1').note, 'prompt.launch.waitHuang');
    assert.equal(r.offer('p1').verb, null);
    r.pressE('p1');
    r.session.update(STEP);
    assert.equal(r.session.state, 'playing');
    assert.deepEqual(r.launched, []);
  }
});

test('Huang arrives at the marker facing it, and the launch is offered', () => {
  const r = felled();
  r.walk();
  const { objective } = r;
  assert.equal(objective.huang.arrived, true);
  assert.ok(Math.abs(objective.huangStatus.x - HUANG_SPOT.x) < 1e-6);
  assert.ok(Math.abs(objective.huangStatus.z - HUANG_SPOT.z) < 1e-6);
  assert.equal(objective.huangStatus.yaw, 0);
  assert.equal(objective.statusLine, 'status.rescue.launch');
  assert.equal(objective.focus, 'launch_pad');
  assert.equal(r.offer('p1').verb, 'prompt.launch.go');
});

test('E at the launch spot launches, and the game is won on the next step, once', () => {
  const r = felled();
  r.walk();
  r.pressE('p1');
  assert.deepEqual(r.launched, [{ ownerId: 'p1' }]);
  assert.equal(r.session.state, 'playing');
  r.pressE('p1');
  assert.equal(r.launched.length, 1, 'a second E does nothing');
  r.session.update(STEP);
  assert.equal(r.session.state, 'victory');
  assert.equal(r.objective.complete, true);
  assert.equal(r.victories.length, 1);
  assert.equal(r.objective.focus, null);
  r.session.update(STEP);
  r.steps(1);
  assert.equal(r.victories.length, 1);
});

test('everyone down while Huang walks is game over', () => {
  const r = felled({ sturdy: false });
  r.steps(1);
  r.down('p1');
  r.down('p2');
  r.session.update(STEP);
  assert.equal(r.session.state, 'game-over');
  assert.deepEqual(r.victories, []);
});

test('dispose leaves no subscriptions', () => {
  const events = new EventBus();
  const r = run(roof(), { events });
  r.go('p1', PAD.x, PAD.z);
  r.session.dispose();
  let listeners = 0;
  for (const entries of events._listeners.values()) listeners += entries.size;
  assert.equal(listeners, 2);
});
