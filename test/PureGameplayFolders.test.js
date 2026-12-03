import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const logicFolders = ['core', 'entities', 'game', 'weapons', 'enemies', 'pickups', 'audio/music/logic'];

// Read comments, quoted strings and identifiers as whole tokens. Comments are ignored, and
// strings are only meaningful here when they are module specifiers.
const tokens = /(?<comment>\/\/[^\r\n]*|\/\*[\s\S]*?\*\/)|(?<string>'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*")|[\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*|[^\s]/gu;

test('pure gameplay folders do not reference browser globals or import Three.js', async () => {
  const violations = [];
  for (const folder of logicFolders) {
    const root = fileURLToPath(new URL('../web/js/' + folder + '/', import.meta.url));
    const entries = await readdir(root, { recursive: true, withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(?:js|mjs|cjs)$/.test(entry.name)) continue;
      const path = join(entry.parentPath, entry.name);
      const source = await readFile(path, 'utf8');
      let previous;
      let beforePrevious;
      for (const token of source.matchAll(tokens)) {
        if (token.groups.comment) continue;
        const value = token[0];
        const browserGlobal = value === 'window' || value === 'document';
        const moduleSpecifier = previous === 'from' || previous === 'import' ||
          (previous === '(' && beforePrevious === 'import');
        const threeImport = moduleSpecifier && /^['"]three(?:\/|['"]$)/.test(value);
        if (browserGlobal || threeImport) {
          const line = source.slice(0, token.index).split('\n').length;
          const filename = relative(root, path).replaceAll('\\', '/');
          violations.push(folder + '/' + filename + ':' + line + ' ' + value);
        }
        beforePrevious = previous;
        previous = value;
      }
    }
  }
  assert.deepEqual(violations, [], 'Move browser and Three.js dependencies into play/ or views/');
});
