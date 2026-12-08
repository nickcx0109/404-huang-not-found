import test from 'node:test';
import assert from 'node:assert/strict';
import { DepotOutlineView } from '../web/js/views/objectives/DepotOutlineView.js';
import { ObjectiveViews } from '../web/js/play/ObjectiveViews.js';
import { ObjectiveViewGroup } from '../web/js/play/ObjectiveViewGroup.js';
import { FuelBarrelViews } from '../web/js/views/FuelBarrelViews.js';
import { FuelMirror } from '../web/js/net/FuelMirror.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';

function fakes(objective = { type: 'fuel_keycard', required: 2, depotProp: 'lift_car' }) {
  const scene = { added: [], removed: [], add(object) { this.added.push(object); }, remove(object) { this.removed.push(object); } };
  const created = [];
  const props = { create(prop, collider, box) { created.push({ prop, collider, box }); return { of: prop.name }; } };
  const outlines = [];
  const makeOutline = (...args) => {
    const outline = { args, disposed: 0, around(copy) { return { copy, visible: true }; }, dispose() { this.disposed++; } };
    outlines.push(outline);
    return outline;
  };
  const level = {
    objective,
    markers: [{ id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 0.8 }, { id: 'fuel_02', type: 'fuel', x: 4, z: 0, r: 0.8 },
      { id: 'lift', type: 'objective', x: 8, z: 0, r: 1.6 }],
    props: [{ name: 'lift_car', collider: 'lift_box' }, { name: 'desk' }],
    collider(id) { return { collider: id }; },
    collisionBox(id) { return { box: id }; },
  };
  return { scene, props, makeOutline, outlines, created, level };
}

test('it outlines a fresh copy of the level\'s depot prop, with its collider, and shows it while fuel is needed', () => {
  const f = fakes();
  const view = DepotOutlineView.create(f.scene, f.level, new FuelMirror(f.level.markers.filter(m => m.type === 'fuel')),
    { props: f.props, makeOutline: f.makeOutline });
  assert.ok(view);
  assert.equal(f.created.length, 1);
  assert.deepEqual(f.created[0], { prop: f.level.props[0], collider: { collider: 'lift_box' }, box: { box: 'lift_box' } });
  assert.equal(f.outlines.length, 1);
  assert.deepEqual(f.outlines[0].args, [], 'the depot outline takes no options');
  assert.equal(f.scene.added.length, 1);
  assert.equal(f.scene.added[0].name, 'depot-outline');
  assert.equal(f.scene.added[0].visible, true);
});

test('dispose gives back the geometry of the prop copy it built', () => {
  const f = fakes();
  const geometry = { disposed: 0, dispose() { this.disposed++; } };
  f.props.create = () => ({ userData: {}, children: [{ isMesh: true, geometry, userData: {}, children: [] }] });
  const view = DepotOutlineView.create(f.scene, f.level, new FuelMirror(f.level.markers.filter(m => m.type === 'fuel')),
    { props: f.props, makeOutline: f.makeOutline });
  view.dispose();
  assert.equal(geometry.disposed, 1);
});

test('it goes away once the depot has the level\'s required fuel, and follows the server online', () => {
  const f = fakes();
  const mirror = new FuelMirror(f.level.markers.filter(m => m.type === 'fuel'));
  const view = DepotOutlineView.create(f.scene, f.level, mirror, { props: f.props, makeOutline: f.makeOutline });
  const shell = f.scene.added[0];
  view.applySnapshot({ fuel: [{ id: 'fuel_01', state: 'delivered' }] });
  view.update(0.016);
  assert.equal(shell.visible, true, 'one of two');
  view.applySnapshot({});
  view.applySnapshot({ fuel: [{ id: 'fuel_01', state: 'delivered' }, { id: 'fuel_02', state: 'delivered' }] });
  view.update(0.016);
  assert.equal(shell.visible, false);
});

