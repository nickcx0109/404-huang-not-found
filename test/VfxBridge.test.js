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
    load: async (loader, args, options) => {
      calls.push({ loader, args, options });
      await loader();
      return { id: calls.length };
    },
    disposeRecord: record => disposed.push(record),
    update() {},
    dispose() { managerDisposed = true; },
  };
  const events = new FakeEvents();
  const bridge = new VfxBridge({ manager, context, events, loaders: {
    fire: async () => ({ createEffect() {} }), grenade: async () => ({ createEffect() {} }), fuel: async () => ({ createEffect() {} }),
  } });
  return { bridge, events, calls, disposed, managerDisposed: () => managerDisposed };
}

test('one explosion event makes exactly one matching VFX request and leaves other event kinds alone', async () => {
  const h = harness({ effects: [] });
  h.events.emit({ kind: 'grenade', x: 1, y: 2, z: 3, radius: 5 });
  h.events.emit({ kind: 'fuel', x: 4, y: 0, z: 6, radius: 4 });
  h.events.emit({ kind: 'other', x: 0, y: 0, z: 0, radius: 1 });
  assert.equal(h.calls.length, 2);
  assert.deepEqual(h.calls.map(call => call.options.duration), [2, 5]);
  assert.deepEqual(h.calls.map(call => ({ ...call.args.position })), [
    { x: 1, y: 2, z: 3 }, { x: 4, y: 0, z: 6 },
  ]);
  h.bridge.dispose();
  assert.equal(h.events.listeners.size, 0);
  assert.equal(h.managerDisposed(), true);
});

test('fire area gets one VFX instance, removes it when the game effect leaves, and ignores other effects', async () => {
  const fire = { kind: 'fire', radius: 3, seconds: 6, endsAt: 6, position: { x: 7, y: 0, z: 8 } };
  const other = { kind: 'acidPool', radius: 3, position: { x: 1, y: 0, z: 1 } };
  const context = { effects: [fire, other], time: 2 };
  const h = harness(context);
  h.bridge.update();
  h.bridge.update();
  await Promise.resolve();
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].options.duration, 4);
  context.effects = [other];
  h.bridge.update();
  await Promise.resolve();
  assert.equal(h.disposed.length, 1);
  assert.deepEqual(h.disposed[0], { id: 1 });
  h.bridge.dispose();
});

test('pending fire load is disposed after the authoritative effect is gone', async () => {
  const fire = { kind: 'fire', position: { x: 0, y: 0, z: 0 } };
  const context = { effects: [fire], time: 0 };
  const h = harness(context);
  let release;
  h.bridge.loaders.fire = () => new Promise(resolve => { release = resolve; });
  h.bridge.update();
  context.effects = [];
  h.bridge.update();
  release({ createEffect() {} });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(h.disposed.length, 1);
  h.bridge.dispose();
});

test('fire area asks for a shared light, and the manager caps lights at two', async () => {
  const fire = { kind: 'fire', radius: 3, seconds: 6, position: { x: 0, y: 0, z: 0 } };
  const h = harness({ effects: [fire], time: 0 });
  h.bridge.update();
  assert.equal(h.calls[0].options.light, true);
  h.events.emit({ kind: 'grenade', x: 0, y: 0, z: 0, radius: 5 });
  assert.equal(h.calls[1].options.light, true);

  const { VfxManager } = await import('../web/js/effects/vfx/VfxManager.js');
  const lights = [];
  class Light { constructor() { this.visible = true; this.intensity = 0; this.position = { set() {} }; lights.push(this); } dispose() {} }
  const THREE = { PointLight: Light, Vector3: class { constructor(x, y, z) { Object.assign(this, { x, y, z }); } } };
  const scene = { add() {}, remove() {} };
  const manager = new VfxManager({ THREE, scene });
  const make = () => manager.add({ update: () => true, dispose() {} }, { position: { x: 0, y: 0, z: 0 }, light: true });
  const records = [make(), make(), make()];
  assert.equal(manager.activeLights, 2);
  assert.equal(records.filter(record => record.light).length, 2);
  assert.equal(lights.length, 2);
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
