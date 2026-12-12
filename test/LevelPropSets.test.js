import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { register } from 'node:module';
import { LevelData, LevelError } from '../web/js/LevelData.js';
import { PropSetCatalog } from '../web/js/props/PropSetCatalog.js';

// The real prop sets import 'three'; map it to the vendored copy so they load under Node.
const three = new URL('../web/vendor/three/build/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  'export async function resolve(s, c, next) { if (s === "three") return { url: ' + JSON.stringify(three) +
    ', shortCircuit: true }; return next(s, c); }'
));

const levelsDir = new URL('../web/levels/', import.meta.url);
const levelFiles = readdirSync(levelsDir).filter((file) => file.endsWith('.json'));
const rawOf = (file) => JSON.parse(readFileSync(new URL(file, levelsDir), 'utf8'));

const catalog = PropSetCatalog.standard();
const sets = new Map();
for (const id of catalog.ids()) sets.set(id, await catalog._entries.get(id).load());

/** prop name -> ids of the sets that build it or complete its model */
const owners = new Map();
for (const [id, propSet] of sets) {
  for (const name of [...Object.keys(propSet.builders), ...Object.keys(propSet.extras)]) {
    if (!owners.has(name)) owners.set(name, new Set());
    owners.get(name).add(id);
  }
}

test('every shipped set loads with the id the catalog gives it', () => {
  for (const [id, propSet] of sets) assert.equal(propSet.id, id);
});

test('LevelData reads "propSets", and null means the level did not say', () => {
  const base = { version: 1, bounds: { x: 0, z: 0, w: 10, d: 10 }, colliders: [], props: [], spawns: { players: [{ x: 0, z: 0, yaw: 0 }], zombies: [] }, bookmarks: [] };
  assert.equal(new LevelData({ ...base }).propSets, null);
  assert.deepEqual(new LevelData({ ...base, propSets: ['common', 'ch2'] }).propSets, ['common', 'ch2']);
  assert.deepEqual(new LevelData({ ...base, propSets: [] }).propSets, []);
  assert.throws(() => new LevelData({ ...base, propSets: ['ok', '../evil'] }), LevelError);
  assert.throws(() => new LevelData({ ...base, propSets: 'ch1' }), LevelError);
});

test('every shipped level lists propSets that the catalog knows, without repeats', () => {
  for (const file of levelFiles) {
    const wanted = rawOf(file).propSets;
    assert.ok(Array.isArray(wanted), file + ' must say which prop sets it needs');
    assert.equal(new Set(wanted).size, wanted.length, file + ' lists a set twice');
    assert.doesNotThrow(() => catalog.resolve(wanted, file), file);
  }
});

test('each level lists every set that builds or completes one of its props, and nothing else', () => {
  for (const file of levelFiles) {
    const raw = rawOf(file);
    const needed = new Set();
    for (const prop of raw.props) {
      // a name that several sets register would need all of them; today none does
      for (const id of owners.get(prop.name) || []) needed.add(id);
    }
    assert.deepEqual(
      [...raw.propSets].sort(), [...needed].sort(),
      file + ': propSets must equal the sets that own its prop names'
    );
  }
});

test('a prop name belongs to exactly one set', () => {
  for (const [name, ids] of owners) assert.equal(ids.size, 1, name + ' is in ' + [...ids].join(' and '));
});

test('chapters 1, 2 and 3 do not load each other\'s own sets, except the jeep that ch2 shares with ch1', () => {
  const chapterSets = ['ch1', 'ch2', 'ch3', 'ch3_access'];
  const used = (file) => rawOf(file).propSets.filter((id) => chapterSets.includes(id));
  assert.deepEqual(used('ch1.json'), ['ch1']);
  assert.deepEqual(used('ch2.json'), ['ch2', 'ch1'], 'ch2 parks the ch1 escape_car');
  assert.deepEqual(used('ch3.json'), ['ch3']);
  assert.deepEqual(used('ch3_2f.json'), ['ch3', 'ch3_access']);
  assert.deepEqual(used('ch3_roof.json'), ['ch3']);
  assert.ok(rawOf('ch2.json').props.some((prop) => prop.name === 'escape_car'));
});
