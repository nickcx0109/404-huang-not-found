import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld, Aabb } from '../web/js/CollisionWorld.js';
import { Perception, DEFAULT_FOG_DISTANCE } from '../web/js/bots/Perception.js';

// yaw 0 looks toward −Z.
const viewer = { x: 0, y: 0, z: 0, yaw: 0 };
const zombie = (id, x, z, alive = true) => ({
  id, active: true, height: 1.8, headHeight: 1.4, position: { x, y: 0, z }, damageable: { alive },
});

test('Perception sees what is in front, inside the fog, and not what is beyond it', () => {
  const eyes = new Perception(null, { fogDistance: 30 });
  assert.equal(eyes.canSee(viewer, { x: 0, z: -10 }), true);
  assert.equal(eyes.canSee(viewer, { x: 3, z: -10 }), true, 'a little to the side is still in view');
  assert.equal(eyes.canSee(viewer, { x: 0, z: -31 }), false, 'past the fog');
  assert.equal(eyes.canSee(viewer, { x: 10, z: -2 }), false, 'outside the 51° half-angle');
});

test('Perception does not see through a wall', () => {
  const world = new CollisionWorld();
  world.add(new Aabb(-2, 0, -6, 2, 3, -5, 'wall'));
  const eyes = new Perception(world, { fogDistance: 30 });
  assert.equal(eyes.canSee(viewer, { x: 0, z: -10 }), false);
  assert.equal(eyes.canSee(viewer, { x: 0, z: -4 }), true, 'in front of the wall');
  assert.equal(eyes.canSee(viewer, { x: 6, z: -10 }), true, 'beside the wall');
});

test('Perception sees over low cover: the head shows above it', () => {
  const world = new CollisionWorld();
  world.add(new Aabb(-2, 0, -6, 2, 1.2, -5, 'barrier'));
  assert.equal(new Perception(world).canSee(viewer, { x: 0, z: -10 }), true);
});

test('Perception hears behind only within the hearing radius', () => {
  const eyes = new Perception(null, { hearingRadius: 4 });
  assert.equal(eyes.canSee(viewer, { x: 0, z: 3 }), false, 'behind is not seen');
  assert.equal(eyes.canHear(viewer, { x: 0, z: 3 }), true);
  assert.equal(eyes.canHear(viewer, { x: 0, z: 6 }), false, 'too far behind to hear');
});

test('Perception.scanEnemies lists seen and heard zombies nearest first and skips the dead', () => {
  const eyes = new Perception(null, { fogDistance: 30 });
  const sightings = eyes.scanEnemies(viewer, [
    zombie('far', 0, -20), zombie('behind', 0, 3), zombie('dead', 0, -5, false), zombie('unheard', 0, 9),
    zombie('near', 1, -6),
  ]);
  assert.deepEqual(sightings.map(s => s.id), ['behind', 'near', 'far']);
  assert.deepEqual(sightings.map(s => [s.seen, s.heard]), [[false, true], [true, false], [true, false]]);
});

test('Perception.forLevel takes the level fog distance', () => {
  assert.equal(Perception.forLevel({ horde: { fogDistance: 38 } }, null).fogDistance, 38);
  assert.equal(Perception.forLevel({}, null).fogDistance, DEFAULT_FOG_DISTANCE);
});

test('Perception with maxSightChecks looks past walls for only the nearest zombies in the cone', () => {
  let casts = 0;
  const world = { raycast: () => { casts++; return Infinity; } };
  const crowd = [0, 1, 2, 3, 4].map(i => zombie(`z${i}`, (i - 2) * 0.5, -(10 + i)));
  const capped = new Perception(world, { maxSightChecks: 2 }).scanEnemies(viewer, crowd);
  assert.ok(casts <= 4, `at most two checks of two casts, got ${casts}`);
  assert.deepEqual(capped.filter(s => s.seen).map(s => s.id), ['z0', 'z1']);
  assert.equal(capped.length, 2, 'the others are neither seen nor close enough to hear');

  const open = new Perception(world, { maxSightChecks: Infinity }).scanEnemies(viewer, crowd);
  const plain = new Perception(world).scanEnemies(viewer, crowd);
  assert.deepEqual(open, plain);
  assert.equal(open.length, 5);
});

test('a sighting carries the enemy type, whether its fuse burns and the blast radius it reports', () => {
  const eyes = new Perception(null, { fogDistance: 30 });
  const bomb = { ...zombie('bomb', 0, -8), type: 'exploder', fusing: true, blastRadius: 3 };
  const walker = { ...zombie('walker', 0, -12), type: 'walker' };
  const [first, second] = eyes.scanEnemies(viewer, [walker, bomb]);
  assert.deepEqual([first.id, first.type, first.fusing, first.blastRadius], ['bomb', 'exploder', true, 3]);
  assert.deepEqual([second.id, second.type, second.fusing, second.blastRadius], ['walker', 'walker', false, 0]);
  assert.equal(eyes.scanEnemies(viewer, [zombie('plain', 0, -8)])[0].type, null, 'a bare object has no type');
});
