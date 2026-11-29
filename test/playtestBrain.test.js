import assert from 'node:assert/strict';
import test from 'node:test';
import { RuleBasedBrain } from '../tools/playtest/RuleBasedBrain.mjs';
import { LlmBrain } from '../tools/playtest/LlmBrain.mjs';

const pistol = { id: 'pistol', index: 0, range: 60, ammo: 12, reserve: 60 };
const bat = { id: 'bat', range: 2.2, ammo: null, reserve: null };
const state = {
  position: { x: 0, y: 1.7, z: 0 }, yaw: 0, weapon: pistol, inventory: [pistol, bat],
  time: 0, enemies: [], waypoint: { x: 0, z: -5 },
};
const brain = new RuleBasedBrain({ skill: 1 });

test('aims at the closest enemy and moves when out of firing range or occluded', () => {
  const closest = { x: 5, y: 1.7, z: 0, visible: true };
  const enemies = [{ x: 0, y: 1.7, z: 10, visible: true }, closest];
  const action = brain.decide({ ...state, enemies });
  assert.equal(action.yaw, -Math.PI / 2);
  assert.equal(action.fire, true);
  assert.equal(brain.decide({ ...state, enemies, weapon: bat }).forward, true);
  assert.equal(brain.decide({ ...state, enemies: [{ ...closest, visible: false }] }).fire, false);
});

test('reloads a dry magazine and switches when both ammo supplies run out', () => {
  const weapon = { ...pistol, ammo: 0 };
  assert.equal(brain.decide({ ...state, weapon }).reload, true);
  assert.equal(brain.decide({ ...state, weapon: { ...weapon, reserve: 0 } }).slot, 1);
});

test('lower skill delays reactions to a new target but can reload while waiting', () => {
  const slower = new RuleBasedBrain({ skill: 0.6, seed: 1 });
  const enemy = { id: 'first', x: 5, y: 1.7, z: 0, visible: true };
  const combat = { ...state, enemies: [enemy] };
  const waiting = slower.decide({ ...combat, weapon: { ...pistol, ammo: 0 } });
  assert.equal(waiting.fire, false);
  assert.equal(waiting.reload, true);
  const aiming = slower.decide({ ...combat, time: 0.8 });
  assert.equal(aiming.fire, true);
  assert.notEqual(aiming.yaw, -Math.PI / 2);
  assert.equal(slower.decide({ ...combat, time: 0.9, enemies: [{ ...enemy, id: 'next' }] }).fire, false);
});

test('seed reproduces aim and tracking lapses for the same observations', () => {
  const enemy = { id: 'enemy', x: 5, y: 1.7, z: 0, visible: true };
  function actions(seed) {
    const bot = new RuleBasedBrain({ skill: 0.6, seed });
    return Array.from({ length: 200 }, (_, i) =>
      bot.decide({ ...state, time: i / 10, enemies: [enemy] }));
  }
  const first = actions(0);
  assert.deepEqual(first, actions(0));
  assert.notDeepEqual(first, actions(1));
  assert(first.slice(10).some(action => !action.fire && !action.forward && !action.back));
  assert(first.slice(10).some(action => action.fire));
});

test('patrols, rotates weapons between fights, and strafes when stuck', () => {
  assert.equal(brain.decide(state).forward, true);
  assert.equal(brain.decide({ ...state, time: 15, weapon: { ...pistol, index: 1 },
    inventory: [null, pistol, bat] }).slot, 2);
  const recovery = brain.decide({ ...state, stuckFor: 3 });
  assert.equal(recovery.forward, false);
  assert.equal(recovery.left, true);
});

test('LLM strategy requires a key and sanitizes the model action using a stub response', async () => {
  assert.throws(() => new LlmBrain({ apiKey: '' }), /OPENAI_API_KEY/);
  const request = async (_url, options) => {
    assert.equal(JSON.parse(options.body).response_format.type, 'json_object');
    return { ok: true, json: async () => ({
      choices: [{ message: { content: '{"forward":true,"fire":"true","slot":99,"yaw":0}' } }],
    }) };
  };
  const action = await new LlmBrain({ apiKey: 'test-placeholder', request }).decide(state);
  assert.equal(action.forward, true);
  assert.equal(action.fire, false);
  assert.equal(action.yaw, 0);
  assert.equal(action.slot, undefined);
});
