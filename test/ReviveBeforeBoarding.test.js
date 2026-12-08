import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EVENTS } from '../web/js/game/events.js';
import { LevelData } from '../web/js/LevelData.js';
import { DamageInfo } from '../web/js/entities/DamageInfo.js';
import { createSession } from '../web/js/game/createSession.js';

// Chapter 1: E at the jeep with a downed teammate in reach starts the revive and does not drive off without them.
test('E beside the jeep revives a downed teammate in reach before it boards', async () => {
  const raw = JSON.parse(await readFile(new URL('../web/levels/ch1.json', import.meta.url), 'utf8'));
  const data = new LevelData(raw, 'ch1');
  const car = data.markersOfType('objective').find(marker => marker.id === 'car');
  const me = { x: car.x, z: car.z };
  const mate = { x: car.x + 0.5, z: car.z };
  const session = createSession(data, { players: [{ id: 'p1', controller: me }, { id: 'p2', controller: mate }], rng: () => 0.5 });
  session.start();
  session.update(0.05);
  const [, downed] = session.context.players;
  downed.damageable.takeDamage(new DamageInfo({ sourceId: 'test', targetId: 'p2', amount: 1000 }));
  assert.equal(downed.downed, true);
  // What PlayerCombat sends for one press of E.
  session.revives.hold('p1', true);
  session.context.events.emit(EVENTS.PICKUP_REQUESTED, { ownerId: 'p1' });
  session.context.events.emit(EVENTS.OBJECTIVE_REQUESTED, { ownerId: 'p1' });
  assert.equal(session.state, 'playing', 'the press goes to the revive, not the jeep');
  for (let step = 0; step < 70; step++) session.update(0.05);
  assert.equal(downed.downed, false, 'holding E stands the teammate up');
  session.revives.hold('p1', false);
  session.context.events.emit(EVENTS.OBJECTIVE_REQUESTED, { ownerId: 'p1' });
  assert.equal(session.state, 'victory', 'with nobody left to revive, E gets in');
  session.dispose();
});
