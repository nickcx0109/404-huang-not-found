import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { RecoilKick } from '../web/js/player/RecoilKick.js';

const degrees = radians => radians * 180 / Math.PI;

/** Fires `weaponId` at the given times for player p1 and returns the pitch (degrees) the view has just before each shot. */
function pitchBeforeEachShot(weaponId, times) {
  const events = new EventBus();
  const recoil = RecoilKick.standard(events, 'p1', { rng: () => 0.5 });
  let pitch = 0;
  let now = 0;
  const before = [];
  for (const time of times) {
    while (now < time) {
      pitch += recoil.update(1 / 60).pitch;
      now += 1 / 60;
    }
    before.push(degrees(pitch));
    events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId });
  }
  recoil.dispose();
  return before;
}

test('a pistol shot throws the view up several degrees and only part of it comes back', () => {
  const events = new EventBus();
  const recoil = RecoilKick.standard(events, 'p1', { rng: () => 1 });
  events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId: 'pistol' });
  let pitch = 0;
  let yaw = 0;
  let peak = 0;
  for (let index = 0; index < 180; index++) {
    const turn = recoil.update(1 / 60);
    pitch += turn.pitch;
    yaw += turn.yaw;
    peak = Math.max(peak, pitch);
  }
  assert.ok(degrees(peak) > 4 && degrees(peak) <= 6.01, 'the view is thrown up past 4 degrees: ' + degrees(peak));
  assert.ok(Math.abs(degrees(pitch) - 3.3) < 0.05, '55% of the 6 degrees stays up: ' + degrees(pitch));
  assert.ok(Math.abs(degrees(yaw) - 0.55) < 0.05, 'a little sideways: ' + degrees(yaw));
});

test('clicking the pistol again and again walks the aim up shot after shot', () => {
  const before = pitchBeforeEachShot('pistol', [0, 0.25, 0.5, 0.75, 1]);
  assert.equal(before[0], 0, 'the first shot goes where the view points');
  for (let index = 1; index < before.length; index++) {
    assert.ok(before[index] - before[index - 1] > 2.5, `shot ${index + 1} aims higher than shot ${index}: ${before}`);
  }
  assert.ok(before[4] > 12, 'five shots climb past 12 degrees: ' + before[4]);
});

test('each gun has its own recover share', () => {
  const events = new EventBus();
  const recoil = new RecoilKick(events, 'p1', { rng: () => 0.5 })
    .register('stays', { pitch: 4, recoverShare: 0 })
    .register('returns', { pitch: 4, recoverShare: 1 })
    .register('default', { pitch: 4 });
  const stay = weaponId => {
    events.emit(EVENTS.WEAPON_FIRED, { ownerId: 'p1', weaponId });
    let pitch = 0;
    for (let index = 0; index < 240; index++) pitch += recoil.update(1 / 60).pitch;
    return degrees(pitch);
  };
  assert.ok(Math.abs(stay('stays') - 4) < 0.01);
  assert.ok(Math.abs(stay('returns')) < 0.01);
  assert.ok(Math.abs(stay('default') - 1.6) < 0.01, 'unspecified keeps the old 60% back');
  assert.throws(() => recoil.register('x', { pitch: 1, recoverShare: 1.5 }), /share/);
  assert.throws(() => recoil.register('x', { pitch: 1, recoverShare: -0.1 }), /share/);
  assert.throws(() => new RecoilKick(events, 'p1', { recoverShare: 2 }), /share/);
});

test('the pistol kicks harder than before, and the other guns keep their kick', () => {
  const kick = id => {
    const recoil = RecoilKick.standard(new EventBus(), 'p1');
    const strength = recoil.table.get(id);
    recoil.dispose();
    return strength;
  };
  const pistol = kick('pistol');
  assert.ok(degrees(pistol.pitch) >= 4.5 && degrees(pistol.pitch) <= 6);
  assert.ok(degrees(pistol.yaw) >= 0.9 && degrees(pistol.yaw) <= 1.1);
  assert.ok(pistol.recoverShare <= 0.5, 'at most half comes back');
  for (const [id, pitch] of [['rifle', 0.9], ['smg', 0.6], ['shotgun', 4.5], ['sniper', 5], ['revolver', 4]]) {
    assert.ok(Math.abs(degrees(kick(id).pitch) - pitch) < 1e-9, id);
    assert.equal(kick(id).recoverShare, 0.6, id);
  }
});
