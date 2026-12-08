import test from 'node:test';
import assert from 'node:assert/strict';
import { AimMotor, angleDelta, yawToward } from '../web/js/bots/AimMotor.js';
import { BotCommand } from '../web/js/bots/BotCommand.js';
import { RouteTrack } from '../web/js/bots/RouteTrack.js';
import { LevelGoals, RouteGoal, HoldGoal, SurviveGoal } from '../web/js/bots/LevelGoals.js';
import { Awareness } from '../web/js/bots/Awareness.js';
import { BotSeat } from '../web/js/bots/BotSeat.js';
import { TeammateSeat } from '../web/js/bots/TeammateSeat.js';
import { Navigator } from '../web/js/bots/Navigator.js';
import { Loadout, SLOT, weaponReach } from '../web/js/bots/Loadout.js';
import { SkillProfile } from '../web/js/bots/SkillProfile.js';
import { PLAYER_SPEED } from '../web/js/player/PlayerSpeed.js';

const close = (actual, expected, epsilon = 1e-9) => assert.ok(Math.abs(actual - expected) <= epsilon, `${actual} ≉ ${expected}`);

test('AimMotor turns no faster than its turn rate and settles on the wanted view', () => {
  const aim = new AimMotor(4);
  aim.lookAt(Math.PI / 2, 0);
  aim.update(0.1);
  close(aim.yaw, 0.4);
  assert.equal(aim.settled(0.05), false);
  for (let i = 0; i < 10; i++) aim.update(0.1);
  close(aim.yaw, Math.PI / 2);
  assert.equal(aim.settled(0.01), true);
  // The short way round across ±π.
  close(angleDelta(-3, 3), 2 * Math.PI - 6);
  close(yawToward({ x: 0, z: 0 }, { x: 0, z: -5 }), 0);
});

test('BotCommand presses the keys that walk a world direction and walks it back the same way', () => {
  const command = new BotCommand();
  command.moveWorld(0, -1, 0);
  assert.deepEqual([command.forward, command.back, command.left, command.right], [true, false, false, false]);
  command.moveWorld(1, 0, 0);
  assert.deepEqual([command.forward, command.right], [false, true]);
  command.moveWorld(1, -1, 0);
  assert.deepEqual([command.forward, command.right], [true, true], 'diagonal presses two keys');
  const direction = command.worldDirection(0);
  close(direction.x, Math.SQRT1_2);
  close(direction.z, -Math.SQRT1_2);
  command.moveWorld(0, 0, 0);
  assert.equal(command.moving, false);
});

test('RouteTrack measures progress along a bent road', () => {
  const track = new RouteTrack([[0, 0], [0, -100], [50, -100]]);
  assert.equal(track.length, 150);
  close(track.fraction(0, -50), 1 / 3);
  close(track.fraction(25, -101), 125 / 150);
  assert.deepEqual(track.pointAt(120), { x: 20, z: -100 });
  assert.throws(() => new RouteTrack([[0, 0]]), RangeError);
});

const ch1Like = {
  name: 'test', objective: { type: 'board', marker: 'car' },
  markers: [{ id: 'car', type: 'objective', x: 60, z: -100, r: 2.5 }],
  horde: { route: [[0, 0], [0, -100], [50, -100]] },
};

test('LevelGoals picks a goal by objective type; RouteGoal leads along the road to the marker', () => {
  const goals = LevelGoals.standard();
  assert.ok(goals.create(ch1Like) instanceof RouteGoal);
  assert.ok(goals.create({ objective: { type: 'hold', marker: 'm' }, markers: [{ id: 'm', x: 1, z: 2 }] }) instanceof HoldGoal);
  assert.ok(goals.create({ objective: { type: 'fuel' } }) instanceof SurviveGoal);

  const goal = new RouteGoal(ch1Like);
  assert.deepEqual(goal.destination({ x: 0, z: 0 }), { x: 0, z: -18 });
  assert.deepEqual(goal.destination({ x: 45, z: -100 }), { x: 60, z: -100 }, 'near the end it heads for the car');
  assert.equal(goal.canFinish({ x: 59, z: -100 }), true);
  assert.equal(goal.canFinish({ x: 56, z: -100 }), false);
  close(goal.progress(0, -80), 80 / 160);
});

