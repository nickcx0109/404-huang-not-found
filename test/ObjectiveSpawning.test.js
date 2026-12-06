import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { Objective } from '../web/js/game/objectives/Objective.js';
import { EndlessObjective } from '../web/js/game/objectives/EndlessObjective.js';

const STEP = 1 / 30;
const ARENA = {
  name: 'spawning-test', bounds: { w: 30, d: 30 }, colliders: [], props: [], bookmarks: [],
  spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 10, z: 10, r: 0 }] },
};

/** Brings its own enemies: one walker the first step it runs, then nothing. */
class SelfSpawning extends Objective {
  constructor() { super(); this.steps = 0; }
  get ownsSpawning() { return true; }
  update(dt, session) {
    if (this.steps++ === 0) session.spawnEnemy('walker', { x: -10, z: -10 });
  }
}

function run(objective) {
  const session = createSession(ARENA, { players: [{ id: 'p1', controller: { x: 0, z: 0 } }] });
  if (objective) {
    session.objective = objective;
    objective.begin(session);
  }
  const seen = { started: 0, cleared: 0, spawned: [] };
  session.context.events.on(EVENTS.WAVE_STARTED, () => seen.started++);
  session.context.events.on(EVENTS.WAVE_CLEARED, () => seen.cleared++);
  session.context.events.on(EVENTS.ENEMY_SPAWNED, ({ enemy }) => seen.spawned.push(enemy));
  session.start();
  return { session, seen };
}

test('the Objective base neither shows a gauge nor owns spawning', () => {
  const plain = new EndlessObjective();
  assert.equal(plain.gauge, null);
  assert.equal(plain.ownsSpawning, false);
  assert.equal(plain.finale, false, 'and winning it does not finish the story');
});

test('an objective that owns spawning gets no waves, no director zombies and no wave break', t => {
  const { session, seen } = run(new SelfSpawning());
  t.after(() => session.dispose());
  for (let i = 0; i < 30; i++) session.update(STEP);
  assert.equal(session.state, 'playing');
  assert.equal(session.wave, 0);
  assert.equal(seen.started, 0);
  assert.deepEqual(seen.spawned.map(enemy => enemy.type), ['walker'], 'only what the objective spawned');
  // Its own zombie dies: the field is empty, yet no wave is cleared and no break begins.
  const [walker] = seen.spawned;
  walker.damageable.health = 0;
  for (let i = 0; i < 30 * 20; i++) session.update(STEP);
  assert.equal(session.context.enemies.length, 0);
  assert.equal(session.state, 'playing');
  assert.equal(seen.cleared, 0);
});

test('without the hook the director runs its waves as before', t => {
  const { session, seen } = run();
  t.after(() => session.dispose());
  session.update(STEP);
  assert.equal(session.wave, 1);
  assert.equal(seen.started, 1);
  assert.ok(seen.spawned.length >= 1);
});

test('spawnEnemy puts an enemy in the field and announces it', t => {
  const { session, seen } = run(new SelfSpawning());
  t.after(() => session.dispose());
  const enemy = session.spawnEnemy('runner', { x: 3, z: 4 });
  assert.ok(session.context.enemies.includes(enemy));
  assert.equal(enemy.type, 'runner');
  assert.deepEqual([enemy.position.x, enemy.position.z], [3, 4]);
  assert.deepEqual(seen.spawned, [enemy]);
});
