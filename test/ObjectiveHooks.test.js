import test from 'node:test';
import assert from 'node:assert/strict';
import { EndlessObjective } from '../web/js/game/objectives/EndlessObjective.js';
import { Objectives } from '../web/js/game/objectives/Objectives.js';

test('Objectives hands the level to the kind it builds', () => {
  const seen = [];
  const objectives = new Objectives().register('probe', (data, level) => { seen.push(data, level); return new EndlessObjective(); });
  const level = { markers: [] };
  objectives.create({ type: 'probe' }, level);
  objectives.create({ type: 'probe' });
  assert.deepEqual(seen, [{ type: 'probe' }, level, { type: 'probe' }, null]);
});
