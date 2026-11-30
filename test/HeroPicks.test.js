import test from 'node:test';
import assert from 'node:assert/strict';
import { HEROES, HERO_IDS } from '../web/js/game/heroes/heroes.js';
import { HeroPicks, PickResult } from '../web/js/game/heroes/HeroPicks.js';
import { HERO_APPEARANCES } from '../web/js/play/heroAppearances.js';
import { zhTW } from '../web/js/i18n/locales/zh-TW.js';
import { en } from '../web/js/i18n/locales/en.js';

test('there are three heroes, each with a look in the game and words in both languages', () => {
  assert.deepEqual(HERO_IDS, ['A', 'B', 'C']);
  assert.deepEqual(HEROES.map(hero => hero.weapon), ['bat', 'rifle', 'pistol']);
  assert.deepEqual(HERO_APPEARANCES.map(look => look.id), HERO_IDS, 'the pick decides which model a teammate sees');
  for (const hero of HEROES) {
    for (const table of [zhTW, en]) {
      assert.ok(table['hero.' + hero.id + '.name'], hero.id + ' has a name');
      assert.ok(table['hero.' + hero.id + '.look'], hero.id + ' has a description');
      assert.ok(table['hero.weapon.' + hero.weapon], hero.weapon + ' has a name');
    }
  }
});

test('the first to ask gets the hero; whoever asks after is told it is taken', () => {
  const picks = new HeroPicks();
  assert.equal(picks.pick('p1', 'B'), PickResult.OK);
  assert.equal(picks.pick('p2', 'B'), PickResult.TAKEN, 'two players never share a hero');
  assert.equal(picks.heroOf('p2'), null);
  assert.equal(picks.ownerOf('B'), 'p1');
  assert.equal(picks.pick('p1', 'B'), PickResult.OK, 'asking again for your own hero is fine');
  assert.equal(picks.pick('p2', 'Z'), PickResult.UNKNOWN);
  assert.deepEqual(picks.free(), ['A', 'C']);
});

test('picking again gives the earlier hero back; leaving frees it', () => {
  const picks = new HeroPicks();
  picks.pick('p1', 'A');
  assert.equal(picks.pick('p1', 'C'), PickResult.OK);
  assert.equal(picks.ownerOf('A'), null, 'changing your mind frees the first choice');
  assert.equal(picks.pick('p2', 'A'), PickResult.OK);
  assert.equal(picks.release('p1'), 'C');
  assert.equal(picks.release('p1'), null);
  assert.deepEqual(picks.free(), ['B', 'C']);
  picks.clear();
  assert.deepEqual(picks.free(), ['A', 'B', 'C']);
});

test('complete and fill: players without a hero get the ones that are left, in order', () => {
  const picks = new HeroPicks();
  picks.pick('p2', 'A');
  assert.equal(picks.complete(['p1', 'p2', 'p3']), false);
  assert.equal(picks.complete(['p2']), true);
  assert.deepEqual(picks.fill(['p1', 'p2', 'p3']), [['p1', 'B'], ['p3', 'C']]);
  assert.equal(picks.complete(['p1', 'p2', 'p3']), true);
  assert.deepEqual(picks.fill(['p1', 'p2', 'p3']), [], 'nothing left to give');
  const two = new HeroPicks(['X', 'Y']);
  assert.deepEqual(two.fill(['a', 'b', 'c']), [['a', 'X'], ['b', 'Y']], 'more players than heroes: the rest stay without');
  assert.equal(two.complete(['a', 'b', 'c']), false);
});
