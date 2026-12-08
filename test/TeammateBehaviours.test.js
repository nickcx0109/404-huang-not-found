import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamAwareness } from '../web/js/bots/TeamAwareness.js';
import { FollowGoal } from '../web/js/bots/FollowGoal.js';
import { BotCommand } from '../web/js/bots/BotCommand.js';
import { AimMotor } from '../web/js/bots/AimMotor.js';
import { FollowBehaviour } from '../web/js/bots/behaviours/FollowBehaviour.js';
import { InvestigateBehaviour } from '../web/js/bots/behaviours/InvestigateBehaviour.js';
import { ReviveBehaviour } from '../web/js/bots/behaviours/ReviveBehaviour.js';
import { RescuePinnedBehaviour } from '../web/js/bots/behaviours/RescuePinnedBehaviour.js';
import { HoldPositionBehaviour } from '../web/js/bots/behaviours/HoldPositionBehaviour.js';
import { LeashedReviveBehaviour } from '../web/js/bots/behaviours/LeashedReviveBehaviour.js';
import { LeashedRescueBehaviour } from '../web/js/bots/behaviours/LeashedRescueBehaviour.js';
import { SquadOrder } from '../web/js/bots/SquadOrder.js';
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

test('FollowGoal with a wall behind the leader takes its own side in front of him, so two AIs do not stack', () => {
  // The leader stands with his back to a wall (a gate behind him, +Z): every spot behind him is in the wall.
  const lineFree = (ax, az, bx, bz) => bz <= az;
  const left = goalFor({ slot: 0, lineFree });
  const right = goalFor({ slot: 1, lineFree });
  const leader = mate('p2', 0, -10); // faces −Z
  const a = left.put(leader, self(0, -30));
  const b = right.put(leader, self(0, -30));
  assert.ok(a.z < -10 && b.z < -10, 'in front of him, where the way is free');
  assert.ok(a.x < 0 && b.x > 0, 'slot 0 still on his left, slot 1 on his right');
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 2, 'two separate spots, not the leader himself twice');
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

test('FollowBehaviour: two AIs that stopped on one spot step apart, each away from the other', () => {
  // Both walked the same way to the leader and stopped where they crossed `near`: on top of each other.
  const left = fakeBrain({ at: self(0, 0), slot: 0 });
  const right = fakeBrain({ at: self(0.2, 0), slot: 1 });
  left.team.observe([mate('p2', 0, -3.4), mate('p3', 0.2, 0, { human: false })], left.self, 0);
  right.team.observe([mate('p2', 0, -3.4), mate('p1', 0, 0, { human: false })], right.self, 0);
  new FollowBehaviour().update(0.03, left);
  new FollowBehaviour().update(0.03, right);
  assert.equal(left.command.left, true, 'slot 0 steps away to its left (−X)');
  assert.equal(right.command.right, true, 'slot 1 steps away to its right (+X)');
  assert.equal(left.stood + right.stood, 0);
  // Exactly one spot: the slot picks the side.
  const a = fakeBrain({ at: self(0, 0), slot: 0 });
  const b = fakeBrain({ at: self(0, 0), slot: 1 });
  a.team.observe([mate('p2', 0, -3.4), mate('p3', 0, 0, { human: false })], a.self, 0);
  b.team.observe([mate('p2', 0, -3.4), mate('p1', 0, 0, { human: false })], b.self, 0);
  new FollowBehaviour().update(0.03, a);
  new FollowBehaviour().update(0.03, b);
  assert.equal(a.command.left, true);
  assert.equal(b.command.right, true);
});

test('FollowBehaviour keeps still beside an AI with room between them, and beside a downed one', () => {
  const brain = fakeBrain({ at: self(0, 0), slot: 1 });
  brain.team.observe([mate('p2', 0, -3.4), mate('p1', 1.5, 0, { human: false })], brain.self, 0);
  new FollowBehaviour().update(0.03, brain);
  assert.equal(brain.command.moving, false, '1.5 m apart is room enough');
  const over = fakeBrain({ at: self(0, 0), slot: 1 });
  over.team.observe([mate('p2', 0, -3.4), mate('p1', 0.2, 0, { human: false, standing: false, downed: true })], over.self, 0);
  new FollowBehaviour().update(0.03, over);
  assert.equal(over.command.moving, false, 'a downed AI is revived, not stepped away from');
});

test('InvestigateBehaviour turns toward a zombie it only hears, but gives up on one that never shows', () => {
  const brain = fakeBrain();
  let heard = { id: 'z1', x: 0, z: 3 };
  brain.awareness.heardOnly = () => heard;
  const investigate = new InvestigateBehaviour();
  brain.time = 10;
  assert.equal(investigate.wants(brain), true, 'heard behind a wall: look');
  investigate.update(0.03, brain);
  assert.equal(brain.stood, 1);
  brain.time = 11.5;
  assert.equal(investigate.wants(brain), true, 'still turning toward it');
  // Stuck behind the wall for good: the AI must not stand there while the person walks away.
  brain.time = 13;
  assert.equal(investigate.wants(brain), false, 'never seen: back to following');
  brain.time = 20;
  assert.equal(investigate.wants(brain), false, 'the same zombie does not hold it again');
  heard = { id: 'z2', x: 3, z: 0 };
  assert.equal(investigate.wants(brain), true, 'another noise is worth a look');
  heard = null;
  assert.equal(investigate.wants(brain), false);
  heard = { id: 'z2', x: 3, z: 0 };
  brain.time = 21;
  assert.equal(investigate.wants(brain), true, 'heard again after it went quiet (or came into view): a fresh look');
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
    ['rescue', 'revive', 'heal', 'engage', 'clear-line', 'investigate', 'fetch', 'hold', 'loot', 'follow']);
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

// ---- G71: no blast next to a teammate -----------------------------------------------------------

test('BlastSafety: an unlit zombie is always fine to shoot, a lit one only when its blast reaches nobody', async () => {
  const { BlastSafety } = await import('../web/js/bots/BlastSafety.js');
  const team = new TeamAwareness();
  team.observe([mate('p1', 0, -10)], self(), 0);
  const safety = new BlastSafety();
  const bomb = (x, z, extra = {}) => ({ x, z, fusing: true, blastRadius: 3, ...extra });
  assert.equal(safety.allows(bomb(0, -9, { fusing: false }), self(), team), true, 'unlit: dies without a blast');
  assert.equal(safety.allows(bomb(0, -9), self(), team), false, 'lit, 1 m from the teammate');
  assert.equal(safety.allows(bomb(0, -6.9), self(0, 8), team), true, 'lit, 3.1 m from him (radius 0): just out');
  assert.equal(safety.allows(bomb(0, -5), self(0, 8), team), true, 'lit, 5 m from him and 13 m from the shooter');
  assert.equal(safety.allows(bomb(0, -3, { blastRadius: 0 }), self(), team), true, 'a zombie that has no blast');
  assert.equal(safety.allows(bomb(0, -2), self(), team), false, 'lit, 2 m from the shooter itself');
});

test('BlastSafety counts the body radius, downed teammates and AIs, and not the dead', async () => {
  const { BlastSafety } = await import('../web/js/bots/BlastSafety.js');
  const safety = new BlastSafety();
  const lit = { x: 0, z: -20, fusing: true, blastRadius: 3 };
  const check = extra => {
    const team = new TeamAwareness();
    team.observe([mate('p2', 3.3, -20, extra)], self(), 0);
    return safety.allows(lit, self(), team);
  };
  assert.equal(check({}), true, 'centre 3.3 m away, no body radius');
  assert.equal(check({ radius: 0.4 }), false, 'its body reaches into the blast (AreaDamage measures to the edge)');
  assert.equal(check({ radius: 0.4, standing: false, downed: true }), false, 'a downed teammate is hurt too');
  assert.equal(check({ radius: 0.4, human: false }), false, 'so is an AI');
  assert.equal(check({ radius: 0.4, standing: false, downed: false }), true, 'a dead one is not');
});

async function engagedBrain(enemies, mates, selfPose = { x: 0, z: 0 }) {
  const { TeammateBrain } = await import('../web/js/bots/TeammateBrain.js');
  const { Loadout } = await import('../web/js/bots/Loadout.js');
  const pathFinder = { lineFree: () => true, createRoute: () => ({ points: [], length: 0 }) };
  const brain = TeammateBrain.create({ level: {}, collision: null, pathFinder, random: () => 0.5 });
  const pistol = { createShot: () => ({ range: 40 }), usesAmmo: true, ammo: 10, magazine: 10, reserve: 40,
    maxReserve: 100, automatic: true, reloading: false };
  const view = {
    time: 0,
    self: () => ({ x: selfPose.x, y: 0, z: selfPose.z, yaw: 0, pitch: 0, health: 100, maxHealth: 100, alive: true,
      downed: false, stamina: 1, canSprint: true, radius: 0.4 }),
    loadout: new Loadout({ weapons: [null, pistol, null, null, null, null, null], index: 1 }),
    enemies, items: () => [], mates: () => mates, objectiveOffered: () => false,
  };
  const run = seconds => {
    for (let i = 0; i < seconds * 30; i++) {
      view.time += 1 / 30;
      brain.update(1 / 30, view);
    }
  };
  return { brain, view, run };
}

const enemy = (id, type, x, z, extra = {}) => ({
  id, type, active: true, height: 1.8, headHeight: 1.4, position: { x, y: 0, z }, damageable: { alive: true },
  radius: 0.4, ...extra,
});

test('a teammate AI will not shoot a lit Exploder within the blast radius of a person', async () => {
  const person = mate('p1', 0, -14, { radius: 0.4 });
  const lit = enemy('bomb', 'exploder', 0, -12, { fusing: true, blastRadius: 3 });
  const { brain, run } = await engagedBrain([lit], [person]);
  run(1.5);
  assert.equal(brain.command.fire, false, 'never pulls the trigger');
  assert.notEqual(brain.behaviour?.name, 'engage');
  // The person steps out of the blast: now it shoots.
  person.z = -20;
  run(1);
  assert.equal(brain.behaviour.name, 'engage');
  assert.equal(brain.command.fire, true);
});

test('a teammate AI shoots an unlit Exploder even when it stands next to a person', async () => {
  const person = mate('p1', 0, -14, { radius: 0.4 });
  const unlit = enemy('bomb', 'exploder', 0, -12, { fusing: false, blastRadius: 3 });
  const { brain, run } = await engagedBrain([unlit], [person]);
  run(1.5);
  assert.equal(brain.behaviour.name, 'engage');
  assert.equal(brain.command.fire, true, 'killing it before the fuse is lit is the way to save the person');
});

test('a teammate AI picks another zombie when the nearest one is a lit Exploder next to a person', async () => {
  const person = mate('p1', 0, -9, { radius: 0.4 });
  const lit = enemy('bomb', 'exploder', 0, -8, { fusing: true, blastRadius: 3 });
  const walker = enemy('walker', 'walker', 0, -20);
  const { brain, run } = await engagedBrain([lit, walker], [person]);
  run(1.5);
  assert.equal(brain.behaviour.name, 'engage');
  assert.equal(brain.behaviour.targetId, 'walker');
  assert.equal(brain.command.fire, true);
});

test('the solo simulated player has no target filter and still shoots a lit Exploder', async () => {
  const { PlayerBrain } = await import('../web/js/bots/PlayerBrain.js');
  const { Perception } = await import('../web/js/bots/Perception.js');
  const { SkillProfile } = await import('../web/js/bots/SkillProfile.js');
  const { Navigator } = await import('../web/js/bots/Navigator.js');
  const { Loadout } = await import('../web/js/bots/Loadout.js');
  const pathFinder = { lineFree: () => true, createRoute: () => ({ points: [], length: 0 }) };
  const brain = new PlayerBrain({
    skill: SkillProfile.get('normal'), perception: new Perception(null), navigator: new Navigator(pathFinder),
    goal: { destination: () => null, progress: () => 0, canFinish: () => false }, random: () => 0.5,
  });
  assert.equal(brain.targetFilter, null);
  const pistol = { createShot: () => ({ range: 40 }), usesAmmo: true, ammo: 10, magazine: 10, reserve: 40,
    maxReserve: 100, automatic: true, reloading: false };
  const view = {
    time: 0,
    self: () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, health: 100, maxHealth: 100, alive: true, downed: false,
      stamina: 1, canSprint: true }),
    loadout: new Loadout({ weapons: [null, pistol, null, null, null, null, null], index: 1 }),
    enemies: [enemy('bomb', 'exploder', 0, -12, { fusing: true, blastRadius: 3 })], items: () => [],
  };
  for (let i = 0; i < 45; i++) { view.time += 1 / 30; brain.update(1 / 30, view); }
  assert.equal(brain.behaviour.name, 'engage');
  assert.equal(brain.command.fire, true);
});

