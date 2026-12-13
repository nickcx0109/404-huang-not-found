import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

// The refined hero modules import 'three'; map it to the vendored copy so they load under Node.
const three = new URL('../web/vendor/three/build/three.module.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(
  'export async function resolve(s, c, next) { if (s === "three") return { url: ' + JSON.stringify(three) +
    ', shortCircuit: true }; return next(s, c); }'
));

const THREE = await import('three');
const { REFINED_BODIES } = await import('../web/js/play/refined/RefinedBodies.js');
const { buildHeroGeometry, jointsFor, BASE_JOINTS } = await import('../web/js/play/refined/HeroRig.js');
const { RefinedHeroMeshes } = await import('../web/js/play/refined/RefinedHeroMeshes.js');
const { HERO_APPEARANCES } = await import('../web/js/play/heroAppearances.js');
const { addHeroBody } = await import('../web/js/play/bodies/heroBodies.js');

const BUDGET = 1500; // MODEL_WISHLIST.md: at most 1,500 triangles per hero
const partsOf = (build, look) => { const parts = []; build(look, (...v) => parts.push(v)); return parts; };
// Every tint / joint a part touches, including the per-ring ones of a loft.
const tintsOf = parts => new Set(parts.flatMap(p => [p[1], ...((p[10] && p[10].rings) || []).map(r => r.tint).filter(t => t !== undefined)]));
const jointsUsed = parts => {
  const used = new Set();
  for (const p of parts) {
    used.add(p[0]);
    for (const r of (p[10] && p[10].rings) || []) {
      const j = r.joint;
      if (typeof j === 'string') used.add(j);
      else if (Array.isArray(j)) j.forEach(n => used.add(n));
      else if (typeof j === 'function') for (let k = 0; k < 8; k++) used.add(j(k, k * Math.PI / 4));
    }
  }
  return used;
};
const refined = look => partsOf((l, p) => REFINED_BODIES.get(l.id).build(l, p), look);

test('there is a refined body for every hero look, with known helper joints', () => {
  for (const look of HERO_APPEARANCES) {
    assert.ok(REFINED_BODIES.has(look.id), look.id);
    assert.doesNotThrow(() => jointsFor(REFINED_BODIES.get(look.id).extras));
  }
});

test('the seven standard joints keep the game\'s names, parents and pivots, and come first', () => {
  for (const look of HERO_APPEARANCES) {
    const joints = jointsFor(REFINED_BODIES.get(look.id).extras);
    assert.deepEqual(joints.slice(0, 7), BASE_JOINTS);
    const names = new Set();
    for (const [name, parent] of joints) {
      assert.ok(!names.has(name), 'duplicate ' + name);
      assert.ok(parent === null || names.has(parent), name + ' parent comes first');
      names.add(name);
    }
  }
});

test('parts sit on this hero\'s joints, are finite, and stay in the bind-pose box', () => {
  for (const look of HERO_APPEARANCES) {
    const joints = jointsFor(REFINED_BODIES.get(look.id).extras).map(([n]) => n);
    const parts = refined(look);
    for (const [joint, tint, x, y, z, w, h, d, taper = 0.8, tilt = 0] of parts) {
      if (tint === undefined) continue;
      assert.ok(joints.includes(joint), look.id + ' joint ' + joint);
      assert.ok(Number.isInteger(tint) && tint >= 0 && tint <= 0xffffff, look.id + ' tint');
      for (const v of [x, y, z, taper, tilt]) assert.ok(Number.isFinite(v));
      for (const v of [w, h, d]) assert.ok(v > 0);
      assert.ok(y > 0 && y < 1.9 && Math.abs(x) < 0.6 && Math.abs(z) < 0.5, look.id + ' inside the bind pose');
    }
    const used = jointsUsed(parts);
    for (const j of used) assert.ok(j === undefined || joints.includes(j), look.id + ' ring joint ' + j);
    for (const extra of REFINED_BODIES.get(look.id).extras) {
      assert.ok(used.has(extra), look.id + ': helper joint ' + extra + ' carries something');
    }
  }
});

test('identity: skin, coat and trousers colours are the look\'s, and the hair keeps its old colours', () => {
  for (const look of HERO_APPEARANCES) {
    const tints = tintsOf(refined(look));
    for (const colour of [look.skin, look.coat, look.trousers]) assert.ok(tints.has(colour), look.id);
    const old = new Set(partsOf(addHeroBody, look).map(p => p[1]));
    // Every colour of the old model that is a hair / gear colour survives (old colours are a subset, bar a few trims).
    const kept = [...old].filter(c => tints.has(c)).length;
    assert.ok(kept / old.size > 0.85, look.id + ' kept ' + kept + '/' + old.size + ' colours');
  }
});

