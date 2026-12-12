import test from 'node:test';
import assert from 'node:assert/strict';
import { Settings, SETTINGS_KEY, SETTINGS_DEFAULTS } from '../web/js/core/Settings.js';
import { HERO_IDS } from '../web/js/game/heroes/heroes.js';
import { SkillProfile } from '../web/js/bots/SkillProfile.js';
import { RenderQuality } from '../web/js/RenderQuality.js';

class MemoryStore {
  constructor(value) { this.value = value; }
  getItem(key) { assert.equal(key, SETTINGS_KEY); return this.value; }
  setItem(key, value) { assert.equal(key, SETTINGS_KEY); this.value = value; }
}

const read = settings => Object.fromEntries(Object.keys(SETTINGS_DEFAULTS).map(key => [key, settings.get(key)]));

test('settings use defaults for missing or malformed storage', () => {
  for (const value of [null, '{', 'false', '[]']) {
    assert.deepEqual(read(new Settings(new MemoryStore(value))), SETTINGS_DEFAULTS);
  }
});

test('partial older records preserve valid values and skip unknown or invalid fields', () => {
  const store = new MemoryStore(JSON.stringify({
    sensitivity: 0.004, invertY: true, masterVolume: -1, effectsVolume: '1',
    quality: 'medium', unknown: 5,
  }));
  const settings = new Settings(store);
  assert.deepEqual(read(settings), { ...SETTINGS_DEFAULTS, sensitivity: 0.004, invertY: true });
  assert.equal(settings.get('unknown'), undefined);
});

test('valid changes persist and only changed values notify observers', () => {
  const store = new MemoryStore();
  const settings = new Settings(store);
  const values = [];
  const off = settings.onChange('musicVolume', value => values.push(value));
  for (const value of [1, NaN, Infinity, null, false, '0', -0.01, 1.01]) {
    assert.equal(settings.set('musicVolume', value), false);
  }
  assert.equal(settings.set('constructor', 0), false);
  assert.equal(settings.set('sensitivity', 0), false);
  assert.equal(settings.set('sensitivity', 0.03), false);
  assert.equal(settings.set('invertY', 1), false);
  assert.equal(settings.get('aimMode'), 'toggle');
  assert.equal(settings.set('aimMode', 'hold'), true);
  assert.equal(settings.set('aimMode', 'hybrid'), false);
  assert.equal(settings.set('quality', 'medium'), false);
  assert.equal(settings.set('language', 'unknown'), false);
  assert.equal(settings.set('language', 'en'), true);
  assert.equal(settings.set('language', 'en'), false);
  assert.equal(settings.set('musicVolume', 0), true);
  assert.equal(settings.set('musicVolume', 0), false);
  off();
  settings.set('musicVolume', 0.3);
  settings.set('quality', 'high');
  assert.deepEqual(values, [0]);
  assert.deepEqual(read(new Settings(store)), read(settings));
});

test('storage failures allow live settings changes', () => {
  const fail = () => { throw new Error('storage blocked'); };
  const settings = new Settings({ getItem: fail, setItem: fail });
  assert.deepEqual(read(settings), SETTINGS_DEFAULTS);
  let value = false;
  settings.onChange('invertY', next => { value = next; });
  assert.equal(settings.set('invertY', true), true);
  assert.equal(value, true);
  assert.equal(settings.get('invertY'), true);
});

test('render quality follows settings unless the URL overrides it', () => {
  const settings = new Settings();
  let updates = 0;
  const quality = new RenderQuality(null, settings, () => { updates++; });
  const forced = new RenderQuality('medium', settings, () => assert.fail('URL override changed'));
  settings.set('quality', 'low');
  assert.equal(quality.pixelRatioCap, 0.75);
  assert.equal(quality.antialias, false);
  assert.equal(forced.pixelRatioCap, 1);
  settings.set('quality', 'auto');
  assert.equal(quality.pixelRatioCap, 1.5);
  assert.equal(quality.antialias, undefined);
  quality.dispose();
  settings.set('quality', 'high');
  assert.equal(updates, 2);
});

test('aiTeammates defaults to 0, accepts 0..2 and ignores anything else', () => {
  const store = new MemoryStore();
  const settings = new Settings(store);
  assert.equal(settings.get('aiTeammates'), 0);
  assert.equal(settings.set('aiTeammates', 2), true);
  assert.equal(new Settings(store).get('aiTeammates'), 2);
  for (const value of [3, -1, 1.5, '1', null, NaN]) assert.equal(settings.set('aiTeammates', value), false);
  assert.equal(settings.get('aiTeammates'), 2);
  assert.equal(new Settings(new MemoryStore(JSON.stringify({ aiTeammates: 9 }))).get('aiTeammates'), 0);
});

test('soloHero is not chosen at first, takes A, B or C, and can go back to not chosen', () => {
  const store = new MemoryStore();
  const settings = new Settings(store);
  assert.equal(settings.get('soloHero'), null);
  assert.equal(settings.set('soloHero', 'B'), true);
  assert.equal(new Settings(store).get('soloHero'), 'B');
  for (const value of ['D', '', 0, undefined, 'b']) assert.equal(settings.set('soloHero', value), false);
  assert.equal(settings.get('soloHero'), 'B');
  assert.equal(settings.set('soloHero', null), true);
  assert.equal(settings.get('soloHero'), null);
  assert.equal(new Settings(new MemoryStore(JSON.stringify({ soloHero: 'Z' }))).get('soloHero'), null);
  assert.equal(new Settings(new MemoryStore(JSON.stringify({ aiTeammates: 1 }))).get('soloHero'), null, 'an old save has no hero');
});

test('the settings accept exactly the heroes the game has', () => {
  const settings = new Settings();
  for (const id of HERO_IDS) assert.equal(settings.set('soloHero', id), true, id);
  assert.deepEqual(HERO_IDS, ['A', 'B', 'C']);
});

test('aiSkill is normal at first, takes the three SkillProfile names and nothing else', () => {
  const store = new MemoryStore();
  const settings = new Settings(store);
  assert.equal(settings.get('aiSkill'), 'normal');
  assert.equal(settings.set('aiSkill', 'expert'), true);
  assert.equal(new Settings(store).get('aiSkill'), 'expert');
  for (const value of ['hard', 1, null, '', undefined]) assert.equal(settings.set('aiSkill', value), false);
  assert.equal(settings.get('aiSkill'), 'expert');
  assert.equal(new Settings(new MemoryStore(JSON.stringify({ aiSkill: 'god' }))).get('aiSkill'), 'normal');
  for (const name of SkillProfile.names()) assert.equal(new Settings().set('aiSkill', name) || name === 'normal', true, name);
  assert.deepEqual([...SkillProfile.names()].sort(), ['expert', 'normal', 'novice']);
});

test('a fresh player starts with the effects at 60% and the master and music full (G132)', () => {
  const settings = new Settings(new MemoryStore(null));
  assert.equal(settings.get('masterVolume'), 1);
  assert.equal(settings.get('effectsVolume'), 0.6);
  assert.equal(settings.get('musicVolume'), 1);
});
