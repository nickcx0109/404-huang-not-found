import { RimXrayOutlineShell } from './RimXrayOutlineShell.js';

/**
 * A through-wall rim (RimXrayOutlineShell) for animated, skinned bodies such as the teammates' heroes. A
 * skinned copy is drawn where its bones are, so making the copy bigger does nothing: the skinning cancels the
 * copy's own scale. This one keeps the copy at full size and pushes every vertex `thickness` metres out
 * along its normal in the vertex shader instead, after the bones moved it. Works on plain meshes too.
 */
export class PushedRimOutlineShell extends RimXrayOutlineShell {
  /**
   * @param {object} [options]  as RimXrayOutlineShell, plus:
   * @param {number} [options.thickness]  rim width in metres
   */
  constructor({ thickness = 0.035, ...options } = {}) {
    super({ ...options, scale: 1 });
    if (!(thickness > 0)) throw new RangeError('Invalid rim thickness');
    this.thickness = thickness;
    // three r128 skins only materials that ask for it; it is ignored on a mesh without bones.
    this.material.skinning = true;
    this.maskMaterial.skinning = true;
    const push = thickness.toFixed(4);
    this.material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <skinning_vertex>',
        '#include <skinning_vertex>\n#ifdef USE_SKINNING\n' +
        'mat4 rimSkin = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW;\n' +
        'transformed += normalize((bindMatrixInverse * (rimSkin * (bindMatrix * vec4(normal, 0.0)))).xyz) * ' + push + ';\n' +
        '#else\ntransformed += normalize(normal) * ' + push + ';\n#endif');
    };
    this.material.customProgramCacheKey = () => 'pushed-rim:' + push;
  }
}
