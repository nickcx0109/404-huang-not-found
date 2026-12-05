import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStatus } from '../web/js/ui/hud/PlayerStatus.js';
import { createSession } from '../web/js/game/createSession.js';

test('PlayerStatus copies the objective tally, or null without one', t => {
  const level = {
    name: 'tally-test', bounds: { w: 20, d: 20 }, colliders: [], props: [], bookmarks: [],
    spawns: { players: [{ x: 0, z: 0 }], zombies: [{ x: 5, z: 5, r: 0 }] },
    objective: { type: 'fuel', required: 2, total: 3 },
    markers: [{ id: 'fuel_01', type: 'fuel', x: 5, z: 0, r: 0.8 }],
  };
  const players = [{ id: 'p1', controller: { x: 0, z: 0, yaw: 0 } }];
  const fuel = createSession(level, { players });
  const plain = createSession({ ...level, objective: undefined }, { players });
  t.after(() => { fuel.dispose(); plain.dispose(); });
  assert.deepEqual(new PlayerStatus().read(fuel, 'p1').tally, { label: 'tally.fuel', count: 0, target: 2 });
  assert.equal(new PlayerStatus().read(plain, 'p1').tally, null);
  assert.equal(new PlayerStatus().tally, null);
});
