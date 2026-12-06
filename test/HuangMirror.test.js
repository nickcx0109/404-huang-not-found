import test from 'node:test';
import assert from 'node:assert/strict';
import { HuangMirror } from '../web/js/net/HuangMirror.js';

const record = { state: 'walking', x: 3.5, z: -9.25, yaw: -1.571, rise: 1 };

test('starts hidden at the origin', () => {
  const mirror = new HuangMirror();
  assert.deepEqual(mirror.huangStatus, { state: 'hidden', x: 0, z: 0, yaw: 0, rise: 0 });
  assert.equal(mirror.huangStatus, mirror.huangStatus);
});

test('a good record is copied, and the same record again changes nothing', () => {
  const mirror = new HuangMirror();
  assert.equal(mirror.apply(record), true);
  assert.deepEqual(mirror.huangStatus, record);
  assert.notEqual(mirror.huangStatus, record);
  assert.equal(mirror.apply({ ...record }), false);
  assert.equal(mirror.apply({ ...record, rise: 0.5, state: 'rising' }), true);
});

test('a bad record changes nothing', () => {
  const mirror = new HuangMirror();
  mirror.apply(record);
  const bad = [null, undefined, 'walking', {}, { ...record, state: 'flying' }, { ...record, x: NaN },
    { ...record, z: '1' }, { state: 'walking', x: 1, z: 1, yaw: 0 }];
  for (const value of bad) assert.equal(mirror.apply(value), false);
  assert.deepEqual(mirror.huangStatus, record);
});
