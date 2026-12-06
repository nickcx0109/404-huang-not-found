import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LevelData } from '../web/js/LevelData.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { findUnreachable } from '../web/js/level/findUnreachable.js';

const roof = () => JSON.parse(readFileSync(new URL('../web/levels/ch3_roof.json', import.meta.url), 'utf8'));

test('the roof reports nothing unreachable: pad_deck sits inside the rocket collider on purpose', () => {
  const data = new LevelData(roof(), 'ch3_roof');
  assert.deepEqual(findUnreachable(data, CollisionWorld.fromLevel(data)), []);
});

test('a boss_trigger marker is skipped, any other marker inside a collider is still reported', () => {
  const raw = roof();
  const marker = type => ({ id: 'inside', type, x: 2, z: -18, r: 1 });
  const check = type => {
    const level = { ...raw, markers: [...raw.markers, marker(type)] };
    const data = new LevelData(level, 'ch3_roof');
    return findUnreachable(data, CollisionWorld.fromLevel(data));
  };
  assert.deepEqual(check('boss_trigger'), []);
  assert.deepEqual(check('objective'), ['marker inside']);
});
