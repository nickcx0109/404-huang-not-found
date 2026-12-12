import test from 'node:test';
import assert from 'node:assert/strict';
import { ScopeView } from '../web/js/views/ScopeView.js';

function fakeDoc() {
  const node = () => ({
    className: '', children: [], removed: false,
    classList: { set: new Set(), toggle(name, on) { if (on) this.set.add(name); else this.set.delete(name); }, remove(name) { this.set.delete(name); }, contains(name) { return this.set.has(name); } },
    appendChild(child) { this.children.push(child); },
    remove() { this.removed = true; },
  });
  return { createElement: node, body: node() };
}

function setup() {
  const state = { scoped: false, aimedWeapon: null, zoom: 4, updates: 0 };
  const scope = { get scoped() { return state.scoped; }, get zoom() { return state.zoom; },
    get aimedWeapon() { return state.aimedWeapon; }, update() { state.updates++; },
    cancel() { state.scoped = false; state.aimedWeapon = null; } };
  const camera = { fov: 70, updates: 0, updateProjectionMatrix() { this.updates++; } };
  const controller = { lookScale: 1 };
  const gun = { visible: true, setAds(weapon, amount) { this.aimedWeapon = weapon; this.adsAmount = amount; } };
  const doc = fakeDoc();
  const view = new ScopeView({ scope, camera, doc, controller, weaponView: () => gun });
  return { state, camera, controller, gun, doc, view };
}

test('scope down: the camera is left alone', () => {
  const { camera, view, gun, controller } = setup();
  for (let i = 0; i < 10; i++) view.update(1 / 60);
  assert.equal(camera.fov, 70);
  assert.equal(camera.updates, 0);
  assert.equal(controller.lookScale, 1);
  assert.equal(gun.visible, true);
});

test('ADS eases the sights and field of view together while keeping the gun and crosshair visible', () => {
  const { state, camera, gun, doc, view } = setup();
  const weapon = { adsZoom: 1.13 };
  state.aimedWeapon = weapon;
  view.update(0.035);
  assert.equal(gun.aimedWeapon, weapon);
  assert.equal(gun.adsAmount, 0.15625);
  const aimedFov = Math.atan(Math.tan(70 * Math.PI / 360) / weapon.adsZoom) * 360 / Math.PI;
  assert.ok(camera.fov > aimedFov && camera.fov < 70);
  view.update(0.11);
  assert.equal(gun.adsAmount, 1);
  assert.ok(Math.abs(camera.fov - aimedFov) < 1e-9);
  assert.equal(gun.visible, true);
  assert.equal(doc.body.classList.contains('is-scoped'), false);
  state.aimedWeapon = null;
  view.update(0.07);
  assert.equal(gun.adsAmount, 0.5);
  assert.equal(gun.aimedWeapon, weapon);
  view.update(0.07);
  assert.equal(camera.fov, 70);
  assert.equal(gun.aimedWeapon, null);
  state.aimedWeapon = weapon;
  view.update(0.14);
  view.drop();
  assert.equal(camera.fov, 70);
  assert.equal(gun.adsAmount, 0);
  assert.equal(state.aimedWeapon, null);
});

test('scoping narrows the field of view to base / zoom, slows the mouse, hides the gun and shows the ring', () => {
  const { state, camera, controller, gun, doc, view } = setup();
  state.scoped = true;
  for (let i = 0; i < 20; i++) view.update(1 / 60);
  assert.ok(Math.abs(camera.fov - 70 / 4) < 1e-9);
  assert.ok(Math.abs(controller.lookScale - 0.25) < 1e-9);
  assert.equal(gun.visible, false);
  assert.ok(doc.body.classList.contains('is-scoped'));
  assert.ok(doc.body.children[0].classList.contains('is-on'));
});

test('the zoom eases in over several frames instead of jumping', () => {
  const { state, camera, view } = setup();
  state.scoped = true;
  view.update(1 / 60);
  assert.ok(camera.fov < 70 && camera.fov > 70 / 4);
});

test('lowering the scope returns exactly to the base field of view', () => {
  const { state, camera, controller, gun, doc, view } = setup();
  state.scoped = true;
  for (let i = 0; i < 20; i++) view.update(1 / 60);
  state.scoped = false;
  for (let i = 0; i < 20; i++) view.update(1 / 60);
  assert.equal(camera.fov, 70);
  assert.equal(controller.lookScale, 1);
  assert.equal(gun.visible, true);
  assert.ok(!doc.body.classList.contains('is-scoped'));
});

test('drop (Esc, the window losing focus) lowers the scope at once: no zoomed view is left on the pause screen', () => {
  const { state, camera, controller, gun, doc, view } = setup();
  state.scoped = true;
  for (let i = 0; i < 20; i++) view.update(1 / 60);
  view.drop();
  assert.equal(state.scoped, false);
  assert.equal(camera.fov, 70);
  assert.equal(controller.lookScale, 1);
  assert.equal(gun.visible, true);
  assert.equal(doc.body.classList.contains('is-scoped'), false);
  assert.equal(doc.body.children[0].classList.contains('is-on'), false);
  view.update(1 / 60);
  assert.equal(camera.fov, 70, 'and it stays down');
});

test('dispose restores the camera and removes the overlay', () => {
  const { state, camera, controller, gun, doc, view } = setup();
  state.scoped = true;
  for (let i = 0; i < 20; i++) view.update(1 / 60);
  view.dispose();
  assert.equal(camera.fov, 70);
  assert.equal(controller.lookScale, 1);
  assert.equal(gun.visible, true);
  assert.equal(doc.body.children[0].removed, true);
  assert.ok(!doc.body.classList.contains('is-scoped'));
});
