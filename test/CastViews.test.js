import test from 'node:test';
import assert from 'node:assert/strict';
import { CastViews } from '../web/js/views/casts/CastViews.js';
import { CAST_LIFT, CHARGE_WIDTH, SUMMON_BEATS, SUMMON_GREEN } from '../web/js/views/casts/castDrawers.js';

/** Just enough of three.js for the drawers: objects that move, turn, scale and hide, and things that dispose. */
function fakeThree() {
  const made = { geometries: [], materials: [] };
  const vector = () => ({ x: 0, y: 0, z: 0,
    set(x, y, z) { this.x = x; this.y = y; this.z = z; },
    setScalar(value) { this.x = this.y = this.z = value; } });
  class Object3D {
    constructor() { this.position = vector(); this.rotation = vector(); this.scale = vector(); this.scale.setScalar(1);
      this.visible = true; this.children = []; }
    add(...children) { this.children.push(...children); }
  }
  class Geometry {
    constructor(...args) { this.args = args; this.disposed = false; made.geometries.push(this); }
    dispose() { this.disposed = true; }
  }
  return {
    made,
    Group: Object3D,
    Mesh: class extends Object3D { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; } },
    RingGeometry: class extends Geometry {},
    CircleGeometry: class extends Geometry {},
    PlaneGeometry: class extends Geometry {},
    MeshBasicMaterial: class {
      constructor(options) { Object.assign(this, options); this.disposed = false; made.materials.push(this); }
      dispose() { this.disposed = true; }
    },
  };
}
function fakeScene() {
  return { children: [], add(object) { this.children.push(object); },
    remove(object) { this.children.splice(this.children.indexOf(object), 1); } };
}
const boss = (cast, extra = {}) => ({ id: 'e1', type: 'boss', x: 0, y: 0, z: 0, state: 'alive', cast, ...extra });
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: ${actual} != ${expected}`);

test('a slam winds up as a ring on the ground that fills and brightens toward the hit', () => {
  const THREE = fakeThree();
  const scene = fakeScene();
  const casts = CastViews.standard(scene, THREE);
  casts.update([boss({ kind: 'slam', x: 3, z: -4, radius: 5, progress: 0.2 }, { y: 12 })]);
  assert.equal(scene.children.length, 1);
  const mark = scene.children[0];
  const [edge, fill] = mark.children;
  assert.equal(mark.visible, true);
  assert.deepEqual([mark.position.x, mark.position.z], [3, -4]);
  near(mark.position.y, 12 + CAST_LIFT, 'just above the floor the boss stands on');
  assert.ok(CAST_LIFT > 0 && CAST_LIFT < 0.1);
  assert.equal(edge.scale.x, 5, 'the edge is the danger radius');
  near(edge.rotation.x, -Math.PI / 2, 'flat on the ground');
  for (const material of [edge.material, fill.material]) {
    assert.equal(material.transparent, true);
    assert.equal(material.depthWrite, false);
  }
  const early = { fill: fill.scale.x, edge: edge.material.opacity, opacity: fill.material.opacity };
  near(early.fill, 1, 'a fifth of the way in, a fifth of the radius');
  casts.update([boss({ kind: 'slam', x: 3, z: -4, radius: 5, progress: 1 })]);
  assert.equal(scene.children.length, 1, 'the same mark is reused');
  assert.equal(fill.scale.x, 5);
  assert.ok(fill.material.opacity > early.opacity && edge.material.opacity > early.edge);
  casts.update([boss({ kind: 'slam', x: 3, z: -4, radius: 5, progress: 7 })]);
  assert.equal(fill.scale.x, 5, 'progress past 1 is held at 1');
  casts.update([boss(null)]);
  assert.equal(mark.visible, false, 'hidden once the slam has landed');
  assert.equal(scene.children.length, 1, 'kept for the next one');
});

test('a charge is a lane as wide as the boss from where it starts to where the dash ends', () => {
  const THREE = fakeThree();
  const scene = fakeScene();
  const casts = CastViews.standard(scene, THREE);
  casts.update([boss({ kind: 'charge', x: 2, z: 1, radius: 1, toX: 2, toZ: -9, progress: 0.5 })]);
  const mark = scene.children[0];
  const [lane, fill] = mark.children;
  assert.equal(mark.visible, true);
  assert.deepEqual([mark.position.x, mark.position.z], [2, 1]);
  near(mark.rotation.y, 0, 'toward -Z is yaw 0');
  assert.deepEqual([lane.scale.x, lane.scale.y], [2, 10]);
  assert.equal(lane.position.z, -5, 'the lane runs from the start forward');
  assert.deepEqual([fill.scale.x, fill.scale.y, fill.position.z], [2, 5, -2.5], 'half wound up, half filled');
  casts.update([boss({ kind: 'charge', x: 0, z: 0, toX: 4, toZ: 0, progress: 1 })]);
  near(mark.rotation.y, -Math.PI / 2, 'toward +X');
  assert.equal(lane.scale.x, CHARGE_WIDTH, 'no radius: about the boss\'s width');
  // The lane's far end lands on the target: the group turns local -Z (yaw) onto the world.
  const yaw = mark.rotation.y;
  near(mark.position.x - Math.sin(yaw) * lane.scale.y, 4, 'end x');
  near(mark.position.z - Math.cos(yaw) * lane.scale.y, 0, 'end z');
  casts.update([boss({ kind: 'charge', x: 0, z: 0, progress: 0.5 })]);
  assert.equal(mark.visible, false, 'a charge with nowhere to go draws nothing');
});

test('a summon is a green glow round the boss that fills in and beats as the roar winds up', () => {
  const THREE = fakeThree();
  const scene = fakeScene();
  const casts = CastViews.standard(scene, THREE);
  const summon = progress => boss({ kind: 'summon', x: 1, z: -2, toX: 1, toZ: -2, radius: 9, progress }, { y: 4 });
  casts.update([summon(0)]);
  const mark = scene.children[0];
  const [edge, ripple, fill] = mark.children;
  assert.equal(mark.visible, true);
  assert.deepEqual([mark.position.x, mark.position.z], [1, -2]);
  near(mark.position.y, 4 + CAST_LIFT, 'on the floor the boss stands on');
  assert.equal(edge.scale.x, 9, 'the edge is the radius');
  near(edge.rotation.x, -Math.PI / 2, 'flat on the ground');
  for (const part of [edge, ripple, fill]) {
    assert.equal(part.material.color, SUMMON_GREEN, 'green, not the slam\'s red');
    assert.equal(part.material.depthWrite, false);
  }
  const early = fill.material.opacity;
  casts.update([summon(0.5 / SUMMON_BEATS)]);
  near(ripple.scale.x, 9 * 0.5, 'half a beat in, the ripple is half way out');
  const midBeat = edge.material.opacity;
  casts.update([summon(1 / SUMMON_BEATS - 1e-6)]);
  assert.ok(edge.material.opacity < midBeat, 'the edge fades through a beat');
  casts.update([summon(1)]);
  assert.ok(fill.material.opacity > early, 'fills in as the roar builds');
  casts.update([boss({ kind: 'summon', progress: 0.5 })]);
  assert.equal(mark.visible, false, 'no radius, nothing to draw');
  casts.update([boss({ kind: 'slam', x: 0, z: 0, radius: 4, progress: 0.5 })]);
  assert.deepEqual(scene.children.map(child => child.visible), [false, true], 'a slam after it is its own mark');
});

test('switching from a slam to a charge shows only the charge', () => {
  const THREE = fakeThree();
  const scene = fakeScene();
  const casts = CastViews.standard(scene, THREE);
  casts.update([boss({ kind: 'slam', x: 0, z: 0, radius: 4, progress: 0.5 })]);
  casts.update([boss({ kind: 'charge', x: 0, z: 0, toX: 0, toZ: -6, radius: 1, progress: 0.1 })]);
  assert.equal(scene.children.length, 2);
  assert.deepEqual(scene.children.map(mark => mark.visible), [false, true]);
});

test('unknown kinds, dead casters and records without a cast draw nothing and do not throw', () => {
  const THREE = fakeThree();
  const scene = fakeScene();
  const casts = CastViews.standard(scene, THREE);
  assert.doesNotThrow(() => casts.update([
    boss({ kind: 'laser', x: 0, z: 0, radius: 3, progress: 0.5 }),
    { id: 'e2', type: 'walker', x: 1, z: 1, state: 'alive' },
    boss({ kind: 'slam', x: 0, z: 0, radius: 3, progress: 0.5 }, { id: 'e3', state: 'dead' }),
    boss({ kind: 'slam', x: 0, z: 0, progress: 0.5 }, { id: 'e4' }),
  ]));
  assert.equal(scene.children.filter(mark => mark.visible).length, 0);
  assert.throws(() => casts.register('slam', { create() {}, dispose() {} }), /already registered/);
});

test('a new kind is just a registered drawer', () => {
  const scene = fakeScene();
  const drawn = [];
  const casts = new CastViews(scene).register('roar', {
    create: () => ({ object: { visible: false }, draw: cast => { drawn.push(cast.progress); }, dispose() {} }),
    dispose() {},
  });
  casts.update([boss({ kind: 'roar', progress: 0.3 })]);
  assert.deepEqual(drawn, [0.3]);
  assert.equal(scene.children[0].visible, true);
});

test('a caster that leaves frees its marks; dispose frees everything', () => {
  const THREE = fakeThree();
  const scene = fakeScene();
  const casts = CastViews.standard(scene, THREE);
  casts.update([boss({ kind: 'slam', x: 0, z: 0, radius: 4, progress: 0.5 })]);
  const firstMaterials = THREE.made.materials.slice();
  casts.update([]);
  assert.equal(scene.children.length, 0);
  assert.ok(firstMaterials.every(material => material.disposed));
  assert.ok(THREE.made.geometries.every(geometry => !geometry.disposed), 'shared shapes stay for the next caster');
  casts.update([boss({ kind: 'charge', x: 0, z: 0, toX: 0, toZ: -6, progress: 0.5 })]);
  casts.dispose();
  assert.equal(scene.children.length, 0);
  assert.ok(THREE.made.materials.every(material => material.disposed));
  assert.ok(THREE.made.geometries.length > 0 && THREE.made.geometries.every(geometry => geometry.disposed));
});
