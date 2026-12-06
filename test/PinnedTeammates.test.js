import test from 'node:test';
import assert from 'node:assert/strict';
import { PinnedTeammates } from '../web/js/ui/hud/logic/PinnedTeammates.js';

test('only a pinned teammate who is still standing needs help', () => {
  assert.equal(PinnedTeammates.needsHelp({ name: 'ANN', pinned: true, down: false }), true);
  assert.equal(PinnedTeammates.needsHelp({ name: 'ANN', pinned: false }), false);
  assert.equal(PinnedTeammates.needsHelp({ name: 'ANN' }), false);
  assert.equal(PinnedTeammates.needsHelp({ name: 'ANN', pinned: true, down: true }), false, 'down: the DOWN state takes over');
  assert.equal(PinnedTeammates.needsHelp(null), false);
});

test('names lists every pinned teammate in team order', () => {
  const mates = [
    { name: 'ANN', pinned: true, down: false },
    { name: 'BO', pinned: false, down: false },
    { name: 'CY', pinned: true, down: false },
    { name: 'DEE', pinned: true, down: true },
  ];
  assert.deepEqual(PinnedTeammates.names(mates), ['ANN', 'CY']);
  assert.deepEqual(PinnedTeammates.names([]), []);
  assert.deepEqual(PinnedTeammates.names(undefined), []);
});

test('names reuses the array it is given and shrinks it when people are freed', () => {
  const out = ['stale', 'stale', 'stale'];
  const mates = [{ name: 'ANN', pinned: true }, { name: 'BO', pinned: false }];
  assert.equal(PinnedTeammates.names(mates, out), out);
  assert.deepEqual(out, ['ANN']);
  mates[0].pinned = false;
  PinnedTeammates.names(mates, out);
  assert.deepEqual(out, []);
});
