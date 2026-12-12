import test from 'node:test';
import assert from 'node:assert/strict';
import { PropSet } from '../web/js/props/PropSet.js';
import { PropSetCatalog, PropSetError } from '../web/js/props/PropSetCatalog.js';

function propSet(id) {
  return class extends PropSet {
    static id = id;
    static builders = { [id + '_prop']: () => ({}) };
  };
}

/** A fake factory class that records which sets were registered with it. */
function factoryClass() {
  return { names: [], registerSet(name) { this.names.push(name); } };
}

/** A catalog of a, b, c whose loaders count how often each is imported. */
function countingCatalog(ids = ['a', 'b', 'c']) {
  const loads = [];
  const catalog = new PropSetCatalog(ids.map((id) => ({
    id,
    load: async () => { loads.push(id); return propSet(id); },
  })));
  return { catalog, loads };
}

test('standard catalog lists the five shipped sets in their registration order', () => {
  assert.deepEqual(PropSetCatalog.standard().ids(), ['common', 'ch1', 'ch2', 'ch3', 'ch3_access']);
});

test('resolve keeps catalog order, drops repeats and means "all" when a level does not say', () => {
  const { catalog } = countingCatalog();
  assert.deepEqual(catalog.resolve(['c', 'a', 'c']), ['a', 'c']);
  assert.deepEqual(catalog.resolve(null), ['a', 'b', 'c']);
  assert.deepEqual(catalog.resolve(undefined), ['a', 'b', 'c']);
  assert.deepEqual(catalog.resolve([]), []);
});

test('install imports and registers only the sets the level lists, in catalog order', async () => {
  const { catalog, loads } = countingCatalog();
  const factory = factoryClass();
  const used = await catalog.install(factory, ['c', 'a'], 'demo');
  assert.deepEqual(used, ['a', 'c']);
  assert.deepEqual(loads.sort(), ['a', 'c'], 'b is never imported');
  assert.deepEqual(factory.names, ['a', 'c']);
});

test('install is idempotent per factory class and independent between factory classes', async () => {
  const { catalog, loads } = countingCatalog();
  const first = factoryClass();
  const second = factoryClass();
  await catalog.install(first, ['a']);
  await catalog.install(first, ['a', 'b']);
  assert.deepEqual(first.names, ['a', 'b'], 'a is not registered twice');
  assert.deepEqual(loads, ['a', 'b']);
  await catalog.install(second, ['a']);
  assert.deepEqual(second.names, ['a']);
});

test('an unknown set id is a clear error that names the level, the id and the known sets', async () => {
  const { catalog } = countingCatalog();
  const factory = factoryClass();
  await assert.rejects(
    catalog.install(factory, ['a', 'ch9'], 'ch2'),
    (error) => {
      assert.ok(error instanceof PropSetError);
      assert.equal(error.id, 'ch9');
      assert.equal(error.level, 'ch2');
      assert.match(error.message, /Level "ch2" needs prop set "ch9", which is not registered/);
      assert.match(error.message, /Known prop sets: a, b, c/);
      return true;
    }
  );
  assert.deepEqual(factory.names, [], 'nothing is registered when the request is bad');
});

test('a set whose module fails to load is reported with its id and the cause', async () => {
  const boom = new Error('404 Props.js');
  const catalog = new PropSetCatalog([{ id: 'ch1', load: async () => { throw boom; } }]);
  await assert.rejects(catalog.install(factoryClass(), ['ch1'], 'ch1'), (error) => {
    assert.ok(error instanceof PropSetError);
    assert.equal(error.id, 'ch1');
    assert.equal(error.cause, boom);
    assert.match(error.message, /Prop set "ch1" failed to load: 404 Props\.js/);
    return true;
  });
});

test('a loader that returns the wrong thing is rejected', async () => {
  const wrongId = new PropSetCatalog([{ id: 'ch1', load: async () => propSet('ch2') }]);
  await assert.rejects(wrongId.install(factoryClass(), ['ch1']), /did not load as a PropSet with that id/);
  const notASet = new PropSetCatalog([{ id: 'ch1', load: async () => undefined }]);
  await assert.rejects(notASet.install(factoryClass(), ['ch1']), PropSetError);
});

test('a catalog refuses the same id twice', () => {
  const entry = { id: 'a', load: async () => propSet('a') };
  assert.throws(() => new PropSetCatalog([entry, entry]), TypeError);
});
