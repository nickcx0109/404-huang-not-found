import test from 'node:test';
import assert from 'node:assert/strict';
import { TeamTravel } from '../web/js/game/TeamTravel.js';

const player = alive => ({ damageable: { alive } });

test('everyone alive may leave', () => {
  assert.equal(TeamTravel.canLeave([player(true), player(true)]), true);
});

test('one downed player keeps the team from leaving', () => {
  assert.equal(TeamTravel.canLeave([player(true), player(false)]), false);
});

test('an empty team may leave', () => {
  assert.equal(TeamTravel.canLeave([]), true);
});
