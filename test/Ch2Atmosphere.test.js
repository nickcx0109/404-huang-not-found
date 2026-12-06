import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const json = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const level = json('../web/levels/ch2.json');
const palette = json('../art/style/chapters/ch2.json');
const named = name => level.props.filter(prop => prop.name === name);

test('every street lamp of the plaza burns, and each still stands on its collider', () => {
  const lamps = named('street_lamp_lit');
  assert.equal(lamps.length, 4);
  assert.equal(named('street_lamp').length, 0);
  for (const lamp of lamps) assert.ok(level.colliders.some(box => box.id === lamp.collider), lamp.collider);
});

test('there is a glow behind every place zombies come from', () => {
  const glows = named('ch2_far_glow');
  for (const spawn of level.spawns.zombies) {
    const behind = glows.some((glow) => {
      const across = glow.rotY === 90;
      const along = across ? Math.abs(spawn.z - glow.z) : Math.abs(spawn.x - glow.x);
      const depth = across ? Math.abs(glow.x) - Math.abs(spawn.x) : Math.abs(glow.z) - Math.abs(spawn.z);
      return along <= glow.size[0] / 2 && depth > 0 && depth < 6;
    });
    assert.ok(behind, spawn.id + ' is seen against a glow');
  }
});

test('the glows and the mist stay inside the level and add no collider', () => {
  const { x, z, w, d } = level.bounds;
  for (const prop of [...named('ch2_far_glow'), ...named('ch2_ground_mist')]) {
    assert.ok(Math.abs(prop.x - x) <= w / 2 && Math.abs(prop.z - z) <= d / 2, prop.name);
    assert.equal(prop.collider, undefined);
  }
  assert.equal(named('ch2_ground_mist').length, 1);
});

test('the atmosphere is drawn, not cast: its palette entries carry no light', () => {
  for (const key of ['ch2Sodium', 'ch2FarGlow']) {
    const spec = palette.greybox[key];
    assert.equal(typeof spec.color, 'string', key);
    assert.ok(spec.intensity > 0, key);
    assert.equal(spec.light, undefined, key);
  }
  assert.equal(typeof palette.greybox.ch2Mist, 'string');
  assert.equal(palette.alarm.light.count, 3, 'the three beacons are still the only moving lights');
});
