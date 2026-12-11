import test from 'node:test';
import assert from 'node:assert/strict';
import { JumpMotion } from '../web/js/player/JumpMotion.js';

test('JumpMotion: up from the ground, back down, no jumping in the air', () => {
  const jump = new JumpMotion({ jumpSpeed: 4.6, gravity: 13 });
  assert.equal(jump.grounded, true);
  assert.equal(jump.jump(), true);
  let top = 0;
  let steps = 0;
  jump.update(0.02);
  assert.equal(jump.jump(), false, 'already in the air');
  while (!jump.grounded && steps++ < 200) {
    jump.update(0.02);
    top = Math.max(top, jump.height);
  }
  assert.ok(top > 0.7 && top < 0.9, 'about 0.8 m high: ' + top);
  assert.ok(steps * 0.02 > 0.6 && steps * 0.02 < 0.8, 'about 0.7 s in the air');
  assert.equal(jump.height, 0);
  assert.equal(jump.jump(), true, 'can jump again after landing');
  assert.throws(() => new JumpMotion({ gravity: 0 }), /Invalid/);
});
