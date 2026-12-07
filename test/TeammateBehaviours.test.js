import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamAwareness } from '../web/js/bots/TeamAwareness.js';
import { FollowGoal } from '../web/js/bots/FollowGoal.js';
import { BotCommand } from '../web/js/bots/BotCommand.js';
import { AimMotor } from '../web/js/bots/AimMotor.js';
import { FollowBehaviour } from '../web/js/bots/behaviours/FollowBehaviour.js';
import { ReviveBehaviour } from '../web/js/bots/behaviours/ReviveBehaviour.js';
import { RescuePinnedBehaviour } from '../web/js/bots/behaviours/RescuePinnedBehaviour.js';
import { LeashedLootBehaviour } from '../web/js/bots/behaviours/LeashedLootBehaviour.js';
import { ObjectiveHandsReflex } from '../web/js/bots/ObjectiveHandsReflex.js';

const mate = (id, x, z, extra = {}) => ({
  id, x, z, yaw: 0, human: true, standing: true, downed: false, pinned: false, holderId: null, ...extra,
});
const self = (x = 0, z = 0) => ({ x, z });

// ---- TeamAwareness ------------------------------------------------------------------------------

test('TeamAwareness follows the nearest standing person, never an AI', () => {
  const team = new TeamAwareness();
  team.observe([mate('p2', 0, -20), mate('p3', 0, -5, { human: false }), mate('p4', 0, -9)], self(), 0);
  assert.equal(team.leader.id, 'p4');
  team.observe([mate('p3', 0, -5, { human: false })], self(), 0.1);
  assert.equal(team.leader, null);
});

test('TeamAwareness falls back to a downed person when no person stands', () => {
  const team = new TeamAwareness();
  team.observe([mate('p2', 0, -8, { standing: false, downed: true }), mate('p3', 0, -3, { human: false })], self(), 0);
  assert.equal(team.leader.id, 'p2');
});

test('TeamAwareness keeps its leader until another person is clearly nearer', () => {
  const team = new TeamAwareness({ stickiness: 5 });
  team.observe([mate('p2', 0, -10), mate('p3', 0, -20)], self(), 0);
  assert.equal(team.leader.id, 'p2');
  team.observe([mate('p2', 0, -10), mate('p3', 0, -7)], self(), 0.1);
  assert.equal(team.leader.id, 'p2', '3 m nearer is not enough');
  team.observe([mate('p2', 0, -10), mate('p3', 0, -4)], self(), 0.2);
  assert.equal(team.leader.id, 'p3', '6 m nearer is');
});

test('TeamAwareness estimates the leader speed from two observations', () => {
  const team = new TeamAwareness();
  team.observe([mate('p2', 0, -10)], self(), 0);
  assert.equal(team.leaderSpeed, 0);
  team.observe([mate('p2', 0, -10.5)], self(), 0.1);
  assert.ok(Math.abs(team.leaderSpeed - 5) < 1e-9);
});

test('TeamAwareness finds the nearest downed mate within reach and the pinned ones', () => {
  const team = new TeamAwareness({ reviveRadius: 40 });
  team.observe([
    mate('p2', 0, -30, { standing: false, downed: true }),
    mate('p3', 0, -50, { standing: false, downed: true, human: false }),
  ], self(), 0);
  assert.equal(team.nearestDowned(self()).id, 'p2');
  assert.equal(team.nearestDowned(self(0, -100)), null, 'out of the call radius');
  team.observe([mate('p2', 0, -5, { pinned: true, holderId: 'z1' }), mate('p3', 0, -6, { pinned: true, downed: true })],
    self(), 0.1);
  assert.deepEqual(team.pinned().map(m => [m.id, m.holderId]), [['p2', 'z1']]);
  assert.equal(team.mate('p3').downed, true);
  assert.equal(team.mate('nope'), null);
});

test('TeamAwareness knows when the bot stands in the leader’s way', () => {
  const team = new TeamAwareness();
  // The leader faces −Z (yaw 0) and walks 3 m/s.
  team.observe([mate('p2', 0, 0)], self(0, -10), 0);
  team.observe([mate('p2', 0, -0.3)], self(0, -10), 0.1);
  assert.equal(team.inLeaderPath(self(0, -2)), true, 'ahead of him');
  assert.equal(team.inLeaderPath(self(0, 2)), false, 'behind him');
  assert.equal(team.inLeaderPath(self(2, -2)), false, 'beside him');
  assert.equal(team.inLeaderPath(self(0, -6)), false, 'too far ahead');
  team.observe([mate('p2', 0, -0.3)], self(0, -10), 0.2);
  assert.equal(team.inLeaderPath(self(0, -2)), false, 'he stands still');
});

