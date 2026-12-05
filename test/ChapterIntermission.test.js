import test from 'node:test';
import assert from 'node:assert/strict';
import { ChapterIntermission } from '../web/js/play/ChapterIntermission.js';

const ch2 = { id: 'ch2', level: 'ch2', opening: 'chapter2' };

test('ChapterIntermission plays the chapter\'s cutscene when the server has it', async () => {
  const played = [];
  const intermission = new ChapterIntermission({
    openings: { has: chapter => chapter.id === 'ch2' },
    player: async id => { played.push(id); return 'ended'; },
  });
  assert.equal(await intermission.play(ch2), 'ended');
  assert.deepEqual(played, ['chapter2']);
});

test('ChapterIntermission resolves at once when there is nothing to play', async () => {
  const played = [];
  const player = async id => { played.push(id); return 'ended'; };
  const unavailable = new ChapterIntermission({ openings: { has: () => false }, player });
  assert.equal(await unavailable.play(ch2), 'none', 'the script is not on the server');
  const available = new ChapterIntermission({ openings: { has: () => true }, player });
  assert.equal(await available.play({ id: 'ch3', level: 'ch3', opening: null }), 'none', 'a chapter without a cutscene');
  assert.equal(await available.play(null), 'none');
  assert.deepEqual(played, []);
});

test('ChapterIntermission never rejects', async () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const intermission = new ChapterIntermission({ openings: { has: () => true }, player: async () => { throw new Error('no sound card'); } });
    assert.equal(await intermission.play(ch2), 'error');
  } finally {
    console.warn = warn;
  }
});
