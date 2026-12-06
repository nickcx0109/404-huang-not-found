import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';

const base = new URL('../web/assets/cutscenes/', import.meta.url);

async function script() {
  return JSON.parse(await readFile(new URL('ending.json', base), 'utf8'));
}

test('the ending script is named ending and has no next page', async () => {
  const data = await script();
  assert.equal(data.name, 'ending');
  assert.equal(data.next, undefined);
});

test('the ending has the eight scripted shots in order and closes on the end card', async () => {
  const timeline = new CutsceneTimeline(await script());
  const ids = timeline.entries.map(entry => entry.id);
  assert.deepEqual(ids, ['c5_01', 'c5_02', 'c5_03', 'c5_04', 'c5_05', 'c5_06', 'c5_07', 'c5_08', 'title']);
  const scripted = [4, 4, 3, 5, 3, 4, 4, 5];
  scripted.forEach((seconds, i) => assert.equal(timeline.entries[i].spec.duration, seconds));
  assert.deepEqual(timeline.entries.at(-1).spec.captions.lines, ['完']);
  assert.ok(timeline.duration > 30 && timeline.duration < 40, 'about 32 seconds like the script');
});

test('every ending shot uses a registered type, an existing small picture and captions that fit', async () => {
  const types = createShotTypes();
  const timeline = new CutsceneTimeline(await script());
  for (const entry of timeline.entries) {
    assert.ok(types.has(entry.spec.type), entry.id + ' uses a registered shot type');
    assert.ok(entry.duration > 0, entry.id + ' has a positive duration');
    if (entry.spec.image) {
      const file = await stat(new URL(entry.spec.image, base));
      assert.ok(file.size > 0 && file.size < 450 * 1024, entry.id + ' picture exists and stays small');
    }
    if (entry.captions) {
      assert.ok(entry.captions.duration <= entry.duration, entry.id + ' finishes typing within the shot');
      for (const line of entry.spec.captions.lines) {
        const text = typeof line === 'string' ? line : line.text;
        assert.ok(typeof text === 'string' && text.length > 0, entry.id + ' caption line is text');
        if (entry.spec.type !== 'title') assert.equal(text, text.toUpperCase(), entry.id + ' caption is upper case like chapter2');
      }
    }
  }
});
