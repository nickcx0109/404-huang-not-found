import test from 'node:test';
import assert from 'node:assert/strict';
import { PropCopy } from '../web/js/views/outline/PropCopy.js';

const geometry = () => ({ disposed: 0, dispose() { this.disposed++; } });
function node({ mesh = false, geo = null, model = false, children = [] } = {}) {
  const object = { isMesh: mesh, geometry: geo, userData: model ? { model: true } : {}, children };
  object.traverse = visit => {
    visit(object);
    for (const child of children) child.traverse(visit);
  };
  return object;
}

test('a built prop gives back the geometry of every mesh it holds, each geometry once', () => {
  const shared = geometry();
  const own = geometry();
  const copy = node({ children: [node({ mesh: true, geo: shared }), node({ mesh: true, geo: shared }), node({ mesh: true, geo: own })] });
  PropCopy.release(copy);
  assert.deepEqual([shared.disposed, own.disposed], [1, 1]);
});

test('a model keeps its geometry: ModelLibrary shares it with every other copy of the model', () => {
  const part = geometry();
  const extra = geometry();
  PropCopy.release(node({ model: true, children: [node({ mesh: true, geo: part }), node({ children: [node({ mesh: true, geo: extra })] })] }));
  assert.deepEqual([part.disposed, extra.disposed], [0, 0]);
});

test('a model inside a built prop keeps its geometry, the rest of the prop does not', () => {
  const part = geometry();
  const own = geometry();
  PropCopy.release(node({ children: [node({ model: true, children: [node({ mesh: true, geo: part })] }), node({ mesh: true, geo: own })] }));
  assert.deepEqual([part.disposed, own.disposed], [0, 1]);
});

test('nothing to give back: null, a plain object, a mesh without geometry', () => {
  assert.doesNotThrow(() => PropCopy.release(null));
  assert.doesNotThrow(() => PropCopy.release({ of: 'card' }));
  assert.doesNotThrow(() => PropCopy.release(node({ mesh: true })));
});
