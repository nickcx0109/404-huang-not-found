import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const text = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const palette = JSON.parse(text('../art/style/chapters/ch1.json'));
const weather = text('../web/js/props/ch1/Weather.js');
const number = (block, key) => Number(new RegExp(block + ' = \\{[^}]*\\b' + key + ': ([0-9.]+)').exec(weather)[1]);

test('the far ridge stays inside what the camera can see through the fog', () => {
  // Atmosphere pulls the far plane in to sqrt(ln 100) / density; anything beyond is clipped.
  const far = Math.sqrt(Math.log(100)) / palette.fog.density;
  const radius = number('RIDGE', 'radius');
  const top = number('RIDGE', 'height') - number('RIDGE', 'sunk');
  assert.ok(Math.hypot(radius, top) < far, 'the top rim of the ring is nearer than ' + far.toFixed(1) + ' m');
  assert.ok(radius > far * 0.7, 'and far enough to stand behind the trees');
});

test('the banks of mist are gone before they wrap around the camera', () => {
  const half = number('BANKS', 'box') / 2;
  const [, fadeEnd] = /1 - smoothstep\(([0-9.]+), ([0-9.]+), dist\)/.exec(weather).slice(1).map(Number);
  assert.ok(fadeEnd <= half, 'faded out at ' + fadeEnd + ' m, wrapping at ' + half + ' m');
  assert.ok(number('BANKS', 'count') <= 20, 'one mesh, a handful of quads');
});

test('mist banks and the far sky are faint and drawn: colours in the palette, no lights', () => {
  for (const key of ['ch1FogBank', 'ch1Sky']) {
    const spec = palette.greybox[key];
    assert.equal(typeof spec.color, 'string', key);
    assert.ok(spec.intensity > 0 && spec.intensity <= 2, key);
    assert.equal(spec.light, undefined, key);
  }
  assert.equal(palette.moon.intensity, 0, 'the paler sky is not a moon: the four lights stay as they were');
});
