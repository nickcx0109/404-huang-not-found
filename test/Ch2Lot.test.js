// Chapter 2 as the car park of the storyboard (S17): the dressing must leave the game as it was -
// pickups reachable, the defenders reachable from every entrance, the real alarm lights at the
// three entrances - and keep the heroes' jeep parked in a bay with room to walk round it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LevelData } from '../web/js/LevelData.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';
import { PathFinder } from '../web/js/PathFinder.js';
import { PLAYER_BODY } from '../web/js/player/PlayerBody.js';

const raw = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const level = new LevelData(raw, 'ch2');
const world = CollisionWorld.fromLevel(level);
const finder = new PathFinder(world);

// The jeep (about 2.4 x 5 m) parks right of centre behind the front emplacement, its back to the gate as in the storyboard,
// with a metre to walk round it on every side.
const JEEP = { x: 8.0, z: -9.4, w: 2.4 + 2, d: 5 + 2 };
const FLAT = new Set(['ch2_paint_line', 'ch2_paint_circle', 'ch2_puddle', 'ch2_ground_mist']);

const overlaps = (a, b) => Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.z - b.z) * 2 < a.d + b.d;

test('the jeep stands alone in its bay: no other collision box and nothing else standing in it', () => {
  for (const box of level.solidBoxes) assert.ok(box.id === 'escape_car' || !overlaps(box, JEEP), 'jeep bay blocked by ' + box.id);
  for (const prop of level.props) {
    if (FLAT.has(prop.name) || prop.collider) continue;
    assert.ok(!overlaps({ x: prop.x, z: prop.z, w: 0.6, d: 0.6 }, JEEP), 'jeep bay holds a ' + prop.name);
  }
  const jeep = level.solidBoxes.find((box) => box.id === 'escape_car');
  assert.ok(jeep && level.props.some((prop) => prop.name === 'escape_car'), 'the jeep is parked in the lot');
  assert.deepEqual([jeep.x, jeep.z], [JEEP.x, JEEP.z]);
});

test('every pickup and post stands in the open and can be walked to from the first spawn', () => {
  const start = level.spawns.players[0];
  for (const marker of level.markers) {
    assert.ok(!world.hit(marker.x, marker.z, PLAYER_BODY.radius, 0, PLAYER_BODY.height), marker.id + ' is inside a box');
    const path = finder.findPath(start.x, start.z, marker.x, marker.z);
    assert.ok(path && path.length > 0, marker.id + ' cannot be reached');
  }
});

test('zombies from every entrance reach all three posts', () => {
  for (const spawn of level.spawns.zombies) {
    for (const post of level.markers.filter((marker) => marker.type === 'post')) {
      const path = finder.findPath(spawn.x, spawn.z, post.x, post.z);
      assert.ok(path && path.length > 0, spawn.id + ' cannot reach ' + post.id);
    }
  }
});

test('the three alarm lights that really shine stand at the three entrances', () => {
  const beacons = level.props.filter((prop) => prop.name === 'warning_light' || prop.name === 'warning_beacon');
  const lit = beacons.slice(0, 3);
  assert.ok(lit.every((prop) => prop.name === 'warning_light'));
  const near = (prop, x, z, r) => Math.hypot(prop.x - x, prop.z - z) <= r;
  assert.ok(lit.some((prop) => near(prop, -20, 0, 7)), 'left entrance');
  assert.ok(lit.some((prop) => near(prop, 20, 0, 7)), 'right entrance');
  assert.ok(lit.some((prop) => near(prop, 0, -20, 7)), 'car park entrance');
});

test('the lot is fenced and lit: fence, office, low buildings and woods close it, no blank walls', () => {
  const count = (name) => level.props.filter((prop) => prop.name === name).length;
  assert.ok(count('ch2_fence') >= 4);
  assert.equal(count('ch2_office'), 1);
  assert.equal(count('ch2_low_building'), 2);
  assert.ok(count('ch2_treeline') >= 3);
  assert.equal(count('building'), 0);
  assert.equal(count('hq_wall'), 0);
  for (const id of ['block_sw', 'block_se', 'block_nw', 'block_ne']) {
    assert.equal(level.collider(id).visible, false, id + ' only stops, the props show what is there');
  }
});