// ---- G72: no shot into a fuel barrel next to a teammate -----------------------------------------

async function barrelWorld(barrels) {
  const { FuelField } = await import('../web/js/game/fuel/FuelField.js');
  const { FuelBarrelTargets } = await import('../web/js/game/fuel/FuelBarrelTargets.js');
  const field = FuelField.fromLevel({ markers: barrels.map(([x, z], i) => ({ id: 'fuel_0' + i, type: 'fuel', x, z, r: 1 })) },
    { required: 1, total: barrels.length });
  return { field, targets: new FuelBarrelTargets(field) };
}

/** A barrel on a person's back at (x, z): a bullet at the person's back height hits it (carried hit box 0.62-1.4 m). */
async function carriedBarrel(person) {
  const { field, targets } = await barrelWorld([[person.x, person.z]]);
  const barrel = field.barrels[0];
  barrel.liftBy(person.id);
  const sync = () => barrel.follow(person);
  sync();
  return { field, targets, barrel, sync };
}

test('BlastSafety keeps only barrels whose blast reaches a teammate or the shooter, and asks the game hit test', async () => {
  const { BlastSafety } = await import('../web/js/bots/BlastSafety.js');
  const { field, targets } = await barrelWorld([[0, -10], [20, -10]]);
  const team = new TeamAwareness();
  team.observe([mate('p1', 1, -8, { radius: 0.4 })], self(), 0);
  const safety = new BlastSafety();
  const origin = { x: 0, y: 0, z: 0 };
  safety.refresh(targets.hazards(), origin, team);
  assert.deepEqual(safety.dangerous.map(h => h.id), ['fuel_00'], 'the far barrel reaches nobody');
  const walker = { x: 0, y: -2, z: -20, height: 1.8, distance: 20 }; // down a slope: the line dips to the barrel
  assert.equal(safety.targetLineBlocked(origin, walker), true, 'barrel on the line, nearer than the zombie');
  assert.equal(safety.targetLineBlocked(origin, { ...walker, y: 0 }), false, 'on level ground the line runs over a standing barrel');
  assert.equal(safety.targetLineBlocked(origin, { ...walker, x: 4, distance: 20.4 }), false, 'line passes 2 m beside it');
  assert.equal(safety.targetLineBlocked(origin, { ...walker, z: -6, distance: 6 }), false, 'the zombie is nearer than the barrel');
  assert.equal(safety.aimBlocked(origin, 0, -0.08, 20), true, 'aiming low at the barrel');
  assert.equal(safety.aimBlocked(origin, 0.5, -0.08, 20), false, 'aiming well to one side');
  assert.equal(safety.aimBlocked(origin, 0, 0, 20), false, 'aiming level, over it');
  field.barrels[0].destroy();
  safety.refresh(targets.hazards(), origin, team);
  assert.equal(safety.dangerous.length, 0, 'a barrel that already blew up is no hazard');
  safety.refresh([], origin, team);
  assert.equal(safety.targetLineBlocked(origin, walker), false);
});

