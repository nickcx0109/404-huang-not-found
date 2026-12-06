import test from 'node:test';
import assert from 'node:assert/strict';
import { StoryBeat } from '../web/js/ui/hud/logic/StoryBeat.js';

test('StoryBeat needs an id, a line key and a read function', () => {
  const read = () => true;
  assert.throws(() => new StoryBeat(), TypeError);
  assert.throws(() => new StoryBeat({ line: 'a', read }), TypeError);
  assert.throws(() => new StoryBeat({ id: '', line: 'a', read }), TypeError);
  assert.throws(() => new StoryBeat({ id: 'a', read }), TypeError);
  assert.throws(() => new StoryBeat({ id: 'a', line: '', read }), TypeError);
  assert.throws(() => new StoryBeat({ id: 'a', line: 'b' }), TypeError);
  assert.throws(() => new StoryBeat({ id: 'a', line: 'b', read: 5 }), TypeError);
  const beat = new StoryBeat({ id: 'a', line: 'b', read });
  assert.deepEqual([beat.id, beat.line, beat.read], ['a', 'b', read]);
});

test('StoryBeat.rose is true only when the value goes up', () => {
  assert.equal(StoryBeat.rose(false, true), true);
  assert.equal(StoryBeat.rose(true, true), false);
  assert.equal(StoryBeat.rose(true, false), false);
  assert.equal(StoryBeat.rose(false, false), false);
  assert.equal(StoryBeat.rose(1, 2), true);
  assert.equal(StoryBeat.rose(2, 2), false);
  assert.equal(StoryBeat.rose(2, 1), false);
});
