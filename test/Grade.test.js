import test from 'node:test';
import assert from 'node:assert/strict';
import { GRADE, GRADE_LETTERS, gradeFor, gradeTeam, letterFor } from '../web/js/game/stats/Grade.js';

const row = (id, extra = {}) => ({ id, kills: 0, revives: 0, downs: 0, weapon: null, shots: 0, hits: 0, friendlyDamage: 0, rescued: 0, ...extra });
const parts = (r, team, won = false) => gradeFor(r, team, { won }).parts;

test('kills: a fair share of the team kills earns the full 30, carrying more is capped', () => {
  const team = [row('a', { kills: 10 }), row('b', { kills: 5 }), row('c', { kills: 0 })];
  assert.equal(parts(team[0], team).kills, 30, 'above the share (5) is capped');
  assert.equal(parts(team[1], team).kills, 30, 'exactly the share');
  assert.equal(parts(team[2], team).kills, 0);
  const uneven = [row('a', { kills: 9 }), row('b', { kills: 3 })];
  assert.equal(parts(uneven[1], uneven).kills, 15, '3 of a share of 6');
  const solo = [row('a', { kills: 40 })];
  assert.equal(parts(solo[0], solo).kills, 30);
  const idle = [row('a')];
  assert.equal(parts(idle[0], idle).kills, 0, 'nobody killed anything');
});

test('accuracy: under 10 shots is neutral 12, otherwise 15% to 60% maps onto 0 to 20', () => {
  const at = (shots, hits) => parts(row('a', { shots, hits }), [row('a')]).accuracy;
  assert.equal(at(9, 9), 12);
  assert.equal(at(0, 0), 12);
  assert.equal(at(10, 1.5), 0, '15%');
  assert.equal(at(10, 0), 0, 'below the floor');
  assert.equal(at(100, 60), 20, '60%');
  assert.equal(at(100, 100), 20, 'above the ceiling');
  assert.ok(Math.abs(at(80, 30) - 10) < 1e-9, '37.5%');
});

test('survival: 25 minus 8 per down, never below 0', () => {
  const at = downs => parts(row('a', { downs }), [row('a')]).survival;
  assert.deepEqual([0, 1, 3, 4].map(at), [25, 17, 1, 0]);
});

test('outcome: 10 for a win, 0 for a loss', () => {
  const team = [row('a')];
  assert.equal(parts(team[0], team, true).outcome, 10);
  assert.equal(parts(team[0], team, false).outcome, 0);
});

test('teamwork: full when nobody needed rescuing or playing solo, else revives against a fair share', () => {
  const solo = [row('a', { rescued: 3 })];
  assert.equal(parts(solo[0], solo).teamwork, 15, 'solo');
  const calm = [row('a'), row('b'), row('c')];
  assert.equal(parts(calm[0], calm).teamwork, 15, 'N = 0');
  // teammates of a were rescued 4 times in all, 3 players: share = ceil(4 / 2) = 2
  const team = revives => [row('a', { revives }), row('b', { rescued: 3 }), row('c', { rescued: 1 })];
  assert.equal(parts(team(1)[0], team(1)).teamwork, 7.5);
  assert.equal(parts(team(2)[0], team(2)).teamwork, 15);
  assert.equal(parts(team(5)[0], team(5)).teamwork, 15);
  assert.equal(parts(team(0)[0], team(0)).teamwork, 0);
  // a player's own rescues do not count as work they owe
  const own = [row('a', { rescued: 5 }), row('b')];
  assert.equal(parts(own[0], own).teamwork, 15);
});

test('teamwork: every 20 friendly damage costs 1 point, at most 15, never below 0', () => {
  const at = friendlyDamage => { const team = [row('a', { friendlyDamage }), row('b')]; return parts(team[0], team).teamwork; };
  assert.equal(at(19.9), 15);
  assert.equal(at(39), 14);
  assert.equal(at(200), 5);
  assert.equal(at(1000), 0);
  const team = [row('a', { friendlyDamage: 1000 }), row('b', { rescued: 2 })];
  assert.equal(parts(team[0], team).teamwork, 0, 'floors at 0');
});

test('letterFor at every threshold', () => {
  const letters = [100, 90, 89, 75, 74, 60, 59, 45, 44, 0].map(letterFor);
  assert.deepEqual(letters, ['S', 'S', 'A', 'A', 'B', 'B', 'C', 'C', 'D', 'D']);
  assert.ok(GRADE_LETTERS.has('S') && GRADE_LETTERS.has('D') && !GRADE_LETTERS.has('E'));
});

test('gradeFor: a perfect solo winner scores 100 S', () => {
  const solo = [row('a', { kills: 20, shots: 100, hits: 80 })];
  const result = gradeFor(solo[0], solo, { won: true });
  assert.equal(result.score, 100);
  assert.equal(result.grade, 'S');
});

test('gradeFor: 89.5 rounds to 90 and is an S', () => {
  // kills 30 + survival 25 + teamwork 15 + outcome 10 = 80; accuracy must be 9.5 -> (hits/shots - .15)/.45 = 0.475
  const hitsPerHundred = (0.15 + 0.45 * 0.475) * 100;
  const solo = [row('a', { kills: 5, shots: 100, hits: hitsPerHundred })];
  const result = gradeFor(solo[0], solo, { won: true });
  assert.ok(Math.abs(result.parts.accuracy - 9.5) < 1e-9);
  assert.equal(result.score, 90);
  assert.equal(result.grade, 'S');
});

test('gradeTeam keeps every row field and adds only grade and score; missing fields read as 0', () => {
  const rows = [row('a', { kills: 3, weapon: 'pistol' }), { id: 'b' }];
  const graded = gradeTeam(rows, { won: false });
  assert.deepEqual(graded.map(r => r.id), ['a', 'b']);
  assert.equal(graded[0].weapon, 'pistol');
  assert.deepEqual(Object.keys(graded[0]).filter(key => !(key in rows[0])).sort(), ['grade', 'score']);
  assert.deepEqual(Object.keys(graded[1]).sort(), ['grade', 'id', 'score']);
  assert.equal(typeof graded[1].score, 'number');
  assert.ok(GRADE_LETTERS.has(graded[1].grade));
  assert.ok('grade' in graded[0] && !('grade' in rows[0]), 'the input rows are not changed');
  assert.deepEqual(gradeTeam([], { won: true }), []);
  assert.equal(GRADE.lowest, 'D');
});
