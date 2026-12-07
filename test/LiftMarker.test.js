import test from 'node:test';
import assert from 'node:assert/strict';
import { LiftMarker } from '../web/js/game/fuel/LiftMarker.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';
import { FuelMirror } from '../web/js/net/FuelMirror.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

const LEVEL = { markers: [
  { id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 0.8 },
  { id: 'fuel_02', type: 'fuel', x: 4, z: 0, r: 0.8 },
  { id: 'lift', type: 'objective', x: 8, z: 0, r: 1.6 },
] };
const spot = { x: 8, z: 0 };
const NOT_CARRYING = { carrying: false, delivered: 0 };

test('it hangs above the lift spot and shows while the lift needs fuel', () => {
  const marker = new LiftMarker({ spot, height: 3, required: 2 });
  assert.deepEqual({ ...marker.spot }, { x: 8, y: 3, z: 0 });
  marker.update({ x: 0, z: 0 }, { carrying: false, delivered: 1 });
  assert.equal(marker.visible, true);
});

test('it is gone once the lift has all it needs', () => {
  const marker = new LiftMarker({ spot, required: 2 });
  marker.update({ x: 0, z: 0 }, { carrying: false, delivered: 2 });
  assert.equal(marker.visible, false);
});

test('the distance is the ground distance in whole metres', () => {
  const marker = new LiftMarker({ spot });
  marker.update({ x: 5, z: 4 }, NOT_CARRYING); // 3-4-5 triangle: 8-5=3, 4
  assert.equal(marker.distance, 5);
  marker.update({ x: 8, z: 0.4 }, NOT_CARRYING);
  assert.equal(marker.distance, 0);
});

test('it is emphasised only while the player carries a barrel', () => {
  const marker = new LiftMarker({ spot });
  assert.equal(marker.update({ x: 0, z: 0 }, { carrying: true, delivered: 0 }).emphasis, 1);
  assert.equal(marker.update({ x: 0, z: 0 }, NOT_CARRYING).emphasis, 0);
});

test('the text is the translated sign followed by the distance', () => {
  const marker = new LiftMarker({ spot }).update({ x: 0, z: 0 }, NOT_CARRYING);
  const lookup = dictionary => (key, params = {}) => dictionary[key].replace(/\{(\w+)\}/g, (m, name) => params[name]);
  assert.equal(marker.text(lookup(zhTW)), '貨梯：把燃料桶送到這裡  8 公尺');
  assert.equal(marker.text(lookup(en)), 'Freight lift: bring fuel barrels here  8 m');
});

test('carrying a barrel changes only the emphasis, never the words', () => {
  const t = (key, params = {}) => key + (params.metres ?? '');
  const marker = new LiftMarker({ spot });
  const empty = marker.update({ x: 0, z: 0 }, NOT_CARRYING).text(t);
  const carrying = marker.update({ x: 0, z: 0 }, { carrying: true, delivered: 0 }).text(t);
  assert.equal(carrying, empty);
});

test('readField follows a single-player field: carrying and the whole chapter\'s deliveries', () => {
  const field = FuelField.fromLevel(LEVEL, { depot: 'lift' });
  assert.deepEqual(LiftMarker.readField(field, 'p1'), { carrying: false, delivered: 0 });
  field.barrels[0].liftBy('p1');
  assert.deepEqual(LiftMarker.readField(field, 'p1'), { carrying: true, delivered: 0 });
  assert.equal(LiftMarker.readField(field, 'p2').carrying, false);
  field._delivered.add('other_floor_1');
  assert.equal(LiftMarker.readField(field, 'p1').delivered, 1);
});

test('readField follows an online mirror: it counts the delivered barrels it lists', () => {
  const mirror = FuelMirror.fromLevel(LEVEL);
  mirror.apply([{ id: 'fuel_01', state: 'carried', by: 'p1' }, { id: 'fuel_02', state: 'delivered' }]);
  assert.deepEqual(LiftMarker.readField(mirror, 'p1'), { carrying: true, delivered: 1 });
  assert.equal(LiftMarker.readField(mirror, 'p2').carrying, false);
});

test('readField on nothing says there is nothing', () => {
  assert.deepEqual(LiftMarker.readField(null, 'p1'), { carrying: false, delivered: 0 });
});
