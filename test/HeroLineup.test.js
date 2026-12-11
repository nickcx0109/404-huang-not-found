import test from 'node:test';
import assert from 'node:assert/strict';
import { HeroLineup } from '../web/js/ui/hud/logic/HeroLineup.js';
import { HERO_IDS } from '../web/js/game/heroes/heroes.js';

const roster = [
  { id: 'p1', name: 'Ann', displayId: 'Ann#0001', you: false, host: true, hero: 'B' },
  { id: 'p2', name: 'Bo', you: true, host: false, hero: null },
  { id: 'p3', name: 'Cy', you: false, host: false, hero: null },
];

test('each hero is free, mine or taken, and a taken one names who has it', () => {
  assert.deepEqual(HeroLineup.cards(roster, HERO_IDS), [
    { hero: 'A', state: 'free', owner: '', slot: null },
    { hero: 'B', state: 'taken', owner: 'Ann', slot: 1 },
    { hero: 'C', state: 'free', owner: '', slot: null },
  ]);
  const picked = roster.map(player => (player.you ? { ...player, hero: 'C' } : player));
  assert.deepEqual(HeroLineup.cards(picked, HERO_IDS).map(card => card.state), ['free', 'taken', 'mine']);
  assert.deepEqual(HeroLineup.cards(null, HERO_IDS).map(card => card.state), ['free', 'free', 'free']);
});

test('the lineup knows my hero, who the team waits for and when everyone is set', () => {
  assert.equal(HeroLineup.mine(roster), null);
  assert.deepEqual(HeroLineup.waitingFor(roster), ['Cy'], 'never myself: I know whether I have chosen');
  assert.equal(HeroLineup.complete(roster), false);
  const all = [{ ...roster[0] }, { ...roster[1], hero: 'A' }, { ...roster[2], hero: 'C' }];
  assert.equal(HeroLineup.mine(all), 'A');
  assert.deepEqual(HeroLineup.waitingFor(all), []);
  assert.equal(HeroLineup.complete(all), true);
  assert.equal(HeroLineup.complete([]), false, 'an empty team is not a ready team');
  assert.equal(HeroLineup.nameOf({ name: 'Bo' }), 'Bo');
});

test('each person has one name tag: on their hero, else on the one they are looking at', () => {
  const looking = [
    { id: 'p1', name: 'Ann', you: false, hero: 'B', want: 'A' },
    { id: 'p2', name: 'Bo', you: true, hero: null, want: 'C' },
    { id: 'p3', name: 'Cy', you: false, hero: null },
    { id: 'p4', name: 'AI 1', bot: true, hero: 'A' },
  ];
  assert.deepEqual(HeroLineup.cursors(looking), [
    { id: 'p1', name: 'Ann', slot: 1, you: false, hero: 'B', locked: true },
    { id: 'p2', name: 'Bo', slot: 2, you: true, hero: 'C', locked: false },
  ]);
  assert.deepEqual(HeroLineup.cursors(null), []);
});