// ---- FollowGoal ---------------------------------------------------------------------------------

function goalFor(options = {}) {
  const team = new TeamAwareness();
  const inner = { progress: (x, z) => x + z, canFinish: () => true, destination: () => ({ x: 9, z: 9 }) };
  const goal = new FollowGoal({}, team, { inner, ...options });
  const put = (leader, at, time = 0) => {
    team.observe([leader], at, time);
    return goal.destination(at);
  };
  return { team, goal, put };
}

test('FollowGoal stays put near the leader, follows past far, stops again inside near', () => {
  const { goal, put } = goalFor();
  const leader = mate('p2', 0, -10);
  assert.equal(put(leader, self(0, -7)), null, '3 m: close');
  assert.equal(put(leader, self(0, -4), 0.1), null, '6 m is not past far');
  assert.ok(put(leader, self(0, 0), 0.2), '10 m: follow');
  assert.ok(put(leader, self(0, -5), 0.3), '5 m: between near and far, still following');
  assert.equal(put(leader, self(0, -8), 0.4), null, '2 m: stop');
  assert.equal(goal.following, false);
  assert.equal(goal.destination(self()) === null, false, 'far again: follow');
});

test('FollowGoal aims behind the leader, one AI each side', () => {
  const left = goalFor({ slot: 0 });
  const right = goalFor({ slot: 1 });
  const leader = mate('p2', 0, -10); // faces −Z
  const a = left.put(leader, self());
  const b = right.put(leader, self());
  assert.ok(Math.abs(a.z - (-10 + 2.5)) < 1e-9, 'gap behind');
  assert.ok(Math.abs(b.z - a.z) < 1e-9);
  assert.ok(a.x < 0 && b.x > 0, 'slot 0 left of him, slot 1 right');
  assert.ok(Math.abs(a.x + 1.2) < 1e-9);
});

test('FollowGoal goes to the leader himself when the spot is behind a wall', () => {
  const { put } = goalFor({ lineFree: () => false });
  assert.deepEqual({ ...put(mate('p2', 3, -10), self()) }, { x: 3, z: -10 });
});

test('FollowGoal keeps its spot for half a second while the leader strolls', () => {
  const { put } = goalFor();
  const first = { ...put(mate('p2', 0, -10), self(), 0) };
  assert.deepEqual({ ...put(mate('p2', 0, -11), self(), 0.3) }, first, 'moved 1 m, 0.3 s: unchanged');
  const later = put(mate('p2', 0, -11), self(), 0.6);
  assert.notDeepEqual({ ...later }, first, 'refreshed after 0.5 s');
  const jump = put(mate('p2', 0, -15), self(), 0.7);
  assert.ok(Math.abs(jump.z - (-15 + 2.5)) < 1e-9, 'moved over 2 m: refreshed at once');
});

test('FollowGoal never finishes an objective and reports the level goal’s progress', () => {
  const { goal } = goalFor();
  assert.equal(goal.canFinish(), false);
  assert.equal(goal.progress(2, 3), 5);
  assert.equal(goal.destination(self()), null, 'nobody to follow');
});

// ---- Behaviours, on a stand-in brain ------------------------------------------------------------

function fakeBrain({ at = self(), slot = 0, leaderGoal = null } = {}) {
  const team = new TeamAwareness();
  const brain = {
    self: { ...at, yaw: 0 }, time: 5, slot, team,
    command: new BotCommand(), aim: new AimMotor(10),
    navigator: { pause() {} },
    contacts: new Map(),
    walkedTo: null, sprinted: false, stood: 0,
    goal: leaderGoal ?? { destination: () => null },
    loadout: {
      index: 0, current: null, bestCombatSlot: () => 0, at: () => ({ createShot: () => ({ range: 60 }) }),
    },
    skill: { engageRange: 30 },
    awareness: {
      contacts: new Map(),
      nearestDistance: () => brain.nearest ?? Infinity,
      target: () => null,
    },
    nearest: Infinity,
    walkTo(point, { sprint = false } = {}) {
      this.walkedTo = point;
      this.sprinted = sprint;
      this.command.moveWorld(point.x - this.self.x, point.z - this.self.z, this.aim.yaw);
    },
    standStill() {
      this.stood++;
      this.command.moveWorld(0, 0, this.aim.yaw);
    },
    holdAndScan() {
      this.scanned = true;
      this.standStill();
    },
    wantsSprint: () => true,
  };
  return brain;
}

