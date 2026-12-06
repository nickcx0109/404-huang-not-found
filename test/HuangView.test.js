import test from 'node:test';
import assert from 'node:assert/strict';
import { HuangView, HUANG_FOLLOW } from '../web/js/views/objectives/HuangView.js';
import { HuangMirror } from '../web/js/net/HuangMirror.js';
import { ObjectiveViews } from '../web/js/play/ObjectiveViews.js';
import { ObjectiveViewGroup } from '../web/js/play/ObjectiveViewGroup.js';
import { FocusOutlineViews } from '../web/js/views/objectives/FocusOutlineViews.js';

const near = (actual, expected, message) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, (message || '') + ' expected ' + expected + ', got ' + actual);

function fakeFigure() {
  return {
    calls: [],
    place(x, z, yaw) { this.calls.push(['place', x, z, yaw]); },
    pose(pose) { this.calls.push(['pose', { ...pose }]); },
    show(visible) { this.calls.push(['show', visible]); },
    dispose() { this.calls.push(['dispose']); },
  };
}

function setup(status = {}) {
  const figure = fakeFigure();
  let made = 0;
  const source = { huangStatus: { state: 'hidden', x: 0, z: 0, yaw: 0, rise: 0, ...status } };
  const view = new HuangView(source, { figure: () => { made++; return figure; } });
  const kinds = name => figure.calls.filter(call => call[0] === name);
  return { figure, source, view, kinds, made: () => made };
}

test('the figure is made once, up front; a hidden Huang is never shown or placed', () => {
  const { view, figure, made } = setup();
  assert.equal(made(), 1);
  for (let i = 0; i < 5; i++) view.update(0.016);
  assert.deepEqual(figure.calls, []);
});

test('on first appearing he is placed exactly at the source, lying, and shown', () => {
  const { view, source, figure, kinds } = setup();
  Object.assign(source.huangStatus, { state: 'rising', x: 3, z: -4, yaw: 1.2, rise: 0 });
  view.update(0.016);
  assert.deepEqual(kinds('place'), [['place', 3, -4, 1.2]]);
  assert.ok(Math.abs(kinds('pose')[0][1].fallAngle - Math.PI / 2) < 1e-9);
  assert.deepEqual(kinds('show'), [['show', true]]);
  view.update(0.016);
  assert.equal(kinds('show').length, 1);
  assert.equal(figure.calls.length > 3, true);
});

test('the drawn position follows the source with smoothing and converges', () => {
  const { view, source, kinds } = setup({ state: 'walking', x: 0, z: 0, rise: 1 });
  view.update(0.016);
  source.huangStatus.x = 1;
  view.update(0.016);
  near(kinds('place').at(-1)[1], 0.016 * HUANG_FOLLOW);
  for (let i = 0; i < 300; i++) view.update(0.016);
  near(kinds('place').at(-1)[1], 1);
});

test('a yaw jump across the back turns the short way', () => {
  const { view, source, kinds } = setup({ state: 'walking', rise: 1, yaw: 3.1 });
  view.update(0.016);
  source.huangStatus.yaw = -3.1;
  for (let i = 0; i < 20; i++) {
    view.update(0.016);
    assert.ok(Math.abs(kinds('place').at(-1)[3]) > 3, 'never swings back through 0');
  }
});

test('hidden again hides him once, and the next appearance snaps', () => {
  const { view, source, kinds } = setup({ state: 'waiting', x: 5, z: 5, rise: 1 });
  view.update(0.016);
  source.huangStatus.state = 'hidden';
  view.update(0.016);
  view.update(0.016);
  assert.deepEqual(kinds('show'), [['show', true], ['show', false]]);
  Object.assign(source.huangStatus, { state: 'rising', x: -8, z: 2, yaw: 0, rise: 0 });
  view.update(0.016);
  assert.deepEqual(kinds('place').at(-1), ['place', -8, 2, 0]);
});

test('applySnapshot feeds a mirror, ignores a snapshot without Huang, and dispose is once', () => {
  const figure = fakeFigure();
  const mirror = new HuangMirror();
  const view = new HuangView(mirror, { figure: () => figure });
  view.applySnapshot({});
  assert.equal(mirror.huangStatus.state, 'hidden');
  view.applySnapshot({ huang: { state: 'waiting', x: 2, z: -14.4, yaw: 0, rise: 1 } });
  assert.equal(mirror.huangStatus.state, 'waiting');
  view.dispose();
  view.dispose();
  view.update(0.016);
  assert.equal(figure.calls.filter(call => call[0] === 'dispose').length, 1);
  assert.equal(figure.calls.some(call => call[0] === 'place'), false);
});

test('without a figure nothing throws', () => {
  const view = new HuangView(new HuangMirror());
  assert.doesNotThrow(() => {
    view.update(0.016);
    view.applySnapshot({ huang: { state: 'rising', x: 1, z: 1, yaw: 0, rise: 0 } });
    view.dispose();
  });
});

test('ObjectiveViews builds a HuangView for boss_rescue: a mirror online, the objective itself in single player', () => {
  const level = { objective: { type: 'boss_rescue' }, markers: [] };
  const parts = { root: { children: [] }, localId: 'p1', locate: () => null };
  const online = ObjectiveViews.standard().create(level, { ...parts, objective: null });
  assert.ok(online instanceof HuangView);
  assert.ok(online.source instanceof HuangMirror);
  const objective = { huangStatus: { state: 'hidden', x: 0, z: 0, yaw: 0, rise: 0 } };
  const local = ObjectiveViews.standard().create(level, { ...parts, objective });
  assert.equal(local.source, objective);
});

test('a boss_rescue level with focusProps, a scene, props and an outline factory also gets the focus outline', () => {
  const level = { objective: { type: 'boss_rescue', focusProps: { launch_pad: { prop: 'launch_pad' } } }, markers: [],
    props: [{ name: 'launch_pad' }], collider() {}, collisionBox() {} };
  const parts = { root: { children: [] }, localId: 'p1', locate: () => null, scene: { add() {}, remove() {} },
    props: { create: prop => ({ of: prop.name }) } };
  const registry = ObjectiveViews.standard({ focus: () => ({ around: copy => ({ copy }), dispose() {} }) });
  const group = registry.create(level, { ...parts, objective: null });
  assert.ok(group instanceof ObjectiveViewGroup);
  assert.equal(group.views.length, 2);
  assert.ok(group.views[0] instanceof HuangView && group.views[1] instanceof FocusOutlineViews);
  assert.ok(ObjectiveViews.standard().create(level, { ...parts, objective: null }) instanceof HuangView, 'no outline factory: just Huang');
});
