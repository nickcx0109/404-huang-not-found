import test from 'node:test';
import assert from 'node:assert/strict';
import { zombieBody } from '../web/js/play/bodies/zombieBodies.js';
import { addPouncerParts } from '../web/js/play/bodies/pouncerBody.js';
import { addBossParts } from '../web/js/play/bodies/bossBody.js';
import { blendStance, zombieAppearance, zombiePose, zombieScale, zombieStance, zombieStride } from '../web/js/play/zombieMotion.js';
import { localEnemyRecord } from '../web/js/play/localEnemyRecords.js';
import { EnemyViewSet } from '../web/js/play/EnemyViewSet.js';
import { pouncerWorld } from './support/pouncerWorld.js';

const JOINTS = ['hips', 'chest', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
const TRIANGLES_PER_PART = 20;

function partsOf(addParts, look) {
  const parts = [];
  addParts(look, (joint, tint, x, y, z, width, height, depth, taper = 0.8, tilt = 0) =>
    parts.push({ joint, tint, x, y, z, width, height, depth, taper, tilt }));
  return parts;
}

test('the Pouncer has a body of its own, registered next to the boss', () => {
  assert.equal(zombieBody('pouncer'), addPouncerParts);
  assert.equal(zombieBody('boss'), addBossParts);
  assert.equal(zombieBody('walker'), null);
});

test('the Pouncer body is a small model: real joints, finite numbers, every joint carries something', () => {
  const parts = partsOf(addPouncerParts, zombieAppearance('pouncer'));
  assert.ok(parts.length >= 25 && parts.length * TRIANGLES_PER_PART <= 2000, 'parts: ' + parts.length);
  for (const part of parts) {
    assert.ok(JOINTS.includes(part.joint), part.joint);
    assert.ok(Number.isInteger(part.tint) && part.tint >= 0 && part.tint <= 0xffffff);
    for (const key of ['x', 'y', 'z', 'taper', 'tilt']) assert.ok(Number.isFinite(part[key]), key);
    for (const key of ['width', 'height', 'depth']) assert.ok(part[key] > 0, key);
  }
  for (const joint of JOINTS) assert.ok(parts.some(part => part.joint === joint), joint + ' carries something');
});

test('it reads differently from a walker: narrower, stooped, arms that reach lower than a walker\'s', () => {
  const pouncer = zombieAppearance('pouncer');
  const walker = zombieAppearance('walker');
  assert.ok(pouncer.width < walker.width);
  assert.ok(pouncer.hunch > walker.hunch * 2, 'stooped');
  assert.equal(zombieScale('pouncer'), 1);
  assert.ok(pouncer.coat !== walker.coat && pouncer.skin !== walker.skin);
  const lowest = (parts, joint) => Math.min(...parts.filter(part => part.joint === joint).map(part => part.y - part.height / 2));
  const parts = partsOf(addPouncerParts, pouncer);
  assert.ok(lowest(parts, 'rightArm') < 0.5, 'the claws hang near the knees');
  assert.ok(parts.some(part => part.joint === 'rightArm' && part.tint === 0xe9e4cf), 'with pale claws');
});

test('its stride keeps its feet from sliding at its walking speed', () => {
  const stride = zombieStride(zombieAppearance('pouncer'));
  assert.ok(stride <= 1 && stride > 0.5);
});

test('there is a stance for each phase of the attack and none for walking', () => {
  for (const name of ['crouch', 'leap', 'pin', 'recover']) assert.ok(zombieStance(name), name);
  assert.equal(zombieStance(''), null);
  assert.equal(zombieStance('boss'), null);
  assert.ok(zombieStance('crouch').drop > 0.2, 'the crouch sinks the hips: the tell');
  assert.ok(zombieStance('leap').leftArm > 2, 'the leap reaches forward');
});

test('blending a stance: weight 0 leaves the walk alone, 1 holds the stance, claw swings add to the arms', () => {
  const walk = () => zombiePose(1, 0.5, 5, Infinity, Infinity, null);
  const plain = walk();
  const none = blendStance(walk(), zombieStance('crouch'), 0);
  assert.equal(none.leftLeg, plain.leftLeg);
  assert.equal(none.drop, 0);
  const full = blendStance(walk(), zombieStance('crouch'), 1);
  assert.equal(full.leftLeg, zombieStance('crouch').leftLeg);
  assert.equal(full.drop, zombieStance('crouch').drop);
  const half = blendStance(walk(), zombieStance('crouch'), 0.5);
  assert.ok(Math.abs(half.drop - zombieStance('crouch').drop / 2) < 1e-9);
  const clawing = zombiePose(1, 0, 0.16, Infinity, Infinity, null);
  const swung = blendStance({ ...clawing }, zombieStance('pin'), 1);
  const still = blendStance(zombiePose(1, 0, 5, Infinity, Infinity, null), zombieStance('pin'), 1);
  assert.ok(swung.leftArm > still.leftArm, 'a claw swing lifts the arm on top of the held pose');
  assert.equal(blendStance(walk(), null, 1).drop, 0);
});

test('a local record carries the pose and the height in the air; a walker\'s record carries neither', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(12, 0);
  assert.equal(localEnemyRecord(pouncer).pose, undefined);
  world.until(() => pouncer.pose === 'crouch', 2);
  assert.equal(localEnemyRecord(pouncer).pose, 'crouch');
  world.until(() => pouncer.lift > 0.3, 3);
  const flying = localEnemyRecord(pouncer);
  assert.equal(flying.pose, 'leap');
  assert.ok(flying.lift > 0.3);
  const walker = localEnemyRecord({ id: 'e1', type: 'walker', position: { x: 0, y: 0, z: 0 }, damageable: { alive: true } });
  assert.equal(walker.pose, undefined);
  assert.equal(walker.lift, undefined);
});

test('the view set lifts a leaping zombie off the ground and passes its pose to the model', () => {
  const scene = { added: [], add(mesh) { this.added.push(mesh); }, remove() {} };
  const updates = [];
  const mesh = { position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, rotation: { y: 0 }, visible: false };
  const assets = { create: () => ({ mesh, update: (...args) => updates.push(args), dispose() {} }), dispose() {} };
  const set = new EnemyViewSet(scene, null, { assets, createBox: () => { throw new Error('no box'); } });
  set.update([{ id: 'e1', type: 'pouncer', x: 2, z: 3, state: 'alive', pose: 'leap', lift: 0.9 }], 0.05);
  assert.equal(mesh.position.y, 0.9);
  assert.equal(updates.at(-1).at(-1), 'leap');
  set.update([{ id: 'e1', type: 'pouncer', x: 2, z: 3, state: 'alive' }], 0.05);
  assert.equal(mesh.position.y, 0);
  assert.equal(updates.at(-1).at(-1), '');
});
