import test from 'node:test';
import assert from 'node:assert/strict';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { MatchStats } from '../web/js/game/stats/MatchStats.js';
import { RunTally } from '../web/js/game/stats/RunTally.js';
import { RunStatsStore } from '../web/js/level/RunStatsStore.js';
import { ChapterAdvance } from '../web/js/level/ChapterAdvance.js';

const fire = (events, ownerId, weaponId) => events.emit(EVENTS.WEAPON_FIRED, { ownerId, weaponId, ammo: 1, reserve: 1, hit: null });
const kill = (events, killerId) => events.emit(EVENTS.KILL_RECORDED, { killerId, weaponId: null, enemyId: 'z' });

/** One level of a run: counts, then hands its tally on. */
function level(tally, play) {
  const events = new EventBus();
  const stats = new MatchStats(events);
  stats.seed(tally);
  const kills = play(events);
  const carried = stats.carry(kills);
  const rows = stats.rows(['p1', 'p2']);
  const earlierKills = stats.earlierKills;
  stats.dispose();
  return { carried, rows, earlierKills };
}

test('MatchStats counts the whole run across levels: kills, revives, downs and the most used weapon add up (G98)', () => {
  const first = level(null, events => {
    fire(events, 'p1', 'bat'); fire(events, 'p1', 'bat'); fire(events, 'p1', 'bat');
    kill(events, 'p1'); kill(events, 'p2');
    events.emit(EVENTS.PLAYER_DOWNED, { ownerId: 'p2' });
    events.emit(EVENTS.PLAYER_REVIVED, { ownerId: 'p1', targetId: 'p2' });
    return 2;
  });
  assert.equal(first.earlierKills, 0);
  const second = level(first.carried, events => {
    fire(events, 'p1', 'rifle'); fire(events, 'p1', 'rifle');
    kill(events, 'p1');
    return 1;
  });
  assert.equal(second.earlierKills, 2);
  assert.equal(second.carried.kills, 3);
  assert.deepEqual(second.rows, [
    { id: 'p1', kills: 2, revives: 1, downs: 0, weapon: 'bat' },
    { id: 'p2', kills: 1, revives: 0, downs: 1, weapon: null },
  ]);
});

test('an unseeded MatchStats (a new run or a restart) counts from zero; it is seeded only once', () => {
  const events = new EventBus();
  const stats = new MatchStats(events);
  assert.equal(stats.earlierKills, 0);
  assert.deepEqual(stats.rows(['p1']), [{ id: 'p1', kills: 0, revives: 0, downs: 0, weapon: null }]);
  kill(events, 'p1');
  stats.seed(new RunTally(4, [{ id: 'p1', kills: 4, revives: 0, downs: 0, uses: [] }]));
  assert.equal(stats.rows(['p1'])[0].kills, 5, 'a kill counted before the seed is kept');
  assert.throws(() => stats.seed(new RunTally(1, [])));
  stats.dispose();
});

test('RunTally survives JSON and drops what is malformed', () => {
  const tally = new RunTally(3, [{ id: 'p1', kills: 3, revives: 1, downs: 0, uses: [['pistol', 5]] }]);
  assert.deepEqual(RunTally.fromJSON(JSON.parse(JSON.stringify(tally))), tally);
  assert.equal(RunTally.fromJSON(null), null);
  assert.equal(RunTally.fromJSON({ kills: -1, players: [] }), null);
  const cleaned = RunTally.fromJSON({ kills: 1, players: [{ id: '', kills: 1 },
    { id: 'p2', kills: 1, revives: 0, downs: 0, uses: [['x', 'y'], ['bat', 2]] }] });
  assert.deepEqual(cleaned.players, [{ id: 'p2', kills: 1, revives: 0, downs: 0, uses: [['bat', 2]] }]);
});

function memoryStorage() {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: key => map.delete(key) };
}

test('RunStatsStore hands the tally out once, only on the level it was saved for', () => {
  const storage = memoryStorage();
  const tally = new RunTally(2, [{ id: 'p1', kills: 2, revives: 0, downs: 0, uses: [] }]);
  assert.equal(new RunStatsStore(storage).save('ch2', tally), true);
  assert.deepEqual(new RunStatsStore(storage).take('ch2'), tally);
  assert.equal(new RunStatsStore(storage).take('ch2'), null, 'a reload or restart starts fresh');
  new RunStatsStore(storage).save('ch2', tally);
  assert.equal(new RunStatsStore(storage).take('ch3'), null);
  assert.equal(new RunStatsStore(null).save('ch2', tally), false, 'no storage: nothing throws');
  assert.equal(new RunStatsStore(null).take('ch2'), null);
});

test('ChapterAdvance keeps the run stats for the next chapter; a failing save does not stop it', async () => {
  const parts = () => ({
    events: new EventBus(), level: 'ch1', progression: { next: () => ({ level: 'ch2' }) }, launcher: { enter: () => 'went' },
    store: { save: () => true }, capture: () => null,
  });
  const saved = [];
  const advance = new ChapterAdvance({ ...parts(), runStats: { save: target => saved.push(target) } });
  assert.equal(await advance.advance(), 'went');
  assert.deepEqual(saved, ['ch2']);
  const broken = new ChapterAdvance({ ...parts(), runStats: { save: () => { throw new Error('full'); } } });
  assert.equal(await broken.advance(), 'went');
});
