import test from 'node:test';
import assert from 'node:assert/strict';
import { EnemyViewSet } from '../web/js/play/EnemyViewSet.js';
import { localEnemyRecord } from '../web/js/play/localEnemyRecords.js';
import { BOSS_SCALE, zombieAppearance, zombieTempo, ZOMBIE_TIMING } from '../web/js/play/zombieMotion.js';

const SIZE = { radius: 0.35, height: 1.8 };
function fakeMesh() {
  return { visible: false, position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
    rotation: { y: 0 }, geometry: { dispose() {} }, material: { dispose() {} } };
}
function fakeScene() {
  return { children: [], add(object) { this.children.push(object); },
    remove(object) { this.children.splice(this.children.indexOf(object), 1); } };
}
/** Builds a fake zombie per call and remembers what it was asked for. */
function fakeAssets({ fail = false } = {}) {
  return {
    built: [], disposed: false,
    create(type, height) {
      if (fail) throw new Error('no WebGL here');
      const zombie = { mesh: fakeMesh(), updates: [], update(...args) { this.updates.push(args); }, dispose() {} };
      this.built.push({ type, height, zombie });
      return zombie;
    },
    dispose() { this.disposed = true; },
  };
}
function views(options = {}) {
  const scene = fakeScene();
  const boxes = [];
  const set = new EnemyViewSet(scene, {}, { size: SIZE, assets: fakeAssets(), ...options,
    createBox: (style, type, size) => { boxes.push({ type, size }); return fakeMesh(); } });
  return { scene, boxes, set };
}
const silence = fn => {
  const warn = console.warn;
  console.warn = () => {};
  try { fn(); } finally { console.warn = warn; }
};

test('a boss record is built BOSS_SCALE times as tall as a zombie; a walker at its normal height', () => {
  const { set } = views();
  set.update([
    { id: 'b', type: 'boss', x: 1, z: 2, state: 'alive' },
    { id: 'w', type: 'walker', x: 0, z: 0, state: 'alive' },
  ], 0.016);
  const [boss, walker] = set.assets.built;
  assert.equal(boss.type, 'boss');
  assert.ok(Math.abs(boss.height - 1.8 * BOSS_SCALE) < 1e-9, `boss height ${boss.height}`);
  assert.equal(walker.height, 1.8);
  assert.equal(set.views.get('b').recoil, zombieAppearance('boss').recoil);
});

test('without a model the stand-in box of a boss is BOSS_SCALE times as big and stands on the floor', () => {
  silence(() => {
    const { set, boxes } = views({ assets: fakeAssets({ fail: true }) });
    set.update([{ id: 'b', type: 'boss', x: 0, y: 3, z: 0, state: 'alive' }, { id: 'w', type: 'walker', x: 0, z: 0, state: 'alive' }], 0.016);
    assert.ok(Math.abs(boxes[0].size.radius - 0.35 * BOSS_SCALE) < 1e-9
      && Math.abs(boxes[0].size.height - 1.8 * BOSS_SCALE) < 1e-9);
    assert.deepEqual(boxes[1].size, SIZE);
    assert.ok(Math.abs(set.views.get('b').mesh.position.y - (3 + 1.8 * BOSS_SCALE / 2)) < 1e-9);
  });
});

test('a giant striding more than two metres a frame still walks; a walker that far has teleported', () => {
  const { set } = views();
  set.update([{ id: 'b', type: 'boss', x: 0, z: 0, state: 'alive' }, { id: 'w', type: 'walker', x: 0, z: 0, state: 'alive' }], 0.016);
  set.update([{ id: 'b', type: 'boss', x: 3, z: 0, state: 'alive' }, { id: 'w', type: 'walker', x: 3, z: 0, state: 'alive' }], 0.016);
  const [boss, walker] = set.assets.built;
  assert.equal(boss.zombie.updates.at(-1)[1], 3);
  assert.equal(walker.zombie.updates.at(-1)[1], 0);
});

