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
const make = (f, source = { focus: null }) => new FocusOutlineViews(f.scene, f.level, source, { props: f.props, makeOutline: f.makeOutline });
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
