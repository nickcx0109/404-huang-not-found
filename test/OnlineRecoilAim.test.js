import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { ActionForwarder } from '../web/js/net/ActionForwarder.js';
import { FireCadence } from '../web/js/net/FireCadence.js';
import { WeaponSpecs } from '../web/js/net/WeaponSpecs.js';
import { RemoteLoadout } from '../web/js/net/RemoteLoadout.js';
import { RecoilKick } from '../web/js/player/RecoilKick.js';

const room = { t: 'room', code: 'AB2C', you: 'p2', level: 'ch2', state: 'lobby',
  players: [{ id: 'p1', name: 'Ann' }, { id: 'p2', name: 'Bo' }] };

test('online, the view pose sent with each pistol shot already carries the recoil of the shots before it', () => {
  const events = new EventBus();
  const view = new NetworkedSession({ you: 'p2', room });
  view.applySnapshot({ t: 'snapshot', tick: 100, time: 100, ack: 3, state: 'playing', wave: 1, kills: 0, players: [
    { id: 'p2', x: 1, y: 0, z: 2, yaw: 0, pitch: 0, health: 100, downed: false, alive: true, weapon: 'pistol', ammo: 12,
      reserve: null, maxHealth: 100, magazine: 12, reloading: false,
      slots: [{ id: null, count: null, charge: null }, { id: 'pistol', count: null, charge: null }, { id: 'bat', count: null, charge: null }],
      slot: 1, healing: false, offer: null, action: null }], enemies: [], pickups: [] });
  const loadout = new RemoteLoadout(WeaponSpecs.standard());
  loadout.apply(view.local, 0);
  let pitch = 0; // what PlayerController.pitch would be: RecoilKick's turns are added to it every frame
  let now = 0;
  const sentPitch = [];
  const client = { action: kind => kind === 'fire' };
  new ActionForwarder({ events, client, ownerId: 'p2', loadout, cadence: new FireCadence(), view, now: () => now,
    beforeAction: () => sentPitch.push(pitch * 180 / Math.PI) });
  const recoil = RecoilKick.standard(events, 'p2', { rng: () => 0.5 });
  for (let frame = 0; frame < 120; frame++) {
    pitch += recoil.update(1 / 60).pitch;
    now += 1 / 60;
    events.emit(EVENTS.FIRE_REQUESTED, { ownerId: 'p2' }); // a click on every frame: the cadence lets about two and a half a second through
  }
  recoil.dispose();
  assert.ok(sentPitch.length >= 4 && sentPitch.length <= 6, 'about 2.5 shots a second: ' + sentPitch.length);
  assert.equal(sentPitch[0], 0, 'the first shot is aimed where the player looked');
  for (let index = 1; index < 5; index++) {
    assert.ok(sentPitch[index] > sentPitch[index - 1] + 0.1, `shot ${index + 1} is sent aimed higher: ${sentPitch}`);
  }
});
