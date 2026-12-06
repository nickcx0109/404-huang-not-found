import { buildHumanoidGeometry, createHumanoid, rigidSkinMaterial } from './HumanoidRig.js';
import { zombieBody } from './bodies/zombieBodies.js';
import { advanceZombiePhase, blendStance, zombieAppearance, zombiePose, zombieStance, zombieStride, ZOMBIE_TIMING } from './zombieMotion.js';

function addZombieParts(look, part) {
  // Long arms hang lower: each arm part keeps its place relative to the shoulder (1.38 m), stretched by `reach`.
  const reach = look.reach ?? 1;
  const armY = y => y - (1.38 - y) * (reach - 1);
  part('hips', look.trousers, 0, 0.85, 0, 0.38, 0.19, 0.24, 1.1);
  part('chest', look.coat, 0, 1.19, 0, 0.43, 0.54, 0.27, 1.25);
  part('chest', look.coat, 0, 1.05, -0.04, 0.36 * (look.abdomen ?? 1), 0.25,
    0.22 * (look.abdomen ?? 1), 0.83);
  part('chest', 0x523533, -0.082, 1.24, -0.122, 0.13, 0.15, 0.064, 0.57, -0.32);
  part('head', look.skin, 0, 1.605, -0.075, 0.238, 0.29, 0.22, 0.9, -0.07);
  part('head', 0x384039, 0.01, 1.713, -0.067, 0.238, 0.09, 0.224, 0.73, -0.07);
  part('head', 0x533530, 0, 1.523, -0.163, 0.136, 0.065, 0.059, 0.86);
  for (const side of [-1, 1]) {
    const arm = side < 0 ? 'leftArm' : 'rightArm';
    const leg = side < 0 ? 'leftLeg' : 'rightLeg';
    part('head', 0x322e2d, side * 0.052, 1.625, -0.171, 0.068, 0.056, 0.04);
    part('head', 0x9e967d, side * 0.052, 1.622, -0.188, 0.023, 0.019, 0.016);
    part(arm, look.coat, side * 0.255, armY(1.275), 0, 0.155, 0.31 * reach, 0.18, 1.15, side * 0.15);
    part(arm, look.skin, side * 0.287, armY(1.01), -0.034, 0.105, 0.35 * reach, 0.118, 1.2, side * 0.09);
    part(arm, look.skin, side * 0.304, armY(0.834), -0.075, 0.113 * Math.sqrt(reach), 0.12 * Math.sqrt(reach),
      0.12 * Math.sqrt(reach), 0.95);
    part(leg, look.trousers, side * 0.106, 0.601, 0, 0.182, 0.46, 0.205, 1.08);
    part(leg, side < 0 ? look.skin : look.trousers, side * 0.11, 0.255, 0.01, 0.141, 0.39, 0.154, 1.25);
    part(leg, 0x303032, side * 0.11, 0.068, -0.053, 0.166, 0.136, 0.28, 0.84);
  }
}

export class ZombieMeshes {
  constructor() {
    this.geometries = new Map();
    this.material = rigidSkinMaterial({ fogDepthScale: 0.85 });
    this.hitMaterial = rigidSkinMaterial({ emissive: 0xb64e40, emissiveIntensity: 0.3, fogDepthScale: 0.85 });
    this.fuseMaterial = rigidSkinMaterial({ emissive: 0xff240b, emissiveIntensity: 1, fogDepthScale: 0.85 });
  }

  create(type, height) {
    const look = zombieAppearance(type);
    if (!look) return null;
    if (!this.geometries.has(type)) {
      const addParts = zombieBody(type) ?? addZombieParts;
      this.geometries.set(type, buildHumanoidGeometry(look.width, part => addParts(look, part)));
    }
    const { mesh, bones } = createHumanoid(this.geometries.get(type), this.material, look.width);
    const scale = height / 1.8;
    mesh.scale.set(scale, scale * look.stature, scale);
    mesh.name = 'enemy:' + type;
    return new ZombieView(mesh, bones, look, this);
  }

  dispose() {
    for (const geometry of this.geometries.values()) geometry.dispose();
    this.geometries.clear();
    this.material.dispose();
    this.hitMaterial.dispose();
    this.fuseMaterial.dispose();
  }
}

class ZombieView {
  constructor(mesh, bones, look, assets) {
    this.mesh = mesh;
    this.bones = bones;
    this.look = look;
    this.assets = assets;
    this.phase = 0;
    this.gait = 0;
    this.stride = zombieStride(look);
    /** The stance (a Pouncer's crouch, leap, pin or recover) the body is easing into or out of, and how far. */
    this.stance = null;
    this.stanceWeight = 0;
  }

  /** @param {{seconds: number, lean: number, head: number}|null} [hit]  see zombiePose */
  update(dt, distance, attackAge, hitAge, deathAge, hit = null, fuseFlash = false, pose = '') {
    // look.stride, stretched by the body's scale (zombieStride): the same as look.stride for every life-size zombie.
    this.phase = advanceZombiePhase(this.phase, distance, this.stride);
    const speed = dt > 0 ? Math.min(1, distance / dt * 2) : 0;
    this.gait += (speed - this.gait) * Math.min(1, dt * 12);
    const held = zombieStance(pose);
    if (held) this.stance = held;
    this.stanceWeight += ((held ? 1 : 0) - this.stanceWeight) * Math.min(1, dt * 14);
    if (!held && this.stanceWeight < 0.01) this.stanceWeight = 0;
    const walking = zombiePose(this.phase, this.gait, attackAge, deathAge, hitAge, hit);
    const stance = deathAge > 0 ? 0 : this.stanceWeight;
    const shown = blendStance(walking, this.stance, stance);
    const hips = this.bones.get('hips').bone;
    hips.rotation.x = shown.fall + shown.pitch;
    hips.position.y = 0.86 - 0.72 * Math.sin(shown.fall) - shown.drop;
    const chest = this.bones.get('chest').bone;
    chest.rotation.x = -this.look.hunch + shown.lean;
    chest.rotation.z = Math.sin(this.phase) * this.gait * 0.06;
    this.bones.get('head').bone.rotation.x = shown.head;
    for (const limb of ['leftArm', 'rightArm', 'leftLeg', 'rightLeg']) {
      this.bones.get(limb).bone.rotation.x = shown[limb];
    }
    if (fuseFlash) this.mesh.material = this.assets.fuseMaterial;
    else this.mesh.material = hitAge < ZOMBIE_TIMING.hit ? this.assets.hitMaterial : this.assets.material;
  }

  dispose() {
    this.mesh.skeleton.boneTexture?.dispose();
  }
}
