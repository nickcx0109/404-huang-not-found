import test from 'node:test';
import assert from 'node:assert/strict';
import { DepotHighlight } from '../web/js/game/fuel/DepotHighlight.js';
import { FuelMirror } from '../web/js/net/FuelMirror.js';
import { FUEL_RULES } from '../web/js/game/fuel/FuelRules.js';

const SPOTS = [{ id: 'fuel_01', x: 0, z: 0 }, { id: 'fuel_02', x: 4, z: 0 }, { id: 'fuel_03', x: 8, z: 0 }];

test('it starts on and needs the rules\' number of barrels by default', () => {
  const highlight = new DepotHighlight();
  assert.equal(highlight.visible, true);
  assert.equal(highlight.required, FUEL_RULES.required);
});

test('it stays on while the depot still needs fuel and goes off once it has enough (single player field)', () => {
  const highlight = new DepotHighlight({ required: 2 });
  assert.equal(highlight.update({ barrels: [], delivered: 0 }), true);
  assert.equal(highlight.update({ barrels: [], delivered: 1 }), true);
  assert.equal(highlight.update({ barrels: [], delivered: 2 }), false);
  assert.equal(highlight.visible, false);
  assert.equal(highlight.update({ barrels: [], delivered: 3 }), false, 'more than enough is still done');
});

test('online it counts the delivered barrels the server listed', () => {
  const mirror = new FuelMirror(SPOTS);
  const highlight = new DepotHighlight({ required: 2 });
  mirror.apply([{ id: 'fuel_01', state: 'delivered' }, { id: 'fuel_02', state: 'carried', by: 'p1' }]);
  assert.equal(highlight.update(mirror), true, 'a carried barrel is not in yet');
  mirror.apply([{ id: 'fuel_02', state: 'delivered' }]);
  assert.equal(highlight.update(mirror), false);
});

test('a destroyed barrel does not count, and no field at all means nothing is in yet', () => {
  const mirror = new FuelMirror(SPOTS);
  mirror.apply([{ id: 'fuel_01', state: 'destroyed' }, { id: 'fuel_02', state: 'delivered' }]);
  assert.equal(new DepotHighlight({ required: 2 }).update(mirror), true);
  assert.equal(new DepotHighlight({ required: 1 }).update(null), true);
});
