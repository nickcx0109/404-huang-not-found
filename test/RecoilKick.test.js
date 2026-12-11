import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { RecoilKick } from '../web/js/player/RecoilKick.js';
import { Rifle } from '../web/js/weapons/Rifle.js';
import { SubmachineGun } from '../web/js/weapons/SubmachineGun.js';

const degrees = radians => radians * 180 / Math.PI;
const fired = (events, weaponId, ownerId = 'p1') => events.emit(EVENTS.WEAPON_FIRED, { ownerId, weaponId });

test('each local gunshot immediately adds its complete pitch and signed yaw to aim', () => {
  const events = new EventBus();
  const turns = [];
  const samples = [1, 0];
  const recoil = new RecoilKick(events, 'p1', (pitch, yaw) => turns.push([degrees(pitch), degrees(yaw)]), {
    rng: () => samples.shift(),
  }).register('gun', { pitch: 2, yaw: 1 });
  fired(events, 'gun', 'bot');
  fired(events, 'bat');
  fired(events, 'grenade');
  assert.deepEqual(turns, []);
  fired(events, 'gun');
  assert.deepEqual(turns, [[2, 1]]);
  fired(events, 'gun');
  assert.deepEqual(turns, [[2, 1], [2, -1]]);

  recoil.dispose();
  fired(events, 'gun');
  assert.equal(turns.length, 2);
  assert.throws(() => recoil.register('invalid', { pitch: -1 }), /Invalid recoil/);
  assert.throws(() => recoil.register('invalid', { pitch: 1, yaw: Infinity }), /Invalid recoil/);
});

test('standard guns have distinct kick strengths and controllable automatic climb', t => {
  const events = new EventBus();
  let turn;
  const recoil = RecoilKick.standard(events, 'p1', (pitch, yaw) => { turn = { pitch: degrees(pitch), yaw: degrees(yaw) }; },
    { rng: () => 1 });
  t.after(() => recoil.dispose());

  for (const [id, pitch, yaw] of [
    ['pistol', 1.4, 0.25], ['rifle', 0.85, 0.22], ['smg', 0.5, 0.18],
    ['shotgun', 2.4, 0.45], ['sniper', 2.8, 0.35], ['revolver', 2.1, 0.4],
  ]) {
    turn = null;
    fired(events, id);
    assert.ok(Math.abs(turn.pitch - pitch) < 1e-9, `${id} pitch`);
    assert.ok(Math.abs(turn.yaw - yaw) < 1e-9, `${id} yaw`);
  }

  for (const gun of [new Rifle(), new SubmachineGun()]) {
    fired(events, gun.id);
    const degreesPerSecond = turn.pitch / gun.cooldownSeconds;
    assert.ok(degreesPerSecond >= 8 && degreesPerSecond <= 10, `${gun.id} climb: ${degreesPerSecond}°/s`);
  }
});
