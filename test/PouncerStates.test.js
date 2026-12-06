import test from 'node:test';
import assert from 'node:assert/strict';
import { pouncerWorld, STEP } from './support/pouncerWorld.js';
import { Aabb } from '../web/js/CollisionWorld.js';
import { POUNCER_SETTINGS } from '../web/js/enemies/pouncer/pouncerSettings.js';
import { PouncerState } from '../web/js/enemies/pouncer/PouncerState.js';
import { StalkState } from '../web/js/enemies/pouncer/StalkState.js';
import { CrouchState } from '../web/js/enemies/pouncer/CrouchState.js';
import { LeapState } from '../web/js/enemies/pouncer/LeapState.js';
import { PinState } from '../web/js/enemies/pouncer/PinState.js';
import { RecoverState } from '../web/js/enemies/pouncer/RecoverState.js';

const S = POUNCER_SETTINGS;
const phase = pouncer => pouncer.machine.current.name;

test('the five phases are PouncerStates with their own name and pose', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  const { stalk, crouch, leap, pin, recover } = pouncer.states;
  for (const state of [stalk, crouch, leap, pin, recover]) assert.ok(state instanceof PouncerState);
  assert.ok(stalk instanceof StalkState && crouch instanceof CrouchState && leap instanceof LeapState);
  assert.ok(pin instanceof PinState && recover instanceof RecoverState);
  assert.deepEqual([stalk, crouch, leap, pin, recover].map(state => state.name),
    ['stalk', 'crouch', 'leap', 'pin', 'recover']);
  assert.deepEqual([stalk, crouch, leap, pin, recover].map(state => state.pose),
    ['', 'crouch', 'leap', 'pin', 'recover']);
  assert.throws(() => new PouncerState('x'), TypeError);
});

test('it starts stalking and walks up to a player who is far away', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(25, 0);
  world.run(0.5);
  assert.equal(phase(pouncer), 'stalk');
  assert.ok(pouncer.position.x < 25, 'moved toward the player');
});

test('it backs away from a player who is too close, keeping its distance', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(3, 0);
  pouncer.nextLeapAt = Infinity;
  world.run(0.5);
  assert.ok(pouncer.position.x > 3 + 1, 'moved away');
  assert.equal(phase(pouncer), 'stalk');
});

test('in leaping range with a clear line it crouches, and the crouch lasts its warning time', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  const started = world.until(() => phase(pouncer) === 'crouch', 1);
  assert.notEqual(started, null, 'crouched at once');
  assert.equal(pouncer.pose, 'crouch');
  const t0 = world.ctx.time;
  world.until(() => phase(pouncer) === 'leap', 3);
  const crouched = world.ctx.time - t0;
  assert.ok(crouched >= S.crouchSeconds - STEP && crouched <= S.crouchSeconds + 2 * STEP, 'crouched ' + crouched);
});

test('the warning crouch is between 0.6 and 1 second', () => {
  assert.ok(S.crouchSeconds >= 0.6 && S.crouchSeconds <= 1);
  assert.ok(S.leapMin >= 6 - 1e-9 && S.leapMax <= 14);
});

test('out of sight behind a wall it does not crouch', () => {
  const world = pouncerWorld({ walls: [[4, -10, 5, 10]] });
  const pouncer = world.spawn(10, 0);
  world.run(1);
  assert.notEqual(phase(pouncer), 'crouch');
  assert.notEqual(phase(pouncer), 'leap');
});

test('it does not crouch before its cooldown is over', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  pouncer.nextLeapAt = world.ctx.time + 2;
  world.run(1.5);
  assert.equal(phase(pouncer), 'stalk');
  world.until(() => phase(pouncer) === 'crouch', 1);
  assert.equal(phase(pouncer), 'crouch');
});

test('a hit during the crouch interrupts the leap and sends it back to stalking', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  world.until(() => phase(pouncer) === 'crouch', 1);
  world.run(0.2);
  world.hurt(pouncer, 5);
  pouncer.stagger.hit(0.3, 0, 1, 0);
  world.run(STEP);
  assert.equal(phase(pouncer), 'stalk');
  assert.ok(pouncer.nextLeapAt > world.ctx.time, 'waits before trying again');
});

test('a player who steps out of range during the crouch cancels the leap', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  world.until(() => phase(pouncer) === 'crouch', 1);
  world.player.controller.x = -20;
  world.player.position.x = -20;
  world.run(STEP * 2);
  assert.equal(phase(pouncer), 'stalk');
});

test('a leap at a player who stands still catches them within the flight time', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  world.until(() => phase(pouncer) === 'leap', 3);
  const t0 = world.ctx.time;
  assert.ok(world.until(() => phase(pouncer) === 'pin', 2) !== null, 'pinned');
  const flight = world.ctx.time - t0;
  assert.ok(flight <= 10 / S.leapSpeed + 3 * STEP, 'flew ' + flight);
  assert.equal(world.player.pinned, true);
  assert.equal(pouncer.victim, world.player);
});

test('the leap rises into the air and comes down again', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(12, 0);
  world.until(() => phase(pouncer) === 'leap', 3);
  let top = 0;
  world.until(() => { top = Math.max(top, pouncer.lift); return phase(pouncer) !== 'leap'; }, 2);
  assert.ok(top > 0.5, 'rose ' + top);
  assert.equal(pouncer.lift, 0);
});

test('a leap at a player who stepped aside misses, and it lands in recover', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  world.until(() => phase(pouncer) === 'leap', 3);
  world.player.controller.z = 6;
  world.player.position.z = 6;
  assert.ok(world.until(() => phase(pouncer) === 'recover', 2) !== null);
  assert.equal(world.player.pinned, false);
  assert.equal(pouncer.pose, 'recover');
  assert.equal(pouncer.lift, 0);
});

test('low cover (sandbags) is flown over, so a leap across it still catches the player', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  world.ctx.collision.add(new Aabb(4, 0, -3, 5, 0.8, 3));
  assert.ok(world.until(() => phase(pouncer) === 'pin', 6) !== null, 'pinned across the low box');
  assert.equal(world.player.pinned, true);
});

test('a wall in the way stops the leap: a miss', () => {
  const world = pouncerWorld();
  const pouncer = world.spawn(10, 0);
  world.until(() => phase(pouncer) === 'leap', 3);
  world.ctx.collision.add(new Aabb(4, 0, -3, 5, 3, 3));
  assert.ok(world.until(() => phase(pouncer) === 'recover', 2) !== null);
  assert.equal(world.player.pinned, false);
  assert.ok(pouncer.position.x > 4.5, 'stopped at the wall');
});