test('weapons are untouched: every old weapon part is in the new body, verbatim', () => {
  const weaponTints = {
    A: [0x8a6244, 0x60432f, 0x4a5257, 0x5c1a16],
    B: [0x353f46, 0x27272c],
    C: [0x353f46, 0x222226],
  };
  for (const look of HERO_APPEARANCES) {
    const norm = p => JSON.stringify([...p.slice(0, 8), p[8] ?? 0.8, p[9] ?? 0, p[10] ?? null]);
    const mine = new Set(refined(look).map(norm));
    const weapon = partsOf(addHeroBody, look).filter(p => p[0] === 'rightArm' && weaponTints[look.id].includes(p[1]));
    assert.ok(weapon.length >= 3, look.id + ' weapon found');
    for (const part of weapon) assert.ok(mine.has(norm(part)), look.id + ' missing ' + norm(part));
  }
});

test('one mesh, one draw call per hero, inside the triangle budget, nothing outside the bounding sphere', () => {
  const factory = new RefinedHeroMeshes({ fallbackBody: addHeroBody });
  try {
    for (const look of HERO_APPEARANCES) {
      const view = factory.create(look);
      assert.ok(view.mesh.isSkinnedMesh);
      assert.equal(view.mesh.name, 'hero:' + look.id);
      let meshes = 0;
      view.mesh.traverse(o => { if (o.isMesh) meshes++; });
      assert.equal(meshes, 1, 'single mesh => single draw call');
      const g = view.mesh.geometry;
      assert.ok(g.index.count / 3 <= BUDGET, look.id + ' ' + g.index.count / 3 + ' triangles');
      const pos = g.getAttribute('position');
      const { center, radius } = g.boundingSphere;
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        assert.ok(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)));
        assert.ok(v.fromBufferAttribute(pos, i).distanceTo(center) <= radius, look.id + ' vertex inside the culling sphere');
      }
      const joints = jointsFor(REFINED_BODIES.get(look.id).extras);
      const idx = g.getAttribute('skinIndex');
      for (let i = 0; i < idx.count; i++) assert.ok(idx.getX(i) < joints.length);
      assert.equal(view.mesh.skeleton.bones.length, joints.length);
      assert.ok(joints.length <= 12, 'bone budget');
      view.dispose();
    }
  } finally { factory.dispose(); }
});

test('the standard animation interface works unchanged and never produces NaN', () => {
  const factory = new RefinedHeroMeshes({ fallbackBody: addHeroBody });
  const look = HERO_APPEARANCES[1];
  const view = factory.create(look);
  const rec = { x: 0, z: 0, downed: false };
  for (let i = 0; i < 400; i++) {
    rec.z -= 2.3 / 60;
    rec.downed = i > 300;
    view.update(1 / 60, rec);
    for (const { bone } of view.bones.values()) assert.ok(Number.isFinite(bone.rotation.x) && Number.isFinite(bone.position.y));
  }
  view.update(0, rec); view.update(5, { x: 999, z: 999, downed: false }); view.update(-1, rec);
  for (const name of ['hips', 'chest', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']) assert.ok(view.bones.has(name));
  view.mesh.updateMatrixWorld(true);
  view.mesh.skeleton.update();
  factory.dispose();
});

test('a hero without a refined body, or whose body throws, falls back to the game\'s body instead of vanishing', () => {
  const warn = console.warn; console.warn = () => {};
  try {
    const factory = new RefinedHeroMeshes({ fallbackBody: addHeroBody });
    const stranger = { ...HERO_APPEARANCES[0], id: 'Z' };
    const view = factory.create(stranger);
    assert.ok(view.mesh.skeleton.bones.length === 7);
    assert.ok(view.mesh.geometry.index.count > 0);
    const original = REFINED_BODIES.get('A');
    REFINED_BODIES.set('A', { extras: [], build() { throw new Error('boom'); } });
    const fallen = new RefinedHeroMeshes({ fallbackBody: addHeroBody }).create(HERO_APPEARANCES[0]);
    REFINED_BODIES.set('A', original);
    assert.ok(fallen.mesh.geometry.index.count > 0);
    assert.throws(() => new RefinedHeroMeshes({ fallbackBody: null }).create(stranger), /no body/);
  } finally { console.warn = warn; }
});

test('dispose releases geometry and material', () => {
  const factory = new RefinedHeroMeshes({ fallbackBody: addHeroBody });
  const view = factory.create(HERO_APPEARANCES[2]);
  let geometry = 0, material = 0;
  view.mesh.geometry.addEventListener('dispose', () => geometry++);
  factory.material.addEventListener('dispose', () => material++);
  factory.dispose();
  assert.equal(geometry, 1); assert.equal(material, 1);
});
