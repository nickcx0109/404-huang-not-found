import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { ActionForwarder } from '../web/js/net/ActionForwarder.js';
import { FireCadence } from '../web/js/net/FireCadence.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { RemoteLoadout } from '../web/js/net/RemoteLoadout.js';
import { NetEventTranslator } from '../web/js/net/NetEventTranslator.js';
import { roundAngle } from '../web/js/net/protocol.js';
import { RecoilKick } from '../web/js/player/RecoilKick.js';
import { RemoteController } from '../web/js/seat/RemoteController.js';

const room = { t: 'room', code: 'AB2C', you: 'p2', level: 'ch2', state: 'lobby',
  players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] };

test('online, the server aims from the pose before this shot and after previous kicks', t => {
  const events = new EventBus();
  const view = new NetworkedSession({ you: 'p2', room });
  view.applySnapshot({ t: 'snapshot', tick: 100, time: 100, ack: 3, state: 'playing', wave: 1, kills: 0, players: [
    { id: 'p2', x: 1, y: 0, z: 2, yaw: 0, pitch: 0, health: 100, downed: false, alive: true, weapon: 'pistol', ammo: 12,
      reserve: null, maxHealth: 100, magazine: 12, reloading: false,
      slots: [{ id: null, count: null, charge: null }, { id: 'pistol', count: null, charge: null }, { id: 'bat', count: null, charge: null }],
      slot: 1, healing: false, offer: null, action: null }], enemies: [], pickups: [] });
  const loadout = new RemoteLoadout(WeaponSpecs.standard());
  loadout.apply(view.local, 0);
  const spawn = { x: 1, y: 0, z: 2 };
  const aim = { pitch: 0, yaw: 0 };
  const remote = new RemoteController(spawn);
  const ray = { origin: {}, direction: {} };
  const shots = [];
  let now = 0;
  let seq = 0;
  const client = { action: kind => {
    assert.equal(kind, 'fire');
    shots.push({ ...remote.aimInto(ray).direction });
    return true;
  } };
  const forwarder = new ActionForwarder({ events, client, ownerId: 'p2', loadout, cadence: new FireCadence(), view,
    now: () => now, beforeAction: () => remote.accept({ seq: ++seq, ...spawn,
      pitch: roundAngle(aim.pitch), yaw: roundAngle(aim.yaw) }, now * 1000) });
  const recoil = RecoilKick.standard(events, 'p2', (pitch, yaw) => { aim.pitch += pitch; aim.yaw += yaw; }, { rng: () => 1 });
  t.after(() => { forwarder.dispose(); recoil.dispose(); });

  assert.equal(forwarder.fire(), true);
  assert.deepEqual(shots[0], { x: -0, y: 0, z: -1 });
  const kickedAim = { ...aim };
  new NetEventTranslator(events, null, 'p2').translate(EVENTS.WEAPON_FIRED, { ownerId: 'p2', weaponId: 'pistol' });
  assert.equal(forwarder.fire(), false, 'the weapon is still on cooldown');
  assert.deepEqual(aim, kickedAim, 'neither confirmation nor a refused shot adds a kick');

  now = 5;
  assert.equal(forwarder.fire(), true);
  const pitch = roundAngle(kickedAim.pitch);
  const yaw = roundAngle(kickedAim.yaw);
  assert.equal(shots[1].y, Math.sin(pitch));
  assert.equal(shots[1].x, -Math.sin(yaw) * Math.cos(pitch));

  now = 10;
  aim.pitch -= 2 * kickedAim.pitch;
  aim.yaw -= 2 * kickedAim.yaw;
  assert.equal(forwarder.fire(), true);
  assert.deepEqual(shots[2], shots[0], 'correcting pitch and yaw restores the original ray');
});
