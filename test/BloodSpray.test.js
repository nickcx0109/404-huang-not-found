import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { BloodSpray } from '../web/js/effects/BloodSpray.js';
import { BloodOnHit } from '../web/js/effects/BloodOnHit.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { EntityStandIns } from '../web/js/net/EntityStandIns.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { EVENTS } from '../web/js/game/events.js';

function lcg(seed = 7) {
  let state = seed;
  return () => (state = (state * 1664525 + 1013904223) % 4294967296) / 4294967296;
}

const at = { x: 0, y: 1.1, z: 0 };

test('a headshot sprays nearly twice as much as a body shot, and more damage sprays more', () => {
  assert.ok(BloodSpray.dropsFor(30, true) >= BloodSpray.dropsFor(30, false) * 1.7);
  assert.ok(BloodSpray.dropsFor(70) > BloodSpray.dropsFor(10));
  assert.ok(BloodSpray.dropsFor(0) >= 2 && BloodSpray.dropsFor(1000) <= 9);
});

test('the droplets fly the way the hit was going and fall to the floor', () => {
  const spray = new BloodSpray({ rng: lcg() });
  spray.splash(at, { x: 0, z: -3 }, { amount: 40 });
  const drops = spray.particles.filter(p => p.alive && !p.mist);
  assert.ok(drops.length >= 5);
  assert.ok(drops.every(p => p.vz < 0), 'along the bullet (towards -z)');
  assert.ok(drops.reduce((sum, p) => sum + p.vz, 0) / drops.length < -1);
  for (let t = 0; t < 2; t += 0.05) spray.update(0.05);
  assert.equal(spray.liveParticles, 0, 'all landed or faded');
  assert.ok(spray.liveStains > 0, 'and some left a mark');
  assert.ok(spray.stains.filter(s => s.alive).every(s => s.y === 0 && s.z < 0));
});

test('without a direction the blood goes all round', () => {
  const spray = new BloodSpray({ rng: lcg(3) });
  spray.splash(at, null, { amount: 60, head: true });
  const drops = spray.particles.filter(p => p.alive && !p.mist);
  assert.ok(drops.some(p => p.vx > 0) && drops.some(p => p.vx < 0));
});

test('stains fade out after a few seconds and never exceed the pool', () => {
  const spray = new BloodSpray({ rng: lcg(), maxDrops: 40, maxStains: 5, stainSeconds: 3 });
  for (let shot = 0; shot < 60; shot++) {
    spray.splash(at, { x: 1, z: 0 }, { amount: 90, head: true });
    spray.update(0.05);
    assert.ok(spray.liveParticles <= 40 && spray.liveStains <= 5);
  }
  for (let t = 0; t < 2.5; t += 0.05) spray.update(0.05);
  const fading = spray.stains.filter(s => s.alive);
  assert.ok(fading.length > 0 && fading.every(s => s.opacity >= 0 && s.opacity <= 1));
  assert.ok(fading.some(s => s.opacity < 1), 'the old ones are fading');
  for (let t = 0; t < 5; t += 0.05) spray.update(0.05);
  assert.equal(spray.liveStains, 0);
  assert.equal(spray.liveParticles, 0);
  spray.splash(at, null, { amount: 20 });
  spray.clear();
  assert.equal(spray.liveParticles, 0);
});

function enemyDamaged(events, enemy, info, amount) {
  return events.emit(EVENTS.ENTITY_DAMAGED, { entity: enemy, info, amount, health: 10 });
}

test('BloodOnHit bleeds zombies from where they were hit, away from the shooter, and ignores everything else', () => {
  const events = new EventBus();
  const spray = new BloodSpray({ rng: lcg() });
  const splashes = [];
  const real = spray.splash.bind(spray);
  spray.splash = (point, direction, hit) => {
    splashes.push({ y: point.y, direction: direction && { ...direction }, hit });
    real(point, direction, hit);
  };
  const standIns = new EntityStandIns().register('walker', Walker);
  standIns.player('p1').position.x = 0;
  standIns.player('p1').position.z = 5;
  const zombie = standIns.enemy('enemy-1', { type: 'walker', x: 0, z: 0 });
  const blood = new BloodOnHit(events, spray, { locate: id => standIns.player(id).position });
  const hit = (extra, amount = 30) => new DamageInfo({ amount, sourceId: 'p1', targetId: 'enemy-1', ...extra });

  enemyDamaged(events, zombie, hit({ hitPart: 'body' }), 30);
  enemyDamaged(events, zombie, hit({ hitPart: 'head' }), 60);
  assert.equal(splashes.length, 2);
  assert.ok(splashes[1].y > splashes[0].y, 'the head is higher than the chest');
  assert.deepEqual(splashes[0].direction, { x: 0, z: -5 }, 'from the shooter through the zombie');
  assert.equal(splashes[1].hit.head, true);

  enemyDamaged(events, zombie, hit({ kind: 'fire' }), 5);
  enemyDamaged(events, zombie, hit({}), 0);
  enemyDamaged(events, standIns.player('p1'), hit({}), 10);
  assert.equal(splashes.length, 2, 'no blood from fire, nothing, or a player');

  enemyDamaged(events, zombie, hit({ kind: 'explosion' }), 40);
  assert.equal(splashes[2].direction, null);
  blood.dispose();
  enemyDamaged(events, zombie, hit({}), 30);
  assert.equal(splashes.length, 3);
});