test('a teammate AI does not shoot through the barrel on a person back, and shoots once it is off the line', async () => {
  const person = mate('p1', 0, -10, { radius: 0.4 });
  const { targets, sync } = await carriedBarrel(person);
  const walker = enemy('walker', 'walker', 0, -12);
  const { brain, view, run } = await engagedBrain([walker], [person]);
  view.hazards = () => targets.hazards();
  run(1.5);
  assert.equal(brain.command.fire, false);
  assert.equal(brain.behaviour.name, 'clear-line', 'it side-steps instead of freezing');
  person.x = 12;
  person.z = -30;
  sync();
  run(1);
  assert.equal(brain.behaviour.name, 'engage');
  assert.equal(brain.command.fire, true, 'the barrel is off the line');
});

test('a teammate AI shoots when the barrel is off its line of fire, and protects itself too', async () => {
  {
    const person = mate('p1', 5, -9, { radius: 0.4 });
    const { targets } = await carriedBarrel(person);
    const { brain, view, run } = await engagedBrain([enemy('walker', 'walker', 0, -20)], [person]);
    view.hazards = () => targets.hazards();
    run(1.5);
    assert.equal(brain.behaviour.name, 'engage');
    assert.equal(brain.command.fire, true, 'a barrel 5 m aside is not on the line');
  }
  {
    // A zombie 3 m below, a barrel 2.5 m in front: the shot dips onto it and the blast would reach the shooter.
    const { targets } = await barrelWorld([[0, -2.5]]);
    const low = enemy('low', 'walker', 0, -8);
    low.position.y = -3;
    const { brain, view, run } = await engagedBrain([low], []);
    view.hazards = () => targets.hazards();
    run(1.5);
    assert.equal(brain.command.fire, false, 'its own blast');
    assert.equal(brain.behaviour.name, 'clear-line');
  }
});

