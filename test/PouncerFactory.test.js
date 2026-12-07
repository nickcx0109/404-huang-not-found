import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pouncerWorld } from './support/pouncerWorld.js';
import { Pouncer } from '../web/js/enemies/Pouncer.js';
import { Enemy } from '../web/js/enemies/Enemy.js';
import { EnemyFactory } from '../web/js/enemies/EnemyFactory.js';
import { POUNCER_SETTINGS } from '../web/js/enemies/pouncer/pouncerSettings.js';
import { createSession } from '../web/js/game/createSession.js';
import { Difficulty } from '../web/js/game/Difficulty.js';
import { SPAWN_TYPES, ENEMY_TYPES } from '../web/js/game/WaveTable.js';
import { StreamSettings } from '../web/js/game/StreamSettings.js';
import { EntityStandIns } from '../web/js/net/EntityStandIns.js';
import { PLAYER_SPEED } from '../web/js/player/PlayerSpeed.js';

const phase = pouncer => pouncer.machine.current?.name;
const level = name => JSON.parse(readFileSync(new URL(`../web/levels/${name}.json`, import.meta.url), 'utf8'));

test('a Pouncer is an Enemy: low health, slower than a sprint, a stalker rather than a runner', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(20, 0);
  assert.ok(pouncer instanceof Enemy);
  assert.equal(pouncer.type, 'pouncer');
  assert.equal(pouncer.damageable.maxHealth, POUNCER_SETTINGS.health);
  assert.ok(pouncer.damageable.maxHealth <= 60, 'dies to a few shots');
  assert.ok(pouncer.speed < PLAYER_SPEED.sprint - 1, 'a sprint outruns it');
  assert.equal(pouncer.attackDamage, POUNCER_SETTINGS.pinDamage);
});

test('the factory builds Pouncers by name and a recycled one starts fresh', () => {
  const world = pouncerWorld();
  const first = world.spawn(10, 0);
  assert.ok(world.until(() => phase(first) === 'pin', 5) !== null);
  const id = first.id;
  world.session.despawn(first);
  assert.equal(first.active, false);
  assert.equal(world.player.pinned, false, 'despawning frees the victim');
  const second = world.spawn(-20, 5);
  assert.equal(second, first, 'same pooled object');
  assert.notEqual(second.id, id);
  assert.equal(phase(second), 'stalk');
  assert.equal(second.victim, null);
  assert.equal(second.lift, 0);
  assert.equal(second.damageable.health, POUNCER_SETTINGS.health);
  assert.equal(second.pose, '');
});

test('registering the Pouncer twice, or something that is not an Enemy, is refused', () => {
  const world = pouncerWorld();
  assert.throws(() => world.factory.register('pouncer', Pouncer), /Duplicate/);
  assert.throws(() => new EnemyFactory(world.ctx).register('thing', class {}), TypeError);
});

test('createSession knows the Pouncer and spawns it on request', t => {
  const session = createSession(level('ch2'), {
    players: [{ id: 'player', controller: { x: 0, z: 0 } }], difficulty: new Difficulty({ count: 10 }),
  });
  t.after(() => session.dispose());
  const spot = level('ch2').spawns.zombies[0];
  const pouncer = session.factory.create('pouncer', { x: spot.x, z: spot.z });
  assert.ok(pouncer instanceof Pouncer);
  assert.equal(pouncer.type, 'pouncer');
});

test('the online client builds a stand-in of the right class for a pouncer record', () => {
  const standard = EntityStandIns.standard();
  standard.updateEnemies([{ id: 'enemy-3', type: 'pouncer', x: 1, z: 2, health: 45, state: 'chase' }]);
  assert.ok(standard.enemy('enemy-3') instanceof Pouncer);
});

test('the spawn mix may name the pouncer, but the wave table has no count for it', () => {
  assert.ok(SPAWN_TYPES.includes('pouncer'));
  assert.equal(ENEMY_TYPES.includes('pouncer'), false);
  const settings = new StreamSettings({ maxAlive: 4, spawnInterval: 1, types: { walker: 9, pouncer: 1 } });
  assert.equal(settings.types.pouncer, 1);
  assert.equal(settings.types.runner, 0);
});
