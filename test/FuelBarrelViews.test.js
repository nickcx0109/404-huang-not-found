import test from 'node:test';
import assert from 'node:assert/strict';
import { FuelBarrelViews, FUEL_BARREL_PROP } from '../web/js/views/FuelBarrelViews.js';
import { ObjectiveViews } from '../web/js/play/ObjectiveViews.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';
import { FuelMirror } from '../web/js/net/FuelMirror.js';
import { ObjectiveViewGroup } from '../web/js/play/ObjectiveViewGroup.js';
import { AccessPropViews } from '../web/js/views/objectives/AccessPropViews.js';
import { FocusOutlineViews } from '../web/js/views/objectives/FocusOutlineViews.js';
import { FocusMirror } from '../web/js/net/FocusMirror.js';
import { AccessMirror } from '../web/js/net/AccessMirror.js';

/** Just enough of a THREE.Object3D for the view: it only moves, turns, scales, shows and copies. */
function fakeObject(name, x, z) {
  const object = {
    userData: { propName: name }, visible: true,
    position: { x, y: 0, z, set(px, py, pz) { this.x = px; this.y = py; this.z = pz; } },
    rotation: { y: 0.5 },
    scale: { x: 1, setScalar(value) { this.x = value; } },
    remove(child) { this.removed.push(child); },
    removed: [],
    clone: () => Object.assign(fakeObject(name, object.position.x, object.position.z), { cloned: true }),
  };
  return object;
}
function fakeRoot(children) {
  return { children, add(object) { children.push(object); }, remove(object) { children.splice(children.indexOf(object), 1); } };
}
const LEVEL = { objective: { type: 'fuel' }, markers: [
  { id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 0.8 },
  { id: 'fuel_02', type: 'fuel', x: 10, z: 0, r: 0.8 },
] };
function scene() {
  const first = fakeObject(FUEL_BARREL_PROP, 0, 0);
  const second = fakeObject(FUEL_BARREL_PROP, 10, 0);
  const desk = fakeObject('desk', 0.1, 0);
  return { first, second, desk, root: fakeRoot([desk, first, second]) };
}
const players = { p1: { x: 3, z: 4, yaw: 0 }, p2: { x: -5, z: 6, yaw: Math.PI / 2 } };
const options = { localId: 'p1', locate: id => players[id] ?? null };

test('a barrel on the ground is drawn by the prop that stands there', () => {
  const { first, second, desk, root } = scene();
  const field = FuelField.fromLevel(LEVEL);
  const views = new FuelBarrelViews(root, field, options);
  views.update(0.016);
  assert.deepEqual([first.visible, second.visible, desk.visible], [true, true, true]);
  assert.deepEqual([first.position.x, first.rotation.y, first.scale.x], [0, 0.5, 1], 'untouched');
});

test('my own barrel is not drawn; a teammate\'s is held in front of them; a spent one is gone', () => {
  const { first, second, root } = scene();
  const field = FuelField.fromLevel(LEVEL);
  const views = new FuelBarrelViews(root, field, options);
  field.barrels[0].liftBy('p1');
  field.barrels[1].liftBy('p2');
  views.update(0.016);
  assert.equal(first.visible, false);
  assert.equal(second.visible, true);
  assert.ok(Math.abs(second.position.x - (-5 - 0.42)) < 1e-9 && Math.abs(second.position.z - 6) < 1e-9, 'in front of a carrier who looks toward -X');
  assert.ok(second.position.y > 0.3 && second.scale.x < 1);
  field.barrels[1].deliver();
  views.update(0.016);
  assert.equal(second.visible, false);
  field.barrels[0].returnHome();
  views.update(0.016);
  assert.deepEqual([first.visible, first.position.x, first.position.y, first.scale.x], [true, 0, 0, 1], 'back where it stood');
});

test('a carrier nobody can place hides the barrel instead of leaving it in the air', () => {
  const { first, root } = scene();
  const field = FuelField.fromLevel(LEVEL);
  field.barrels[0].liftBy('ghost');
  new FuelBarrelViews(root, field, options);
  assert.equal(first.visible, false);
});

test('a barrel from another floor borrows a look and gives it back', () => {
  const { root } = scene();
  const mirror = FuelMirror.fromLevel(LEVEL);
  const views = new FuelBarrelViews(root, mirror, options);
  views.applySnapshot({ fuel: [{ id: 'fuel_15', state: 'carried', by: 'p2' }] });
  views.update(0.016);
  assert.equal(root.children.length, 4);
  const borrowed = root.children[3];
  assert.deepEqual([borrowed.cloned, borrowed.visible], [true, true]);
  views.applySnapshot({ fuel: [] });
  views.update(0.016);
  assert.equal(root.children.length, 3);
  views.applySnapshot({});
  views.applySnapshot(null);
});

test('dispose puts the level back exactly as it was built', () => {
  const { first, second, root } = scene();
  const field = FuelField.fromLevel(LEVEL);
  const views = new FuelBarrelViews(root, field, options);
  field.barrels[0].liftBy('p2');
  field.barrels[1].destroy();
  views.update(0.016);
  views.dispose();
  for (const object of [first, second]) assert.deepEqual([object.visible, object.position.y, object.rotation.y, object.scale.x], [true, 0, 0.5, 1]);
  assert.deepEqual([first.position.x, second.position.x, root.children.length], [0, 10, 3]);
});