test('a teammate AI picks a zombie whose line is clear when another one stands behind a dangerous barrel', async () => {
  const person = mate('p1', 0, -10, { radius: 0.4 });
  const { targets } = await carriedBarrel(person);
  const behind = enemy('behind', 'walker', 0, -12);
  const aside = enemy('aside', 'walker', 6, -20);
  const { brain, view, run } = await engagedBrain([behind, aside], [person]);
  view.hazards = () => targets.hazards();
  run(2);
  assert.equal(brain.behaviour.name, 'engage');
  assert.equal(brain.behaviour.targetId, 'aside');
  assert.equal(brain.command.fire, true);
});

test('the solo simulated player never reads barrels and has no aim guard', async () => {
  const { PlayerBrain } = await import('../web/js/bots/PlayerBrain.js');
  const { TeammateBrain } = await import('../web/js/bots/TeammateBrain.js');
  assert.equal(PlayerBrain.standardBehaviours().some(b => b.name === 'clear-line'), false);
  assert.equal(TeammateBrain.teammateBehaviours().map(b => b.name).includes('clear-line'), true);
  const { targets } = await barrelWorld([[0, -10]]);
  const { Perception } = await import('../web/js/bots/Perception.js');
  const { SkillProfile } = await import('../web/js/bots/SkillProfile.js');
  const { Navigator } = await import('../web/js/bots/Navigator.js');
  const { Loadout } = await import('../web/js/bots/Loadout.js');
  const pathFinder = { lineFree: () => true, createRoute: () => ({ points: [], length: 0 }) };
  const brain = new PlayerBrain({
    skill: SkillProfile.get('normal'), perception: new Perception(null), navigator: new Navigator(pathFinder),
    goal: { destination: () => null, progress: () => 0, canFinish: () => false }, random: () => 0.5,
  });
  assert.equal(brain.aimGuard, null);
  let asked = 0;
  const pistol = { createShot: () => ({ range: 40 }), usesAmmo: true, ammo: 10, magazine: 10, reserve: 40,
    maxReserve: 100, automatic: true, reloading: false };
  const view = {
    time: 0,
    self: () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, health: 100, maxHealth: 100, alive: true, downed: false,
      stamina: 1, canSprint: true }),
    loadout: new Loadout({ weapons: [null, pistol, null, null, null, null, null], index: 1 }),
    enemies: [enemy('walker', 'walker', 0, -20)], items: () => [], hazards: () => { asked++; return targets.hazards(); },
  };
  for (let i = 0; i < 45; i++) { view.time += 1 / 30; brain.update(1 / 30, view); }
  assert.equal(asked, 0);
  assert.equal(brain.command.fire, true, 'shoots straight through the barrel line like before');
});