test('FollowBehaviour walks to the follow spot, sprinting only when far behind', () => {
  const brain = fakeBrain();
  brain.team.observe([mate('p2', 0, -30)], brain.self, 5);
  brain.goal = { destination: () => ({ x: 0, z: -27 }) };
  new FollowBehaviour().update(0.03, brain);
  assert.equal(brain.command.moving, true);
  assert.equal(brain.sprinted, true, '30 m behind');
  brain.team.observe([mate('p2', 0, -8)], brain.self, 5.1);
  new FollowBehaviour().update(0.03, brain);
  assert.equal(brain.sprinted, false, '8 m behind');
});

test('FollowBehaviour steps out of the way of a walking leader', () => {
  const brain = fakeBrain({ at: self(0.3, -2) });
  brain.team.observe([mate('p2', 0, 0)], brain.self, 0);
  brain.team.observe([mate('p2', 0, -0.3)], brain.self, 0.1);
  assert.equal(brain.team.inLeaderPath(brain.self), true);
  new FollowBehaviour().update(0.03, brain);
  assert.equal(brain.command.right, true, 'to the side it already stands on');
  assert.equal(brain.command.forward, false);
});

test('FollowBehaviour otherwise keeps watch: slot 1 looks behind the leader', () => {
  const front = fakeBrain({ slot: 0 });
  const back = fakeBrain({ slot: 1 });
  for (const brain of [front, back]) {
    brain.team.observe([mate('p2', 0, -2, { yaw: 0.4 })], brain.self, 0);
    new FollowBehaviour().update(0.03, brain);
    assert.equal(brain.command.moving, false);
  }
  assert.ok(Math.abs(front.aim.wantYaw - 0.9) < 1e-9);
  assert.ok(Math.abs(back.aim.wantYaw - (0.4 + Math.PI)) < 1e-9);
});

test('FollowBehaviour holds and scans with nobody to follow', () => {
  const brain = fakeBrain();
  new FollowBehaviour().update(0.03, brain);
  assert.equal(brain.scanned, true);
});

test('ReviveBehaviour wants a downed mate, but waits for a bandage and for close zombies', () => {
  const revive = new ReviveBehaviour();
  const brain = fakeBrain();
  assert.equal(revive.wants(brain), false, 'nobody is down');
  brain.team.observe([mate('p2', 0, -5, { standing: false, downed: true })], brain.self, 0);
  assert.equal(revive.wants(brain), true);
  brain.nearest = 2;
  assert.equal(revive.wants(brain), false, 'a zombie 2 m away goes first');
  brain.loadout = { ...brain.loadout, index: 5, current: { progress: () => true } };
  brain.nearest = Infinity;
  assert.equal(revive.wants(brain), false, 'bandage in progress');
});

test('ReviveBehaviour holds the key once started, even with a zombie close', () => {
  const revive = new ReviveBehaviour();
  const brain = fakeBrain();
  brain.team.observe([mate('p2', 0, -1, { standing: false, downed: true })], brain.self, 0);
  revive.update(0.03, brain);
  assert.equal(brain.command.revive, true);
  assert.equal(brain.command.moving, false);
  brain.nearest = 1;
  assert.equal(revive.wants(brain), true, 'already holding the same teammate');
  revive.exit();
  assert.equal(revive.wants(brain), false, 'after letting go a close zombie comes first again');
});

test('ReviveBehaviour walks up to a mate out of reach', () => {
  const revive = new ReviveBehaviour();
  const brain = fakeBrain();
  brain.team.observe([mate('p2', 0, -6, { standing: false, downed: true })], brain.self, 0);
  revive.update(0.03, brain);
  assert.equal(brain.command.revive, false);
  assert.equal(brain.walkedTo.id, 'p2');
});

function contact(id, distance, extra = {}) {
  return { id, x: 0, z: -distance, y: 0, height: 1.8, headHeight: 1.4, distance, seen: true, noticeAt: 0, ...extra };
}

test('RescuePinnedBehaviour shoots the zombie holding a teammate, not the nearer one', () => {
  const rescue = new RescuePinnedBehaviour();
  const brain = fakeBrain();
  brain.awareness.contacts.set('plain', contact('plain', 3));
  brain.awareness.contacts.set('holder', contact('holder', 8));
  brain.team.observe([mate('p2', 0, -9, { pinned: true, holderId: 'holder' })], brain.self, 0);
  assert.equal(rescue.wants(brain), true);
  assert.equal(rescue.chooseTarget(brain).id, 'holder');
  assert.equal(rescue.name, 'rescue');
});

