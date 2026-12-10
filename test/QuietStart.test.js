import test from 'node:test';
import assert from 'node:assert/strict';
import { QuietStart } from '../web/js/ui/hud/QuietStart.js';

function fakeNode() {
  const classes = new Set();
  const node = {
    hidden: false, textContent: '', children: [], className: '', classes,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name),
      toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) },
    appendChild(child) { node.children.push(child); return child; },
    remove() {},
  };
  return node;
}
const doc = { createElement: fakeNode };

test('QuietStart keeps the plain start layer away only while the run waits for its first press', () => {
  const start = new QuietStart(doc);
  assert.equal(start.blocksStart, false);
  start.sync({ state: 'lobby' });
  assert.equal(start.blocksStart, true);
  assert.equal(start.el.classes.has('is-waiting'), true);
  start.sync({ state: 'playing' });
  assert.equal(start.blocksStart, false);
  assert.equal(start.el.classes.has('is-waiting'), false);
});

test('QuietStart never shows anything', () => {
  const start = new QuietStart(doc);
  for (const state of ['lobby', 'playing', 'game-over', 'lobby']) {
    start.sync({ state });
    assert.equal(start.el.hidden, true);
    assert.equal(start.el.textContent, '');
  }
});