// ---- hold here (G74b) ---------------------------------------------------------------------------

function holding(brain, spots = [{ x: 0, z: 0, yaw: 1 }, { x: 5, z: 0, yaw: 2 }]) {
  const order = new SquadOrder();
  order.hold(spots);
  brain.order = order;
  return order;
}

test('HoldPositionBehaviour wants nothing without an order, and only while holding with a spot for its slot', () => {
  const hold = new HoldPositionBehaviour();
  const brain = fakeBrain();
  assert.equal(hold.name, 'hold');
  assert.equal(hold.wants(brain), false, 'a brain without an order (the server\'s)');
  brain.order = new SquadOrder();
  assert.equal(hold.wants(brain), false, 'following');
  holding(brain);
  assert.equal(hold.wants(brain), true);
  brain.slot = 2;
  assert.equal(hold.wants(brain), false, 'no spot for a third AI');
});

test('HoldPositionBehaviour stands on its spot looking the way it faced, the second AI the other way', () => {
  const hold = new HoldPositionBehaviour();
  const first = fakeBrain({ slot: 0 });
  const order = holding(first);
  first.goal = { destination: () => null };
  hold.update(0.03, first);
  assert.equal(first.command.moving, false);
  assert.equal(first.stood, 1);
  assert.equal(first.aim.wantYaw, order.spotFor(0).yaw);
  const second = fakeBrain({ slot: 1 });
  second.order = order;
  second.goal = { destination: () => null };
  hold.update(0.03, second);
  assert.ok(Math.abs(second.aim.wantYaw - (order.spotFor(1).yaw + Math.PI)) < 1e-9);
});

