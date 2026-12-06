import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ObliqueSlices } from '../web/js/level/ObliqueSlices.js';
import { ColliderFootprint } from '../web/js/level/ColliderFootprint.js';
import { LevelData, LevelError } from '../web/js/LevelData.js';
import { CollisionWorld } from '../web/js/CollisionWorld.js';

const car = { minX: -0.82, maxX: 0.82, minZ: -2.1, maxZ: 2.1 };
const DEG = Math.PI / 180;

/** Is level point (x, z) inside the box `local` once it stands at (px, pz) turned rotY (three.js rotation.y)? */
function insideTurned(local, px, pz, rotY, scale, x, z) {
  const a = rotY * DEG;
  const dx = x - px;
  const dz = z - pz;
  const lx = (dx * Math.cos(a) - dz * Math.sin(a)) / scale;
  const lz = (dx * Math.sin(a) + dz * Math.cos(a)) / scale;
  return lx >= local.minX && lx <= local.maxX && lz >= local.minZ && lz <= local.maxZ;
}
const inAny = (boxes, x, z) => boxes.some((b) => x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ);
const area = (boxes, region) => {
  let n = 0;
  for (let x = region.minX; x < region.maxX; x += 0.05) for (let z = region.minZ; z < region.maxZ; z += 0.05) if (inAny(boxes, x, z)) n++;
  return n * 0.0025;
};

test('quarter turns and no turn stay one box', () => {
  for (const rotY of [0, 90, -90, 180, 270]) {
    assert.equal(ObliqueSlices.isOblique(rotY), false, String(rotY));
    assert.deepEqual(ObliqueSlices.boxes(car, 3, -4, rotY), [ColliderFootprint.placedExtent(car, 3, -4, rotY)]);
  }
  assert.equal(ObliqueSlices.isOblique(undefined), false);
  assert.equal(ObliqueSlices.isOblique(40), true);
  assert.equal(ObliqueSlices.isOblique(-20), true);
});

test('a turned car is cut into a grid of cells no bigger than the slice length, minus boxes inside others', () => {
  const boxes = ObliqueSlices.boxes(car, 0, 0, 40);
  assert.ok(boxes.length > 6 && boxes.length <= 3 * 6, 'at most 3 x 6 cells (1.64 m / 0.7, 4.2 m / 0.7): ' + boxes.length);
  for (const [i, a] of boxes.entries()) {
    boxes.forEach((o, k) => assert.ok(k === i || !(o.minX <= a.minX && o.maxX >= a.maxX && o.minZ <= a.minZ && o.maxZ >= a.maxZ), 'no box holds another'));
  }
  // the model turned the other way round (long side along x) is cut the same way
  const wide = { minX: -2.1, maxX: 2.1, minZ: -0.82, maxZ: 0.82 };
  assert.ok(ObliqueSlices.boxes(wide, 0, 0, 40).length > 6);
  // a model smaller than one cell is one box however it is turned
  assert.equal(ObliqueSlices.boxes({ minX: -0.2, maxX: 0.2, minZ: -0.2, maxZ: 0.2 }, 0, 0, 40).length, 1);
});

test('the slices cover every point of the turned model and leave far less air than one box', () => {
  for (const [rotY, scale] of [[65, 1], [-20, 1], [40, 1], [28, 1.5]]) {
    const boxes = ObliqueSlices.boxes(car, 5, -7, rotY, scale);
    const single = ColliderFootprint.placedExtent(car, 5, -7, rotY, scale);
    let modelArea = 0;
    for (let x = single.minX; x < single.maxX; x += 0.05) {
      for (let z = single.minZ; z < single.maxZ; z += 0.05) {
        if (!insideTurned(car, 5, -7, rotY, scale, x, z)) continue;
        modelArea += 0.0025;
        assert.ok(inAny(boxes, x, z), `rotY ${rotY}: model point (${x.toFixed(2)}, ${z.toFixed(2)}) is not boxed`);
      }
    }
    const sliced = area(boxes, single);
    const one = (single.maxX - single.minX) * (single.maxZ - single.minZ);
    assert.ok(sliced < one * 0.65, `rotY ${rotY}: slices ${sliced.toFixed(2)} m2 are not smaller than one box ${one.toFixed(2)} m2`);
    assert.ok(sliced < modelArea * 1.6, `rotY ${rotY}: slices ${sliced.toFixed(2)} m2 leave too much air around ${modelArea.toFixed(2)} m2`);
    boxes.forEach((b) => {
      assert.ok(b.minX >= single.minX - 1e-9 && b.maxX <= single.maxX + 1e-9, 'slice stays inside the single box on x');
      assert.ok(b.minZ >= single.minZ - 1e-9 && b.maxZ <= single.maxZ + 1e-9, 'slice stays inside the single box on z');
    });
  }
});

