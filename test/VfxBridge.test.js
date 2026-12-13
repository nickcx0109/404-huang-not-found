import test from 'node:test';
import assert from 'node:assert/strict';
import { VfxBridge } from '../web/js/effects/vfx/VfxBridge.js';

class FakeEvents {
  listeners = new Set();
  on(name, callback) {
    assert.equal(name, 'effect.exploded');
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }
  emit(data) { for (const callback of [...this.listeners]) callback(data); }
}

function harness(context) {
  const calls = [];
  const disposed = [];
  let managerDisposed = false;
  const manager = {
    THREE: { Vector3: class Vector3 { constructor(x, y, z) { Object.assign(this, { x, y, z }); } } },
    scene: {},
    add: (item, options) => {
      calls.at(-1).options = options;
      return { id: calls.length };
    },
    disposeRecord: record => disposed.push(record),
    update() {},
    dispose() { managerDisposed = true; },
  };
  const events = new FakeEvents();
  const factory = kind => args => { calls.push({ kind, args }); return {}; };
  const bridge = new VfxBridge({ manager, context, events, factories: {
    fire: factory('fire'), grenade: factory('grenade'), fuel: factory('fuel'),
  } });
  return { bridge, events, calls, disposed, managerDisposed: () => managerDisposed };
}

test('one explosion event creates the matching VFX immediately and leaves other kinds alone', () => {
  const h = harness({ effects: [] });
  h.events.emit({ kind: 'grenade', x: 1, y: 2, z: 3, radius: 5 });
  h.events.emit({ kind: 'fuel', x: 4, y: 0, z: 6, radius: 4 });
  h.events.emit({ kind: 'other', x: 0, y: 0, z: 0, radius: 1 });
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.calls.map(call => call.kind), ['grenade', 'fuel']);
  assert.deepEqual(h.calls.map(call => call.options.duration), [2, 5]);
  assert.deepEqual(h.calls.map(call => ({ ...call.args.position })), [
    { x: 1, y: 2, z: 3 }, { x: 4, y: 0, z: 6 },
  ]);
  h.bridge.dispose();
  assert.equal(h.events.listeners.size, 0);
  assert.equal(h.managerDisposed(), true);
});

test('fire area gets one VFX instance, removes it when the game effect leaves, and ignores other effects', () => {
  const fire = { kind: 'fire', radius: 3, seconds: 6, endsAt: 6, position: { x: 7, y: 0, z: 8 } };
  const other = { kind: 'acidPool', radius: 3, position: { x: 1, y: 0, z: 1 } };
  const context = { effects: [fire, other], time: 2 };
  const h = harness(context);
  h.bridge.update();
  h.bridge.update();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].options.duration, 4);
  context.effects = [other];
  h.bridge.update();
  assert.equal(h.disposed.length, 1);
  assert.deepEqual(h.disposed[0], { id: 1 });
  h.bridge.dispose();
});

test('a disposed bridge ignores both the retained fire records and later explosions', () => {
  const fire = { kind: 'fire', position: { x: 0, y: 0, z: 0 } };
  const context = { effects: [fire], time: 0 };
  const h = harness(context);
  h.bridge.dispose();
  h.bridge.update();
  h.events.emit({ kind: 'grenade', x: 0, y: 0, z: 0, radius: 5 });
  assert.equal(h.calls.length, 0);
});

test('shared puff atlas is released once, tolerates repeat disposal, and is rebuilt on demand', async () => {
  const { getPuffAtlas, disposeShared } = await import('../web/js/effects/vfx/burst/textures.js');
  let disposed = 0;
  class DataTexture { constructor(data, w, h) { this.size = w; } dispose() { disposed++; } }
  const THREE = { DataTexture, RGBAFormat: 1, LinearMipmapLinearFilter: 2, LinearFilter: 3, ClampToEdgeWrapping: 4 };
  assert.doesNotThrow(() => disposeShared(THREE)); // nothing built yet
  const first = getPuffAtlas(THREE);
  assert.equal(getPuffAtlas(THREE), first);
  disposeShared(THREE);
  disposeShared(THREE);
  assert.equal(disposed, 1);
  assert.notEqual(getPuffAtlas(THREE), first);
});
