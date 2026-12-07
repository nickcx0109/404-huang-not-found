import * as THREE from 'three';
import { XrayOutlineShell, XRAY_RENDER_ORDER } from './XrayOutlineShell.js';
import { RimScale } from './RimScale.js';

/** The stencil value the masks write where a model covers the screen. */
const MASKED = 1;

/**
 * An x-ray outline that is only a rim. A plain XrayOutlineShell ignores depth, so its whole bigger copy
 * paints over the model and reads as one solid bright shape. This one first draws an invisible copy of
 * the model itself (no colour, no depth, through walls) that marks its pixels in the stencil, then draws
 * the bigger copy only where nothing is marked: what is left is the ring round the model, through walls.
 *
 * The rim is sized in metres by a RimScale unless a fixed `scale` is given (the key card's 3x). `around`
 * and `on` return a group holding the mask and the outline, so a view shows, hides and removes both at
 * once. Needs a render target with a stencil buffer (PostFX `stencil`); without one the stencil test
 * passes everywhere and it looks like a plain XrayOutlineShell.
 */
export class RimXrayOutlineShell extends XrayOutlineShell {
  /**
   * @param {object} [options]  as OutlineShell, plus:
   * @param {RimScale} [options.rim]  rim width when no `scale` is given
   * @param {number|null} [options.scale]  a fixed scale instead of the rim width
   */
  constructor({ rim = new RimScale(), scale = null, ...options } = {}) {
    super(options);
    this.rim = rim;
    this.fixedScale = scale;
    Object.assign(this.material, { stencilWrite: true, stencilRef: MASKED, stencilFunc: THREE.NotEqualStencilFunc,
      stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp, stencilZPass: THREE.KeepStencilOp });
    this.maskMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthTest: false, depthWrite: false,
      side: THREE.DoubleSide, fog: false, stencilWrite: true, stencilRef: MASKED, stencilFunc: THREE.AlwaysStencilFunc,
      stencilZPass: THREE.ReplaceStencilOp });
  }

  scaleFor(size) {
    return this.fixedScale ?? this.rim.scaleFor(size);
  }

  /** The mask (a copy of `source` where it stands) and the bigger copy, in one group. */
  around(source) {
    return this._group(this._mask(source), super.around(source));
  }

  /** The mask and the bigger copy in one group added as a child of `source`. */
  on(source) {
    const shell = super.on(source);
    source.remove(shell);
    const mask = this._mask(source);
    mask.position.set(0, 0, 0);
    mask.quaternion.identity();
    mask.scale.set(1, 1, 1);
    const group = this._group(mask, shell);
    source.add(group);
    return group;
  }

  /** A copy of `source` that only marks the stencil, drawn just before the outlines. */
  _mask(source) {
    const mask = this._copy(source, this.maskMaterial, XRAY_RENDER_ORDER - 1);
    mask.name = 'outline-mask';
    return mask;
  }

  _group(mask, shell) {
    const group = new THREE.Group();
    group.name = 'outline';
    group.add(mask, shell);
    return group;
  }

  dispose() {
    super.dispose();
    this.maskMaterial.dispose();
  }
}