test('HoldGoal walks to its spot, then holds', () => {
  const goal = new HoldGoal({ markers: [{ id: 'm', type: 'objective', x: 10, z: 0 }], objective: { type: 'hold', marker: 'm' } });
  assert.deepEqual(goal.destination({ x: 0, z: 0 }), { x: 10, z: 0 });
  assert.equal(goal.destination({ x: 9, z: 0 }), null);
});

test('Awareness notices a zombie only after the reaction time and forgets it a while after it is gone', () => {
  const skill = SkillProfile.get('normal').with({ reactionJitter: 0 });
  const awareness = new Awareness(skill, () => 0.5, { memorySeconds: 2 });
  const sighting = { id: 'z', x: 0, y: 0, z: -10, height: 1.8, headHeight: 1.5, distance: 10, seen: true, heard: false };
  awareness.observe([sighting], 0);
  assert.equal(awareness.target(0.2), null);
  assert.equal(awareness.target(0.25).id, 'z');
  awareness.observe([], 1, { x: 0, z: 0 });
  assert.equal(awareness.target(1), null, 'out of view: remembered but not shootable');
  assert.equal(awareness.nearestDistance(1), 10);
  awareness.observe([], 3.5, { x: 0, z: 0 });
  assert.equal(awareness.nearestDistance(3.5), Infinity);
});

test('BotSeat sends the same input and action messages a browser does', () => {
  const sent = [];
  const pose = { x: 0, y: 0, z: 0 };
  const seat = new BotSeat(pose, { input: m => sent.push(m), action: m => sent.push(m), now: () => 1000 });
  const command = new BotCommand().moveWorld(0, -1, 0);
  command.fire = true;
  command.interact = true;
  command.switchTo = SLOT.sidearm;
  seat.send(command, 0.1);
  assert.deepEqual(sent.map(m => m.kind ?? m.t), ['input', 'switch', 'fire', 'pickup', 'board']);
  const input = sent[0];
  close(input.z, -PLAYER_SPEED.walk * 0.1);
  assert.equal(input.seq, 1);
  assert.equal(sent[2].at, 1100, 'shots carry the view delay');

  sent.length = 0;
  command.reset().moveWorld(0, -1, 0);
  command.sprint = true;
  seat.send(command, 0.1);
  assert.equal(sent[0].sprint, true);
  close(sent[0].z, -PLAYER_SPEED.sprint * 0.1);
});

test('Navigator goes straight on a clear line and sidesteps after getting stuck', () => {
  const finder = { lineFree: () => true, createRoute: () => ({ points: [], length: 0 }) };
  const navigator = new Navigator(finder, { stuckSeconds: 1, random: () => 0.9 });
  const goal = { x: 0, z: -20 };
  assert.deepEqual(navigator.waypoint({ x: 0, z: 0 }, goal, 0), goal);
  navigator.waypoint({ x: 0, z: 0 }, goal, 1.1);
  assert.equal(navigator.stuckCount, 1);
  assert.equal(navigator.sidestepping(1.2), true);
  assert.equal(navigator.sidestepping(2), false);
});

test('Loadout reads the slots: best weapon to fight with, magazine share, bandages', () => {
  const gun = (ammo, reserve) => ({ createShot: () => ({ range: 50 }), usesAmmo: true, ammo, magazine: 10, reserve, maxReserve: 40 });
  const bat = { createShot: () => ({ range: 2.5 }), usesAmmo: false };
  const loadout = new Loadout({ weapons: [gun(0, 0), gun(5, 20), bat, null, null, { count: 2 }, null], index: 1 });
  assert.equal(weaponReach(bat), 2.5);
  assert.equal(loadout.bestCombatSlot(), SLOT.sidearm, 'an empty rifle is skipped');
  assert.equal(loadout.magazineShare, 0.5);
  assert.equal(loadout.reserveShare, 20 / 80);
  assert.equal(loadout.bandages, 2);
});