test('HoldPositionBehaviour walks back to the spot when it was pushed off, sprinting only from afar', () => {
  const hold = new HoldPositionBehaviour();
  const brain = fakeBrain({ at: self(5, 0) });
  const order = holding(brain);
  brain.goal = { destination: () => order.spotFor(0) };
  hold.update(0.03, brain);
  assert.deepEqual(brain.walkedTo, { x: 0, z: 0, yaw: 1 });
  assert.equal(brain.sprinted, false, '5 m is not far');
  const far = fakeBrain({ at: self(20, 0) });
  far.order = order;
  far.goal = { destination: () => order.spotFor(0) };
  hold.update(0.03, far);
  assert.equal(far.sprinted, true);
});

test('LeashedReviveBehaviour is ReviveBehaviour without an order or while following', () => {
  const plain = new ReviveBehaviour();
  const leashed = new LeashedReviveBehaviour();
  assert.equal(leashed.name, 'revive');
  const brain = fakeBrain();
  brain.team.observe([mate('p2', 0, -30, { standing: false, downed: true })], brain.self, 0);
  assert.equal(leashed.target(brain).id, plain.target(brain).id);
  brain.order = new SquadOrder();
  assert.equal(leashed.target(brain).id, 'p2', 'following: any downed mate within the call radius');
  assert.equal(leashed.wants(brain), plain.wants(brain));
});

test('LeashedReviveBehaviour holding: a downed mate outside the leash is left, one inside is reached', () => {
  const leashed = new LeashedReviveBehaviour();
  const brain = fakeBrain();
  holding(brain);
  brain.team.observe([mate('p2', 0, -25, { standing: false, downed: true })], brain.self, 0);
  assert.equal(leashed.wants(brain), false, '25 m from the spot, past the 15 m leash');
  brain.team.observe([mate('p2', 0, -25, { standing: false, downed: true }),
    mate('p3', 0, -12, { standing: false, downed: true, human: false })], brain.self, 0.1);
  assert.equal(leashed.target(brain).id, 'p3', 'the nearer one is inside the leash');
  brain.team.observe([mate('p3', 0, -30, { standing: false, downed: true }),
    mate('p2', 3, -10, { standing: false, downed: true })], brain.self, 0.2);
  assert.equal(leashed.target(brain).id, 'p2', 'only mates inside the leash are candidates');
  assert.equal(leashed.wants(brain), true);
});

test('LeashedReviveBehaviour holding: the nearest outside the leash does not hide a second inside it', () => {
  const leashed = new LeashedReviveBehaviour();
  const brain = fakeBrain({ at: self(0, -24) });
  holding(brain);
  // Standing 24 m out: p2 (22 m from the spot, nearer to the AI) is outside; p3 (10 m from the spot) is inside.
  brain.team.observe([mate('p2', 0, -22.5, { standing: false, downed: true }),
    mate('p3', 10, 0, { standing: false, downed: true })], brain.self, 0);
  assert.equal(leashed.target(brain).id, 'p3');
});

test('LeashedRescueBehaviour holding: only a pinned mate within the leash', () => {
  const rescue = new LeashedRescueBehaviour();
  assert.equal(rescue.name, 'rescue');
  const brain = fakeBrain();
  brain.team.observe([mate('p2', 0, -9, { pinned: true, holderId: 'z' })], brain.self, 0);
  assert.equal(rescue.wants(brain), true, 'no order: as before');
  holding(brain);
  assert.equal(rescue.wants(brain), true, 'inside the leash');
  brain.team.observe([mate('p2', 0, -18, { pinned: true, holderId: 'z' })], brain.self, 0.1);
  assert.equal(rescue.wants(brain), false, 'outside the leash');
});
