import assert from 'node:assert/strict';
import { register } from 'node:module';
import test from 'node:test';
import { NetworkedSession } from '../web/js/net/NetworkedSession.js';
import { PoseReconciler } from '../web/js/net/PoseReconciler.js';
import { SnapshotBuffer } from '../web/js/net/SnapshotBuffer.js';

// Use the same Three.js modules as the browser import map.
const vendor = new URL('../web/vendor/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
  export function resolve(specifier, context, next) {
    if (specifier === 'three') specifier = 'three/build/three.module.js';
    if (specifier.startsWith('three/')) specifier = new URL(specifier, ${JSON.stringify(vendor)}).href;
    return next(specifier, context);
  }
`));
const { OnlineMode } = await import('../web/js/play/OnlineMode.js');

const room = { state: 'playing', level: 'ch2', you: 'p1', players: [{ id: 'p1' }] };
const noop = () => {};

function fixture() {
  const mode = Object.assign(Object.create(OnlineMode.prototype), {
    app: { options: { level: room.level }, events: { emit: noop } },
    view: new NetworkedSession({ you: room.you, room }),
    awaitingInitialAim: true,
    reconciler: new PoseReconciler(),
    buffer: new SnapshotBuffer(),
    client: { inputSeq: 0 },
    inputs: { reset: noop },
    pickups: { apply: () => [] },
    crates: { apply: noop },
    loadout: { apply: () => false },
    audio: { resetTeammateLoops: noop },
    screening: { sync: noop },
    now: () => 0,
  });
  const player = mode.app.player = {
    x: 0, y: 0, z: 0, yaw: 0, pitch: 0, locked: false,
    setLook(yaw, pitch) { Object.assign(this, { yaw, pitch }); },
    _syncCamera: noop,
  };
  const snapshot = (time, ack, x) => {
    mode._snapshot({ time, ack, level: room.level, state: 'playing', players: [
      { id: room.you, x, y: 0, z: 1, yaw: -0.2, pitch: -0.3 },
    ] });
  };
  return { mode, player, snapshot };
}

test('spawn can seed aim, while normal corrections and reconnect preserve it', () => {
  const { mode, player, snapshot } = fixture();
  snapshot(100, -1, 1);
  assert.deepEqual([player.x, player.z, player.yaw, player.pitch], [1, 1, -0.2, -0.3]);
  player.setLook(2, 0.9);
  mode.reconciler.record(++mode.client.inputSeq, player);
  snapshot(200, 1, 4);
  assert.deepEqual([player.x, player.z, player.yaw, player.pitch], [4, 1, 2, 0.9]);

  mode.view.connection = 'reconnecting';
  mode._room(room);
  snapshot(300, -1, 5);
  assert.deepEqual([player.x, player.z, player.yaw, player.pitch], [5, 1, 2, 0.9]);
});

test('first placement preserves aim once the mouse is locked', () => {
  const { player, snapshot } = fixture();
  player.locked = true;
  player.setLook(2, 0.9);
  snapshot(100, -1, 1);
  assert.deepEqual([player.x, player.z, player.yaw, player.pitch], [1, 1, 2, 0.9]);
});

test('rejoining under a different player id passes current aim to the replacement mode', () => {
  const { mode, player, snapshot } = fixture();
  snapshot(100, -1, 1);
  player.setLook(2, 0.9);
  mode.view.connection = 'reconnecting';
  const renamed = { ...room, you: 'p2', players: [{ id: 'p2' }] };
  let handedOff;
  mode.onRenamed = (...args) => { handedOff = args; };
  mode._room(renamed);
  assert.deepEqual(handedOff, [renamed, { yaw: 2, pitch: 0.9 }]);
});
