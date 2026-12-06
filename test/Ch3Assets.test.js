import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const text = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const palette = JSON.parse(text('../art/style/chapters/ch3.json'));
const manifest = JSON.parse(text('../art/manifest/ch3.json'));
const registry = text('../web/js/props/Ch3Props.js');
const builders = readdirSync(new URL('../web/js/props/ch3/', import.meta.url))
  .filter(name => name.endsWith('.js'))
  .map(name => ({ name, source: text('../web/js/props/ch3/' + name) }));

test('every asset of the chapter 3 manifest has a builder registered under its id', () => {
  for (const asset of manifest.assets) {
    assert.match(registry, new RegExp('\\b' + asset.id + ': \\w+\\.\\w+,'), asset.id);
  }
});

test('the fuel barrel exists in its three states, and only the sound one is the one players carry', () => {
  for (const id of ['fuel_barrel', 'fuel_barrel_smoking', 'fuel_barrel_wrecked']) assert.match(registry, new RegExp('\\b' + id + ': Barrels\\.'));
  assert.match(text('../web/js/views/FuelBarrelViews.js'), /FUEL_BARREL_PROP = 'fuel_barrel'/);
});

test('every palette colour a chapter 3 builder asks for is in the chapter 3 palette', () => {
  for (const { name, source } of builders) {
    for (const [, key] of source.matchAll(/'(ch3[A-Z][A-Za-z0-9]*)'/g)) {
      assert.ok(palette.greybox[key] !== undefined, name + ' uses greybox.' + key);
    }
  }
});

test('the rack lamps and the embers are drawn, not cast: they have a colour and no light', () => {
  for (const key of ['ch3Led', 'ch3LedBusy', 'ch3LedBusyB', 'ch3LedFault', 'ch3Ember']) {
    const spec = palette.greybox[key];
    assert.equal(typeof spec.color, 'string', key);
    assert.ok(spec.intensity > 1, key + ' feeds the bloom');
    assert.equal(spec.light, undefined, key);
  }
});