test('a fallen giant lies there longer and comes to rest behind where it stood; a walker folds up on the spot', () => {
  const { set } = views();
  set.update([{ id: 'b', type: 'boss', x: 1, z: -1.5, yaw: 0, state: 'alive' },
    { id: 'w', type: 'walker', x: 5, z: 0, yaw: 0, state: 'alive' }], 0.016);
  set.update([{ id: 'b', type: 'boss', x: 1, z: -1.5, yaw: 0, state: 'dead' },
    { id: 'w', type: 'walker', x: 5, z: 0, yaw: 0, state: 'dead' }], 0.016);
  const boss = set.views.get('b');
  const walker = set.views.get('w');
  const step = 0.05;
  // Past the giant's (slower) fall, and past the walker's whole corpse time.
  for (let t = 0; t < ZOMBIE_TIMING.fall * zombieTempo(BOSS_SCALE) + step; t += step) set.update([], step);
  assert.equal(set.views.has('w'), false, 'the walker is gone after its corpse time');
  assert.ok(set.views.has('b'), 'the giant still lies there');
  const topple = zombieAppearance('boss').topple * BOSS_SCALE;
  assert.ok(Math.abs(boss.mesh.position.z - (-1.5 + topple)) < 1e-6, `rests ${boss.mesh.position.z} behind, yaw 0 faces -Z`);
  assert.equal(boss.mesh.position.x, 1);
  assert.equal(walker.mesh.position.z, 0, 'no shove, no slide');
});

test('the fallen boss stays on the ground until the views are disposed; its id alive again replaces the corpse', () => {
  const { set, scene } = views();
  set.update([{ id: 'b', type: 'boss', x: 0, z: 0, yaw: 0, state: 'alive' }], 0.016);
  set.update([{ id: 'b', type: 'boss', x: 0, z: 0, yaw: 0, state: 'dead' }], 0.016);
  const corpse = set.views.get('b');
  // Far past any corpse time, with the boss gone from the records (single player) or listed dead (online).
  for (let t = 0; t < 60; t += 0.5) set.update(t < 30 ? [] : [{ id: 'b', type: 'boss', x: 0, z: 0, state: 'dead' }], 0.5);
  assert.equal(set.views.get('b'), corpse, 'still lying there');
  assert.ok(scene.children.includes(corpse.mesh));
  set.update([{ id: 'b', type: 'boss', x: 3, z: 0, state: 'alive' }], 0.016);
  assert.notEqual(set.views.get('b'), corpse, 'a fresh run brings a fresh boss');
  assert.equal(scene.children.includes(corpse.mesh), false);
  set.dispose();
  assert.equal(scene.children.length, 0);
});

test('the records go to the attack warnings each frame, and the warnings are disposed with the views', () => {
  const seen = [];
  const casts = { disposed: false, update(records) { seen.push(records); }, dispose() { this.disposed = true; } };
  const { set } = views({ casts });
  const records = [{ id: 'b', type: 'boss', x: 0, z: 0, state: 'alive', cast: { kind: 'slam', x: 0, z: 0, radius: 4, progress: 0.5 } }];
  set.update(records, 0.016);
  assert.deepEqual(seen, [records]);
  set.dispose();
  assert.equal(casts.disposed, true);
  assert.equal(set.assets.disposed, true);
});

test('single player carries the boss\'s telegraph across as the record\'s cast, like a snapshot', () => {
  const telegraph = { kind: 'charge', x: 1, z: 2, radius: 1, progress: 0.4, toX: 1, toZ: -8 };
  const enemy = { id: 'e7', type: 'boss', position: { x: 1, y: 0, z: 2 }, chaseTarget: { position: { x: 1, z: -3 } },
    damageable: { alive: true }, telegraph };
  const record = localEnemyRecord(enemy);
  assert.equal(record.cast, telegraph);
  assert.deepEqual([record.id, record.type, record.x, record.z, record.state], ['e7', 'boss', 1, 2, 'alive']);
  assert.ok(Math.abs(record.yaw) < 1e-9, 'facing its target at -Z');
  const walker = localEnemyRecord({ id: 'e1', type: 'walker', position: { x: 0, y: 0, z: 0 }, damageable: { alive: false } });
  assert.equal(walker.cast, null, 'no telegraph, no cast');
  assert.equal(walker.state, 'dead');
  assert.equal(walker.yaw, undefined);
});
