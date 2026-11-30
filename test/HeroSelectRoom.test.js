import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, RoomState, StartResult, AdmitRefusal } from '../server/rooms/Room.js';
import { RoomGame } from '../server/rooms/RoomGame.js';
import { StartGate, HeroSelectGate, GateResult } from '../server/rooms/StartGate.js';
import { FakeMember } from './support/FakeMember.js';

class CountingGame extends RoomGame {
  constructor({ fail = false } = {}) { super(); this.starts = 0; this.fail = fail; this.left = []; }
  start(room) {
    this.starts++;
    this.rosterAtStart = room.players.map(player => player.hero ?? null);
    return !this.fail;
  }
  memberLeft(room, id) { this.left.push(id); }
}

function heroRoom(names = ['Ann', 'Bo', 'Cy'], game = new CountingGame()) {
  const room = new Room('ABCD', 'ch2', game, { gate: new HeroSelectGate(), logger: { error() {} } });
  const members = names.map(name => {
    const member = new FakeMember(name);
    room.add(member, name);
    return member;
  });
  return { room, game, members };
}

test('the default gate is open: start begins the game at once, and nobody can pick', () => {
  const game = new CountingGame();
  const room = new Room('ABCD', 'ch2', game);
  room.add(new FakeMember(), 'Ann');
  assert.ok(room.gate instanceof StartGate);
  assert.equal(room.pick('p1', 'A'), GateResult.CLOSED);
  assert.equal(room.start(), StartResult.STARTED);
  assert.equal(game.starts, 1);
  assert.equal(room.pick('p1', 'A'), GateResult.CLOSED);
  assert.equal('hero' in room.players[0], false);
});

test('with hero select, start holds the room until every member has picked', () => {
  const { room, game, members: [a, b, c] } = heroRoom();
  assert.equal(room.pick('p1', 'A'), GateResult.CLOSED, 'no picking in the lobby');
  assert.equal(room.start(), StartResult.HELD);
  assert.equal(room.state, RoomState.PICKING);
  assert.equal(game.starts, 0);
  assert.equal(a.last.state, 'picking');
  assert.equal(room.admitRefusal(), AdmitRefusal.STARTED, 'the team is set once start was pressed');

  assert.equal(room.pick('p1', 'B'), GateResult.OK);
  assert.deepEqual(c.last.players.map(player => player.hero ?? null), ['B', null, null], 'everyone sees who took what');
  assert.equal(room.pick('p2', 'A'), GateResult.OK);
  assert.equal(game.starts, 0, 'still waiting for the third');
  assert.equal(room.pick('p3', 'C'), GateResult.OK);
  assert.equal(game.starts, 1, 'the last pick begins the game');
  assert.deepEqual(game.rosterAtStart, ['B', 'A', 'C']);
  assert.equal(room.state, RoomState.PLAYING);
  assert.equal(b.last.state, 'playing');
  assert.deepEqual(b.last.players.map(player => player.hero), ['B', 'A', 'C'], 'the picks stay in the roster during the game');
  assert.equal(room.pick('p1', 'C'), GateResult.CLOSED, 'no changing heroes once the game runs');
});

test('two members asking for the same hero: exactly one gets it', () => {
  const { room, members: [a, b] } = heroRoom(['Ann', 'Bo']);
  room.start();
  const results = [room.pick('p2', 'A'), room.pick('p1', 'A')];
  assert.deepEqual(results, [GateResult.OK, GateResult.TAKEN]);
  assert.deepEqual(a.last.players.map(player => player.hero ?? null), [null, 'A']);
  assert.equal(room.state, RoomState.PICKING, 'the one who lost still has to choose');
  assert.equal(room.pick('p1', 'Z'), GateResult.UNKNOWN);
  assert.equal(room.pick('p9', 'B'), GateResult.CLOSED, 'not a member');
  assert.equal(room.pick('p1', 'C'), GateResult.OK);
  assert.equal(room.state, RoomState.PLAYING);
  assert.deepEqual(b.last.players.map(player => player.hero), ['C', 'A']);
});

test('a member may change their mind while the room is still choosing', () => {
  const { room, members: [a] } = heroRoom(['Ann', 'Bo']);
  room.start();
  room.pick('p1', 'A');
  assert.equal(room.pick('p1', 'B'), GateResult.OK);
  assert.deepEqual(a.last.players.map(player => player.hero ?? null), ['B', null]);
  assert.equal(room.pick('p2', 'A'), GateResult.OK, 'the hero that was given back is free');
});

test('the host pressing start again begins at once: the undecided get the heroes that are left', () => {
  const { room, game } = heroRoom();
  room.start();
  room.pick('p3', 'A');
  assert.equal(room.start(), StartResult.STARTED);
  assert.deepEqual(game.rosterAtStart, ['B', 'C', 'A']);
  assert.equal(room.start(), StartResult.ALREADY_PLAYING);
});

test('a member leaving while the room chooses frees their hero; the rest go on', () => {
  const { room, game, members: [a] } = heroRoom();
  room.start();
  room.pick('p1', 'A');
  room.pick('p2', 'B');
  room.remove('p2');
  assert.deepEqual(a.last.players.map(player => [player.id, player.hero ?? null]), [['p1', 'A'], ['p3', null]]);
  assert.equal(room.pick('p3', 'B'), GateResult.OK, 'the hero of the one who left is free');
  assert.equal(game.starts, 1);

  const second = heroRoom();
  second.room.start();
  second.room.pick('p1', 'A');
  second.room.pick('p2', 'B');
  second.room.remove('p3');
  assert.equal(second.game.starts, 1, 'the last undecided member left: everyone else has picked, so the game begins');
  assert.equal(second.room.state, RoomState.PLAYING);

  const dropped = heroRoom(['Ann', 'Bo']);
  dropped.room.start();
  assert.equal(dropped.room.drop('p2', 99_000), false, 'a lost connection while choosing is leaving, as in the lobby');
  assert.equal(dropped.room.size, 1);
});

test('a game that fails to start sends the room back to the lobby with the picks cleared', () => {
  const { room, members: [a] } = heroRoom(['Ann'], new CountingGame({ fail: true }));
  room.start();
  assert.equal(room.pick('p1', 'A'), GateResult.OK);
  assert.equal(room.state, RoomState.LOBBY);
  assert.deepEqual(a.ofType('error').map(message => message.code), ['start-failed']);
  assert.equal(a.last.state, 'lobby');
  assert.equal('hero' in a.last.players[0], false);
  assert.equal(room.pick('p1', 'A'), GateResult.CLOSED);
});
