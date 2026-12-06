import test from 'node:test';
import assert from 'node:assert/strict';
import { pouncerWorld } from './support/pouncerWorld.js';
import { Enemy } from '../web/js/enemies/Enemy.js';
import { Walker } from '../web/js/enemies/Walker.js';
import { Pouncer } from '../web/js/enemies/Pouncer.js';
import { EntityStandIns } from '../web/js/net/EntityStandIns.js';

test('an ordinary zombie may always groan', () => {
  assert.equal(typeof Enemy.prototype.canGroan, 'function');
  assert.equal(Walker.prototype.canGroan.call({}), true);
});

test('a Pouncer may laugh only while it roams, not while crouching, leaping, pinning or recovering', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(25, 0);
  assert.equal(pouncer.canGroan(), true, 'it starts out stalking');
  pouncer.victim = world.player;
  for (const phase of ['crouch', 'leap', 'pin', 'recover']) {
    pouncer.go(phase);
    assert.equal(pouncer.canGroan(), false, phase);
  }
  pouncer.go('stalk');
  assert.equal(pouncer.canGroan(), true, 'back to roaming');
});

test('an online Pouncer stand-in goes by the pose the server sent', () => {
  const standIns = EntityStandIns.standard();
  const standIn = standIns.enemy('enemy-1', { type: 'pouncer', x: 1, z: 2, health: 40, pose: '' });
  assert.ok(standIn instanceof Pouncer);
  assert.equal(standIn.canGroan(), true);
  standIns.enemy('enemy-1', { type: 'pouncer', x: 1, z: 2, health: 40, pose: 'crouch' });
  assert.equal(standIn.canGroan(), false);
  standIns.enemy('enemy-1', { type: 'pouncer', x: 1, z: 2, health: 40 });
  assert.equal(standIn.canGroan(), true, 'no pose in the snapshot means it walks');
});
