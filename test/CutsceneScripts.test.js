import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';

const base = new URL('../web/assets/cutscenes/', import.meta.url);
const names = (await readdir(base)).filter(file => file.endsWith('.json')).map(file => file.slice(0, -5));

test('there are cutscene scripts to check, including the rooftop boss one', () => {
  assert.ok(names.includes('boss'));
});

for (const name of names) {
  test(`cutscene "${name}" has registered shot types, positive durations and existing pictures`, async () => {
    const data = JSON.parse(await readFile(new URL(`${name}.json`, base), 'utf8'));
    const types = createShotTypes();
    assert.ok(Array.isArray(data.shots) && data.shots.length > 0, 'has shots');
    for (const shot of data.shots) {
      assert.ok(types.has(shot.type), `${shot.id} uses a registered shot type`);
      if (shot.duration !== undefined) assert.ok(shot.duration > 0, `${shot.id} has a positive duration`);
      for (const key of ['image', 'video']) {
        if (typeof shot[key] === 'string') {
          const file = await stat(new URL(shot[key], base));
          assert.ok(file.size > 0, `${shot.id} ${key} exists`);
        }
      }
    }
    if (name === 'boss') assert.ok(new CutsceneTimeline(data).duration > 20, 'boss cutscene has a real length');
  });
}
