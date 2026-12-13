import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../web/vendor/three/build/three.module.js';
import { EventBus } from '../web/js/core/EventBus.js';
import { FuelField } from '../web/js/game/fuel/FuelField.js';
import { createEffect } from '../web/js/effects/vfx/Fuel.js';
import { createEffect as createGrenade } from '../web/js/effects/vfx/Grenade.js';
import { disposeShared } from '../web/js/effects/vfx/burst/textures.js';

for (const carried of [false, true]) {
  test(`fuel VFX uses the chapter floor for ${carried ? 'a carried' : 'a standing'} barrel`, () => {
    const field = FuelField.fromLevel({ markers: [{ type: 'fuel', id: 'barrel', x: 5, z: 7 }] });
    const events = new EventBus();
    const context = { events, players: [], enemies: [] };
    const barrel = field.barrels[0];
    const carrier = { id: 'carrier', position: { x: 5.2, y: 0, z: 7.1 } };
    if (carried) assert.equal(field.take(carrier, context), true);
    let detail;
    events.on('effect.exploded', value => { detail = value; });
    assert.equal(field.shoot(barrel, 'shooter', context), true);
    assert.deepEqual(detail, {
      kind: 'fuel', x: barrel.position.x, y: 0.9, z: barrel.position.z,
      radius: field.rules.blastRadius, ownerId: carried ? 'carrier' : 'shooter',
    });

    const scene = new THREE.Scene();
    const effect = createEffect({ THREE, scene, position: detail, radius: detail.radius });
    try {
      for (const name of ['ring', 'scorch']) {
        assert.deepEqual(scene.getObjectByName(`burst-decal-${name}`).position.toArray(), [detail.x, 0.02, detail.z]);
      }
      for (const name of ['dust', 'fire', 'smoke', 'sparks', 'glow']) {
        assert.equal(scene.getObjectByName(`fuel-${name}`).material.uniforms.uFade.value.x, 0);
      }
      effect.update(0);
      assert.ok(scene.getObjectByName('fuel-fire').geometry.attributes.aPos.getY(0) > detail.y);
      for (let frame = 0; frame < 90; frame++) effect.update(1 / 60);
      const fire = scene.getObjectByName('fuel-fire').geometry;
      const smoke = scene.getObjectByName('fuel-smoke').geometry;
      assert.ok(fire.instanceCount > 0 && smoke.instanceCount > 0);
      assert.ok(Array.from({ length: fire.instanceCount }, (_, i) => fire.attributes.aPos.getY(i))
        .some(y => y > 0 && y < detail.y), 'the sustained flame bed includes near-floor particles');
      assert.ok(Array.from({ length: smoke.instanceCount }, (_, i) => smoke.attributes.aPos.getY(i))
        .some(y => y > detail.y), 'smoke still rises');
    } finally {
      effect.dispose();
      disposeShared(THREE);
    }
  });
}

test('a grenade on a raised surface retains its own height reference', () => {
  const scene = new THREE.Scene();
  const effect = createGrenade({ THREE, scene, position: { x: 2, y: 0.72, z: 5 } });
  try {
    assert.equal(scene.getObjectByName('burst-decal-scorch').position.y, 0.74);
    assert.equal(scene.getObjectByName('grenade-fire').material.uniforms.uFade.value.x, 0.72);
  } finally {
    effect.dispose();
    disposeShared(THREE);
  }
});
