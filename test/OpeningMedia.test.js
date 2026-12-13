import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { CutsceneTimeline } from '../web/js/cutscenes/logic/CutsceneTimeline.js';
import { createShotTypes } from '../web/js/cutscenes/createShotTypes.js';

const base = new URL('../web/assets/cutscenes/', import.meta.url);
const SIZE_LIMIT = 1.2e6; // bytes per clip
const TOTAL_LIMIT = 18e6; // bytes for every clip together

/** Length in seconds from the `mvhd` box of an mp4 (version 0 or 1). */
function mp4Seconds(bytes) {
  const at = bytes.indexOf('mvhd');
  assert.ok(at > 0, 'the file has a movie header');
  const body = at + 4; // after the box name: version + flags, then the times
  if (bytes[body] === 1) return Number(bytes.readBigUInt64BE(body + 24)) / bytes.readUInt32BE(body + 20);
  return bytes.readUInt32BE(body + 16) / bytes.readUInt32BE(body + 12);
}

async function openingMedia() {
  const script = JSON.parse(await readFile(new URL('opening.json', base), 'utf8'));
  const timeline = new CutsceneTimeline(script);
  const media = [];
  for (const { id, spec } of timeline.entries) {
    for (const part of [spec, spec.left, spec.right]) {
      if (part?.image) media.push({ id, kind: 'image', file: part.image, spec: part });
      if (part?.video) media.push({ id, kind: 'video', file: part.video, spec: part, duration: timeline.entries.find(e => e.id === id).duration });
    }
  }
  return media;
}

test('every picture and clip the opening names is in the repository', async () => {
  const media = await openingMedia();
  assert.ok(media.some(m => m.kind === 'video'), 'the opening plays clips');
  for (const { id, file } of media) {
    assert.doesNotMatch(file, /^[a-z]+:|\.\./i, `${id} uses a relative path inside the cutscene folder`);
    const bytes = await readFile(new URL(file, base)).catch(() => null);
    assert.ok(bytes && bytes.length > 0, `${id}: ${file} exists and is not empty`);
  }
});

test('opening clips stay small and no clip runs out before its shot ends unless it loops', async () => {
  const clips = (await openingMedia()).filter(m => m.kind === 'video');
  assert.ok(clips.length >= 10);
  let total = 0;
  for (const { id, file, spec, duration } of clips) {
    const bytes = await readFile(new URL(file, base));
    total += bytes.length;
    assert.ok(bytes.length <= SIZE_LIMIT, `${file} is ${bytes.length} bytes, over the per-clip limit`);
    assert.equal(bytes.subarray(4, 8).toString(), 'ftyp', `${file} is an mp4`);
    assert.ok(bytes.indexOf('moov') < bytes.indexOf('mdat'), `${file} is faststart (moov before mdat)`);
    assert.ok(spec.muted !== false, `${id} plays muted, so autoplay is allowed`);
    if (!spec.loop) {
      assert.ok(duration <= mp4Seconds(bytes) + 0.1, `${id} lasts ${duration} s but ${file} is shorter`);
    }
  }
  assert.ok(total <= TOTAL_LIMIT, `clips total ${total} bytes`);
});

test('the opening uses registered shot types and keeps the captions of the storyboards, in English', async () => {
  const script = JSON.parse(await readFile(new URL('opening.json', base), 'utf8'));
  const types = createShotTypes();
  for (const spec of script.shots) assert.ok(types.has(spec.type), `${spec.id} type ${spec.type} is registered`);
  const lines = id => script.shots.find(s => s.id === id).captions.lines.map(l => l.text ?? l);
  assert.deepEqual(lines('c1_01'), ['MVIDIA Neuro-Chip. The future is inside you.']);
  // The error is a warning on the picture, not a subtitle.
  assert.deepEqual(script.shots.find(s => s.id === 'c1_04').onScreen, { style: 'alert', lines: ['SIGNAL ERROR', '訊號錯誤'] });
  assert.deepEqual(lines('c1_08'), ['Lao Huang: My armored jeep is parked deep in the camp.', "Lao Huang: I've got a rocket on my roof. Four seats.", 'Lao Huang: Come. Now.']);
  // The call's captions are longer than its clip, so the shot must loop and be long enough to read them.
  const timeline = new CutsceneTimeline(script);
  const call = timeline.entries.find(e => e.id === 'c1_08');
  assert.equal(call.spec.loop, true);
  assert.ok(call.duration >= call.captions.duration, 'the whole call is on screen before the cut');
});
