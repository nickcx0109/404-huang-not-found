import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { createSession } from '../web/js/game/createSession.js';
import { EVENTS } from '../web/js/game/events.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));

function arena(t, { walls = [] } = {}) {
  const collision = new CollisionWorld();
  collision.bounds = { minX: -15, maxX: 15, minZ: -15, maxZ: 15 };
  for (const wall of walls) collision.add(wall);
  const controller = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const game = createSession(ch2, { collision, players: [{ id: 'p1', controller }] });
  t.after(() => game.dispose());
  game.start();
  game.update(0);
  const player = game.playerById('p1');
  const { events } = game.context;
  const fire = () => events.emit(EVENTS.FIRE_REQUESTED, { ownerId: player.id });
  const select = index => events.emit(EVENTS.SWITCH_REQUESTED, { ownerId: player.id, index });
  select(2);
  const shots = [];
  const hits = [];
  events.on(EVENTS.WEAPON_FIRED, shot => shots.push(shot));
  events.on(EVENTS.DAMAGE_REQUESTED, info => hits.push(info));
  const spawn = (x, z) => {
    const enemy = game.spawnEnemy('walker', { x, z });
    enemy.brain.update = () => {};
    enemy.damageable.health = 250;
    return enemy;
  };
  const advance = seconds => {
    while (seconds > 1e-9) {
      const step = Math.min(seconds, 0.05);
      game.update(step);
      seconds -= step;
    }
  };
  return { player, game, fire, select, shots, hits, spawn, advance };
}

test('one click charges, then the four nearest exposed zombies take one heavy hit each', t => {
  const { player, fire, shots, hits, spawn, advance } = arena(t, {
    walls: [new Aabb(1.05, 0, -1.32, 1.2, 3, -1, 'wall')],
  });
  const fifth = spawn(0, -2.5);
  const blocked = spawn(1.5, -1.6);
  const behind = spawn(0, 1.7);
  const targets = [spawn(0, -1.2), spawn(0.65, -1.4), spawn(-1.35, -1.8), spawn(-0.65, -1.9)];
  const before = targets.map(enemy => Math.hypot(enemy.position.x, enemy.position.z));
  fire();
  advance(0.35);
  fire(); // a second press neither queues a swing nor restarts the timer
  advance(0.349);
  assert.deepEqual(shots, []);
  assert.ok(targets.every(enemy => enemy.damageable.health === 250));
  advance(0.001);
  assert.equal(shots.length, 1);
  assert.equal(shots[0].hit.targetId, targets[0].id);
  assert.equal(shots[0].ammo, null);
  assert.equal(hits.length, 4);
  assert.ok(hits.every(hit => hit.weaponId === 'bat' && hit.amount === 30));
  assert.ok(targets.every(enemy => enemy.damageable.health === 220));
  assert.ok([fifth, blocked, behind].every(enemy => enemy.damageable.health === 250));
  fire();
  advance(0.349);
  assert.equal(player.weapons.current.windupEndsAt, null, 'a click in recovery is ignored');
  targets.forEach((enemy, index) => {
    assert.ok(Math.hypot(enemy.position.x, enemy.position.z) - before[index] > 0.8, 'shoved back even when crowded');
  });
  advance(0.001);
  fire();
  advance(0.7);
  assert.equal(shots.length, 2, 'a fresh click after recovery arms the next swing');
});

test('the swing uses its owner’s position and facing at impact without changing the shared aim', t => {
  const { player, game, spawn, fire, advance, shots } = arena(t);
  const original = spawn(0, -1.5);
  const next = spawn(6.5, 0);
  fire();
  advance(0.4);
  player.controller.x = 5;
  player.controller.yaw = -Math.PI / 2;
  const sharedAim = structuredClone(game.context.aim);
  advance(0.3);
  assert.equal(shots[0].hit.targetId, next.id);
  assert.equal(original.damageable.health, 250);
  assert.deepEqual(game.context.aim, sharedAim);
});

test('the bat shoves every zombie in its arc back about 1.8 m and staggers it', t => {
  const { player, fire, spawn, advance } = arena(t);
  const targets = [spawn(-1.2, -1.2), spawn(0, -1.4), spawn(1.2, -1.2)];
  const before = targets.map(enemy => Math.hypot(enemy.position.x, enemy.position.z));
  fire();
  advance(0.71);
  assert.ok(targets.every(enemy => enemy.stagger.active), 'they reel for a moment');
  advance(0.2);
  targets.forEach((enemy, index) => {
    const pushed = Math.hypot(enemy.position.x, enemy.position.z) - before[index];
    assert.ok(pushed > 1.5 && pushed < 2.1, 'about 1.8 m: ' + pushed);
    assert.equal(enemy.damageable.health, 220);
  });
  advance(0.5);
  assert.ok(targets.every(enemy => !enemy.stagger.active), 'the stagger is brief');
  assert.equal(player.weapons.current.id, 'bat');
}
);

test('switching away, being pinned, and going down all cancel a pending bat swing', t => {
  const { game, player, select, fire, advance, shots, spawn } = arena(t);
  const enemy = spawn(0, -1.5);
  fire();
  select(1);
  select(2);
  advance(0.7);
  assert.equal(shots.length, 0);
  fire();
  assert.equal(player.pinBy(enemy, game.context.time, 1), true);
  player.releasePin();
  advance(0.7);
  assert.equal(shots.length, 0, 'even a pin removed between ticks cancels the swing');
  fire();
  player.damageable.takeDamage(new DamageInfo({ amount: 100, sourceId: enemy.id, targetId: player.id }));
  player.damageable.revive(50);
  advance(0.7);
  assert.equal(shots.length, 0, 'reviving does not restore a wind-up');
  fire();
  advance(0.7);
  assert.equal(shots.length, 1, 'the bat can charge again once the player can act');
});
