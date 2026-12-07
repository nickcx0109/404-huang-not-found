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
  addParts(look, (joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0, glow = 0) =>
    parts.push({ joint, tint, x, y, z, width, height, depth, taper, tilt, glow }));
  return parts;
}
const green = tint => ((tint >> 8) & 0xff) > 1.5 * Math.max(tint >> 16, tint & 0xff);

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
    for (const key of ['x', 'y', 'z', 'taper', 'tilt', 'glow']) assert.ok(Number.isFinite(part[key]), key);
    for (const key of ['width', 'height', 'depth']) assert.ok(part[key] > 0, key);
    assert.ok(part.y > 0 && part.y < 2, 'inside the bind pose the rig and the bounding sphere expect');
  }
  for (const joint of JOINTS) assert.ok(parts.some(part => part.joint === joint), joint + ' carries something');
});

test('the boss reads as the storyboard giant: huge hands, a belly in front, a hump behind, earth-brown flesh', () => {
  const look = zombieAppearance('boss');
  const parts = partsOf(addBossParts, look);
  assert.ok(reach(parts, 'leftArm') > reach(parts, 'rightArm') * 1.1, 'the left arm is the great one');
  const widest = joint => Math.max(...parts.filter(part => part.joint === joint && part.y < 0.45).map(part => part.width));
  assert.ok(widest('leftArm') >= 0.3, 'a hand as wide as its forearm: at 8 times, wider than a person is tall');
  const nails = parts.filter(part => part.tint < 0x303030 && part.y < 0.25 && part.joint.endsWith('Arm'));
  assert.ok(nails.length >= 10, 'thick fingers with dark nails on both hands');
  const chest = parts.filter(part => part.joint === 'chest');
  assert.ok(Math.min(...chest.map(part => part.z - part.depth / 2)) < -0.4, 'the belly pushes out in front (-Z)');
  assert.ok(Math.max(...chest.map(part => part.z + part.depth / 2)) > 0.3, 'the hump stands out behind');
  const tints = new Set(parts.map(part => part.tint));
  for (const colour of [look.coat, look.trousers, look.skin]) assert.ok(tints.has(colour), 'uses the look\'s colours');
  assert.ok(tints.size >= 12, 'flesh, raw muscle, belly, nails, hair, eyes and chips are told apart by colour');
  const red = look.coat >> 16, blue = look.coat & 0xff;
  assert.ok(red > blue * 1.4, 'earth-brown flesh, not the bile green of before');
});

test('the boss\'s eyes and the bars of its chips glow green; nothing else does', () => {
  const parts = partsOf(addBossParts, zombieAppearance('boss'));
  const glowing = parts.filter(part => part.glow > 0);
  assert.ok(glowing.every(part => green(part.tint)), 'only green things glow');
  const eyes = glowing.filter(part => part.joint === 'head');
  assert.equal(eyes.length, 2, 'two eyes');
  const bars = glowing.filter(part => part.joint !== 'head');
  assert.ok(bars.length >= 12, 'chips with several bars each, on the shoulders, back and arms');
  assert.ok(bars.every(part => part.y > 1.3), 'bolted high on the shoulders and back');
});

test('the boss body takes its three main colours from the look it is given', () => {
  const recoloured = partsOf(addBossParts, { coat: 1, trousers: 2, skin: 3 });
  for (const colour of [1, 2, 3]) assert.ok(recoloured.some(part => part.tint === colour));
});
