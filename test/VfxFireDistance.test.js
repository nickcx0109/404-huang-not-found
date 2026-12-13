import test from 'node:test';
import assert from 'node:assert/strict';
import { ground, flame, smoke, spark, GLOW_FOG_SHARE } from '../web/js/effects/vfx/fire/shaders.js';
import { FireEffect } from '../web/js/effects/vfx/fire/FireEffect.js';

// Fire must stay readable across a room (ch3 fog density 0.052) without leaving the scene's depth test or fog.

function fakeThree() {
  const materials = [];
  class Vec { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); } set(x, y, z) { Object.assign(this, { x, y, z }); return this; } }
  class Material { constructor(options) { Object.assign(this, options); materials.push(this); } dispose() {} }
  class Geometry { setAttribute() {} setIndex() {} dispose() {} }
  class Mesh { constructor(geometry, material) { this.geometry = geometry; this.material = material; } }
  class Group { constructor() { this.children = []; this.position = new Vec(); this.parent = null; }
    add(child) { this.children.push(child); } clear() { this.children.length = 0; } }
  return { materials, THREE: {
    Group, Mesh, Vector2: Vec, Vector3: Vec, Sphere: class {}, ShaderMaterial: Material, InstancedBufferGeometry: Geometry,
    Float32BufferAttribute: class {}, InstancedBufferAttribute: class {}, AdditiveBlending: 2,
    UniformsLib: { fog: { fogDensity: { value: 0 } } },
    UniformsUtils: { clone: value => ({ ...value }) },
  } };
}

test('fire layers still use scene fog and the depth test, so walls and props keep hiding them', () => {
  const { THREE, materials } = fakeThree();
  const scene = { attach(group) { group.parent = scene; }, remove() {} };
  const effect = new FireEffect(THREE, scene, { x: 0, z: 0 }, 3, 6, 'high');
  assert.equal(materials.length, 4);
  for (const material of materials) {
    assert.equal(material.fog, true, `${material.name} keeps scene fog`);
    assert.equal(material.depthWrite, false);
    assert.notEqual(material.depthTest, false, `${material.name} must stay depth tested`);
    assert.ok('fogDensity' in material.uniforms, 'fog uniforms come from the scene, never from the fire');
  }
  effect.dispose();
});

test('burning layers feel only part of the fog; smoke feels all of it', () => {
  const share = Number(GLOW_FOG_SHARE);
  assert.ok(share > 0.2 && share < 0.8, 'a softer but still present fog share');
  const body = shader => shader.fragment.slice(shader.fragment.indexOf('void main'));
  for (const shader of [ground, flame, spark]) {
    assert.match(body(shader), /paint\(color,/);
    assert.doesNotMatch(body(shader), /paintMurk/);
  }
  assert.match(body(smoke), /paintMurk\(color, opacity\)/);
  assert.match(ground.fragment, new RegExp(`paintWith\\(color, alpha, ${GLOW_FOG_SHARE}\\)`));
  assert.match(ground.fragment, /paintWith\(color, alpha, 1\.0\)/);
});

test('ch3 fog (density 0.052): flames keep most of their strength out to 25 m, with a gentler fade than before', () => {
  const keep = (distance, fogShare) => Math.exp(-((0.052 * fogShare * distance) ** 2));
  const before = keep(25, 1);
  const after = keep(25, Number(GLOW_FOG_SHARE));
  assert.ok(before < 0.2, `old fire kept ${before.toFixed(2)} at 25 m`);
  assert.ok(after > 0.6, `new fire keeps ${after.toFixed(2)} at 25 m`);
  assert.ok(keep(0, Number(GLOW_FOG_SHARE)) === 1);
  assert.ok(keep(40, Number(GLOW_FOG_SHARE)) > 0.3, 'still dim-but-there near the 41 m far plane, which then fades');
});

test('every layer fades out near the far plane instead of popping', () => {
  for (const shader of [ground, flame, smoke, spark]) {
    assert.match(shader.vertex, /vFar = 1\.0 - smoothstep\(0\.82, 1\.0, -mvPosition\.z \/ farPlane\)/);
    assert.match(shader.fragment, /alpha \* vFar/);
  }
});

test('near-camera fades are unchanged', () => {
  assert.match(flame.vertex, /smoothstep\(0\.25, 1\.2, -mvPosition\.z\) \* smoothstep\(0\.38, 2\.25, length\(toEye\.xz\)\)/);
  assert.match(smoke.vertex, /smoothstep\(1\.05, 3\.9, -mvPosition\.z\)/);
});
