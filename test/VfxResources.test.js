import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/three/build/three.module.js';
import { VfxResources, VFX_FACTORIES } from '../web/js/effects/vfx/VfxResources.js';

test('recycled burst buffers are detached and reset at the new blast and floor heights', () => {
  const resources = new VfxResources(THREE);
  const scene = new THREE.Scene();
  const fire = name => scene.getObjectByName(`${name}-fire`);
  const spawn = (kind, x, y, radius = 3) => VFX_FACTORIES[kind]({ THREE, scene, position: { x, y, z: 3 }, radius, resources });
  const first = spawn('fuel', 2, 0.9);
  const hotLayer = fire('fuel');
  const firstAtlas = resources.atlas;
  first.update(0.1);
  assert.ok(hotLayer.geometry.instanceCount > 0);
  const concurrent = spawn('fuel', 0, 0.9);
  assert.equal(scene.children.filter(o => o.name === 'fuel-fire').length, 2);
  concurrent.dispose();
  first.dispose();
  assert.equal(scene.children.length, 0);
  assert.equal(hotLayer.geometry.instanceCount, 0);
  assert.equal(hotLayer.visible, false);
  assert.equal(first.update(0.1), false);

  const newer = spawn('fuel', 7, 0.9, 2);
  assert.equal(fire('fuel'), hotLayer);
  assert.ok(Math.abs(hotLayer.material.uniforms.uFade.value.y - 0.28) < 1e-8);
  assert.equal(hotLayer.material.uniforms.uMap.value, firstAtlas);
  const scorched = scene.getObjectByName('burst-decal-scorch');
  assert.deepEqual(scorched.position.toArray(), [7, 0.02, 3]);
  assert.equal(scorched.material.uniforms.uA.value, 0);
  newer.dispose();

  const grenade = spawn('grenade', 8, 0.63, 5);
  const raisedScorch = scene.getObjectByName('burst-decal-scorch');
  assert.ok(Math.abs(raisedScorch.position.y - 0.65) < 1e-8);
  assert.equal(fire('grenade').material.uniforms.uFade.value.x, 0.63);
  grenade.dispose();
  let disposed = 0;
  hotLayer.material.addEventListener('dispose', () => disposed++);
  firstAtlas.addEventListener('dispose', () => disposed++);
  resources.dispose();
  resources.dispose();
  assert.equal(disposed, 2);
});

test('fire replay reuses the geometry with a fresh layout, radius, duration and phase', () => {
  const resources = new VfxResources(THREE);
  const scene = new THREE.Scene();
  const ignite = (x, radius, duration) => VFX_FACTORIES.fire({ THREE, scene, position: { x, z: 0 }, radius, duration, resources });
  const first = ignite(1, 3, 6);
  const root = scene.children[0];
  const mesh = root.children[0];
  const positions = [...mesh.geometry.attributes.aPatch.array];
  assert.equal(first.update(3), true);
  assert.equal(mesh.material.uniforms.uPhase.value, 0.5);
  first.dispose();
  const next = ignite(8, 4, 2);
  assert.equal(scene.children[0], root);
  assert.equal(root.position.x, 8);
  assert.equal(mesh.material.uniforms.uRadius.value, 4);
  assert.equal(mesh.material.uniforms.uPhase.value, 0);
  assert.notDeepEqual([...mesh.geometry.attributes.aPatch.array], positions);
  assert.equal(next.update(2), false);
  assert.equal(scene.children.length, 0);
  resources.dispose();
});

test('the bounded pool disposes overflow and each view owns its own atlas texture', () => {
  const first = new VfxResources(THREE);
  const second = new VfxResources(THREE);
  assert.notEqual(first.atlas, second.atlas);
  assert.equal(first.atlas.image.data, second.atlas.image.data);
  let firstTexture = 0, secondTexture = 0, disposed = 0;
  first.atlas.addEventListener('dispose', () => firstTexture++);
  second.atlas.addEventListener('dispose', () => secondTexture++);
  for (let i = 0; i < 12; i++) first.release('test', { dispose: () => disposed++ });
  assert.ok(disposed > 0 && disposed < 12);
  first.dispose();
  assert.deepEqual([firstTexture, secondTexture, disposed], [1, 0, 12]);
  second.dispose();
  assert.equal(secondTexture, 1);
});
