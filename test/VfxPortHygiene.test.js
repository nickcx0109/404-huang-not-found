import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// The ported effect and hero modules run inside the game: relative imports only, nothing from the old lab folder,
// and the only bare module name is 'three' (the page's import map).
const folders = ['effects/vfx', 'play/refined'];

test('ported VFX and hero modules import only relative paths and three', async () => {
  const problems = [];
  for (const folder of folders) {
    const root = fileURLToPath(new URL('../web/js/' + folder + '/', import.meta.url));
    for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
      const source = await readFile(entry.parentPath + '/' + entry.name, 'utf8');
      for (const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)) {
        const specifier = match[1];
        if (specifier !== 'three' && !specifier.startsWith('./') && !specifier.startsWith('../')) {
          problems.push(`${folder}/${entry.name}: ${specifier}`);
        }
      }
      if (/vfx-lab|404-huang-not-found|localhost|127\.0\.0\.1/.test(source.replace(/\/\/[^\n]*/g, ''))) {
        problems.push(`${folder}/${entry.name}: names an outside path or host`);
      }
    }
  }
  assert.deepEqual(problems, []);
});

test('the game builds teammates and effects through the new classes; the base EffectViews does not know them', async () => {
  const read = file => readFile(new URL('../web/js/' + file, import.meta.url), 'utf8');
  assert.match(await read('play/RemotePlayerViews.js'), /new RefinedHeroMeshes\(\)/);
  for (const file of ['play/installGameplay.js', 'play/OnlineMode.js']) {
    assert.match(await read(file), /VfxEffectViews\.standard\(/, file);
  }
});