test('RescuePinnedBehaviour walks to the pinned teammate while the holder is out of sight', () => {
  const rescue = new RescuePinnedBehaviour();
  const brain = fakeBrain();
  brain.team.observe([mate('p2', 0, -9, { pinned: true, holderId: 'holder' })], brain.self, 0);
  brain.awareness.contacts.set('holder', contact('holder', 9, { seen: false }));
  assert.equal(rescue.chooseTarget(brain), null);
  rescue.update(0.03, brain);
  assert.equal(brain.walkedTo.id, 'p2');
  const far = fakeBrain({ at: self(0, 40) });
  far.team.observe([mate('p2', 0, -9, { pinned: true, holderId: 'holder' })], far.self, 0);
  assert.equal(rescue.wants(far), false, 'more than 20 m away');
});

test('LeashedLootBehaviour only goes for items near the person it follows', () => {
  const loot = new LeashedLootBehaviour({ leash: 8 });
  const brain = fakeBrain();
  const item = distance => ({ id: 'i', x: 0, z: -distance });
  assert.equal(loot.allows(item(5), brain), false, 'no leader');
  brain.team.observe([mate('p2', 0, 0)], brain.self, 0);
  assert.equal(loot.allows(item(12), brain), false);
  assert.equal(loot.allows(item(5), brain), true);
});

test('ObjectiveHandsReflex clears E only when the objective would answer it', () => {
  const reflex = new ObjectiveHandsReflex();
  const brain = fakeBrain();
  brain.command.interact = true;
  brain.objectiveInReach = false;
  reflex.apply(brain);
  assert.equal(brain.command.interact, true);
  brain.objectiveInReach = true;
  reflex.apply(brain);
  assert.equal(brain.command.interact, false);
});

// ---- TeammateBrain ------------------------------------------------------------------------------

test('TeammateBrain lists its behaviours in priority order, without boarding', async () => {
  const { TeammateBrain } = await import('../web/js/bots/TeammateBrain.js');
  assert.deepEqual(TeammateBrain.teammateBehaviours().map(b => b.name),
    ['rescue', 'revive', 'heal', 'engage', 'investigate', 'loot', 'follow']);
  const reflexes = TeammateBrain.teammateReflexes();
  assert.equal(reflexes.at(-1).constructor.name, 'ObjectiveHandsReflex', 'last, so nothing presses E after it');
});

test('TeammateBrain.create builds a follow goal and staggers the second AI by one step', async () => {
  const { TeammateBrain } = await import('../web/js/bots/TeammateBrain.js');
  const pathFinder = { lineFree: () => true, createRoute: () => ({ points: [], length: 0 }) };
  const first = TeammateBrain.create({ level: {}, collision: null, pathFinder, slot: 0 });
  const second = TeammateBrain.create({ level: {}, collision: null, pathFinder, skill: 'expert', slot: 1 });
  assert.equal(first.goal.constructor.name, 'FollowGoal');
  assert.equal(first.goal.team, first.team);
  assert.equal(second.skill.name, 'expert');
  assert.ok(second._nextThinkAt > first._nextThinkAt);
});

test('TeammateBrain follows a person and revives a downed one through the view', async () => {
  const { TeammateBrain } = await import('../web/js/bots/TeammateBrain.js');
  const { Loadout } = await import('../web/js/bots/Loadout.js');
  const pathFinder = { lineFree: () => true, createRoute: () => ({ points: [], length: 0 }) };
  const brain = TeammateBrain.create({ level: {}, collision: null, pathFinder, random: () => 0.5 });
  const mates = [mate('p1', 0, -12)];
  const view = {
    time: 0,
    self: () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, health: 100, maxHealth: 100, alive: true, downed: false,
      stamina: 1, canSprint: true }),
    loadout: new Loadout(null), enemies: [], items: () => [], mates: () => mates, objectiveOffered: () => false,
  };
  let command;
  for (let i = 0; i < 30; i++) { view.time += 1 / 30; command = brain.update(1 / 30, view); }
  assert.equal(brain.behaviour.name, 'follow');
  assert.equal(command.forward || command.left || command.right, true, 'walks toward the person');
  mates[0] = mate('p1', 0, -1, { standing: false, downed: true });
  for (let i = 0; i < 12; i++) { view.time += 1 / 30; command = brain.update(1 / 30, view); }
  assert.equal(brain.behaviour.name, 'revive');
  assert.equal(command.revive, true);
});
