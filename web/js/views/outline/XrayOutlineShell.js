import { OutlineShell } from './OutlineShell.js';

/** Drawn after everything else, so an outline that ignores depth is never painted over. */
export const XRAY_RENDER_ORDER = 1000;

/**
 * An OutlineShell that walls do not hide: the depth test is off and it is drawn last, so the rim of
 * the thing shows through anything in front of it. For what the players have to find (the fuel
 * barrels); everything else uses the plain OutlineShell and stays behind walls.
 */
export class XrayOutlineShell extends OutlineShell {
  constructor(options = {}) {
    super({ ...options, depthTest: false, renderOrder: XRAY_RENDER_ORDER });
  }
}