test('a person\'s seat asks to pick up and to board on E; an AI teammate\'s seat only picks up', () => {
  for (const [Seat, kinds] of [[BotSeat, ['pickup', 'board']], [TeammateSeat, ['pickup']]]) {
    const sent = [];
    const seat = new Seat({ x: 0, z: 0 }, { input: () => {}, action: m => sent.push(m), now: () => 0 });
    const command = new BotCommand();
    command.interact = true;
    seat.send(command, 0.1);
    assert.deepEqual(sent.map(m => m.kind), kinds);
  }
});

test('BotSeat sends revive only when the key changes', () => {
  const sent = [];
  const seat = new BotSeat({ x: 0, z: 0 }, { input: () => {}, action: m => sent.push(m), now: () => 0 });
  const command = new BotCommand();
  for (const held of [false, true, true, false]) {
    command.revive = held;
    seat.send(command, 0.1);
  }
  assert.deepEqual(sent, [
    { t: 'action', kind: 'revive', holding: true },
    { t: 'action', kind: 'revive', holding: false },
  ]);
});

test('Navigator skips a path search the shared budget refuses and plans on the next step', () => {
  let searches = 0;
  const route = { points: [0, -5, 0, -10], length: 0 };
  const finder = {
    lineFree: () => false,
    createRoute: () => route,
    findPathInto: () => { searches++; route.length = 2; return true; },
  };
  let allowed = false;
  const navigator = new Navigator(finder, { budget: { take: () => allowed } });
  const goal = { x: 0, z: -20 };
  navigator.waypoint({ x: 0, z: 0 }, goal, 0);
  assert.equal(searches, 0, 'a refused step does not search');
  allowed = true;
  navigator.waypoint({ x: 0, z: 0 }, goal, 0.03);
  assert.equal(searches, 1, 'the next step with budget does');
});

test('SessionSeatView.mates lists the other seats and objectiveOffered asks the objective parts', async () => {
  const { SessionSeatView } = await import('../web/js/bots/SessionSeatView.js');
  const player = (id, x, extra = {}) => ({
    id, position: { x, z: 0 }, controller: { yaw: 0.5 }, damageable: { alive: true }, downed: false,
    pinned: false, pin: null, ...extra,
  });
  const holder = { id: 'z9' };
  const players = [
    player('p1', 0), player('p2', 3, { downed: true }),
    player('p3', 6, { pinned: true, pin: { holder } }),
  ];
  const offers = { value: null };
  const session = {
    context: { players, time: 4 },
    playerById: id => players.find(p => p.id === id),
    objective: { interactions: [{ offerFor: () => offers.value }] },
  };
  const view = new SessionSeatView(session, 'p1', { x: 0, z: 0 }, { stamina: {} }, { isBot: id => id === 'p2' });
  const mates = view.mates();
  assert.deepEqual(mates.map(m => m.id), ['p2', 'p3']);
  assert.deepEqual([mates[0].human, mates[0].downed, mates[0].standing], [false, true, false]);
  assert.deepEqual([mates[1].human, mates[1].pinned, mates[1].holderId, mates[1].standing], [true, true, 'z9', true]);
  assert.equal(view.mates(), mates, 'the array is reused');
  assert.equal(view.objectiveOffered(), false);
  offers.value = { label: 'board' };
  assert.equal(view.objectiveOffered(), true);
  session.objective = null;
  assert.equal(view.objectiveOffered(), false);
});

test('SessionSeatView.hazards reads what the session shot targets say can go off', async () => {
  const { SessionSeatView } = await import('../web/js/bots/SessionSeatView.js');
  const hazards = [{ id: 'fuel_01', x: 1, z: 2, blastRadius: 3 }];
  const session = { context: { shotTargets: { hazards: () => hazards } } };
  const view = new SessionSeatView(session, 'p1', { x: 0, z: 0 }, { stamina: {} });
  assert.equal(view.hazards(), hazards);
  assert.deepEqual(new SessionSeatView({ context: {} }, 'p1', { x: 0, z: 0 }, { stamina: {} }).hazards(), []);
});
