import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, RoomState, AdmitRefusal, StartResult, BotResult } from '../server/rooms/Room.js';
import { RoomGame } from '../server/rooms/RoomGame.js';
import { HeroSelectGate } from '../server/rooms/StartGate.js';
import { FakeMember } from './support/FakeMember.js';

class RecordingGame extends RoomGame {
  constructor() { super(); this.calls = []; }
  start(room) { this.calls.push(['start', room.players.map(p => p.id)]); }
  memberLeft(room, id) { this.calls.push(['left', id]); }
  end(room) { this.calls.push(['end', room.code]); }
  get finished() { return true; }
}

function lobby(gate) {
  const game = new RecordingGame();
  const room = new Room('ABCD', 'ch2', game, { gate, logger: { error() {} } });
  const ann = new FakeMember('Ann');
  room.add(ann, 'Ann');
  return { room, game, ann };
}

test('the host adds up to two AI teammates; they take the next seats with their own names', () => {
  const { room } = lobby();
  assert.equal(room.addBot(), BotResult.OK);
  assert.equal(room.addBot(), BotResult.OK);
  assert.deepEqual(room.players, [
    { id: 'p1', name: 'Ann' }, { id: 'p2', name: 'AI 1', bot: true }, { id: 'p3', name: 'AI 2', bot: true },
  ]);
  assert.equal(room.addBot(), BotResult.FULL);
  assert.deepEqual(room.botIds, ['p2', 'p3']);
  assert.deepEqual(room.humanIds, ['p1']);
});

test('removing an AI frees its name and seat for the next one', () => {
  const { room } = lobby();
  room.addBot();
  room.addBot();
  assert.equal(room.removeBot('p2'), BotResult.OK);
  assert.equal(room.addBot(), BotResult.OK);
  assert.deepEqual(room.players.map(p => [p.id, p.name]), [['p1', 'Ann'], ['p3', 'AI 2'], ['p2', 'AI 1']]);
});

test('only an AI seat can be removed, and only in the lobby', () => {
  const { room } = lobby();
  room.addBot();
  assert.equal(room.removeBot('p1'), BotResult.NOT_BOT);
  assert.equal(room.removeBot('p9'), BotResult.NOT_BOT);
  assert.equal(room.start(), StartResult.STARTED);
  assert.equal(room.addBot(), BotResult.STARTED);
  assert.equal(room.removeBot('p2'), BotResult.STARTED);
});

test('a room with only AI seats left is empty and its game ends', () => {
  const { room, game } = lobby();
  room.addBot();
  room.addBot();
  assert.equal(room.isEmpty, false);
  room.remove('p1');
  assert.equal(room.isEmpty, true);
  assert.equal(room.host, null);
  assert.ok(game.calls.some(([name]) => name === 'end'));
});

test('a person joining a full lobby takes the seat of the AI that joined last', () => {
  const { room } = lobby();
  room.addBot();
  room.addBot();
  assert.equal(room.admitRefusal(), null);
  const bo = new FakeMember('Bo');
  const id = room.add(bo, 'Bo');
  assert.equal(id, 'p3');
  assert.deepEqual(room.players.map(p => [p.id, p.name, p.bot === true]), [['p1', 'Ann', false], ['p2', 'AI 1', true], ['p3', 'Bo', false]]);
  assert.equal(room.admitRefusal(), null, 'one AI is left to make room for another person');
  room.add(new FakeMember('Cy'), 'Cy');
  assert.equal(room.admitRefusal(), AdmitRefusal.FULL, 'three people');
});

test('three people still make a full room', () => {
  const { room } = lobby();
  room.add(new FakeMember(), 'Bo');
  room.add(new FakeMember(), 'Cy');
  assert.equal(room.admitRefusal(), AdmitRefusal.FULL);
  assert.equal(room.addBot(), BotResult.FULL);
});

test('the host is the first person, never an AI, and moves on to the next person', () => {
  const { room } = lobby();
  room.addBot();
  room.add(new FakeMember(), 'Cy');
  assert.equal(room.members.get('p2').bot, true);
  assert.equal(room.host, 'p1');
  room.remove('p1');
  assert.equal(room.host, 'p3');
});

test('an AI seat has no token and the member behind it takes no messages', () => {
  const { room } = lobby();
  room.addBot();
  assert.equal(room.canReclaim(null), false);
  assert.equal(room.canReclaim(undefined), false);
  assert.equal(room.members.get('p2').token, null);
  assert.equal(room.sendTo('p2', { t: 'room' }), true);
  assert.doesNotThrow(() => room.announce());
});

test('hero select waits for the people only; the AI gets the hero that is left', () => {
  const { room, game, ann } = lobby(new HeroSelectGate());
  room.addBot();
  assert.equal(room.start(), StartResult.HELD);
  assert.equal(room.state, RoomState.PICKING);
  assert.equal(room.pick('p1', 'B'), 'ok');
  assert.equal(room.state, RoomState.PLAYING);
  assert.equal(game.calls.filter(([name]) => name === 'start').length, 1);
  assert.deepEqual(room.players.map(p => [p.id, p.hero]), [['p1', 'B'], ['p2', 'A']]);
  assert.equal(ann.last.players[1].hero, 'A');
});

test('after a lost game the AI is ready at once and the people decide when to start over', () => {
  const { room, game } = lobby();
  room.addBot();
  room.start();
  assert.equal(room.regroup('p1'), 'ok');
  assert.equal(room.state, RoomState.REGROUP);
  assert.deepEqual(room.players.map(p => p.ready === true), [false, true]);
  room.ready('p1', true);
  assert.equal(room.state, RoomState.PLAYING);
  assert.equal(game.calls.filter(([name]) => name === 'start').length, 2);
});
