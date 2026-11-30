import test from 'node:test';
import assert from 'node:assert/strict';
import { RenderQuality } from '../web/js/RenderQuality.js';

const style = {
  flashlight: { shadow: { enabled: true, mapSize: 512 } },
  post: { bloom: { enabled: true, levels: 2 } },
};

test('missing and unknown quality settings preserve the chapter palette', () => {
  for (const name of [null, 'unexpected', 'constructor']) {
    const quality = new RenderQuality(name);
    assert.equal(quality.applyTo(style), style);
    assert.equal(quality.pixelRatioCap, 1.5);
    assert.equal(quality.antialias, undefined);
  }
});

test('the three quality tiers apply rendering settings without mutating the palette', () => {
  for (const [name, cap, mapSize, levels, aa] of [
    ['low', 0.75, 0, 0, false],
    ['medium', 1, 1024, 3, undefined],
    ['high', 1.5, 2048, 4, undefined],
  ]) {
    const quality = new RenderQuality(name);
    const tuned = quality.applyTo(style);
    assert.equal(quality.pixelRatioCap, cap);
    assert.equal(quality.antialias, aa);
    assert.deepEqual(tuned.flashlight.shadow, { enabled: mapSize > 0, mapSize });
    assert.equal(tuned.post.bloom.levels, levels);
  }
  assert.equal(style.flashlight.shadow.mapSize, 512);
  assert.equal(style.post.bloom.levels, 2);
});