test('solids keeps id, base and height, and returns the box itself when the prop is not turned obliquely', () => {
  const box = Object.freeze({ id: 'car', x: 0, z: 0, w: 4, d: 4, h: 1.4, y: 0.2, visible: true });
  const prop = { name: 'car_wreck', x: 0, z: 0, rotY: 40, scale: 1, footprint: { minX: -0.82, minY: 0, minZ: -2.1, maxX: 0.82, maxY: 1.1, maxZ: 2.1 } };
  const solids = ObliqueSlices.solids(box, prop, { w: 1.8, d: 4.2, h: 1.4 });
  assert.ok(solids.length > 1);
  solids.forEach((s) => assert.deepEqual([s.id, s.h, s.y, s.visible], ['car', 1.4, 0.2, true]));
  assert.deepEqual(ObliqueSlices.solids(box, { ...prop, rotY: 90 }, { w: 1.8, d: 4.2, h: 1.4 }), [box]);
  assert.deepEqual(ObliqueSlices.solids(box, null, null), [box]);
});

function level(collision, rotY = 40) {
  return new LevelData({
    name: 'oblique',
    bounds: { w: 40, d: 40 },
    colliders: [{ id: 'car', x: 0, z: 0, w: 1.8, d: 4.2, h: 1.4 }],
    props: [{ name: 'car_wreck', collider: 'car', rotY, collision,
      footprint: { min: [-0.82, 0, -2.1], max: [0.82, 1.1, 2.1] } }],
    spawns: { players: [{ x: -15, z: -15 }], zombies: [] },
    bookmarks: [{ name: 'view', pos: [0, 2, 10], lookAt: [0, 0, 0] }],
  });
}

test('collision "oriented" gives the level slice boxes; collisionBoxes and the default stay one box per collider', () => {
  const plain = level(undefined);
  assert.equal(plain.solidBoxes.length, 1);
  assert.deepEqual(plain.solidBoxes, plain.collisionBoxes);
  const sliced = level('oriented');
  assert.equal(sliced.collisionBoxes.length, 1, 'collisionBoxes is still one per collider');
  assert.deepEqual(sliced.collisionBoxes, plain.collisionBoxes);
  assert.ok(sliced.solidBoxes.length > 1);
  assert.ok(sliced.solidBoxes.every((b) => b.id === 'car'));
});

test('a slice-boxed car leaves its empty corner walkable but still blocks its body', () => {
  const box = level('oriented').collisionBox('car'); // the single box, e.g. 3.2 x 3.8 around a car at 40 degrees
  const world = CollisionWorld.fromLevel(level('oriented'));
  const whole = CollisionWorld.fromLevel(level(undefined));
  const cornerX = box.x + box.w / 2 - 0.45;
  const cornerZ = box.z - box.d / 2 + 0.45; // top-right corner of the single box: empty air for this turn
  assert.ok(whole.hit(cornerX, cornerZ, 0.35, 0, 1.8), 'one box blocks the corner');
  assert.equal(world.hit(cornerX, cornerZ, 0.35, 0, 1.8), null, 'slices leave the corner free');
  assert.ok(world.hit(0, 0, 0.35, 0, 1.8), 'the middle of the car is solid');
});

test('collision must be "oriented" and needs a collider', () => {
  assert.throws(() => level('round'), LevelError);
  assert.throws(() => new LevelData({
    bounds: { w: 10, d: 10 }, colliders: [],
    props: [{ name: 'car_wreck', x: 0, z: 0, rotY: 40, collision: 'oriented' }],
    spawns: { players: [{ x: 0, z: 0 }], zombies: [] }, bookmarks: [],
  }), LevelError);
});

test('ch2: barricades are drawn the way they are boxed, and the wrecks are boxed in slices', async () => {
  const raw = JSON.parse(await readFile(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
  const ch2 = new LevelData(raw, 'ch2');
  const model = { minX: -1.6, maxX: 1.6, minZ: -0.526, maxZ: 0.526 };
  for (const prop of ch2.props.filter((p) => p.name === 'barricade')) {
    const box = ch2.collisionBox(prop.collider);
    const wanted = ColliderFootprint.placedExtent(model, prop.x, prop.z, prop.rotY);
    assert.ok(Math.abs(box.w - (wanted.maxX - wanted.minX)) < 0.2, `${prop.collider}: box ${box.w.toFixed(2)} wide vs model ${(wanted.maxX - wanted.minX).toFixed(2)}`);
    assert.ok(Math.abs(box.d - (wanted.maxZ - wanted.minZ)) < 0.2, `${prop.collider}: box ${box.d.toFixed(2)} deep vs model ${(wanted.maxZ - wanted.minZ).toFixed(2)}`);
  }
  for (const id of ['car_wreck_a', 'car_wreck_b', 'car_wreck_c', 'car_wreck_d']) {
    const parts = ch2.solidBoxes.filter((b) => b.id === id);
    assert.ok(parts.length > 1, id + ' is boxed in slices');
    const box = ch2.collisionBox(id);
    const bounds = { minX: box.x - box.w / 2, maxX: box.x + box.w / 2, minZ: box.z - box.d / 2, maxZ: box.z + box.d / 2 };
    const solid = area(parts.map((b) => ({ minX: b.x - b.w / 2, maxX: b.x + b.w / 2, minZ: b.z - b.d / 2, maxZ: b.z + b.d / 2 })), bounds);
    assert.ok(solid < box.w * box.d * 0.85, `${id}: slices still fill ${(100 * solid / (box.w * box.d)).toFixed(0)}% of the single box`);
  }
});
