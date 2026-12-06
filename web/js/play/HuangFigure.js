import { buildHumanoidGeometry, createHumanoid, rigidSkinMaterial } from './HumanoidRig.js';
import { addHuangParts, HUANG_LOOK } from './bodies/huangBody.js';

/** Huang's mesh in the scene, posed like a hero (HeroMeshes' HeroView). Hidden until shown. */
export class HuangFigure {
  constructor(scene, look = HUANG_LOOK) {
    this.scene = scene;
    this.geometry = buildHumanoidGeometry(look.width, part => addHuangParts(look, part));
    this.material = rigidSkinMaterial();
    const { mesh, bones } = createHumanoid(this.geometry, this.material, look.width);
    mesh.name = 'huang';
    mesh.visible = false;
    scene.add(mesh);
    this.mesh = mesh;
    this.bones = bones;
  }

  place(x, z, yaw) {
    this.mesh.position.set(x, 0, z);
    this.mesh.rotation.y = yaw;
  }

  pose(pose) {
    const hips = this.bones.get('hips').bone;
    hips.rotation.x = -pose.fallAngle;
    hips.position.y = pose.hipHeight;
    for (const name of ['chest', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
      this.bones.get(name).bone.rotation.x = pose[name];
    }
  }

  show(visible) {
    this.mesh.visible = visible;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.skeleton.boneTexture?.dispose();
    this.geometry.dispose();
    this.material.dispose();
  }
}
