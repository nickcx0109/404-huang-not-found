import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';
import { CHAPTERS } from '../web/js/level/chapters.js';

const base = new URL('../web/assets/cutscenes/', import.meta.url);

async function script() {
  return JSON.parse(await readFile(new URL('chapter3.json', base), 'utf8'));
}

test('chapter 3 names the chapter-change cutscene as its opening', () => {
  assert.equal(CHAPTERS.find(chapter => chapter.id === 'ch3').opening, 'chapter3');
});

test('the chapter 2 to 3 cutscene is a valid script that ends on the chapter title', async () => {
  const data = await script();
  assert.equal(data.name, 'chapter3');
  assert.equal(data.next, 'index.html?level=ch3&play=1');
  const timeline = new CutsceneTimeline(data);
  assert.ok(timeline.duration > 20 && timeline.duration < 45, 'a short transition, not a film');
  const last = timeline.entries.at(-1);
  assert.equal(last.spec.type, 'title');
  assert.deepEqual(last.spec.captions.lines, ['第三章　總部救人']);
  assert.equal(last.spec.captions.position, 'center');
});

test('every shot of the chapter 2 to 3 cutscene uses a registered type, an existing picture and captions that fit', async () => {
  const data = await script();
  const types = createShotTypes();
  const timeline = new CutsceneTimeline(data);
  for (const entry of timeline.entries) {
    assert.ok(types.has(entry.spec.type), entry.id + ' uses a registered shot type');
    if (entry.spec.image) {
      const file = await stat(new URL(entry.spec.image, base));
      assert.ok(file.size < 450 * 1024, entry.id + ' picture stays small');
    }
    if (entry.captions && entry.spec.type !== 'title') {
      assert.ok(entry.captions.duration <= entry.spec.duration, entry.id + ' finishes typing within the shot');
      for (const line of entry.spec.captions.lines) {
        const text = typeof line === 'string' ? line : line.text;
        assert.equal(text, text.toUpperCase(), 'captions are upper case like the opening');
      }
    }
  }
});
