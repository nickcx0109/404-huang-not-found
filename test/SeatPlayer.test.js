import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSession, seatPlayer } from '../web/js/game/createSession.js';

const ch2 = JSON.parse(readFileSync(new URL('../web/levels/ch2.json', import.meta.url), 'utf8'));
const plain = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speedMultiplier: 1 });

function session() {
  const s = createSession(ch2, { players: [{ id: 'player-local', controller: plain() }] });
  return s;
}

test('seatPlayer seats a named player with the pistol and the bat, after the others', () => {
  const s = session();
  const ctx = s.context;
  const player = seatPlayer(ctx, ctx.events, { id: 'p2', name: 'AI 1', controller: plain() });
  assert.deepEqual(ctx.players.map(p => p.id), ['player-local', 'p2']);
  assert.equal(player.name, 'AI 1');
  assert.equal(s.playerById('p2'), player);
  assert.equal(player.weapons.current.id, 'pistol');
  assert.equal(player.weapons.inSlot('melee').id, 'bat');
});

test('seatPlayer refuses an empty, enemy-style or duplicate id', () => {
  const s = session();
  const ctx = s.context;
  assert.throws(() => seatPlayer(ctx, ctx.events, { id: '', controller: plain() }));
  assert.throws(() => seatPlayer(ctx, ctx.events, { id: 7, controller: plain() }));
  assert.throws(() => seatPlayer(ctx, ctx.events, { id: 'enemy-1', controller: plain() }));
  assert.throws(() => seatPlayer(ctx, ctx.events, { id: 'player-local', controller: plain() }));
  assert.equal(ctx.players.length, 1);
});

test('removePlayer lets go of a revive, drops the player and reports whether anyone was there', () => {
  const s = session();
  const ctx = s.context;
  seatPlayer(ctx, ctx.events, { id: 'p2', name: 'AI 1', controller: plain() });
  const held = [];
  const hold = s.revives.hold.bind(s.revives);
  s.revives.hold = (id, on) => { held.push([id, on]); return hold(id, on); };
  assert.equal(s.removePlayer('p2'), true);
  assert.deepEqual(held, [['p2', false]]);
  assert.deepEqual(ctx.players.map(p => p.id), ['player-local']);
  assert.equal(s.removePlayer('p2'), false);
  assert.equal(s.removePlayer('nobody'), false);
});
