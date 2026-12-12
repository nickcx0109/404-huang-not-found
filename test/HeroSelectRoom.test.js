import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, RoomState, StartResult, AdmitRefusal } from '../server/rooms/Room.js';
import { RoomGame } from '../server/rooms/RoomGame.js';
import { StartGate, HeroSelectGate, GateResult, FORCE_DELAY_MS, HERO_SELECT_LIMIT_MS } from '../server/rooms/StartGate.js';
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
  room.start(10_000);
  room.pick('p3', 'A');
  assert.equal(room.start(10_000 + FORCE_DELAY_MS), StartResult.STARTED);
  assert.deepEqual(game.rosterAtStart, ['B', 'C', 'A']);
  assert.equal(room.start(20_000), StartResult.ALREADY_PLAYING);
});

test('the same press arriving twice does not skip the choosing', () => {
  const { room, game, members: [a] } = heroRoom();
  assert.equal(room.start(10_000), StartResult.HELD);
  assert.equal(room.start(10_050), StartResult.HELD, 'a double click on start');
  assert.equal(room.start(10_000 + FORCE_DELAY_MS - 1), StartResult.HELD, 'a held Enter');
  assert.equal(game.starts, 0);
  assert.equal(room.state, RoomState.PICKING);
  assert.deepEqual(a.last.players.map(player => player.hero ?? null), [null, null, null], 'nobody was given a hero behind their back');
  assert.equal(room.start(10_000 + FORCE_DELAY_MS), StartResult.STARTED, 'a moment later it is a decision');
});

test('hero select has a time limit: then the room begins with the heroes that are left', () => {
  const { room, game, members: [a] } = heroRoom();
  room.start(10_000);
  assert.equal(a.last.pickSeconds, HERO_SELECT_LIMIT_MS / 1000, 'the room says how long it will wait');
  room.pick('p2', 'C');
  assert.equal(room.settle(10_000 + HERO_SELECT_LIMIT_MS - 1), false);
  assert.equal(game.starts, 0);
  assert.equal(room.settle(10_000 + HERO_SELECT_LIMIT_MS), true, 'a host who neither picks nor presses start cannot hold the team for ever');
  assert.deepEqual(game.rosterAtStart, ['A', 'C', 'B']);
  assert.equal(room.state, RoomState.PLAYING);
  assert.equal('pickSeconds' in a.last, false, 'only said while the room chooses');
  assert.equal(room.settle(99_000_000), false, 'nothing left to settle');

  const lobby = heroRoom();
  assert.equal(lobby.room.settle(99_000_000), false, 'a lobby is never hurried');
  const plain = new Room('ABCD', 'ch2', new CountingGame());
  plain.add(new FakeMember(), 'Ann');
  assert.equal(plain.settle(99_000_000), false);

  const quick = new Room('ABCD', 'ch2', new CountingGame(), { gate: new HeroSelectGate(undefined, { forceDelayMs: 0, limitMs: 5000 }) });
  quick.add(new FakeMember(), 'Ann');
  quick.start(0);
  assert.equal(quick.describeFor('p1').pickSeconds, 5);
  assert.equal(quick.start(0), StartResult.STARTED, 'a gate can be built without the pause');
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

});

test('a connection lost while the room chooses keeps its seat and its hero until the player is back or the deadline passes', () => {
  const { room, game, members: [a] } = heroRoom(['Ann', 'Bo']);
  room.start();
  room.pick('p2', 'B');
  const token = a.last.token;
  assert.equal(room.drop('p2', 99_000), true, 'the team is set: a reload must not cost the seat');
  assert.equal(room.size, 2);
  assert.deepEqual(a.last.players.map(player => [player.id, player.away ?? false, player.hero ?? null]), [['p1', false, null], ['p2', true, 'B']]);
  assert.equal(room.pick('p1', 'B'), 'taken', 'the hero of someone who is away is still theirs');

  const back = new FakeMember('Bo again');
  const seat = [...room.members.values()].find(entry => entry.id === 'p2');
  assert.deepEqual(room.reclaim(seat.token, back)?.id, 'p2');
  assert.equal(back.last.state, 'picking', 'back on the hero select');
  assert.equal(back.last.players[1].hero, 'B');
  assert.notEqual(seat.token, token, 'every seat has its own token');

  // Away and undecided: the team waits, until the seat expires or the host presses start again.
  const waiting = heroRoom(['Ann', 'Bo']);
  waiting.room.start();
  waiting.room.drop('p2', 99_000);
  assert.equal(waiting.room.pick('p1', 'A'), 'ok');
  assert.equal(waiting.game.starts, 0, 'still waiting for the one who is away');
  assert.deepEqual(waiting.room.expire(99_000), ['p2']);
  assert.equal(waiting.game.starts, 1, 'the seat expired and everyone left has picked');

  const lobby = heroRoom(['Ann', 'Bo']);
  assert.equal(lobby.room.drop('p2', 99_000), false, 'in the lobby a lost connection is still just leaving');
  assert.equal(lobby.room.size, 1);
  assert.equal(game.starts, 0);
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

test('a full team gets a moment to take a pick back before the game begins', () => {
  const game = new CountingGame();
  const room = new Room('ABCD', 'ch2', game, { gate: new HeroSelectGate(undefined, { confirmMs: 3000 }), logger: { error() {} } });
  const ann = new FakeMember('Ann');
  room.add(ann, 'Ann');
  room.start(10_000);
  assert.equal(room.pick('p1', 'A'), GateResult.OK);
  assert.equal(game.starts, 0, 'not on the pick itself');
  assert.equal(room.settle(11_000), false);
  assert.equal(room.unpick('p1'), GateResult.OK);
  assert.deepEqual([ann.last.players[0].hero, ann.last.players[0].want], [undefined, 'A'], 'still looking at it');
  assert.equal(room.settle(20_000), false, 'nobody has a hero: nothing to count down');
  room.pick('p1', 'B');
  assert.equal(room.settle(21_000), false, 'the count starts over');
  assert.equal(room.settle(23_999), false);
  assert.equal(room.settle(24_000), true);
  assert.deepEqual(game.rosterAtStart, ['B']);
  assert.equal(room.unpick('p1'), GateResult.CLOSED, 'no taking back once the game runs');
});

test('what a member is looking at goes round the team until they pick', () => {
  const { room, members: [a] } = heroRoom(['Ann', 'Bo']);
  assert.equal(room.want('p2', 'C'), false, 'not in the lobby');
  room.start();
  const before = a.sent.length;
  assert.equal(room.want('p2', 'C'), true);
  assert.deepEqual(a.last.players.map(player => player.want ?? null), [null, 'C']);
  assert.equal(room.want('p2', 'C'), false, 'nothing new to say');
  assert.equal(a.sent.length, before + 1);
  assert.equal(room.unpick('p2'), GateResult.UNKNOWN, 'nothing to give back');
  room.pick('p2', 'C');
  assert.equal(a.last.players[1].want, undefined);
  assert.equal(room.want('p2', 'A'), false, 'whoever has a hero is not looking any more');
});
