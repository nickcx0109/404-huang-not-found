import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = path => JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'));

test('every chapter 3 floor names a palette block that has its own file', () => {
  for (const name of ['ch3', 'ch3_2f', 'ch3_roof']) {
    const palette = read(`web/levels/${name}.json`).palette;
    assert.ok(existsSync(new URL(`../art/style/chapters/${palette}.json`, import.meta.url)), `${name} -> ${palette}`);
  }
  assert.equal(read('web/levels/ch3_2f.json').palette, 'ch3_2f');
});

test('the chapter 3 blocks build on each other and stay as bright as measured against chapter 1 (S11)', () => {
  const ch1 = read('art/style/chapters/ch1.json');
  const ch3 = read('art/style/chapters/ch3.json');
  assert.equal(read('art/style/chapters/ch3_2f.json').extends, 'ch3');
  assert.equal(read('art/style/chapters/ch3_roof.json').extends, 'ch3');
  // Not a brightness test (that is measured on screenshots, tools/art/shots.mjs); it only keeps the lifted values from being undone by accident.
  assert.ok(ch3.post.exposure >= ch1.post.exposure, 'exposure');
  assert.ok(ch3.hemisphere.intensity >= 2 * ch1.hemisphere.intensity, 'hemisphere light');
  assert.ok(read('art/style/chapters/ch3_2f.json').hemisphere.intensity > ch3.hemisphere.intensity, 'upper floor lifted');
});
