import test from 'node:test';
import assert from 'node:assert/strict';
import { parseServerMessage, roundAngle, roundCoord } from '../web/js/net/protocol.js';

test('protocol rounds coordinates to 2 decimals and angles to 3', () => {
  assert.equal(roundCoord(1.23456), 1.23);
  assert.equal(roundCoord(-7.005001), -7.01);
  assert.equal(roundAngle(3.14159265), 3.142);
  assert.equal(roundAngle(-0.0004), -0);
});

test('parseServerMessage accepts each well-formed server message', () => {
  const messages = [
    { t: 'room', code: 'AB2C', you: 'p1', players: [{ id: 'p1', name: 'A' }], level: 'ch2', state: 'lobby' },
    { t: 'error', code: 'full' },
    { t: 'pong', c: 1, s: 2 },
    { t: 'snapshot', tick: 3, time: 100, ack: 2, state: 'playing', wave: 1, kills: 0, players: [], enemies: [] },
    { t: 'event', name: 'weapon.fired', detail: {} },
  ];
  for (const message of messages) assert.deepEqual(parseServerMessage(JSON.stringify(message)), message);
});

test('parseServerMessage ignores malformed frames', () => {
  const frames = [
    'not json',
    '42',
    'null',
    '[]',
    '{"no":"type"}',
    '{"t":"unknown"}',
    '{"t":"toString"}',
    '{"t":"room","players":[]}',
    '{"t":"error","code":5}',
    '{"t":"pong","c":"1","s":2}',
    '{"t":"snapshot","time":1,"players":[]}',
    '{"t":"snapshot","time":"1","players":[],"enemies":[]}',
    '{"t":"event"}',
  ];
  for (const frame of frames) assert.equal(parseServerMessage(frame), null, frame);
  assert.equal(parseServerMessage(new ArrayBuffer(4)), null);
  assert.equal(parseServerMessage(undefined), null);
});

const COMPLETE = Object.freeze({
  room: { t: 'room', code: 'AB2C', you: 'p1', players: [{ id: 'p1', name: 'A' }], level: 'ch2', state: 'lobby' },
  error: { t: 'error', code: 'full' },
  pong: { t: 'pong', c: 1, s: 2 },
  snapshot: { t: 'snapshot', tick: 3, time: 100, ack: 2, state: 'playing', wave: 1, kills: 0, players: [], enemies: [] },
  event: { t: 'event', name: 'weapon.fired', detail: {} },
});

test('parseServerMessage rejects messages missing any documented required field', () => {
  for (const [type, message] of Object.entries(COMPLETE)) {
    for (const field of Object.keys(message)) {
      const { [field]: _omitted, ...partial } = message;
      assert.equal(parseServerMessage(JSON.stringify(partial)), null, `${type} without ${field}`);
    }
  }
});

test('parseServerMessage checks field types and the optional pickups list', () => {
  const wrong = [
    { ...COMPLETE.room, you: 1 },
    { ...COMPLETE.room, level: null },
    { ...COMPLETE.room, state: 0 },
    { ...COMPLETE.snapshot, tick: '3' },
    { ...COMPLETE.snapshot, ack: null },
    { ...COMPLETE.snapshot, pickups: {} },
    { ...COMPLETE.event, detail: null },
    { ...COMPLETE.event, detail: [] },
    { ...COMPLETE.event, detail: 'x' },
    { ...COMPLETE.error, t: ['error'] },
  ];
  for (const message of wrong) assert.equal(parseServerMessage(JSON.stringify(message)), null, JSON.stringify(message));
  const withPickups = { ...COMPLETE.snapshot, pickups: [{ id: 1 }] };
  assert.deepEqual(parseServerMessage(JSON.stringify(withPickups)), withPickups);
});

test('parseServerMessage takes a snapshot focus that is a string, null or missing, and rejects others', () => {
  for (const focus of ['x', null]) {
    const message = { ...COMPLETE.snapshot, focus };
    assert.deepEqual(parseServerMessage(JSON.stringify(message)), message);
  }
  assert.deepEqual(parseServerMessage(JSON.stringify(COMPLETE.snapshot)), COMPLETE.snapshot);
  assert.equal(parseServerMessage(JSON.stringify({ ...COMPLETE.snapshot, focus: 3 })), null);
});

test('parseServerMessage requires a complete roster that includes `you`', () => {
  const rosters = [
    [],
    [{ id: 'p2', name: 'B' }],
    [{ id: 'p1' }],
    [{ id: 'p1', name: 7 }],
    [{ id: 'p1', name: 'A' }, null],
    [{ id: 'p1', name: 'A' }, { name: 'B' }],
    [{ id: 1, name: 'A' }],
  ];
  for (const players of rosters) {
    assert.equal(parseServerMessage(JSON.stringify({ ...COMPLETE.room, players })), null, JSON.stringify(players));
  }
  const ok = { ...COMPLETE.room, players: [{ id: 'p2', name: 'B' }, { id: 'p1', name: 'A' }] };
  assert.deepEqual(parseServerMessage(JSON.stringify(ok)), ok);
});

test('parseServerMessage takes room.host as a player id, and rooms from servers without one', () => {
  const hosted = { ...COMPLETE.room, host: 'p1' };
  assert.deepEqual(parseServerMessage(JSON.stringify(hosted)), hosted);
  assert.deepEqual(parseServerMessage(JSON.stringify(COMPLETE.room)), COMPLETE.room);
  assert.equal(parseServerMessage(JSON.stringify({ ...COMPLETE.room, host: 1 })), null);
});

