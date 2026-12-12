import test from 'node:test';
import assert from 'node:assert/strict';
import { Programme, ChapterProgramme, Screening, SCREENING_LIMIT_MS } from '../server/rooms/Screening.js';
import { Room, StartResult } from '../server/rooms/Room.js';
import { HeroSelectGate } from '../server/rooms/StartGate.js';
import { RoomServer } from '../server/RoomServer.js';

const member = () => ({ sent: [], send(message) { this.sent.push(message); }, last() { return this.sent.at(-1); } });
const game = () => ({ started: 0, start() { this.started++; return true; }, memberLeft() {}, memberAway() {}, memberBack() {}, end() {}, tick() {} });

/** A room of `count` people whose chapter 1 has an opening. */
function team(count, options = {}) {
  const played = game();
  const room = new Room('ABCD', 'ch1', played, { programme: new ChapterProgramme(), ...options });
  const members = Array.from({ length: count }, () => member());
  members.forEach((each, index) => room.add(each, 'P' + (index + 1)));
  return { room, members, played };
}

test('only a chapter that has an opening is watched, and only on its first level', () => {
  assert.equal(new Programme().cutsceneFor('ch1'), null);
  const chapters = new ChapterProgramme();
  assert.equal(chapters.cutsceneFor('ch1'), 'opening');
  assert.equal(chapters.cutsceneFor('ch3'), 'chapter3');
  assert.equal(chapters.cutsceneFor('ch3_roof'), null);
});

test('a screening is over when everyone asked to skip or watched, and has a time limit', () => {
  const screening = new Screening('opening', { limitMs: 100 });
  assert.equal(screening.complete([]), false, 'nobody to wait for is not an answer');
  assert.equal(screening.skip('p1'), true);
  assert.equal(screening.skip('p1'), false);
  assert.equal(screening.complete(['p1', 'p2']), false);
  screening.watched('p2');
  assert.equal(screening.complete(['p1', 'p2']), true);
  screening.remove('p2');
  assert.equal(screening.hasWatched('p2'), false);
  assert.equal(screening.overdue(1000), false);
  assert.equal(screening.overdue(1099), false);
  assert.equal(screening.overdue(1100), true);
});

test('the team watches the opening first and one skip does not skip it for the others', () => {
  const { room, members, played } = team(3);
  assert.equal(room.start(0), StartResult.HELD);
  assert.equal(room.state, 'watching');
  assert.equal(members[2].last().cutscene, 'opening');
  assert.equal(room.start(5000), StartResult.HELD, 'the host cannot start over the others');
  assert.equal(room.skipCutscene('p1'), true);
  assert.equal(played.started, 0);
  assert.deepEqual(members[1].last().players.map(player => player.skipped ?? false), [true, false, false]);
  room.skipCutscene('p2');
  room.skipCutscene('p3');
  assert.equal(played.started, 1);
  assert.equal(room.state, 'playing');
  assert.equal(members[0].last().cutscene, undefined);
  assert.equal(members[0].last().players[0].skipped, undefined);
  assert.equal(room.skipCutscene('p1'), false, 'ignored once the game runs');
});

test('skips and watching to the end count together; AI seats are not waited for', () => {
  const { room, played } = team(2);
  room.addBot();
  room.start(0);
  room.skipCutscene('p1');
  room.watchedCutscene('p2');
  assert.equal(played.started, 1);
});

test('a teammate who leaves or drops is not waited for', () => {
  const left = team(3);
  left.room.start(0);
  left.room.watchedCutscene('p1');
  left.room.watchedCutscene('p2');
  left.room.remove('p3');
  assert.equal(left.played.started, 1);

  const dropped = team(2);
  dropped.room.start(0);
  dropped.room.skipCutscene('p1');
  dropped.room.drop('p2', 60_000);
  assert.equal(dropped.played.started, 1);
});

test('a screening nobody finishes ends at its limit', () => {
  const { room, played } = team(2);
  room.start(0);
  assert.equal(room.settle(1000), false);
  assert.equal(room.settle(1000 + SCREENING_LIMIT_MS - 1), false);
  assert.equal(room.settle(1000 + SCREENING_LIMIT_MS), true);
  assert.equal(played.started, 1);
});

test('the opening comes after hero select', () => {
  const { room, played } = team(2, { gate: new HeroSelectGate() });
  room.start(0);
  assert.equal(room.state, 'picking');
  room.pick('p1', 'A');
  room.pick('p2', 'B');
  assert.equal(room.state, 'watching');
  assert.deepEqual(room.players.map(player => player.hero), ['A', 'B']);
  assert.equal(played.started, 0);
});

test('the server takes skip and watched, and answers neither with an error', () => {
  const server = new RoomServer({ createProgramme: () => new ChapterProgramme() });
  const connection = () => ({ messages: [], send(text) { this.messages.push(JSON.parse(text)); } });
  const [a, b] = [connection(), connection()];
  server.connect(a);
  server.connect(b);
  server.receive(a, JSON.stringify({ t: 'create', name: '甲', level: 'ch1' }));
  const { code } = a.messages.at(-1);
  server.receive(b, JSON.stringify({ t: 'join', name: '乙', code }));
  server.receive(a, JSON.stringify({ t: 'start' }));
  assert.equal(b.messages.at(-1).state, 'watching');
  server.receive(a, JSON.stringify({ t: 'skip' }));
  server.receive(b, JSON.stringify({ t: 'watched' }));
  assert.equal(b.messages.filter(message => message.t === 'error').length, 0);
  assert.ok(a.messages.some(message => message.t === 'room' && message.state === 'playing'));
  server.receive(a, JSON.stringify({ t: 'skip' }));
  assert.equal(a.messages.filter(message => message.t === 'error').length, 0);
});
