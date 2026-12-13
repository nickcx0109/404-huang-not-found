import test from 'node:test';
import assert from 'node:assert/strict';
import { VfxManager } from '../web/js/effects/vfx/VfxManager.js';

class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { Object.assign(this, { x, y, z }); return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
}
class PointLight {
  constructor(color, intensity, distance, decay) { Object.assign(this, { color, intensity, distance, decay, position: new Vector3(), visible: true }); }
  dispose() { this.disposed = true; }
}
const THREE = { Vector3, PointLight };
function fixture() {
  const scene = { children: new Set(), add(value) { this.children.add(value); }, remove(value) { this.children.delete(value); } };
  const manager = new VfxManager({ THREE, scene });
  const created = [];
  const effect = () => { const item = { disposed: 0, update() { return true; }, dispose() { this.disposed++; } }; created.push(item); return item; };
  return { scene, manager, created, effect };
}

test('shared light pool never exceeds two lights and releases light slots with effects', () => {
  const { manager, effect } = fixture();
  const position = new Vector3(1, 0, 2);
  assert.ok(manager.lights.every(({ light }) => light.visible && light.intensity === 0));
  manager.add(effect(), { position, duration: 4 });
  manager.add(effect(), { position, duration: 4 });
  manager.add(effect(), { position, duration: 4 });
  assert.equal(manager.lights.length, 2);
  assert.equal(manager.activeLights, 2);
  manager.update(0.1);
  assert.ok(manager.lights.every(({ light }) => light.intensity > 0));
  assert.ok(manager.lights.every(({ light }) => light.visible));
  manager.update(4);
  assert.equal(manager.size, 0);
  assert.equal(manager.activeLights, 0);
  assert.ok(manager.lights.every(({ light }) => light.visible && light.intensity === 0));
});

test('clear invalidates a pending dynamic import before it can create an effect', async () => {
  const { manager, created, effect } = fixture();
  let resolveImport;
  const pending = manager.load(() => new Promise(resolve => { resolveImport = resolve; }),
    { marker: true }, { position: new Vector3(), duration: 10 });
  manager.clear();
  resolveImport({ createEffect() { return effect(); } });
  assert.equal(await pending, null);
  assert.deepEqual(created, []);
});

test('clear also disposes an effect if invalidation happens during module creation', async () => {
  const { manager, created, effect } = fixture();
  const pending = manager.load(async () => ({ createEffect() { const item = effect(); manager.clear(); return item; } }),
    {}, { position: new Vector3(), duration: 10 });
  assert.equal(await pending, null);
  assert.deepEqual(created.map(item => item.disposed), [1]);
});

test('a module effect can finish early and gets disposed exactly once', () => {
  const { manager, created, effect } = fixture();
  const item = effect();
  item.update = () => false;
  manager.add(item, { position: new Vector3(), duration: 10 });
  manager.update(0.016);
  manager.update(0.016);
  assert.equal(manager.size, 0);
  assert.equal(item.disposed, 1);
  manager.dispose();
  assert.equal(created.length, 1);
});

test('manager disposal removes its shared lights from the scene', () => {
  const { scene, manager } = fixture();
  const lightNodes = [...scene.children];
  manager.dispose();
  assert.equal(scene.children.size, 0);
  assert.ok(lightNodes.every(light => light.disposed));
});
