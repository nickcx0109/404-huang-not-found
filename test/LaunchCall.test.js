import test from 'node:test';
import assert from 'node:assert/strict';
import { LaunchCall } from '../web/js/game/rescue/LaunchCall.js';
import { ElevatorLock } from '../web/js/game/access/ElevatorLock.js';

const player = (x, z, extra = {}) => ({
  position: { x, z }, body: { radius: 0.35 }, damageable: { alive: true }, downed: false, ...extra,
});

function setup({ radius = 2.5 } = {}) {
  const flags = { active: true, huang: false };
  const launches = [];
  const call = new LaunchCall('launch_pad', { x: 0, z: 0 }, {
    radius,
    active: () => flags.active,
    lock: new ElevatorLock([{ met: () => flags.huang, note: 'prompt.launch.waitHuang' }]),
    onLaunch: (who, ctx) => launches.push({ who, ctx }),
  });
  return { call, flags, launches };
}

test('inactive: nothing is offered and E does nothing, even in reach and unlocked', () => {
  const { call, flags, launches } = setup();
  flags.active = false;
  flags.huang = true;
  const near = player(1, 0);
  assert.equal(call.offerFor(near), null);
  assert.equal(call.take(near, {}), false);
  assert.equal(launches.length, 0);
});

test('active with the lock closed: the note says why, E does nothing', () => {
  const { call, launches } = setup();
  assert.deepEqual(call.offerFor(player(1, 0)), { verb: null, note: 'prompt.launch.waitHuang', name: '', swap: false, full: false });
  assert.equal(call.offerFor(player(20, 0)), null);
  assert.equal(call.take(player(1, 0), {}), false);
  assert.equal(launches.length, 0);
});

test('active with the lock open: the launch verb, and E launches with that player', () => {
  const { call, flags, launches } = setup();
  flags.huang = true;
  const who = player(1, 0);
  const offer = call.offerFor(who);
  assert.equal(offer.verb, 'prompt.launch.go');
  assert.equal(offer.note, null);
  const ctx = {};
  assert.equal(call.take(who, ctx), true);
  assert.equal(launches.length, 1);
  assert.equal(launches[0].who, who);
  assert.equal(launches[0].ctx, ctx);
});

test('a downed or dead player cannot launch', () => {
  const { call, flags, launches } = setup();
  flags.huang = true;
  assert.equal(call.take(player(1, 0, { downed: true }), {}), false);
  assert.equal(call.take(player(1, 0, { damageable: { alive: false } }), {}), false);
  assert.equal(launches.length, 0);
});

test('the reach is measured from the edge of the body', () => {
  const { call, flags } = setup({ radius: 2.5 });
  flags.huang = true;
  assert.ok(call.offerFor(player(2.5 + 0.35, 0)));
  assert.equal(call.offerFor(player(2.5 + 0.36, 0)), null);
  assert.equal(call.take(player(2.5 + 0.36, 0), {}), false);
});