const PLAYER = Object.freeze({ id: 'p1', x: 1, y: 0, z: 2, yaw: 0.5, pitch: 0, health: 100, downed: false, alive: true, weapon: 'pistol', ammo: 12, reserve: 48 });
const ENEMY = Object.freeze({ id: 7, type: 'walker', x: 3, z: 4, yaw: 1, health: 50, state: 'chase' });

test('parseServerMessage validates snapshot player and zombie records', () => {
  const ok = { ...COMPLETE.snapshot, players: [PLAYER, { ...PLAYER, id: 'p2', weapon: 'knife', ammo: null, reserve: null }], enemies: [ENEMY, { ...ENEMY, id: 'z8' }, { ...ENEMY, id: 'z9', type: 'exploder', fusing: true }] };
  assert.deepEqual(parseServerMessage(JSON.stringify(ok)), ok);
  const lobby = { ...COMPLETE.snapshot, state: 'lobby', wave: 0, kills: 0 };
  assert.deepEqual(parseServerMessage(JSON.stringify(lobby)), lobby);

  const badPlayers = [[{}], [null], [1], [{ ...PLAYER, id: 1 }], [{ ...PLAYER, downed: 0 }], [{ ...PLAYER, ammo: '3' }]];
  for (const field of Object.keys(PLAYER)) {
    const { [field]: _omitted, ...partial } = PLAYER;
    badPlayers.push([partial]);
  }
  for (const players of badPlayers) {
    assert.equal(parseServerMessage(JSON.stringify({ ...COMPLETE.snapshot, players })), null, JSON.stringify(players));
  }
  const badEnemies = [[{}], [{ ...ENEMY, id: null }], [{ ...ENEMY, x: '3' }], [{ ...ENEMY, type: 2 }], [{ ...ENEMY, fusing: 1 }]];
  for (const field of Object.keys(ENEMY)) {
    const { [field]: _omitted, ...partial } = ENEMY;
    badEnemies.push([partial]);
  }
  for (const enemies of badEnemies) {
    assert.equal(parseServerMessage(JSON.stringify({ ...COMPLETE.snapshot, enemies })), null, JSON.stringify(enemies));
  }
});

test('parseServerMessage accepts a well-formed enemy cast and drops a snapshot with a malformed one', () => {
  const slam = { kind: 'slam', x: 1, z: 2, radius: 3, progress: 0.5 };
  const charge = { kind: 'charge', x: 1, z: 2, radius: 1.5, progress: 0, toX: 9, toZ: -4 };
  for (const cast of [slam, charge]) {
    const ok = { ...COMPLETE.snapshot, enemies: [ENEMY, { ...ENEMY, id: 'boss', type: 'boss', cast }] };
    assert.deepEqual(parseServerMessage(JSON.stringify(ok)), ok, JSON.stringify(cast));
  }
  const bad = [null, 1, 'slam', [], {}, { ...slam, kind: 3 }, { ...slam, progress: '0.5' }, { ...charge, toZ: undefined },
    { ...slam, toX: 'far', toZ: 1 }];
  for (const field of Object.keys(slam)) {
    const { [field]: _omitted, ...partial } = slam;
    bad.push(partial);
  }
  for (const cast of bad) {
    const message = { ...COMPLETE.snapshot, enemies: [{ ...ENEMY, cast }] };
    assert.equal(parseServerMessage(JSON.stringify(message)), null, JSON.stringify(cast));
  }
});

test('parseServerMessage accepts any error code string, including future ones', () => {
  for (const code of ['no-room', 'full', 'started', 'bad-message', 'bad-level', 'start-failed', 'later-code']) {
    assert.deepEqual(parseServerMessage(JSON.stringify({ t: 'error', code })), { t: 'error', code });
  }
});

test('parseServerMessage takes snapshot result rows and drops a snapshot with a malformed one', () => {
  const row = { id: 'p1', kills: 4, revives: 1, downs: 2, weapon: 'rifle' };
  for (const stats of [undefined, [], [row], [row, { ...row, id: 'p2', weapon: null }, { ...row, grade: 'S', score: 93 }, { ...row, grade: 'Q', score: 0 }]]) {
    const message = { ...COMPLETE.snapshot, stats };
    assert.deepEqual(parseServerMessage(JSON.stringify(message)), JSON.parse(JSON.stringify(message)));
  }
  for (const stats of [{}, [{ ...row, id: 3 }], [{ ...row, kills: '4' }], [{ ...row, downs: null }], [{ ...row, weapon: 7 }], [{ ...row, grade: 7 }], [{ ...row, score: '9' }], [{ ...row, score: null }], [null]]) {
    assert.equal(parseServerMessage(JSON.stringify({ ...COMPLETE.snapshot, stats })), null, JSON.stringify(stats));
  }
});

test('a roster entry may say bot: true, and only a boolean', () => {
  const room = { t: 'room', code: 'AB2C', you: 'p1', players: [{ id: 'p1', name: 'A' }, { id: 'p2', name: 'AI 1', bot: true }],
    level: 'ch2', state: 'lobby' };
  assert.deepEqual(parseServerMessage(JSON.stringify(room)), room);
  const bad = { ...room, players: [{ id: 'p2', name: 'AI 1', bot: 'yes' }] };
  assert.equal(parseServerMessage(JSON.stringify(bad)), null);
});
