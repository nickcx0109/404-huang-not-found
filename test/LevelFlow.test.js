import test from 'node:test';
import assert from 'node:assert/strict';
import { Aabb, CollisionWorld } from '../web/js/CollisionWorld.js';
import { LevelFlow } from '../web/js/level/LevelFlow.js';
import { hideVisuals } from '../web/js/level/installLevelFlow.js';

function setup({ markers, blocks = [], player = { x: 0, z: 0 }, store = new Set(), name = 'floor1' } = {}) {
  const level = { name, markersOfType: (type) => markers.filter((marker) => marker.type === type) };
  const collision = new CollisionWorld();
  collision.add(new Aabb(-20, 0, -20, -19, 3, -19, 'wall'));
  blocks.forEach((box) => collision.add(box));
  const calls = [];
  const body = { ...player, spawnAt(spawn) { Object.assign(this, { x: spawn.x, z: spawn.z, yaw: spawn.yaw }); } };
  const flow = new LevelFlow({
    level, collision, player: body, store, clearSeconds: 2, reach: 1.5,
    navigate: (target, from) => calls.push([target, from]),
  });
  return { flow, collision, calls, body, store };
}

const exit = (id, x, z, r = 0.8, yaw = 0) => ({ id, type: 'exit', x, z, r, yaw });

test('LevelFlow loads the target level once when the player walks into an exit', () => {
  const { flow, calls, body } = setup({ markers: [exit('to_floor2', 5, 0)] });
  assert.equal(flow.update(0.1, false), null);
  assert.deepEqual(calls, []);
  body.x = 4.6;
  flow.update(0.1, false);
  flow.update(0.1, false);
  assert.deepEqual(calls, [['floor2', 'floor1']]);
});

test('LevelFlow ignores markers that are not exits or do not name a target', () => {
  const markers = [{ id: 'fuel_01', type: 'fuel', x: 0, z: 0, r: 2, yaw: 0 }, exit('somewhere', 0, 0, 2)];
  const { flow, calls } = setup({ markers });
  flow.update(0.1, false);
  assert.equal(flow.exits.length, 0);
  assert.deepEqual(calls, []);
});

test('LevelFlow does not fire an exit the player starts in until they have stepped out of it', () => {
  const { flow, calls, body } = setup({ markers: [exit('to_floor2', 0, 0)] });
  flow.update(0.1, false);
  assert.deepEqual(calls, []);
  body.x = 3;
  flow.update(0.1, false);
  body.x = 0.2;
  flow.update(0.1, false);
  assert.deepEqual(calls, [['floor2', 'floor1']]);
});

test('LevelFlow.arriveFrom puts the player on the exit that leads back, facing its yaw', () => {
  const markers = [exit('to_floor1', -3, 4, 0.8, 90), exit('to_roof', 6, 4)];
  const { flow, calls, body } = setup({ markers, name: 'floor2' });
  assert.equal(flow.arriveFrom('floor1'), true);
  assert.deepEqual([body.x, body.z, body.yaw], [-3, 4, 90]);
  flow.update(0.1, false);
  assert.deepEqual(calls, []);
  assert.equal(flow.arriveFrom('basement'), false);
});

test('LevelFlow: a one-way arrival places the player and never leaves the level (G127)', () => {
  const markers = [{ id: 'from_floor1', type: 'arrival', x: -3, z: 4, r: 0.8, yaw: 90 }, exit('to_roof', 6, 4)];
  const { flow, calls, body } = setup({ markers, name: 'floor2' });
  assert.deepEqual(flow.exits.map(e => e.marker.id), ['to_roof']);
  assert.equal(flow.arriveFrom('floor1'), true);
  assert.deepEqual([body.x, body.z, body.yaw], [-3, 4, 90]);
  body.x = 3;
  flow.update(0.1, false);
  body.x = -3;
  flow.update(0.1, false);
  assert.deepEqual(calls, [], 'walking back onto it goes nowhere');
  assert.equal(flow.waitingExit(), false);
  assert.equal(flow.arrivalFrom('basement'), null);
});

