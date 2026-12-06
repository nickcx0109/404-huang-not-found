import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';
import { EVENTS } from '../web/js/game/events.js';
import { PiercingHitscanFire } from '../web/js/weapons/PiercingHitscanFire.js';
import { HitscanFire } from '../web/js/weapons/HitscanFire.js';
import { ShotTargets } from '../web/js/weapons/ShotTargets.js';

const SHOT = { damage: 150, range: 120 };

const zombie = (id, z, { alive = true, headHeight = 1.3 } = {}) => ({
  id, position: { y: 0 }, headHeight, damageable: { alive },
  hitVolume: new Aabb(-0.3, 0, z - 0.5, 0.3, 1.8, z),
});

function setup({ enemies = [], collision = new CollisionWorld(), shotTargets = null, y = 1 } = {}) {
  const ctx = { events: new EventBus(), time: 0, collision, enemies, shotTargets,
    aim: { origin: { x: 0, y, z: 0 }, direction: { x: 0, y: 0, z: -1 } } };
  const damage = [];
  ctx.events.on(EVENTS.DAMAGE_REQUESTED, info => damage.push(info));
  return { ctx, damage };
}

const wall = z => {
  const world = new CollisionWorld();
  world.add(new Aabb(-5, 0, z - 0.5, 5, 3, z));
  return world;
};

test('hits every zombie on the ray, nearest first, whatever order they are listed in', () => {
  const { ctx, damage } = setup({ enemies: [zombie('c', -30), zombie('a', -5), zombie('b', -12)] });
  const hit = new PiercingHitscanFire().fire(SHOT, ctx, 'p1', 'sniper');
  assert.deepEqual(damage.map(info => info.targetId), ['a', 'b', 'c']);
  assert.ok(damage.every(info => info.amount === 150 && info.sourceId === 'p1' && info.weaponId === 'sniper'));
  assert.equal(hit.targetId, 'a');
  assert.equal(hit.hitPart, 'body');
  assert.deepEqual(hit.hits.map(h => h.targetId), ['a', 'b', 'c']);
  assert.ok(hit.hits[0].distance < hit.hits[1].distance && hit.hits[1].distance < hit.hits[2].distance);
});

test('stops after maxTargets zombies (10 by default) and takes the nearest ones', () => {
  const enemies = Array.from({ length: 14 }, (_, i) => zombie('z' + i, -3 - i * 2));
  const { ctx, damage } = setup({ enemies: [...enemies].reverse() });
  const fire = new PiercingHitscanFire();
  assert.equal(fire.maxTargets, 10);
  fire.fire(SHOT, ctx, 'p1');
  assert.deepEqual(damage.map(info => info.targetId), enemies.slice(0, 10).map(e => e.id));
  const small = setup({ enemies });
  new PiercingHitscanFire({ maxTargets: 2 }).fire(SHOT, small.ctx, 'p1');
  assert.equal(small.damage.length, 2);
});

test('rejects a maxTargets that is not a positive whole number', () => {
  for (const bad of [0, -1, 1.5, NaN, '3']) assert.throws(() => new PiercingHitscanFire({ maxTargets: bad }), TypeError);
});

test('a wall stops the bullet: zombies behind it are not hit', () => {
  const { ctx, damage } = setup({ enemies: [zombie('near', -5), zombie('behind', -25)], collision: wall(-15) });
  const hit = new PiercingHitscanFire().fire(SHOT, ctx, 'p1');
  assert.deepEqual(damage.map(info => info.targetId), ['near']);
  assert.equal(hit.hits.length, 1);
});

test('range limits the bullet', () => {
  const { ctx, damage } = setup({ enemies: [zombie('in', -100), zombie('out', -130)] });
  new PiercingHitscanFire().fire(SHOT, ctx, 'p1');
  assert.deepEqual(damage.map(info => info.targetId), ['in']);
});

