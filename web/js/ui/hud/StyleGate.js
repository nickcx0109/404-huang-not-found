/**
 * Keeps a layer hidden until the stylesheets it is drawn with have arrived (B46). A stylesheet added by script does not
 * hold the page back the way one in the HTML does, so without this the HUD shows for a frame with no styles at all:
 * its hero portraits (SVG) then fill the screen, a big head flashing over the level as it loads.
 * A sheet that fails to load opens the gate as well, so the HUD is never lost.
 */
export class StyleGate {
  /**
   * @param {{style: {visibility: string}}} layer  hidden from now until every sheet has loaded or failed
   * @param {{addEventListener(type: string, listener: () => void, options?: object): void, sheet?: object|null}[]} links
   */
  constructor(layer, links) {
    this.layer = layer;
    this.waiting = new Set(links.filter(link => !link.sheet));
    this.open = false;
    if (this.waiting.size === 0) {
      this.open = true;
      return;
    }
    layer.style.visibility = 'hidden';
    for (const link of this.waiting) {
      const settle = () => this._settle(link);
      link.addEventListener('load', settle, { once: true });
      link.addEventListener('error', settle, { once: true });
    }
  }

  _settle(link) {
    if (!this.waiting.delete(link) || this.waiting.size > 0 || this.open) return;
    this.open = true;
    this.layer.style.visibility = '';
  }
}
