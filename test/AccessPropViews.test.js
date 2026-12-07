import test from 'node:test';
import assert from 'node:assert/strict';
import { AccessPropViews, KEYCARD_PROP, ELEVATOR_DOOR_PROP } from '../web/js/views/objectives/AccessPropViews.js';
import { AccessMirror } from '../web/js/net/AccessMirror.js';

const thing = (visible = true) => ({ visible, position: { x: 0 }, scale: { x: 1 } });

function level() {
  const card = { ...thing(), userData: { propName: KEYCARD_PROP } };
  const leaves = [
    { object: thing(), shutX: -0.4, openX: -0.75, openScale: 0.2 },
    { object: thing(), shutX: 0.4, openX: 0.75, openScale: 0.2 },
  ];
  leaves.forEach(leaf => { leaf.object.position.x = leaf.shutX; });
  const access = { leaves, locked: [thing(true)], open: [thing(false), thing(false)] };
  const door = { ...thing(), userData: { propName: ELEVATOR_DOOR_PROP, access } };
  const other = { ...thing(), userData: { propName: 'ch3_desk' } };
  return { root: { children: [other, card, door] }, card, access, other };
}

test('a fresh floor shows the card, a shut door and the locked lamps', () => {
  const { root, card, access } = level();
  new AccessPropViews(root, new AccessMirror());
  assert.equal(card.visible, true);
  assert.deepEqual(access.locked.map(o => o.visible), [true]);
  assert.deepEqual(access.open.map(o => o.visible), [false, false]);
  assert.deepEqual(access.leaves.map(l => [l.object.position.x, l.object.scale.x]), [[-0.4, 1], [0.4, 1]]);
});

test('the card leaves the desk when it is taken, and nothing else is hidden', () => {
  const { root, card, other } = level();
  const mirror = new AccessMirror();
  const views = new AccessPropViews(root, mirror);
  views.applySnapshot({ access: { keycard: true, open: false } });
  views.update(0.016);
  assert.equal(card.visible, false);
  assert.equal(other.visible, true);
});

test('a snapshot reaches the mirror, and a second one with the same state changes nothing', () => {
  const { root } = level();
  const mirror = new AccessMirror();
  const views = new AccessPropViews(root, mirror);
  views.applySnapshot({ access: { keycard: true, open: true } });
  assert.deepEqual({ ...mirror.accessStatus }, { keycard: true, open: true });
  views.applySnapshot({ access: { keycard: true, open: true } });
  assert.deepEqual({ ...mirror.accessStatus }, { keycard: true, open: true });
  assert.doesNotThrow(() => { views.applySnapshot({}); views.applySnapshot(null); });
});

test('unlocking swaps the lamps at once and slides the leaves apart over the slide time', () => {
  const { root, access } = level();
  const mirror = new AccessMirror();
  const views = new AccessPropViews(root, mirror, { slideSeconds: 1 });
  mirror.apply({ keycard: true, open: true });
  views.update(0.5);
  assert.deepEqual(access.locked.map(o => o.visible), [false]);
  assert.deepEqual(access.open.map(o => o.visible), [true, true]);
  const [left, right] = access.leaves.map(l => l.object);
  assert.ok(left.position.x < -0.4 && left.position.x > -0.75, 'half way');
  assert.ok(Math.abs(left.position.x + right.position.x) < 1e-9, 'the leaves mirror each other');
  views.update(0.5);
  views.update(0.5);
  assert.deepEqual(access.leaves.map(l => [l.object.position.x, l.object.scale.x]), [[-0.75, 0.2], [0.75, 0.2]]);
});

test('a floor entered with the lift already open starts with the door open', () => {
  const { root, access } = level();
  const mirror = new AccessMirror();
  mirror.apply({ keycard: true, open: true });
  new AccessPropViews(root, mirror);
  assert.deepEqual(access.leaves.map(l => l.object.position.x), [-0.75, 0.75]);
  assert.deepEqual(access.open.map(o => o.visible), [true, true]);
});

test('a level without these props is left alone', () => {
  const root = { children: [{ ...thing(), userData: { propName: 'ch3_desk' } }, { ...thing(), userData: {} }] };
  const views = new AccessPropViews(root, new AccessMirror());
  assert.doesNotThrow(() => { views.update(0.1); views.applySnapshot({}); views.dispose(); });
});

test('dispose puts the props back as the level built them', () => {
  const { root, card, access } = level();
  const mirror = new AccessMirror();
  mirror.apply({ keycard: true, open: true });
  const views = new AccessPropViews(root, mirror);
  views.dispose();
  assert.equal(card.visible, true);
  assert.deepEqual(access.locked.map(o => o.visible), [true]);
  assert.deepEqual(access.open.map(o => o.visible), [false, false]);
  assert.deepEqual(access.leaves.map(l => [l.object.position.x, l.object.scale.x]), [[-0.4, 1], [0.4, 1]]);
});

test('the second floor has one card on the floor by its marker and one door at the lift marker', async () => {
  const { readFileSync } = await import('node:fs');
  const level = JSON.parse(readFileSync(new URL('../web/levels/ch3_2f.json', import.meta.url), 'utf8'));
  const only = name => {
    const found = level.props.filter(prop => prop.name === name);
    assert.equal(found.length, 1, name);
    return found[0];
  };
  const marker = type => level.markers.find(entry => entry.type === type);
  const card = only(KEYCARD_PROP);
  const door = only(ELEVATOR_DOOR_PROP);
  // G95: hidden on the floor behind the flipped desk, not on a desk top under the lamp.
  const under = level.colliders.find(box => Math.abs(card.x - box.x) < box.w / 2 && Math.abs(card.z - box.z) < box.d / 2);
  assert.equal(under, undefined, 'nothing solid under the card');
  assert.ok(card.y > 0 && card.y < 0.05, 'it lies on the floor');
  assert.ok(Math.hypot(card.x - marker('keycard').x, card.z - marker('keycard').z) < 1, 'within arm\'s reach of where E takes it');
  assert.ok(Math.hypot(door.x - marker('elevator').x, door.z - marker('elevator').z) <= marker('elevator').r, 'the door is where E calls the lift');
});
