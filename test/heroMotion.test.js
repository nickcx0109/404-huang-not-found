import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HERO_APPEARANCES } from '../web/js/play/heroAppearances.js';
import { assignHeroes, HeroMotion } from '../web/js/play/heroMotion.js';

test('assigns the three heroes by room join order, including reused slot IDs', () => {
  const players = ['p2', 'p3', 'p1', 'p4'].map(id => ({ id }));
  const heroes = assignHeroes(players);
  assert.deepEqual([...heroes].map(([id, hero]) => [id, hero.id]), [['p2', 'A'], ['p3', 'B'], ['p1', 'C']]);
  assert.equal(heroes.get('p4'), undefined);
  assert.equal(assignHeroes().size, 0);
});

test('walks from interpolated distance while retaining each weapon grip', () => {
  for (const hero of HERO_APPEARANCES) {
    const motion = new HeroMotion(hero.arms);
    const idle = motion.update(0.1, { x: 0, z: 0 });
    assert.equal(idle.leftArm, hero.arms[0]);
    assert.equal(idle.rightArm, hero.arms[1]);
    const walking = motion.update(0.1, { x: 0.25, z: 0 });
    assert.ok(walking.leftLeg > 0);
    assert.equal(walking.rightLeg, -walking.leftLeg);
    assert.ok(Math.abs(walking.rightArm - idle.rightArm) <= 0.1);
    const stopped = motion.update(0.1, { x: 0.25, z: 0 });
    assert.ok(Math.abs(stopped.leftLeg) === 0);
  }
});

test('ignores teleports and eases into and out of the downed pose', () => {
  const motion = new HeroMotion([0.3, 0.73]);
  motion.update(0.1, { x: 0, z: 0 });
  assert.ok(Math.abs(motion.update(0.1, { x: 20, z: 0 }).leftLeg) === 0);
  const falling = motion.update(0.1, { x: 20, z: 0, downed: true });
  assert.equal(falling.fallAngle, Math.PI / 4);
  const downed = motion.update(0.1, { x: 20, z: 0, downed: true });
  assert.equal(downed.fallAngle, Math.PI / 2);
  assert.ok(downed.hipHeight < falling.hipHeight);
  assert.equal(motion.update(0.2, { x: 20, z: 0 }).fallAngle, 0);
});
