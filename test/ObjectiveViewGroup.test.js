import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectiveViewGroup } from '../web/js/play/ObjectiveViewGroup.js';

test('every call goes to each view; nulls and views without applySnapshot are skipped', () => {
  const calls = [];
  const full = name => ({
    update: dt => calls.push([name, 'update', dt]),
    applySnapshot: snapshot => calls.push([name, 'snapshot', snapshot]),
    dispose: () => calls.push([name, 'dispose']),
  });
  const partial = { update: dt => calls.push(['partial', 'update', dt]), dispose: () => calls.push(['partial', 'dispose']) };
  const group = new ObjectiveViewGroup([full('a'), null, partial, full('b')]);
  assert.equal(group.views.length, 3);
  group.update(0.5);
  group.applySnapshot({ x: 1 });
  group.dispose();
  assert.deepEqual(calls, [
    ['a', 'update', 0.5], ['partial', 'update', 0.5], ['b', 'update', 0.5],
    ['a', 'snapshot', { x: 1 }], ['b', 'snapshot', { x: 1 }],
    ['a', 'dispose'], ['partial', 'dispose'], ['b', 'dispose'],
  ]);
});
