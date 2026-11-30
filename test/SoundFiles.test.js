import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const SFX = new URL('../web/assets/sfx/', import.meta.url);

test('every file in the sound manifest is there', () => {
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', SFX), 'utf8'));
  for (const [cue, files] of Object.entries(manifest)) {
    for (const file of [].concat(files)) assert.ok(existsSync(new URL(file, SFX)), cue + ': ' + file);
  }
});
