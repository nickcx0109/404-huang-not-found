import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EventBus } from '../web/js/core/EventBus.js';
import { EVENTS } from '../web/js/game/events.js';
import { LevelData } from '../web/js/LevelData.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';
import { ReachObjective } from '../web/js/game/objectives/ReachObjective.js';
import { BoardObjective } from '../web/js/game/objectives/BoardObjective.js';
import { ObjectivePrompt } from '../web/js/game/objectives/ObjectivePrompt.js';
import { createSession } from '../web/js/game/createSession.js';
import { clientSchemas, MessageParser } from '../server/protocol/ClientMessages.js';

const level = (markers = []) => ({ markersOfType: type => markers.filter(marker => marker.type === type) });
const pad = { id: 'pad', type: 'objective', x: 10, z: 0, r: 2 };
const standing = (x, z, extra = {}) => ({ id: 'p1', position: { x, z }, damageable: { alive: true }, downed: false, ...extra });
const fakeSession = (players, lvl) => {
  const session = { won: 0, context: { players, level: lvl }, win() { session.won++; return true; } };
  session.playerById = id => players.find(player => player.id === id);
  return session;
};

test('ReachObjective with a marker wins as soon as a standing player is inside it', () => {
  const reach = new ReachObjective({ marker: 'pad' });
  const player = standing(0, 0);
  const session = fakeSession([player], level([pad]));
  reach.update(0.05, session);
  assert.equal(session.won, 0);
  player.position.x = 9;
  player.downed = true;
  reach.update(0.05, session);
  assert.equal(session.won, 0, 'a downed player does not count');
  player.downed = false;
  reach.update(0.05, session);
  assert.equal(session.won, 1);
  assert.equal(reach.beacon, null, 'walking there is enough: nothing to light up');
  const plain = new ReachObjective({ goal: 'chapter.ch1.goal' });
  plain.update(0.05, fakeSession([standing(10, 0)], level([pad])));
  assert.throws(() => new ReachObjective({ marker: 'nope' }).update(0.05, fakeSession([standing(0, 0)], level([pad]))), /nope/);
});

test('BoardObjective needs E inside its marker, from a player who is standing', () => {
  assert.throws(() => new BoardObjective({}), TypeError);
  const board = new BoardObjective({ marker: 'pad', goal: 'g', line: 'l' });
  assert.ok(board instanceof ReachObjective);
  assert.equal(board.beacon, 'pad');
  assert.equal(board.statusLine, 'l');
  const player = standing(10, 1);
  const session = fakeSession([player], level([pad]));
  board.update(0.05, session);
  assert.equal(session.won, 0, 'standing there is not enough');
  board.request('nobody', session);
  player.damageable.alive = false;
  board.request('p1', session);
  assert.equal(session.won, 0);
  player.damageable.alive = true;
  player.position.x = 13;
  board.request('p1', session);
  assert.equal(session.won, 0, 'too far');
  player.position.x = 11;
  board.request('p1', session);
  assert.equal(session.won, 1);
  assert.ok(Objectives.standard().create({ type: 'board', marker: 'pad' }) instanceof BoardObjective);
});

test('chapter 1 is won by pressing E beside the jeep, through the session', async () => {
  const raw = JSON.parse(await readFile(new URL('../web/levels/ch1.json', import.meta.url), 'utf8'));
  const data = new LevelData(raw, 'ch1');
  const car = data.markersOfType('objective').find(marker => marker.id === 'car');
  const controller = { x: data.spawns.players[0].x, z: data.spawns.players[0].z };
  const session = createSession(data, { players: [{ id: 'p1', controller }], rng: () => 0.5 });
  assert.ok(session.objective instanceof BoardObjective);
  session.start();
  session.update(0.05);
  const request = () => session.context.events.emit(EVENTS.OBJECTIVE_REQUESTED, { ownerId: 'p1' });
  request();
  assert.equal(session.state, 'playing', 'E far from the jeep does nothing');
  const [player] = session.context.players;
  player.position.x = controller.x = car.x;
  player.position.z = controller.z = car.z;
  request();
  assert.equal(session.state, 'victory');
  session.dispose();
});

test('a player pinned by a pouncer at the jeep cannot get in, and is not offered E', () => {
  const board = new BoardObjective({ marker: 'pad' });
  const player = standing(10, 0, { pinned: true });
  const session = fakeSession([player], level([pad]));
  board.request('p1', session);
  assert.equal(session.won, 0, 'held down: no boarding');
  assert.equal(board.isInside(player, level([pad])), false);
  player.pinned = false;
  board.request('p1', session);
  assert.equal(session.won, 1, 'freed, they get in');
});

test('ObjectivePrompt offers E only while the local player stands at the beacon', () => {
  const events = new EventBus();
  const shown = [];
  events.on(EVENTS.PROMPT_CHANGED, detail => shown.push(detail));
  let me = standing(0, 0);
  const prompt = new ObjectivePrompt({ events, objective: new BoardObjective({ marker: 'pad' }), level: level([pad]), locate: () => me });
  prompt.update();
  assert.deepEqual(shown, []);
  me.position.x = 10;
  prompt.update();
  prompt.update();
  assert.deepEqual(shown, [{ id: 'objective', key: 'prompt.board' }], 'once, not every frame');
  me = null;
  prompt.update();
  assert.deepEqual(shown.at(-1), { id: 'objective', text: null }, 'gone when the player cannot act');
  me = standing(10, 0);
  prompt.update();
  prompt.dispose();
  assert.deepEqual(shown.at(-1), { id: 'objective', text: null });
});

test('the server accepts the board action', () => {
  const parser = new MessageParser(clientSchemas());
  assert.deepEqual(parser.parse(JSON.stringify({ t: 'action', seq: 1, at: 2, kind: 'board' })),
    { t: 'action', seq: 1, at: 2, kind: 'board' });
});

test('the boarding prompt names the E key in both languages', async () => {
  const { zhTW } = await import('../web/js/i18n/locales/zh-TW.js');
  const { en } = await import('../web/js/i18n/locales/en.js');
  assert.equal(zhTW['prompt.board'], '按 E 上車');
  assert.match(en['prompt.board'], /^E\s+GET IN$/);
});
