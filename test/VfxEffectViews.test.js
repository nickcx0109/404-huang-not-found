import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));
const adapterPath = path.resolve(here, '../web/js/effects/vfx/VfxEffectViews.js');
const dataUrl = code => 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');

/**
 * Minimal DOM canvas: records what the glow texture paints, so the test can check the soft round spot without a
 * browser. Installed on globalThis only while these tests run (see `after` below).
 */
const hadDocument = 'document' in globalThis;
function installFakeDocument() {
  globalThis.document = { createElement(tag) {
    assert.equal(tag, 'canvas', 'the adapter only needs a canvas');
    const paint = { gradients: [], fills: [] };
    const context = { createRadialGradient: (...args) => {
        const gradient = { args, stops: [], addColorStop(at, color) { this.stops.push([at, color]); } };
        paint.gradients.push(gradient);
        return gradient;
      },
      set fillStyle(value) { this._fill = value; }, get fillStyle() { return this._fill; },
      fillRect: (...args) => paint.fills.push({ rect: args, style: context._fill }) };
    return { width: 0, height: 0, paint, getContext: kind => (kind === '2d' ? context : null) };
  } };
}
after(() => { if (!hadDocument) delete globalThis.document; });

/** Loads the real adapter source with every browser URL replaced by a recording stub. */
async function loadAdapter({ nativeBottle = 'mesh' } = {}) {
  installFakeDocument();
  const log = globalThis.__adapterLog = { native: [], vfx: [], bridge: [], flashes: [], disposed: [], atlas: 0,
    nativeCalls: [], nativeFactories: new Map(), nativeBottle, bridgeOptions: null, added: [], throwOnDispose: false };
  // One material the game shares between bottles; clones count how often they are made and released.
  const makeMaterial = () => ({ fog: true, needsUpdate: false, clones: 0, disposed: 0,
    clone() { this.clones++; const copy = makeMaterial(); copy.isClone = true; copy.fog = this.fog; return copy; },
    dispose() { this.disposed++; } });
  log.makeMaterial = makeMaterial;
  log.sharedMaterial = makeMaterial();
  const stubs = {
    // Just the parts of three the adapter touches: a group, a glow sprite and its canvas texture and material.
    'three': `
      export const AdditiveBlending = 2;
      export class Group { constructor() { this.children = []; this.isGroup = true; this.userData = {}; this.parent = null; }
        add(child) { this.children.push(child); return this; } }
      export class Sprite { constructor(material) { this.isSprite = true; this.material = material;
        this.scale = { value: 1, setScalar(v) { this.value = v; return this; } }; } }
      export class SpriteMaterial { constructor(options) { Object.assign(this, options); this.disposeCount = 0; }
        dispose() { this.disposeCount++; globalThis.__adapterLog.disposed.push('glow-material'); } }
      export class CanvasTexture { constructor(canvas) { this.image = canvas; this.disposeCount = 0; }
        dispose() { this.disposeCount++; globalThis.__adapterLog.disposed.push('glow-texture'); } }`,
    './VfxManager.js': `export class VfxManager { constructor() { globalThis.__adapterLog.vfx.push('new'); }
      update(dt) { globalThis.__adapterLog.vfx.push('update'); } }`,
    './VfxBridge.js': `export class VfxBridge { constructor(o) { this.o = o; globalThis.__adapterLog.bridgeOptions = o;
        globalThis.__adapterLog.bridge.push('new'); }
      update(dt) { globalThis.__adapterLog.bridge.push('update'); }
      dispose() { globalThis.__adapterLog.disposed.push('bridge'); } }`,
    './VfxResources.js': `export const VFX_FACTORIES = { fire() {}, grenade() {}, fuel() {} };
      export class VfxResources {
        prepare(...args) { globalThis.__adapterLog.prepared = args; }
        dispose() { globalThis.__adapterLog.disposed.push('resources'); }
      }`,
    // Stand-in for the game's EffectViews: its own looks (the old primitive bottle mesh or the new thrown-model group),
    // its native fire + flash, and the real update rule: effects of a kind without a factory are skipped.
    '../EffectViews.js': `export class EffectViews {
      constructor(scene, ctx, events) { this.scene = scene; this.context = ctx; this.factories = new Map(); this.meshes = new Map();
        this._unsubscribe = events.on('effect.exploded', detail => this._flash(detail)); }
      static standard(scene, ctx, events) {
        const log = globalThis.__adapterLog;
        const views = new this(scene, ctx, events);
        for (const kind of ['grenade', 'molotov', 'fire', 'acid', 'acidPool']) {
          const factory = effect => {
            log.nativeCalls.push([kind, effect]);
            if (kind !== 'molotov') return { kind, userData: {} };
            // Old checkout: a single mesh with its own material. New checkout: a group, the model joins it later.
            return log.nativeBottle === 'group' ? { kind, userData: {}, isGroup: true, children: [] }
              : { kind, userData: {}, material: log.sharedMaterial };
          };
          log.nativeFactories.set(kind, factory);
          views.factories.set(kind, factory);
        }
        return views;
      }
      update(dt) {
        globalThis.__adapterLog.native.push('update');
        for (const effect of this.context.effects) {
          if (this.meshes.has(effect)) continue;
          const create = this.factories.get(effect.kind);
          if (!create) continue;
          const mesh = create(effect);
          this.meshes.set(effect, mesh);
          this.scene.add(mesh);
        }
      }
      _flash(detail) { globalThis.__adapterLog.flashes.push(detail.kind); }
      dispose() { globalThis.__adapterLog.disposed.push('native'); this._unsubscribe();
        if (globalThis.__adapterLog.throwOnDispose) throw new Error('native dispose failed'); }
    }`,
  };
  let source = await readFile(adapterPath, 'utf8');
  for (const [specifier, code] of Object.entries(stubs)) {
    source = source.replace(`from '${specifier}'`, `from '${dataUrl(code)}'`);
  }
  assert.ok(!/from '\./.test(source.replace(/from 'data:[^']*'/g, '')), 'every import was stubbed');
  const dir = await mkdtemp(path.join(tmpdir(), 'effectviews-adapter-'));
  const file = path.join(dir, 'adapter.mjs');
  await writeFile(file, source);
  return { module: await import(pathToFileURL(file).href), log };
}

