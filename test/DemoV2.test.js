import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';
import { installFakeDom } from './support/FakeDom.js';

const base = new URL('../web/assets/cutscenes/', import.meta.url);
const VOICE_LIMIT = 300 * 1024;
const assetUrl = file => new URL(file, base).href;

async function loadDemo() {
  return JSON.parse(await readFile(new URL('demo-v2.json', base), 'utf8'));
}

test('demo-v2 is a valid script that shows every new shot type, voice, sfx and music', async () => {
  const script = await loadDemo();
  const types = createShotTypes();
  const timeline = new CutsceneTimeline(script, (spec, fallback) => types.durationFor(spec, fallback));
  assert.equal(timeline.entries.length, script.shots.length);
  const kinds = new Set(timeline.entries.map(e => e.spec.type));
  for (const kind of ['news', 'terminal', 'card']) assert.ok(kinds.has(kind), kind);
  const layouts = new Set(timeline.entries.filter(e => e.spec.type === 'card').map(e => e.spec.layout));
  assert.deepEqual([...layouts].sort(), ['character', 'mission']);
  assert.ok(timeline.entries.some(e => e.spec.voice), 'a shot has a voice');
  assert.ok(timeline.entries.some(e => e.spec.sfx?.length), 'a shot has sound effects');
  assert.ok(timeline.music, 'the timeline has music');
  for (const { spec } of timeline.entries) assert.doesNotThrow(() => types.create(spec, { assetUrl }), spec.id);
});

test('demo-v2 shows the texts the story asks for', async () => {
  const text = JSON.stringify(await loadDemo());
  for (const word of ['Pushing firmware v4.0... 100%', 'FATAL: Segmentation fault', 'ERROR 404: HUMAN NOT FOUND',
    'Author: Claude', 'push firmware v4.0 to all devices', 'Reviewed-by: (none)', '找到裝甲車', '衝進總部', '頂樓會合']) {
    assert.ok(text.includes(word), word);
  }
});

test('every file demo-v2 names exists, and the voice stays small', async () => {
  const script = await loadDemo();
  const files = [script.music.src];
  for (const spec of script.shots) {
    if (spec.image) files.push(spec.image);
    if (spec.voice) files.push(spec.voice);
    for (const cue of spec.sfx ?? []) files.push(cue.src);
  }
  for (const file of new Set(files)) {
    assert.doesNotMatch(file, /^[a-z]+:/i, `${file} is relative`);
    const info = await stat(new URL(file, base)).catch(() => null);
    assert.ok(info && info.size > 0, `${file} exists`);
  }
  const voice = await stat(new URL(script.shots.find(s => s.voice).voice, base));
  assert.ok(voice.size <= VOICE_LIMIT, `the voice is ${voice.size} bytes`);
});

test('demo-v2 builds every shot into a screen', async t => {
  const dom = installFakeDom();
  t.after(() => dom.uninstall());
  const script = await loadDemo();
  const types = createShotTypes();
  for (const spec of script.shots) {
    const shot = types.create(spec, { assetUrl });
    shot.build();
    shot.update(0.5, { time: 1 });
    shot.unmount();
  }
});
