import { buildHumanoidGeometry, createHumanoid, rigidSkinMaterial } from './HumanoidRig.js';
import { HeroMotion } from './heroMotion.js';
import { addHeroBody } from './bodies/heroBodies.js';

export class HeroMeshes {
  constructor() {
    this.geometries = new Map();
    this.material = rigidSkinMaterial();
  }

  create(look) {
    if (!look) return null;
    if (!this.geometries.has(look.id)) {
      this.geometries.set(look.id, buildHumanoidGeometry(look.width, part => addHeroBody(look, part)));
    }
    const { mesh, bones } = createHumanoid(this.geometries.get(look.id), this.material, look.width);
    mesh.name = 'hero:' + look.id;
    return new HeroView(mesh, bones, look.arms);
  }

  dispose() {
    for (const geometry of this.geometries.values()) geometry.dispose();
    this.geometries.clear();
    this.material.dispose();
  }
}

class HeroView {
  constructor(mesh, bones, arms) {
    this.mesh = mesh;
    this.bones = bones;
    this.motion = new HeroMotion(arms);
  }

  update(dt, record) {
    const pose = this.motion.update(dt, record);
    const hips = this.bones.get('hips').bone;
    hips.rotation.x = -pose.fallAngle;
    hips.position.y = pose.hipHeight;
    for (const name of ['chest', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
      this.bones.get(name).bone.rotation.x = pose[name];
    }
  }

  dispose() {
    this.mesh.skeleton.boneTexture?.dispose();
  }
}