test('LevelFlow keeps a blocked exit shut and clears the block after the key is held long enough', () => {
  const box = new Aabb(4, 0, -1, 6, 1.5, 1, 'block_to_floor2');
  const { flow, collision, calls, body, store } = setup({ markers: [exit('to_floor2', 3.4, 0)], blocks: [box] });
  let cleared = null;
  flow.onCleared = (removed) => { cleared = removed; };

  body.x = 3.2;
  assert.deepEqual(flow.update(0.5, false), { exitId: 'to_floor2', progress: 0 });
  assert.deepEqual(calls, []);
  assert.equal(flow.isBlocked('to_floor2'), true);

  assert.equal(flow.update(1, true).progress, 0.5);
  assert.equal(flow.update(0.5, false).progress, 0, 'letting go starts over');
  flow.update(1.2, true);
  assert.equal(flow.update(1, true), null);
  assert.equal(cleared, box);
  assert.equal(collision.boxes.includes(box), false);
  assert.equal(collision.boxes.length, 1, 'other boxes are untouched');
  assert.equal(store.has('floor1:to_floor2'), true);

  flow.update(0.1, false);
  assert.deepEqual(calls, [], 'the player must step into the opened exit again');
  body.x = 0;
  flow.update(0.1, false);
  body.x = 3.2;
  flow.update(0.1, false);
  assert.deepEqual(calls, [['floor2', 'floor1']]);
});

test('LevelFlow does not let a locked block be cleared and says why, until the lock opens', () => {
  const box = new Aabb(4, 0, -1, 6, 1.5, 1, 'block_to_floor2');
  const { flow, collision, body } = setup({ markers: [exit('to_floor2', 3.4, 0)], blocks: [box] });
  const asked = [];
  let note = 'prompt.needSomething';
  flow.lock = (exitId) => { asked.push(exitId); return note; };

  body.x = 3.2;
  assert.deepEqual(flow.update(0.5, false), { exitId: 'to_floor2', progress: 0, note: 'prompt.needSomething' });
  assert.deepEqual(flow.update(5, true), { exitId: 'to_floor2', progress: 0, note: 'prompt.needSomething' });
  assert.equal(collision.boxes.includes(box), true, 'holding for longer than it takes clears nothing');
  assert.equal(asked[0], 'to_floor2');

  note = null;
  assert.equal(flow.update(1, true).progress, 0.5, 'the time held while it was locked does not count');
  assert.equal(flow.update(1, true), null);
  assert.equal(collision.boxes.includes(box), false);
});

test('LevelFlow only offers to clear a block that is within reach', () => {
  const box = new Aabb(4, 0, -1, 6, 1.5, 1, 'block_to_floor2');
  const { flow, body } = setup({ markers: [exit('to_floor2', 3.4, 0)], blocks: [box] });
  body.x = 0;
  assert.equal(flow.update(5, true), null);
  assert.equal(flow.isBlocked('to_floor2'), true);
});

test('LevelFlow leaves a block cleared on an earlier visit open and reports it', () => {
  const box = new Aabb(4, 0, -1, 6, 1.5, 1, 'block_to_floor2');
  const store = new Set(['floor1:to_floor2']);
  const { flow, collision } = setup({ markers: [exit('to_floor2', 3.4, 0)], blocks: [box], store });
  assert.equal(flow.isBlocked('to_floor2'), false);
  assert.equal(collision.boxes.includes(box), false);
  assert.deepEqual(flow.remembered, [box]);
});

test('clearing a block hides only the props bound to it, not neighbours inside its grown box', () => {
  const prop = (name, collider, x, z) => ({ visible: true, position: { x, z }, userData: { propName: name, collider } });
  const barricade = prop('ch3_barricade', 'block_to_floor2', 0, 0);
  const sandbags = prop('sandbags', 'block_to_floor2', 0.4, 0.2);
  const neighbour = prop('crate', 'crate_a', 0.3, 0.1); // stands inside the block's box
  const loose = prop('papers', null, -0.2, 0);
  const ground = { visible: true, position: { x: 0, z: 0 }, userData: {} };
  const root = { children: [barricade, sandbags, neighbour, loose, ground] };
  hideVisuals(root, new Aabb(-2, 0, -2, 2, 2, 2, 'block_to_floor2'));
  assert.deepEqual(root.children.map((o) => o.visible), [false, false, true, true, true]);
});

test('LevelFlow.waitingExit is true only in an exit that would take the player now', () => {
  const { flow, body } = setup({ markers: [exit('to_floor2', 5, 0)] });
  assert.equal(flow.waitingExit(), false, 'away from it');
  body.x = 4.6;
  assert.equal(flow.waitingExit(), true);
  const arrived = setup({ markers: [exit('to_floor2', 0, 0)] });
  assert.equal(arrived.flow.waitingExit(), false, 'an exit the player started in does not take them yet');
  arrived.body.x = 3;
  arrived.flow.update(0.1, false);
  arrived.body.x = 0.2;
  assert.equal(arrived.flow.waitingExit(), true, 'it does after they stepped out and back');
});