test('a floor that draws no barrels still works', () => {
  const field = FuelField.fromLevel(LEVEL);
  const views = new FuelBarrelViews(fakeRoot([]), field, options);
  field.barrels[0].liftBy('p2');
  assert.doesNotThrow(() => { views.update(0.016); views.dispose(); });
});

test('ObjectiveViews builds the fuel view for a fuel level and nothing for the others', () => {
  const { root } = scene();
  const registry = ObjectiveViews.standard();
  const local = registry.create(LEVEL, { root, objective: { field: FuelField.fromLevel(LEVEL) }, ...options });
  assert.ok(local instanceof FuelBarrelViews);
  const online = registry.create(LEVEL, { root, objective: null, ...options });
  assert.ok(online.field instanceof FuelMirror);
  assert.equal(registry.create({ objective: { type: 'hold' } }, { root, objective: null, ...options }), null);
  assert.equal(registry.create({}, { root, objective: null, ...options }), null);
  assert.throws(() => registry.register('fuel', () => null), /already registered/);
});

test('ObjectiveViews builds the barrels plus the key card and elevator props for a fuel_keycard level', () => {
  const { root } = scene();
  const level = { ...LEVEL, objective: { type: 'fuel_keycard' },
    markers: [...LEVEL.markers, { id: 'card', type: 'keycard', x: 1, z: 1, r: 0.5 }] };
  const registry = ObjectiveViews.standard();
  const online = registry.create(level, { root, objective: null, ...options });
  assert.ok(online instanceof ObjectiveViewGroup);
  assert.equal(online.views.length, 2, 'no scene or props: no focus outline');
  assert.ok(online.views[0] instanceof FuelBarrelViews && online.views[1] instanceof AccessPropViews);
  assert.ok(online.views[1].source instanceof AccessMirror);
  const outline = fakeOutline();
  const outlined = ObjectiveViews.standard({ fuel: () => outline }).create(level, { root, objective: null, ...options });
  assert.equal(outlined.views[0].outline, outline, 'the barrels of a key card floor get the fuel outline');
  const local = registry.create(level, { root, objective: { field: FuelField.fromLevel(level), accessStatus: { keycard: false, open: false } }, ...options });
  assert.doesNotThrow(() => { local.update(0.016); local.applySnapshot({}); local.dispose(); });
});

test('a fuel_keycard level with focusProps, a scene and props also gets the focus outline, fed by a mirror online', () => {
  const { root } = scene();
  const level = { ...LEVEL, objective: { type: 'fuel_keycard', focusProps: { card: { prop: 'desk' } } }, props: [{ name: 'desk' }],
    collider() {}, collisionBox() {} };
  const parts = { scene: { add() {}, remove() {} }, props: { create: prop => ({ of: prop.name }) } };
  const registry = ObjectiveViews.standard({ focus: () => ({ around: copy => ({ copy }), dispose() {} }) });
  const online = registry.create(level, { root, objective: null, ...parts, ...options });
  assert.equal(online.views.length, 3);
  assert.ok(online.views[2] instanceof FocusOutlineViews);
  assert.ok(online.views[2].source instanceof FocusMirror);
  const field = FuelField.fromLevel(level);
  const objective = { field, focus: null, accessStatus: { keycard: false, open: false } };
  const local = registry.create(level, { root, objective, ...parts, ...options });
  assert.equal(local.views[2].source, objective);
  const bare = ObjectiveViews.standard().create(level, { root, objective: null, ...parts, ...options });
  assert.equal(bare.views.length, 2, 'without a focus outline factory there is no focus view');
});

/** What OutlineShell.on does to an object: hangs a copy on it. */
function fakeOutline() {
  return { made: [], disposed: 0, on(object) { const shell = { of: object }; this.made.push(shell); return shell; },
    dispose() { this.disposed++; } };
}

test('with an outline every barrel prop gets one copy, taken off again when the view goes', () => {
  const { first, second, desk, root } = scene();
  const outline = fakeOutline();
  const views = new FuelBarrelViews(root, FuelField.fromLevel(LEVEL), { ...options, outline });
  assert.deepEqual(outline.made.map(shell => shell.of), [first, second]);
  assert.equal(outline.made.some(shell => shell.of === desk), false);
  views.dispose();
  assert.deepEqual(first.removed, [outline.made[0]]);
  assert.deepEqual(second.removed, [outline.made[1]]);
  assert.equal(outline.disposed, 1);
});

test('without an outline the barrels are left exactly as the level drew them', () => {
  const { first, root } = scene();
  const views = new FuelBarrelViews(root, FuelField.fromLevel(LEVEL), options);
  views.dispose();
  assert.deepEqual(first.removed, []);
});

test('ObjectiveViews hands the outline made for the objective type to its view', () => {
  const { root } = scene();
  const outline = fakeOutline();
  const registry = ObjectiveViews.standard({ fuel: () => outline });
  const view = registry.create(LEVEL, { root, objective: { field: FuelField.fromLevel(LEVEL) }, ...options });
  assert.equal(view.outline, outline);
  assert.equal(ObjectiveViews.standard().create(LEVEL, { root, objective: null, ...options }).outline, null);
});
