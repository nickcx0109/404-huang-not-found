import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const text = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('the entry module and App no longer import chapter prop sets directly', () => {
  assert.doesNotMatch(text('../web/js/main.js'), /props\//);
  const app = text('../web/js/App.js');
  assert.doesNotMatch(app, /from '\.\/props\/(?!PropSetCatalog)/);
  assert.match(app, /PropSetCatalog\.standard\(\)\.install\(PropFactory, level\.propSets, level\.name\)/);
});

test('the catalog loads modules lazily: its own file imports no prop set statically', () => {
  assert.doesNotMatch(text('../web/js/props/PropSetCatalog.js'), /^import /m);
});