function fakeScene() {
  const added = [];
  const scene = { added };
  scene.add = object => { object.parent = scene; added.push(object); };
  scene.remove = object => { object.parent = null; };
  return scene;
}

function fakeEvents() {
  const listeners = new Set();
  return { listeners, on: (name, cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    emit: detail => listeners.forEach(cb => cb(detail)) };
}

test('VfxEffectViews extends the game\'s EffectViews by a relative import, and EffectViews never imports it back (no cycle)', async () => {
  const source = await readFile(adapterPath, 'utf8');
  assert.match(source, /from '\.\.\/EffectViews\.js'/);
  assert.doesNotMatch(source, /from '\/|vfx-lab|\?vfx/, 'only relative paths, nothing outside web/js');
  assert.doesNotMatch(source, /MeshStandardMaterial|CylinderGeometry|SphereGeometry/, 'no rebuilt legacy geometry');
  const base = await readFile(path.resolve(here, '../web/js/effects/EffectViews.js'), 'utf8');
  assert.doesNotMatch(base, /^import .*vfx/im, 'the base class imports nothing from its subclass');
  assert.match(base, /const views = new this\(scene, ctx, events\)/, 'standard() builds the class it was called on');
});

test('keeps every native factory except fire, and overrides only fire and the grenade/fuel flash', async () => {
  const { module, log } = await loadAdapter();
  const events = fakeEvents();
  const views = module.VfxEffectViews.standard({}, { effects: [] }, events);
  assert.ok(views instanceof module.VfxEffectViews);
  assert.deepEqual([...views.factories.keys()].sort(), ['acid', 'acidPool', 'grenade', 'molotov']);
  events.emit({ kind: 'grenade' });
  events.emit({ kind: 'fuel' });
  assert.deepEqual(log.flashes, [], 'VFX replaces the flash for grenade and fuel');
  events.emit({ kind: 'acid' });
  assert.deepEqual(log.flashes, ['acid'], 'other explosions keep the native flash');
  assert.equal(events.listeners.size, 1, 'one native flash subscription (stub bridge adds none)');
});

test('update runs the native update first, then the bridge and the VFX manager', async () => {
  const { module, log } = await loadAdapter();
  const views = module.VfxEffectViews.standard({}, { effects: [] }, fakeEvents());
  views.update(0.016);
  assert.deepEqual(log.native, ['update']);
  assert.deepEqual(log.bridge, ['new', 'update']);
  assert.deepEqual(log.vfx, ['new', 'update']);
});

test('dispose releases active effects before their pooled resources, and unsubscribes the flash', async () => {
  const { module, log } = await loadAdapter();
  const events = fakeEvents();
  const views = module.VfxEffectViews.standard({}, { effects: [] }, events);
  views.dispose();
  assert.deepEqual(log.disposed, ['native', 'glow-texture', 'glow-material', 'bridge', 'resources']);
  assert.equal(events.listeners.size, 0);
  events.emit({ kind: 'acid' });
  assert.deepEqual(log.flashes, []);
});

test('molotov: the game\'s own factory is called with the same effect and its object is kept inside the wrapper', async () => {
  for (const shape of ['mesh', 'group']) { // old checkout: one mesh; new checkout: ThrownModels group (model arrives later)
    const { module, log } = await loadAdapter({ nativeBottle: shape });
    const views = module.VfxEffectViews.standard(fakeScene(), { effects: [] }, fakeEvents());
    const effect = { kind: 'molotov', position: { x: 1, y: 2, z: 3 } };
    const wrapped = views.factories.get('molotov')(effect);
    assert.deepEqual(log.nativeCalls.map(([kind]) => kind), ['molotov'], shape);
    assert.equal(log.nativeCalls[0][1], effect, 'native factory gets the very same effect');
    assert.ok(wrapped.isGroup, shape);
    const [bottle, glow] = wrapped.children;
    assert.equal(bottle.kind, 'molotov', `${shape}: the native object is the first child, untouched`);
    assert.equal(bottle.isGroup === true, shape === 'group');
    assert.ok(glow.isSprite, 'plus exactly one glow sprite');
    assert.equal(wrapped.children.length, 2);
    if (shape === 'mesh') {
      assert.equal(bottle.material.fog, false, 'a native bottle mesh is exempt from fog');
      assert.equal(bottle.material.needsUpdate, true);
      assert.equal(log.sharedMaterial.fog, true, 'on a private copy: the shared game material is untouched');
    } else {
      assert.equal(bottle.material, undefined, 'a native group has no material of its own: nothing to patch, no crash');
    }
    // Every other native factory is the game's own function, not a copy.
    for (const kind of ['grenade', 'acid', 'acidPool']) assert.equal(views.factories.get(kind), log.nativeFactories.get(kind), kind);
    assert.notEqual(views.factories.get('molotov'), log.nativeFactories.get('molotov'));
  }
});

test('molotov group: a model that arrives later gets fog-free private materials; shared ones stay; no per-frame cloning; released', async () => {
  const { module, log } = await loadAdapter({ nativeBottle: 'group' });
  const scene = fakeScene();
  const bottleEffect = { kind: 'molotov', position: { x: 0, y: 1, z: 0 } };
  const ctx = { effects: [bottleEffect] };
  const views = module.VfxEffectViews.standard(scene, ctx, fakeEvents());
  views.update(0.016);
  const wrapper = scene.added[0];
  const bottle = wrapper.children[0];
  views.update(0.016); // still no model: nothing to do, nothing created
  assert.equal(log.sharedMaterial.clones, 0);
  const arrayMaterial = log.makeMaterial();
  const plain = log.makeMaterial();
  plain.fog = false; // already fog free: must be left alone
  // The model joins late, nested; two meshes share one material, one mesh uses a material array.
  const nested = { children: [{ material: log.sharedMaterial, children: [] },
    { material: log.sharedMaterial, children: [] }, { material: [arrayMaterial, plain], children: [] }] };
  bottle.children.push(nested);
  views.update(0.016);
  const [a, b, c] = nested.children;
  assert.equal(a.material.isClone, true);
  assert.equal(a.material.fog, false);
  assert.equal(a.material.needsUpdate, true);
  assert.equal(a.material, b.material, 'meshes that shared a material still share one copy');
  assert.equal(log.sharedMaterial.fog, true, 'game shared material is never modified');
  assert.equal(log.sharedMaterial.needsUpdate, false);
  assert.equal(c.material[0].isClone, true);
  assert.equal(c.material[0].fog, false);
  assert.equal(arrayMaterial.fog, true, 'array original untouched');
  assert.equal(c.material[1], plain, 'a material that already ignores fog is not copied');
  assert.equal(wrapper.children[1].isSprite, true);
  const made = log.sharedMaterial.clones + arrayMaterial.clones;
  assert.equal(made, 2);
  for (let i = 0; i < 20; i++) views.update(0.016);
  assert.equal(log.sharedMaterial.clones + arrayMaterial.clones, made, 'no repeated allocation on later frames');
  assert.equal(a.material.disposed, 0);
  const copies = [a.material, c.material[0]];
  scene.remove(wrapper); // the game ends the bottle's flight
  views.update(0.016);
  assert.deepEqual(copies.map(m => m.disposed), [1, 1], 'private copies released when the bottle is removed');
  assert.equal(log.sharedMaterial.disposed, 0, 'originals are never disposed');
  assert.equal(arrayMaterial.disposed, 0);
  views.update(0.016);
  assert.deepEqual(copies.map(m => m.disposed), [1, 1], 'released once');
  assert.equal(views._bottles.size, 0);
});

test('molotov dispose releases the private materials of bottles still in flight', async () => {
  const { module, log } = await loadAdapter();
  const scene = fakeScene();
  const views = module.VfxEffectViews.standard(scene, { effects: [{ kind: 'molotov' }] }, fakeEvents());
  views.update(0.016);
  const copy = scene.added[0].children[0].material;
  views.dispose();
  assert.equal(copy.disposed, 1);
  assert.equal(log.sharedMaterial.disposed, 0);
});

test('bottle glow: soft additive spot that is depth tested, fog free, shared and painted white-to-clear', async () => {
  const { module, log } = await loadAdapter();
  const views = module.VfxEffectViews.standard(fakeScene(), { effects: [] }, fakeEvents());
  const first = views.factories.get('molotov')({ kind: 'molotov' });
  const second = views.factories.get('molotov')({ kind: 'molotov' });
  const material = first.children[1].material;
  assert.equal(second.children[1].material, material, 'one shared glow material for every bottle');
  assert.equal(material.transparent, true);
  assert.equal(material.blending, 2, 'additive');
  assert.equal(material.depthWrite, false);
  assert.notEqual(material.depthTest, false, 'depth tested: walls and props keep hiding the glow');
  assert.equal(material.fog, false);
  assert.equal(material.color, '#ff8a2a');
  assert.ok(material.opacity > 0 && material.opacity < 1);
  assert.equal(first.children[1].scale.value, 0.85);
  assert.equal(material.map, views._bottleGlow.texture);
  const canvas = material.map.image;
  assert.deepEqual([canvas.width, canvas.height], [64, 64]);
  const [gradient] = canvas.paint.gradients;
  assert.deepEqual(gradient.args, [32, 32, 0, 32, 32, 32], 'round spot around the middle');
  assert.equal(gradient.stops[0][1], 'rgba(255,255,255,1)', 'bright centre');
  assert.equal(gradient.stops.at(-1)[1], 'rgba(255,255,255,0)', 'fades to fully clear at the edge');
  assert.deepEqual(canvas.paint.fills, [{ rect: [0, 0, 64, 64], style: gradient }]);
});

test('glow cleanup: texture and material are disposed exactly once, even when the native dispose throws', async () => {
  const { module, log } = await loadAdapter();
  const views = module.VfxEffectViews.standard(fakeScene(), { effects: [] }, fakeEvents());
  const { texture, material } = views._bottleGlow;
  views.factories.get('molotov')({ kind: 'molotov' });
  log.throwOnDispose = true;
  assert.throws(() => views.dispose(), /native dispose failed/);
  assert.equal(texture.disposeCount, 1);
  assert.equal(material.disposeCount, 1);
  assert.deepEqual(log.disposed, ['native', 'glow-texture', 'glow-material', 'bridge', 'resources'], 'everything else still released');
});

test('fire is drawn once: no native fire view, so only the VFX fire exists; bottles and acid still draw natively', async () => {
  const { module, log } = await loadAdapter();
  const scene = fakeScene();
  const fire = { kind: 'fire', position: { x: 0, y: 0, z: 0 } };
  const bottle = { kind: 'molotov', position: { x: 0, y: 1, z: 0 } };
  const acid = { kind: 'acid', position: { x: 2, y: 1, z: 0 } };
  const ctx = { effects: [fire, bottle, acid] };
  const views = module.VfxEffectViews.standard(scene, ctx, fakeEvents());
  assert.equal(views.factories.has('fire'), false);
  views.update(0.016);
  views.update(0.016);
  assert.deepEqual(log.nativeCalls.map(([kind]) => kind), ['molotov', 'acid'], 'each native view built once, never a fire one');
  assert.equal(scene.added.length, 2, 'one scene object per drawn effect over two frames');
  assert.equal(views.meshes.has(fire), false, 'the native layer never owns the fire');
  assert.equal(log.nativeFactories.has('fire'), true, 'the native fire factory exists upstream, the adapter just drops it');
  // The VFX fire is wired in once through the same authoritative context.
  assert.equal(log.bridge.filter(entry => entry === 'new').length, 1);
  assert.equal(log.bridgeOptions.context, ctx);
  assert.equal(typeof log.bridgeOptions.factories.fire, 'function');
});

test('the renderer prepares the resource pool during view setup', async () => {
  const { module, log } = await loadAdapter();
  const scene = fakeScene(), renderer = {}, camera = {};
  const views = module.VfxEffectViews.standard(scene, { effects: [] }, fakeEvents(), renderer, camera);
  assert.deepEqual(log.prepared, [renderer, scene, camera]);
  assert.equal(log.bridgeOptions.resources, views.resources);
  views.dispose();
});

test('the game\'s EffectViews keeps the API this subclass relies on', async () => {
  const source = await readFile(adapterPath, 'utf8');
  assert.ok(!source.includes('ThrownModels') && !source.includes('_owned'), 'no dependency on base-class internals');
  const native = await readFile(path.resolve(here, '../web/js/effects/EffectViews.js'), 'utf8');
  for (const member of [/static standard\(/, /\n  update\(dt\)/, /\n  _flash\(/, /\n  dispose\(\)/, /register\(kind, create\)/, /this\.factories = new Map/]) {
    assert.match(native, member, String(member));
  }
});
