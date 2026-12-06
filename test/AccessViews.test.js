import test from 'node:test';
import assert from 'node:assert/strict';
import { AccessViews, CARD_COLOR, LOCKED_COLOR, OPEN_COLOR } from '../web/js/views/objectives/AccessViews.js';
import { AccessMirror } from '../web/js/net/AccessMirror.js';

const LEVEL = { markers: [
  { id: 'card', type: 'keycard', x: 11.6, z: -3, r: 0.5 },
  { id: 'elev', type: 'elevator', x: -12.7, z: -47.3, r: 1 },
] };

function fakeBeacons() {
  const log = [];
  const factory = capacity => {
    log.push(['capacity', capacity]);
    return {
      add: (position, options) => { log.push(['add', position.id, options]); return log.filter(entry => entry[0] === 'add').length - 1; },
      setColor: (index, color) => log.push(['setColor', index, color]),
      setLit: (index, lit) => log.push(['setLit', index, lit]),
      dispose: () => log.push(['dispose']),
    };
  };
  return { log, factory };
}
const named = (log, name) => log.filter(entry => entry[0] === name);

test('both spots get a beacon with their own colour and height', () => {
  const { log, factory } = fakeBeacons();
  new AccessViews(LEVEL, new AccessMirror(), { beacons: factory });
  assert.deepEqual(named(log, 'capacity'), [['capacity', 2]]);
  assert.deepEqual(named(log, 'add'), [
    ['add', 'card', { color: CARD_COLOR, height: 1.05, lit: true }],
    ['add', 'elev', { color: LOCKED_COLOR, height: 1.6, lit: true }],
  ]);
});

test('the card glow goes out once the card is taken', () => {
  const { log, factory } = fakeBeacons();
  const mirror = new AccessMirror();
  const views = new AccessViews(LEVEL, mirror, { beacons: factory });
  views.update(0.016);
  assert.deepEqual(named(log, 'setLit').at(-1), ['setLit', 0, true]);
  mirror.apply({ keycard: true, open: false });
  views.update(0.016);
  assert.deepEqual(named(log, 'setLit').at(-1), ['setLit', 0, false]);
});

test('the elevator turns to the open colour once and is not set again every frame', () => {
  const { log, factory } = fakeBeacons();
  const mirror = new AccessMirror();
  const views = new AccessViews(LEVEL, mirror, { beacons: factory });
  views.update(0.016);
  assert.equal(named(log, 'setColor').length, 0);
  mirror.apply({ keycard: true, open: true });
  views.update(0.016);
  views.update(0.016);
  assert.deepEqual(named(log, 'setColor'), [['setColor', 1, OPEN_COLOR]]);
});

test('a snapshot reaches the mirror', () => {
  const mirror = new AccessMirror();
  const views = new AccessViews(LEVEL, mirror, { beacons: fakeBeacons().factory });
  views.applySnapshot({ access: { keycard: true, open: false } });
  assert.equal(mirror.accessStatus.keycard, true);
  assert.doesNotThrow(() => views.applySnapshot({}));
  assert.doesNotThrow(() => views.applySnapshot(null));
});

test('a single player source without apply is fine', () => {
  const source = { accessStatus: { keycard: false, open: false } };
  const views = new AccessViews(LEVEL, source, { beacons: fakeBeacons().factory });
  assert.doesNotThrow(() => { views.applySnapshot({ access: { keycard: true, open: true } }); views.update(0); });
});

test('without a factory, or without markers, nothing is drawn and nothing throws', () => {
  const none = new AccessViews(LEVEL, new AccessMirror());
  assert.doesNotThrow(() => { none.update(0.016); none.applySnapshot({}); none.dispose(); });
  const { log, factory } = fakeBeacons();
  const bare = new AccessViews({ markers: [] }, new AccessMirror(), { beacons: factory });
  bare.update(0.016);
  bare.dispose();
  assert.deepEqual(log, []);
});

test('dispose disposes the beacons', () => {
  const { log, factory } = fakeBeacons();
  new AccessViews(LEVEL, new AccessMirror(), { beacons: factory }).dispose();
  assert.equal(named(log, 'dispose').length, 1);
});
