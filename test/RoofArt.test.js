import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const roof = json('../web/levels/ch3_roof.json');
const palette = json('../art/style/chapters/ch3.json');
const lights = roof.props.filter(prop => prop.name === 'ch3_searchlight');
const rocket = roof.colliders.find(box => box.id === 'rocket');

test('the roof has searchlights standing clear of every collider', () => {
  assert.ok(lights.length >= 2);
  for (const light of lights) {
    for (const box of roof.colliders) {
      const clear = Math.abs(light.x - box.x) > box.w / 2 + 0.45 || Math.abs(light.z - box.z) > box.d / 2 + 0.45;
      assert.ok(clear, 'searchlight at ' + light.x + ',' + light.z + ' stands in ' + (box.id ?? 'a collider'));
    }
  }
});

test('every searchlight faces the rocket and is near enough for its beam to reach it', () => {
  for (const light of lights) {
    const dx = rocket.x - light.x;
    const dz = rocket.z - light.z;
    const turn = light.rotY * Math.PI / 180;
    const facing = (-Math.sin(turn) * dx - Math.cos(turn) * dz) / Math.hypot(dx, dz);
    assert.ok(facing > 0.99, 'aimed at the rocket');
    assert.ok(Math.hypot(dx, dz) > 9 && Math.hypot(dx, dz) < 15, 'between 9 and 15 m away');
  }
});

test('the searchlights are drawn, not cast: the palette gives them a glow, a beam and a wash but no light', () => {
  const spec = palette.greybox.ch3Searchlight;
  assert.equal(typeof spec.color, 'string');
  assert.ok(spec.intensity > 1, 'the lens feeds the bloom');
  assert.ok(spec.beam > 0 && spec.beam < 0.5, 'a faint beam');
  assert.ok(spec.wash > 0 && spec.wash < 1);
  assert.equal(spec.light, undefined);
  for (const key of ['ch3RocketBand', 'ch3Beacon']) assert.ok(palette.greybox[key], key);
});

test('the rocket and the pad keep their place and their colliders', () => {
  assert.deepEqual({ x: rocket.x, z: rocket.z, w: rocket.w, d: rocket.d, h: rocket.h }, { x: 2, z: -18, w: 3.2, d: 3.2, h: 16 });
  assert.equal(roof.props.filter(prop => prop.name === 'rocket').length, 1);
  assert.equal(roof.props.filter(prop => prop.name === 'launch_pad').length, 1);
});
