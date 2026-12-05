import test from 'node:test';
import assert from 'node:assert/strict';
import { zombieBody } from '../web/js/play/bodies/zombieBodies.js';
import { addBossParts } from '../web/js/play/bodies/bossBody.js';
import { zombieAppearance } from '../web/js/play/zombieMotion.js';

const JOINTS = ['hips', 'chest', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
/** Every facet is a five-sided tapered cylinder: 10 side triangles and 5 on each cap. */
const TRIANGLES_PER_PART = 20;

function partsOf(addParts, look) {
  const parts = [];
  addParts(look, (joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0) =>
    parts.push({ joint, tint, x, y, z, width, height, depth, taper, tilt }));
  return parts;
}

const reach = (parts, joint) => Math.max(...parts.filter(part => part.joint === joint).map(part => Math.abs(part.x) + part.width / 2));

test('only the boss has a body of its own; the four zombies share one shape', () => {
  assert.equal(zombieBody('boss'), addBossParts);
  for (const type of ['walker', 'runner', 'tank', 'exploder', 'constructor', undefined]) assert.equal(zombieBody(type), null);
});

test('the boss body hangs every part on a real joint, with finite sizes, inside the model budget', () => {
  const parts = partsOf(addBossParts, zombieAppearance('boss'));
  assert.ok(parts.length > 40, 'more than a recoloured zombie');
  assert.ok(parts.length * TRIANGLES_PER_PART <= 6000, 'MODEL_WISHLIST allows the boss 6,000 triangles');
  for (const part of parts) {
    assert.ok(JOINTS.includes(part.joint), part.joint);
    assert.ok(Number.isInteger(part.tint) && part.tint >= 0 && part.tint <= 0xffffff);
    for (const key of ['x', 'y', 'z', 'taper', 'tilt']) assert.ok(Number.isFinite(part[key]), key);
    for (const key of ['width', 'height', 'depth']) assert.ok(part[key] > 0, key);
    assert.ok(part.y > 0 && part.y < 2, 'inside the bind pose the rig and the bounding sphere expect');
  }
  for (const joint of JOINTS) assert.ok(parts.some(part => part.joint === joint), joint + ' carries something');
});

test('the boss reads as a mutant: mismatched arms, a belly in front, spines behind, its own colours', () => {
  const look = zombieAppearance('boss');
  const parts = partsOf(addBossParts, look);
  assert.ok(reach(parts, 'rightArm') > reach(parts, 'leftArm') * 1.3, 'the club arm is far wider than the claw arm');
  const chest = parts.filter(part => part.joint === 'chest');
  assert.ok(Math.min(...chest.map(part => part.z - part.depth / 2)) < -0.3, 'the belly pushes out in front (-Z)');
  assert.ok(Math.max(...chest.map(part => part.z + part.depth / 2)) > 0.25, 'the hump and spines stand out behind');
  const tints = new Set(parts.map(part => part.tint));
  for (const colour of [look.coat, look.trousers, look.skin]) assert.ok(tints.has(colour), 'uses the look\'s colours');
  assert.ok(tints.size >= 10, 'bone, belly, bruises, eyes and rags are told apart by colour');
});

test('the boss body takes its three main colours from the look it is given', () => {
  const recoloured = partsOf(addBossParts, { coat: 1, trousers: 2, skin: 3 });
  for (const colour of [1, 2, 3]) assert.ok(recoloured.some(part => part.tint === colour));
});
