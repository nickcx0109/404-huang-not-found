import test from 'node:test';
import assert from 'node:assert/strict';
import { SoloHeroes } from '../web/js/game/heroes/SoloHeroes.js';
import { assignHeroes } from '../web/js/play/heroMotion.js';

test('the AIs take the heroes the person did not choose, in order', () => {
  const seats = chosen => [0, 1].map(index => SoloHeroes.ai(chosen, index));
  assert.deepEqual(seats(null), ['B', 'C']);
  assert.deepEqual(seats('A'), ['B', 'C']);
  assert.deepEqual(seats('B'), ['A', 'C']);
  assert.deepEqual(seats('C'), ['A', 'B']);
  assert.equal(SoloHeroes.ai('A', 2), null);
  assert.equal(SoloHeroes.ai(null, 5), null);
});

test('hero tags are written only once the person chose', () => {
  assert.equal(SoloHeroes.tags(null), false);
  assert.equal(SoloHeroes.tags(undefined), false);
  for (const id of ['A', 'B', 'C']) assert.equal(SoloHeroes.tags(id), true);
});

test('not chosen looks exactly like the seat-order looks of today', () => {
  const looks = assignHeroes([{ id: 'me' }, { id: 'p2' }, { id: 'p3' }]);
  assert.equal(looks.get('p2').id, SoloHeroes.ai(null, 0));
  assert.equal(looks.get('p3').id, SoloHeroes.ai(null, 1));
});
