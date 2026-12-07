import test from 'node:test';
import assert from 'node:assert/strict';
import { TAG_HEIGHT, TagSize, WorldTagSize, ScreenTagSize } from '../web/js/views/tags/TagSize.js';

function fakeSprite() {
  return { scale: { x: 1, y: 1, z: 1, set(x, y, z) { Object.assign(this, { x, y, z }); } } };
}

test('a teammate tag is a fixed size in the world', () => {
  const size = new WorldTagSize();
  assert.equal(size.sizeAttenuation, true);
  const sprite = fakeSprite();
  size.apply(sprite, 3);
  assert.deepEqual({ ...sprite.scale, set: undefined }, { x: TAG_HEIGHT * 3, y: TAG_HEIGHT, z: 1, set: undefined });
});

test('a screen-sized tag does not shrink with distance', () => {
  const size = new ScreenTagSize(0.05);
  assert.equal(size.sizeAttenuation, false);
  const sprite = fakeSprite();
  size.apply(sprite, 2);
  assert.equal(sprite.scale.x, 0.1);
  assert.equal(sprite.scale.y, 0.05);
});

test('likeWorldAt matches a teammate tag seen from that far away', () => {
  assert.equal(ScreenTagSize.likeWorldAt(4).height, TAG_HEIGHT / 4);
  assert.equal(ScreenTagSize.likeWorldAt(2, 1).height, 0.5);
});

test('the same strategy gives the same size every time: no growing, no pulsing', () => {
  const size = ScreenTagSize.likeWorldAt(5);
  const first = fakeSprite();
  const again = fakeSprite();
  size.apply(first, 4);
  size.apply(again, 4);
  assert.deepEqual([again.scale.x, again.scale.y], [first.scale.x, first.scale.y]);
});

test('a size that does not say whether it shrinks is a mistake', () => {
  assert.throws(() => new TagSize(1).sizeAttenuation, /must say/);
});