test('online it goes away when the server counts the lift full, even with fewer delivered barrels on this floor\'s list', () => {
  const f = fakes();
  const mirror = new FuelMirror(f.level.markers.filter(m => m.type === 'fuel'));
  const view = DepotOutlineView.create(f.scene, f.level, mirror, { props: f.props, makeOutline: f.makeOutline });
  // fuel_15 came from upstairs and was loaded on an earlier visit: this floor's list no longer has it.
  view.applySnapshot({ fuel: [{ id: 'fuel_01', state: 'delivered' }], tally: { label: 'tally.fuel', count: 2, target: 2 } });
  view.update(0.016);
  assert.equal(f.scene.added[0].visible, false);
});

test('single player reads the objective\'s own field', () => {
  const f = fakes();
  const field = { barrels: [], delivered: 0 };
  const view = DepotOutlineView.create(f.scene, f.level, field, { props: f.props, makeOutline: f.makeOutline });
  field.delivered = 2;
  view.update(0.016);
  assert.equal(f.scene.added[0].visible, false);
  assert.doesNotThrow(() => view.applySnapshot({ fuel: [] }), 'a field without apply ignores snapshots');
});

test('dispose removes the shell and frees the outline', () => {
  const f = fakes();
  const view = DepotOutlineView.create(f.scene, f.level, { barrels: [] }, { props: f.props, makeOutline: f.makeOutline });
  view.dispose();
  assert.deepEqual(f.scene.removed, f.scene.added);
  assert.equal(f.outlines[0].disposed, 1);
});

test('no view without a depot prop, a prop the level has, or the parts to draw it', () => {
  const parts = f => ({ props: f.props, makeOutline: f.makeOutline });
  const none = fakes({ type: 'fuel' });
  assert.equal(DepotOutlineView.create(none.scene, none.level, { barrels: [] }, parts(none)), null);
  const missing = fakes({ type: 'fuel', depotProp: 'nowhere' });
  assert.equal(DepotOutlineView.create(missing.scene, missing.level, { barrels: [] }, parts(missing)), null);
  const f = fakes();
  assert.equal(DepotOutlineView.create(f.scene, f.level, { barrels: [] }, { props: f.props, makeOutline: null }), null);
  assert.equal(f.scene.added.length + none.scene.added.length + missing.scene.added.length, 0);
});

/** Just enough of a built level for FuelBarrelViews: no barrels to find. */
const root = () => ({ children: [], add() {}, remove() {} });
const OPTIONS = { localId: 'p1', locate: () => null };

test('ObjectiveViews adds the depot outline on a fuel_keycard floor that names one, fed by a mirror online', () => {
  const f = fakes();
  const parts = { root: root(), scene: f.scene, props: f.props, ...OPTIONS };
  const registry = ObjectiveViews.standard({ depot: f.makeOutline });
  const online = registry.create(f.level, { ...parts, objective: null });
  assert.ok(online instanceof ObjectiveViewGroup);
  const depot = online.views.at(-1);
  assert.ok(depot instanceof DepotOutlineView);
  assert.ok(depot.field instanceof FuelMirror);
  const field = FuelField.fromLevel(f.level);
  const local = registry.create(f.level, { ...parts, objective: { field, accessStatus: { keycard: false, open: false } } });
  assert.equal(local.views.at(-1).field, field);
  const bare = ObjectiveViews.standard().create(f.level, { ...parts, objective: null });
  assert.ok(!bare.views.some(view => view instanceof DepotOutlineView), 'no depot factory: no depot outline');
});

test('a plain fuel floor gets the barrels and the depot outline, and only the barrels without a depot prop', () => {
  const f = fakes({ type: 'fuel', required: 2, depotProp: 'lift_car' });
  const parts = { root: root(), scene: f.scene, props: f.props, objective: null, ...OPTIONS };
  const registry = ObjectiveViews.standard({ depot: f.makeOutline });
  const group = registry.create(f.level, parts);
  assert.ok(group instanceof ObjectiveViewGroup);
  assert.ok(group.views[0] instanceof FuelBarrelViews && group.views[1] instanceof DepotOutlineView);
  const plain = fakes({ type: 'fuel' });
  assert.ok(registry.create(plain.level, { ...parts, scene: plain.scene }) instanceof FuelBarrelViews);
});
