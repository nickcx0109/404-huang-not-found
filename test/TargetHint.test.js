import test from 'node:test';
import assert from 'node:assert/strict';
import { TargetHint } from '../web/js/game/objectives/TargetHint.js';

const hint = (from, target) => new TargetHint().measure(from, target);

test('distance is whole metres to the target', () => {
  assert.equal(hint({ x: 0, z: 0, yaw: 0 }, { x: 3, z: -4 }).metres, 5);
  assert.equal(hint({ x: 0, z: 0, yaw: 0 }, { x: 0, z: -120.4 }).metres, 120);
  assert.equal(hint({ x: 1, z: 1, yaw: 0 }, { x: 1, z: 1 }).metres, 0);
});

test('a target straight ahead is up, whatever way the player faces', () => {
  assert.equal(hint({ x: 0, z: 0, yaw: 0 }, { x: 0, z: -50 }).arrow, '↑');
  // yaw +90 degrees looks toward -x.
  assert.equal(hint({ x: 0, z: 0, yaw: Math.PI / 2 }, { x: -50, z: 0 }).arrow, '↑');
});

test('left, right and behind are relative to where the player looks', () => {
  const at = { x: 0, z: 0, yaw: 0 };
  assert.equal(hint(at, { x: -50, z: 0 }).arrow, '←');
  assert.equal(hint(at, { x: 50, z: 0 }).arrow, '→');
  assert.equal(hint(at, { x: 0, z: 50 }).arrow, '↓');
  assert.equal(hint(at, { x: -50, z: -50 }).arrow, '↖');
  assert.equal(hint(at, { x: 50, z: -50 }).arrow, '↗');
  assert.equal(hint(at, { x: -50, z: 50 }).arrow, '↙');
  assert.equal(hint(at, { x: 50, z: 50 }).arrow, '↘');
});

test('turning the player turns the arrow, and yaw wraps around', () => {
  const target = { x: 0, z: -50 };
  assert.equal(hint({ x: 0, z: 0, yaw: Math.PI / 2 }, target).arrow, '→');
  assert.equal(hint({ x: 0, z: 0, yaw: -Math.PI / 2 }, target).arrow, '←');
  assert.equal(hint({ x: 0, z: 0, yaw: Math.PI * 6 }, target).arrow, '↑');
  assert.equal(hint({ x: 0, z: 0 }, target).arrow, '↑');
});

test('text fills the language line with the line, metres and arrow', () => {
  const t = (key, params) => key === 'status.hint' ? `${params.line}|${params.metres}|${params.arrow}` : key.toUpperCase();
  assert.equal(hint({ x: 0, z: 0, yaw: 0 }, { x: 0, z: -12 }).text(t, 'status.findCar'), 'STATUS.FINDCAR|12|↑');
});
