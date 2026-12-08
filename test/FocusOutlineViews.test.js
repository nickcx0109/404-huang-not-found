import test from 'node:test';
import assert from 'node:assert/strict';
import { FocusOutlineViews } from '../web/js/views/objectives/FocusOutlineViews.js';
import { FocusMirror } from '../web/js/net/FocusMirror.js';

function fakes(extraProps = []) {
  const scene = { added: [], removed: [], add(object) { this.added.push(object); }, remove(object) { this.removed.push(object); } };
  const created = [];
  const props = { create(prop, collider, box) { created.push({ prop, collider, box }); return { of: prop.name }; } };
  const outlines = [];
  const makeOutline = options => {
    const outline = { options, disposed: 0, around(copy) { return { copy, visible: true }; }, dispose() { this.disposed++; } };
    outlines.push(outline);
    return outline;
  };
  const level = {
    objective: { focusProps: { a: { prop: 'card', scale: 3 }, b: { prop: 'door' }, c: { prop: 'door' }, d: { prop: 'missing' } } },
    props: [{ name: 'card' }, { name: 'door' }, ...extraProps],
    collider(id) { return { collider: id }; },
    collisionBox(id) { return { box: id }; },
  };
  return { scene, props, makeOutline, outlines, created, level };
}
const make = (f, source = { focus: null }, extra = {}) => new FocusOutlineViews(f.scene, f.level, source, { props: f.props, makeOutline: f.makeOutline, ...extra });
const visible = f => f.scene.added.map(shell => shell.visible);

test('one hidden shell per distinct existing prop; the scale only when the level gives one', () => {
  const f = fakes();
  make(f);
  assert.equal(f.scene.added.length, 2);
  assert.deepEqual(visible(f), [false, false]);
  assert.deepEqual(f.scene.added.map(shell => shell.copy.of), ['card', 'door']);
  assert.ok(f.scene.added.every(shell => shell.name === 'focus-outline'));
  assert.deepEqual(f.outlines.map(outline => outline.options), [{ scale: 3 }, {}]);
  assert.equal('scale' in f.outlines[1].options, false);
});

test('only the focused marker\'s prop is shown; a shared prop stays on', () => {
  const f = fakes();
  const source = { focus: null };
  const views = make(f, source);
  const [card, door] = f.scene.added;
  for (const [focus, shown] of [['a', [true, false]], ['b', [false, true]], ['c', [false, true]], ['zzz', [false, false]]]) {
    source.focus = focus;
    views.update(0.016);
    assert.deepEqual([card.visible, door.visible], shown, focus);
  }
  assert.equal(f.scene.added.length, 2, 'no extra shell for the shared prop');
});

test('an unchanged focus does not touch the shells again', () => {
  const f = fakes();
  const source = { focus: 'a' };
  const views = make(f, source);
  const card = f.scene.added[0];
  assert.equal(card.visible, true);
  card.visible = false;
  views.update(0.016);
  assert.equal(card.visible, false);
});

test('a snapshot moves a mirror\'s focus; a single-player source without apply does not throw', () => {
  const f = fakes();
  const mirror = new FocusMirror();
  const views = make(f, mirror);
  views.applySnapshot({ focus: 'b' });
  assert.equal(mirror.focus, 'b');
  views.update(0.016);
  assert.deepEqual(visible(f), [false, true]);
  const plain = make(fakes(), { focus: 'a' });
  assert.doesNotThrow(() => plain.applySnapshot({ focus: 'b' }));
  assert.doesNotThrow(() => plain.applySnapshot(undefined));
});

test('a prop with a collider passes its collider and box to the factory', () => {
  const f = fakes();
  f.level.props[1] = { name: 'door', collider: 'door_block' };
  make(f);
  const door = f.created.find(entry => entry.prop.name === 'door');
  assert.deepEqual([door.collider, door.box], [{ collider: 'door_block' }, { box: 'door_block' }]);
  const card = f.created.find(entry => entry.prop.name === 'card');
  assert.deepEqual([card.collider, card.box], [undefined, undefined]);
});

test('dispose removes both shells and disposes each outline once', () => {
  const f = fakes();
  const views = make(f);
  views.dispose();
  assert.deepEqual(f.scene.removed, f.scene.added);
  assert.deepEqual(f.outlines.map(outline => outline.disposed), [1, 1]);
});

test('strength is passed to the outline only when the level gives it', () => {
  const f = fakes();
  f.level.objective.focusProps.b = { prop: 'door', strength: 0.4 };
  make(f);
  assert.deepEqual(f.outlines.map(outline => outline.options), [{ scale: 3 }, { strength: 0.4 }]);
});

test('a beacon entry adds an upright marker that shows, hides and is disposed with the prop outline', () => {
  const f = fakes();
  f.level.objective.focusProps.a = { prop: 'card', scale: 3, beacon: true };
  const made = [];
  const makeBeacon = prop => { made.push(prop.name); return { beaconOf: prop.name }; };
  const source = { focus: null };
  const views = make(f, source, { makeBeacon });
  assert.deepEqual(made, ['card'], 'only the entry with beacon gets one');
  assert.equal(f.scene.added.length, 3);
  const beacon = f.scene.added.find(shell => shell.name === 'focus-beacon');
  const card = f.scene.added.find(shell => shell.copy?.of === 'card');
  assert.equal(beacon.copy.beaconOf, 'card');
  assert.equal(beacon.visible, false);
  assert.deepEqual(f.outlines[1].options, {}, 'the beacon is made through the same factory');
  source.focus = 'a';
  views.update(0);
  assert.deepEqual([card.visible, beacon.visible], [true, true]);
  source.focus = 'b';
  views.update(0);
  assert.deepEqual([card.visible, beacon.visible], [false, false]);
  views.dispose();
  assert.equal(f.scene.removed.length, 3);
  assert.deepEqual(f.outlines.map(outline => outline.disposed), [1, 1, 1]);
});

test('a makeBeaconOutline factory draws the beacon instead of the prop outline factory', () => {
  const f = fakes();
  f.level.objective.focusProps.a = { prop: 'card', beacon: true };
  const beaconOutlines = [];
  const makeBeaconOutline = options => {
    const outline = { options, disposed: 0, around(copy) { return { copy, visible: true }; }, dispose() { this.disposed++; } };
    beaconOutlines.push(outline);
    return outline;
  };
  const views = make(f, { focus: null }, { makeBeacon: prop => ({ beaconOf: prop.name }), makeBeaconOutline });
  assert.equal(beaconOutlines.length, 1);
  assert.equal(f.outlines.length, 2, 'card and door only');
  views.dispose();
  assert.equal(beaconOutlines[0].disposed, 1);
});

test('dispose gives back the geometry of the prop copies and the beacon it built', () => {
  const f = fakes();
  f.level.objective.focusProps.a = { prop: 'card', beacon: true };
  const geometries = [];
  const mesh = () => {
    const geometry = { disposed: 0, dispose() { this.disposed++; } };
    geometries.push(geometry);
    return { isMesh: true, geometry, userData: {}, children: [] };
  };
  f.props.create = () => ({ userData: {}, children: [mesh()] });
  const views = make(f, { focus: null }, { makeBeacon: () => mesh() });
  assert.equal(geometries.length, 3, 'card, its beacon and door');
  views.dispose();
  assert.deepEqual(geometries.map(geometry => geometry.disposed), [1, 1, 1]);
});

test('without a makeBeacon factory a beacon entry draws no beacon', () => {
  const f = fakes();
  f.level.objective.focusProps.a = { prop: 'card', beacon: true };
  make(f);
  assert.equal(f.scene.added.length, 2);
});
