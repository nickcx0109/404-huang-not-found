import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamAwareness } from '../web/js/bots/TeamAwareness.js';
import { FollowGoal } from '../web/js/bots/FollowGoal.js';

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
