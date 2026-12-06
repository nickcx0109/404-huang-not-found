import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const text = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const json = path => JSON.parse(text(path));
const palette = json('../art/style/chapters/ch3.json');
const registry = text('../web/js/props/Ch3Props.js');
const floors = { ch3: json('../web/levels/ch3.json'), ch3_2f: json('../web/levels/ch3_2f.json') };
const named = (level, name) => level.props.filter(prop => prop.name === name);

test('each office floor has tubes placed on purpose: one that burns and some that stutter', () => {
  for (const name of ['ch3_ceiling_lamp_on', 'ch3_ceiling_lamp_flicker']) assert.match(registry, new RegExp('\\b' + name + ': Lighting\\.'));
  for (const [id, level] of Object.entries(floors)) {
    assert.ok(named(level, 'ch3_ceiling_lamp_on').length >= 1, id + ' has a burning tube');
    assert.ok(named(level, 'ch3_ceiling_lamp_flicker').length >= 2, id + ' has stuttering tubes');
    for (const lamp of [...named(level, 'ch3_ceiling_lamp_on'), ...named(level, 'ch3_ceiling_lamp_flicker')]) {
      assert.equal(lamp.y, 3.2, 'hangs from the ceiling');
    }
  }
});

test('the tubes and the rack lamps stay faked: a haze strength and colours, no lights', () => {
  assert.equal(typeof palette.greybox.ch3TubeHaze, 'number');
  assert.ok(palette.greybox.ch3TubeHaze > 0 && palette.greybox.ch3TubeHaze <= 0.05, 'a faint cone, not a fog bank');
  for (const key of ['ch3Tube', 'ch3TubeFaint', 'ch3TubeFaintB', 'ch3Led']) assert.equal(palette.greybox[key].light, undefined, key);
});

test('the server rows face each other in pairs, and the first row faces the door the players come through', () => {
  const rows = new Map();
  for (const rack of named(floors.ch3_2f, 'server_rack')) {
    if (!rows.has(rack.z)) rows.set(rack.z, new Set());
    rows.get(rack.z).add(rack.rotY);
  }
  const order = [...rows.keys()].sort((a, b) => a - b);
  for (const z of order) assert.equal(rows.get(z).size, 1, 'one direction per row');
  const facing = order.map(z => [...rows.get(z)][0]);
  assert.equal(facing[0], 0, 'the row nearest the stairwell shows its front (-Z) to it');
  for (let i = 1; i < facing.length; i++) assert.notEqual(facing[i], facing[i - 1], 'neighbouring rows face opposite ways');
});

test('a burnt barrel cannot be walked through and never stands on something the players need', () => {
  let count = 0;
  for (const [id, level] of Object.entries(floors)) {
    for (const barrel of level.props.filter(prop => /^fuel_barrel_(smoking|wrecked)$/.test(prop.name))) {
      count++;
      const box = level.colliders.find(c => c.id.startsWith('barrel_') && c.x === barrel.x && c.z === barrel.z);
      assert.ok(box, id + ': ' + barrel.name + ' at ' + barrel.x + ',' + barrel.z + ' has its own collider');
      for (const marker of level.markers) {
        assert.ok(Math.hypot(marker.x - barrel.x, marker.z - barrel.z) > (marker.r ?? 1) + 0.5, id + ': clear of ' + (marker.id ?? marker.type));
      }
    }
  }
  assert.ok(count >= 4);
});

test('office doors are dressing on the outer walls, never across a way through', () => {
  for (const [id, level] of Object.entries(floors)) {
    const doors = named(level, 'office_kit_door');
    assert.ok(doors.length >= 4, id);
    for (const door of doors) {
      const onWall = Math.abs(Math.abs(door.x) - 15.93) < 0.01 || Math.abs(door.z - 7.93) < 0.01 || Math.abs(door.z + 47.93) < 0.01;
      assert.ok(onWall, id + ': door at ' + door.x + ',' + door.z);
    }
  }
});
