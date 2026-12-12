import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerBrain } from '../web/js/bots/PlayerBrain.js';
import { Perception } from '../web/js/bots/Perception.js';
import { SkillProfile } from '../web/js/bots/SkillProfile.js';
import { Loadout, SLOT } from '../web/js/bots/Loadout.js';

// A calm, never-distracted normal player so every test is deterministic.
const skill = SkillProfile.get('normal').with({ distractionPerSecond: 0, reactionJitter: 0 });

function gun() {
  return { createShot: () => ({ range: 60 }), usesAmmo: true, ammo: 12, magazine: 12, reserve: 60, maxReserve: 120,
    automatic: false, reloading: false, nextFireAt: 0 };
}

function bandage() {
  return { createShot: () => ({ range: 0 }), count: 2, depleted: false, progress: () => false };
}

/** What a seat's screen would show, without a game: the brain cannot tell the difference. */
class FakeView {
  constructor() {
    this.time = 0;
    this.pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
    this.health = 100;
    this.holder = { weapons: [gun(), null, null, null, null, bandage(), null], index: 0 };
    this.enemies = [];
  }

  get loadout() {
    return new Loadout(this.holder);
  }

  self() {
    return { ...this.pose, health: this.health, maxHealth: 100, alive: true, downed: false, pinned: this.pinned === true, stamina: 1, canSprint: true };
  }

  items() {
    return this.ground ?? [];
  }
}

const navigator = { waypoint: (from, goal) => goal, sidestepping: () => false, pause() {}, stuckCount: 0, sidestep: 1 };
const goal = { destination: () => ({ x: 0, z: -80 }), canFinish: () => false, progress: () => 0 };

function brainAndView(levelGoal = goal) {
  const view = new FakeView();
  const brain = new PlayerBrain({ skill, perception: new Perception(null, { fogDistance: 38 }), navigator, goal: levelGoal,
    random: () => 0.5 });
  return { brain, view };
}

/** Steps the brain for `seconds` at 30 steps a second; returns the last command. */
function run(brain, view, seconds) {
  let command = null;
  for (let t = 0; t < seconds - 1e-9; t += 1 / 30) {
    view.time += 1 / 30;
    command = brain.update(1 / 30, view);
  }
  return command;
}

const zombie = (x, z) => ({ id: 'z1', active: true, height: 1.8, headHeight: 1.5, position: { x, y: 0, z },
  damageable: { alive: true } });

test('PlayerBrain walks toward the goal when nothing threatens it', () => {
  const { brain, view } = brainAndView();
  const command = run(brain, view, 0.5);
  assert.equal(brain.behaviour.name, 'advance');
  assert.equal(command.forward, true);
  assert.equal(command.fire, false);
});

test('PlayerBrain engages a zombie it has seen, only after its reaction time', () => {
  const { brain, view } = brainAndView();
  run(brain, view, 0.2);
  view.enemies = [zombie(0.3, -15)];
  run(brain, view, 0.1);
  assert.equal(brain.behaviour.name, 'advance', 'not yet: the reaction time has not passed');
  let fired = false;
  for (let i = 0; i < 30; i++) fired = run(brain, view, 1 / 30).fire || fired;
  assert.equal(brain.behaviour.name, 'engage');
  assert.ok(fired, 'pulls the trigger once the aim settles');
});

test('PlayerBrain goes back to the route once the zombie is gone', () => {
  const { brain, view } = brainAndView();
  view.enemies = [zombie(0, -15)];
  run(brain, view, 1);
  assert.equal(brain.behaviour.name, 'engage');
  view.enemies = [];
  run(brain, view, 2.5);
  assert.equal(brain.behaviour.name, 'advance');
});

test('PlayerBrain takes out a bandage at low health when nothing is close', () => {
  const { brain, view } = brainAndView();
  view.health = 30;
  const command = run(brain, view, 0.1);
  assert.equal(brain.behaviour.name, 'heal');
  assert.equal(command.switchTo, SLOT.healing);
  assert.equal(command.moving, false, 'stands still to heal');
});

test('a pinned PlayerBrain waits as a downed one does, and fights again once let go', () => {
  const { brain, view } = brainAndView();
  view.enemies = [zombie(0, -6)];
  view.pinned = true;
  for (const seconds of [0.5, 1, 1]) {
    const command = run(brain, view, seconds);
    assert.equal(command.fire, false);
    assert.equal(command.forward, false);
    assert.equal(command.moving, false);
  }
  view.pinned = false;
  let fired = false;
  for (let i = 0; i < 90; i++) fired = run(brain, view, 1 / 30).fire || fired;
  assert.equal(brain.behaviour.name, 'engage');
  assert.ok(fired, 'engages as usual');
});

test('PlayerBrain does not heal with a zombie in its face: it fights first', () => {
  const { brain, view } = brainAndView();
  view.health = 30;
  view.enemies = [zombie(0, -3)];
  run(brain, view, 1);
  assert.equal(brain.behaviour.name, 'engage');
});

test('PlayerBrain turns toward a zombie it only hears behind it', () => {
  const { brain, view } = brainAndView();
  view.enemies = [zombie(0, 3)];
  run(brain, view, 1);
  assert.notEqual(brain.behaviour.name, 'advance');
  assert.ok(Math.abs(Math.abs(brain.aim.yaw) - Math.PI) < 1.2, `turned round: yaw ${brain.aim.yaw}`);
});

test('PlayerBrain stands still and presses E where the objective can be finished', () => {
  const { brain, view } = brainAndView({ ...goal, canFinish: () => true });
  let pressed = 0;
  for (let i = 0; i < 18; i++) {
    const command = run(brain, view, 1 / 30);
    if (command.interact) pressed++;
    assert.equal(command.moving, false);
  }
  assert.equal(brain.behaviour.name, 'board');
  assert.equal(pressed, 2, 'E about every 0.3 s, not every step');
});

test('PlayerBrain reloads an empty magazine', () => {
  const { brain, view } = brainAndView();
  view.holder.weapons[0].ammo = 0;
  const command = run(brain, view, 1 / 30);
  assert.equal(command.reload, true);
});

test('PlayerBrain takes out the pistol when the rifle is out of rounds', () => {
  const { brain, view } = brainAndView();
  Object.assign(view.holder.weapons[0], { ammo: 0, reserve: 0 });
  view.holder.weapons[1] = gun();
  const command = run(brain, view, 1 / 30);
  assert.equal(command.switchTo, SLOT.sidearm);
});

test('PlayerBrain walks over to a seen item it can use, presses E, and skips one it cannot', () => {
  const { brain, view } = brainAndView();
  const katana = { slot: 'special' };
  const rifle = { slot: 'primary' };
  view.ground = [
    { id: 'rifle', kind: 'weapon', position: { x: -2, y: 0, z: -4 }, radius: 1, weapon: rifle, empty: false },
    { id: 'katana', kind: 'weapon', position: { x: 2, y: 0, z: -6 }, radius: 1, weapon: katana, empty: false },
  ];
  const first = run(brain, view, 0.2);
  assert.equal(brain.behaviour.name, 'loot');
  assert.equal(brain.behaviour.item.id, 'katana', 'the rifle slot already holds a working gun');
  assert.equal(first.forward, true);
  view.pose = { ...view.pose, x: 2, z: -5.5 };
  let pressed = false;
  for (let i = 0; i < 6; i++) pressed = run(brain, view, 1 / 30).interact || pressed;
  assert.ok(pressed, 'E at the item');
});