test('dead zombies are skipped and do not use up the cap', () => {
  const enemies = [zombie('dead', -4, { alive: false }), zombie('a', -6), zombie('b', -8)];
  const { ctx, damage } = setup({ enemies });
  new PiercingHitscanFire({ maxTargets: 2 }).fire(SHOT, ctx, 'p1');
  assert.deepEqual(damage.map(info => info.targetId), ['a', 'b']);
});

test('decides head or body for each zombie from the height of the ray there', () => {
  const { ctx, damage } = setup({ enemies: [zombie('tall', -5, { headHeight: 0.5 }), zombie('low', -9, { headHeight: 1.5 })] });
  new PiercingHitscanFire().fire(SHOT, ctx, 'p1');
  assert.deepEqual(damage.map(info => [info.targetId, info.hitPart]), [['tall', 'head'], ['low', 'body']]);
});

test('a shot target stops the bullet: zombies in front are hit, the target is shot, those behind are not', () => {
  const shots = [];
  const targets = new ShotTargets();
  targets.add({ nearestShot: (o, d, range) => (range > 10
    ? { distance: 10, targetId: 'barrel', shoot: owner => shots.push(owner) } : null) });
  const { ctx, damage } = setup({ enemies: [zombie('front', -4), zombie('back', -20)], shotTargets: targets });
  const hit = new PiercingHitscanFire().fire(SHOT, ctx, 'p1');
  assert.deepEqual(damage.map(info => info.targetId), ['front']);
  assert.deepEqual(shots, ['p1']);
  assert.deepEqual(hit.hits.map(h => [h.targetId, h.hitPart]), [['front', 'body'], ['barrel', 'object']]);
});

test('a shot target alone behaves like HitscanFire: reported as an object hit', () => {
  const targets = new ShotTargets();
  targets.add({ nearestShot: () => ({ distance: 7, targetId: 'barrel', shoot() {} }) });
  const { ctx } = setup({ shotTargets: targets });
  const hit = new PiercingHitscanFire().fire(SHOT, ctx, 'p1');
  assert.deepEqual({ targetId: hit.targetId, hitPart: hit.hitPart, distance: hit.distance },
    { targetId: 'barrel', hitPart: 'object', distance: 7 });
});

test('a shot target behind a wall is not shot', () => {
  let shot = false;
  const targets = new ShotTargets();
  targets.add({ nearestShot: (o, d, range) => (range > 20 ? { distance: 20, targetId: 'barrel', shoot() { shot = true; } } : null) });
  const { ctx } = setup({ shotTargets: targets, collision: wall(-8) });
  assert.equal(new PiercingHitscanFire().fire(SHOT, ctx, 'p1'), null);
  assert.equal(shot, false);
});

test('a full cap of zombies in front of a shot target leaves the target alone', () => {
  let shot = false;
  const targets = new ShotTargets();
  targets.add({ nearestShot: () => ({ distance: 30, targetId: 'barrel', shoot() { shot = true; } }) });
  const { ctx, damage } = setup({ enemies: [zombie('a', -4), zombie('b', -6)], shotTargets: targets });
  new PiercingHitscanFire({ maxTargets: 2 }).fire(SHOT, ctx, 'p1');
  assert.equal(damage.length, 2);
  assert.equal(shot, false);
});

test('a miss returns null and emits nothing', () => {
  const { ctx, damage } = setup({ enemies: [zombie('off', -5)], y: 5 });
  assert.equal(new PiercingHitscanFire().fire(SHOT, ctx, 'p1'), null);
  assert.equal(damage.length, 0);
});

test('with one zombie it matches HitscanFire, so other weapons keep their single-hit shape', () => {
  const a = setup({ enemies: [zombie('only', -9)] });
  const b = setup({ enemies: [zombie('only', -9)] });
  const single = new HitscanFire().fire(SHOT, a.ctx, 'p1');
  const pierce = new PiercingHitscanFire().fire(SHOT, b.ctx, 'p1');
  assert.deepEqual({ targetId: pierce.targetId, hitPart: pierce.hitPart, distance: pierce.distance }, single);
  assert.equal(a.damage.length, b.damage.length);
});
