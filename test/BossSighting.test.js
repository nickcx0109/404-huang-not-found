import test from 'node:test';
import assert from 'node:assert/strict';
import { BossSighting } from '../web/js/audio/music/logic/BossSighting.js';

const enemy = (type, alive = true) => ({ type, damageable: { alive } });

test('the boss is not seen until a living enemy of the boss type is there', () => {
  let enemies = [enemy('walker'), enemy('tank')];
  const sighting = new BossSighting(() => enemies);
  assert.equal(sighting.look(), false);
  enemies = [enemy('boss', false)];
  assert.equal(sighting.look(), false, 'a dead boss does not start it');
  enemies = [enemy('walker'), enemy('boss')];
  assert.equal(sighting.look(), true);
});

test('once seen it stays seen, after the boss falls or leaves the list', () => {
  let enemies = [enemy('boss')];
  const sighting = new BossSighting(() => enemies);
  assert.equal(sighting.look(), true);
  enemies = [];
  assert.equal(sighting.look(), true);
  assert.equal(sighting.seen, true);
});

test('the boss type can be named, and an empty or missing list is fine', () => {
  assert.equal(new BossSighting(() => [enemy('boss')], { type: 'giant' }).look(), false);
  assert.equal(new BossSighting(() => [enemy('giant')], { type: 'giant' }).look(), true);
  assert.equal(new BossSighting(() => null).look(), false);
});
