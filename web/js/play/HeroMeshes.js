import { buildHumanoidGeometry, createHumanoid, rigidSkinMaterial } from './HumanoidRig.js';
import { HeroMotion } from './heroMotion.js';

function addHeroParts(look, part) {
  part('hips', look.trousers, 0, 0.85, 0, 0.371, 0.19, 0.26, 1.05);
  part('chest', look.coat, 0, 1.184, 0, 0.375, 0.52, 0.268, 1.16);
  part('head', look.skin, 0, 1.486, -0.041, 0.117, 0.128, 0.128, 1);
  part('head', look.skin, 0, 1.609, -0.063, 0.229, 0.259, 0.217, 1.09);
  part('head', look.skin, 0, 1.594, -0.169, 0.054, 0.053, 0.051, 0.65);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part('head', 0x4c3834, side * 0.044, 1.632, -0.151, 0.034, 0.015, 0.04, 1);
    part(arm, look.coat, side * 0.247, 1.268, 0, 0.155, 0.298, 0.169, 1.12, side * 0.09);
    part(arm, look.coat, side * 0.266, 1.01, -0.031, 0.12, 0.257, 0.132, 1.15, side * 0.07);
    part(arm, look.skin, side * 0.273, 0.85, -0.06, 0.101, 0.111, 0.104, 0.97);
    part(leg, look.trousers, side * 0.103, 0.606, 0, 0.175, 0.48, 0.204, 1.09);
    part(leg, look.trousers, side * 0.109, 0.276, 0.016, 0.138, 0.375, 0.162, 1.24);
    part(leg, 0x32343a, side * 0.109, 0.079, -0.05, 0.172, 0.158, 0.27, 0.81);
  }
  for (const detail of look.parts) part(...detail);
}

export class HeroMeshes {
  constructor() {
    this.geometries = new Map();
    this.material = rigidSkinMaterial();
  }

  create(look) {
    if (!look) return null;
    if (!this.geometries.has(look.id)) {
      this.geometries.set(look.id, buildHumanoidGeometry(look.width, part => addHeroParts(look, part)));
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
