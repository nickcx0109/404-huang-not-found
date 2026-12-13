import { buildHeroGeometry, createHeroSkeleton, jointsFor, rigidSkinMaterial } from './HeroRig.js';
import { HeroMotion as GameHeroMotion } from '../heroMotion.js';
import { addHeroBody } from '../bodies/heroBodies.js';
import { HeroSecondary } from './HeroSecondary.js';
import { REFINED_BODIES } from './RefinedBodies.js';

const STANDARD = ['chest', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

/**
 * Drop-in for HeroMeshes (../HeroMeshes.js, the first-version bodies): `create(look)` returns a view with `mesh`, `bones`,
 * `update(dt, record)` and `dispose()`; `dispose()` on the factory frees geometries and the shared material.
 *
 *   new RefinedHeroMeshes({ HeroMotion, fallbackBody })
 *     HeroMotion    the pose maths (default: the game's own HeroMotion, so the refined bodies move exactly like the old ones)
 *     fallbackBody  `(look, part) => void`, the old body builder (default: the game's addHeroBody). A hero this module has no body for, or whose
 *                   refined body throws, is built with it instead, as the game does, so nobody is ever invisible.
 */
export class RefinedHeroMeshes {
  constructor({ HeroMotion = GameHeroMotion, fallbackBody = addHeroBody } = {}) {
    this.HeroMotion = HeroMotion;
    this.fallbackBody = fallbackBody;
    this.geometries = new Map();
    this.joints = new Map();
    this.material = rigidSkinMaterial();
  }

  _build(look) {
    const refined = REFINED_BODIES.get(look.id);
    if (refined) {
      try {
        const joints = jointsFor(refined.extras);
        const parts = [];
        refined.build(look, (...values) => parts.push(values));
        if (parts.length === 0) throw new Error('empty body');
        const geometry = buildHeroGeometry(look.width, joints, part => { for (const values of parts) part(...values); });
        return { geometry, joints, extras: refined.extras };
      } catch (error) {
        console.warn('Could not build refined hero body, using the fallback:', look.id, error);
      }
    }
    if (!this.fallbackBody) throw new Error('no body for hero ' + look.id);
    const joints = jointsFor([]);
    return { geometry: buildHeroGeometry(look.width, joints, part => this.fallbackBody(look, part)), joints, extras: [] };
  }

  create(look) {
    if (!look) return null;
    if (!this.geometries.has(look.id)) {
      const built = this._build(look);
      this.geometries.set(look.id, built.geometry);
      this.joints.set(look.id, built);
    }
    const { joints, extras } = this.joints.get(look.id);
    const { mesh, bones } = createHeroSkeleton(this.geometries.get(look.id), this.material, look.width, joints);
    mesh.name = 'hero:' + look.id;
    return new RefinedHeroView(mesh, bones, new this.HeroMotion(look.arms), new HeroSecondary(extras));
  }

  dispose() {
    for (const geometry of this.geometries.values()) geometry.dispose();
    this.geometries.clear();
    this.joints.clear();
    this.material.dispose();
  }
}

export class RefinedHeroView {
  constructor(mesh, bones, motion, secondary) {
    this.mesh = mesh;
    this.bones = bones;
    this.motion = motion;
    this.secondary = secondary;
  }

  update(dt, record) {
    const pose = this.motion.update(dt, record);
    const hips = this.bones.get('hips').bone;
    hips.rotation.x = -pose.fallAngle;
    hips.position.y = pose.hipHeight;
    for (const name of STANDARD) this.bones.get(name).bone.rotation.x = pose[name];
    const angles = this.secondary.update(dt, { gait: this.motion.gait, phase: this.motion.phase, fall: this.motion.fall,
      leftLeg: pose.leftLeg, rightLeg: pose.rightLeg });
    for (const name in angles) this.bones.get(name).bone.rotation.x = angles[name];
  }

  dispose() {
    this.mesh.skeleton.boneTexture?.dispose();
  }
}
