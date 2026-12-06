import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { damageInRadius } from '../web/js/effects/AreaDamage.js';
import { EVENTS } from '../web/js/game/events.js';

function world() {
  const events = new EventBus();
  const ctx = { events, collision: new CollisionWorld(), enemies: [], players: [] };
  const hits = [];
  events.on(EVENTS.DAMAGE_REQUESTED, info => hits.push(info));
  return { ctx, hits };
}

const body = (id, x, z, y = 0) => ({ id, radius: 0.35, height: 1.8, position: { x, y, z }, damageable: { alive: true } });

test('a flat blast ignores height; a spherical one measures to the middle of each body', () => {
  const { ctx, hits } = world();
  ctx.enemies.push(body('beside', 1, 0), body('above', 1, 0, 5));
  const blast = { centre: { x: 0, y: 0.9, z: 0 }, radius: 3, sourceId: 'z1', kind: 'explosion', damageAt: () => 40 };
  assert.equal(damageInRadius(ctx, blast), 2);
  hits.length = 0;
  assert.equal(damageInRadius(ctx, { ...blast, spherical: true }), 1);
  assert.deepEqual(hits.map(info => info.targetId), ['beside']);
  assert.equal(hits[0].friendlyFire, true);
});

test('excludeId leaves the blast\'s own body out', () => {
  const { ctx, hits } = world();
  ctx.enemies.push(body('self', 0, 0), body('other', 1, 0));
  damageInRadius(ctx, { centre: { x: 0, y: 0.9, z: 0 }, radius: 3, sourceId: 'self', excludeId: 'self',
    kind: 'explosion', spherical: true, damageAt: () => 40 });
  assert.deepEqual(hits.map(info => info.targetId), ['other']);
});
