import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PickupModelLibrary, pickupPlacement } from '../web/js/views/pickups/PickupModelLibrary.js';

test('placement centres the footprint and rests the lowest point above the floor', () => {
  const placement = pickupPlacement({
    min: { x: -0.2, y: -0.1, z: -0.6 },
    max: { x: 0.1, y: 0.15, z: 0.2 },
  }, 1.2, 0.025);
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10);
  near(placement.scale, 1.5);
  near(placement.x, 0.075);
  near(placement.y - 0.1 * placement.scale, 0.025);
  near(placement.z, 0.3);
  near(placement.width, 0.45);
  near(placement.depth, 1.2);
});

test('placement can fit a model whose longest dimension lies across X', () => {
  const placement = pickupPlacement({
    min: { x: -2, y: -1, z: -1 },
    max: { x: 2, y: 1, z: 1 },
  }, 1, 0);
  assert.equal(placement.width, 1);
  assert.equal(placement.depth, 0.5);
  assert.equal(placement.y, 0.25);
});

test('the library shares one template per id and releases each loaded template once', async () => {
  const builds = [];
  const releases = [];
  const library = new PickupModelLibrary(id => {
    builds.push(id);
    return id === 'unknown' ? null : { id };
  }, template => releases.push(template.id));

  const rifle = library.get('rifle');
  assert.equal(library.get('rifle'), rifle);
  assert.deepEqual(await rifle, { id: 'rifle' });
  await library.get('bandage');
  assert.equal(await library.get('unknown'), null);
  assert.deepEqual(builds, ['rifle', 'bandage', 'unknown']);

  library.dispose();
  library.dispose();
  assert.equal(await library.get('rifle'), null);
  assert.deepEqual(releases, ['rifle', 'bandage']);
});

test('models completed after disposal are released without reaching a view', async () => {
  let finish;
  const releases = [];
  const library = new PickupModelLibrary(() => new Promise(resolve => { finish = resolve; }),
    template => releases.push(template));
  const pending = library.get('molotov');
  await Promise.resolve();
  library.dispose();
  const template = { id: 'molotov' };
  finish(template);
  assert.equal(await pending, null);
  assert.deepEqual(releases, [template]);
});
