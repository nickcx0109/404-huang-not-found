import test from 'node:test';
import assert from 'node:assert/strict';
import { GlowMaterialRegistry, GLOW_PREFIX } from '../web/js/GlowMaterialRegistry.js';

function fakeEmitters() {
  return {
    accentMaterial: () => ({ id: 'accent' }),
    accentFaultyMaterial: () => ({ id: 'accent_faulty' }),
    alarmMaterial: () => ({ id: 'alarm' }),
    screenMaterial: () => ({ id: 'screen' }),
  };
}

test('standard registry builds the four built-in glow materials and returns null for unknown kinds', () => {
  const registry = GlowMaterialRegistry.standard();
  const emitters = fakeEmitters();

  assert.deepEqual(registry.kinds, ['accent', 'accent_faulty', 'alarm', 'screen']);
  assert.deepEqual(registry.create(emitters, 'accent'), { id: 'accent' });
  assert.deepEqual(registry.create(emitters, 'accent_faulty'), { id: 'accent_faulty' });
  assert.deepEqual(registry.create(emitters, 'alarm'), { id: 'alarm' });
  assert.deepEqual(registry.create(emitters, 'screen'), { id: 'screen' });
  assert.equal(registry.create(emitters, 'unknown'), null);
  assert.equal(registry.create(emitters, ''), null);
  assert.equal(registry.create(emitters, null), null);
});

test('forMaterialName requires the glow_ prefix and resolves registered kinds', () => {
  const registry = GlowMaterialRegistry.standard();
  const emitters = fakeEmitters();

  assert.deepEqual(registry.forMaterialName(emitters, `${GLOW_PREFIX}accent`), { id: 'accent' });
  assert.deepEqual(registry.forMaterialName(emitters, 'glow_alarm'), { id: 'alarm' });
  assert.equal(registry.forMaterialName(emitters, 'accent'), null);
  assert.equal(registry.forMaterialName(emitters, 'glow_missing'), null);
  assert.equal(registry.forMaterialName(emitters, null), null);
});

test('register adds new glow kinds in one call and accepts glow_ prefix', () => {
  const registry = new GlowMaterialRegistry()
    .register('neon', (emitters) => ({ id: 'neon', src: emitters }))
    .register('glow_led', () => ({ id: 'led' }));

  const emitters = fakeEmitters();
  assert.ok(registry.has('neon'));
  assert.ok(registry.has('glow_neon'));
  assert.ok(registry.has('led'));
  assert.equal(registry.has('other'), false);
  assert.equal(registry.has(null), false);

  assert.deepEqual(registry.create(emitters, 'neon'), { id: 'neon', src: emitters });
  assert.deepEqual(registry.forMaterialName(emitters, 'glow_led'), { id: 'led' });
});

test('register rejects empty, non-function, and duplicate kinds', () => {
  const registry = new GlowMaterialRegistry().register('accent', () => ({}));

  assert.throws(() => registry.register('', () => ({})), TypeError);
  assert.throws(() => registry.register(null, () => ({})), TypeError);
  assert.throws(() => registry.register(GLOW_PREFIX, () => ({})), TypeError);
  assert.throws(() => registry.register('alarm', 'not-a-function'), TypeError);
  assert.throws(() => registry.register('accent', () => ({})), TypeError);
  assert.throws(() => registry.register('glow_accent', () => ({})), TypeError);
});
