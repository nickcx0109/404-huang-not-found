import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession, seatPlayer } from '../web/js/game/createSession.js';
import { levelFileLoader } from '../server/game/SessionRoomGame.js';
import { TeamCarry } from '../web/js/game/TeamCarry.js';
import { CarryOverState } from '../web/js/game/CarryOverState.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';

const plain = () => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, speedMultiplier: 1 });

function team() {
  const session = createSession(levelFileLoader()('ch2'), { players: [{ id: 'p1', controller: plain() }] });
  const ctx = session.context;
  seatPlayer(ctx, ctx.events, { id: 'p2', name: 'AI 1', controller: plain() });
  seatPlayer(ctx, ctx.events, { id: 'p3', name: 'AI 2', controller: plain() });
  return { session, players: ctx.players };
}

test('floor changes carry everyone, the next chapter only those standing', () => {
  const { players } = team();
  players[1].damageable.health = 40;
  const all = TeamCarry.capture(players);
  assert.deepEqual([...all.keys()], ['p1', 'p2', 'p3']);
  assert.ok(all.get('p2') instanceof CarryOverState);
  assert.equal(all.get('p2').health, 40);
  players[2].damageable.takeDamage(new DamageInfo({ amount: 1000, sourceId: 'test', targetId: 'p3' }));
  const standing = TeamCarry.capture(players, { freshFallen: true });
  assert.deepEqual([...standing.keys()], ['p1', 'p2']);
});
