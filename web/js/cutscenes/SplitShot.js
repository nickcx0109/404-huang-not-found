import { Shot } from './Shot.js';
import { PicturePanel } from './PicturePanel.js';
import { VideoPanel } from './VideoPanel.js';
import { SplitLine } from './logic/SplitLine.js';
import { hasVideo, videoDuration } from './logic/VideoTiming.js';

const SVG = 'http://www.w3.org/2000/svg';

function createPanel(spec, assetUrl) {
  const Panel = hasVideo(spec) ? VideoPanel : PicturePanel;
  return new Panel(spec, assetUrl);
}

/**
 * Two panels side by side, cut along a slanted line like comic panels.
 */
export class SplitShot extends Shot {
  static durationFor(spec, fallback) {
    return hasVideo(spec.left) || hasVideo(spec.right) ? videoDuration(spec, fallback) : fallback;
  }

  constructor(spec, options) {
    super(spec, options);
    this.line = new SplitLine(spec.line);
    this.panels = {
      left: createPanel(spec.left, options.assetUrl),
      right: createPanel(spec.right, options.assetUrl),
    };
  }

  get pictures() {
    return Object.values(this.panels).flatMap(panel => panel.pictures ?? []);
  }

  preload(signal) {
    return Promise.all(Object.values(this.panels).map(panel => panel.preload?.(signal)));
  }

  resolveDuration(fallback) {
    return videoDuration(this.spec, fallback, ...Object.values(this.panels).map(panel => panel.duration));
  }

  build() {
    const root = document.createElement('div');
    root.className = 'cs-split';
    for (const [side, panel] of Object.entries(this.panels)) {
      const element = panel.build();
      element.classList.add(`cs-${side}`);
      element.style.clipPath = this.line.clipPath(side);
      root.append(element);
    }
    root.append(this.#gutter());
    return root;
  }

  update(progress, timing) {
    for (const panel of Object.values(this.panels)) panel.update(progress, timing);
  }

  unmount() {
    for (const panel of Object.values(this.panels)) panel.unmount?.();
    super.unmount();
  }

  dispose() {
    for (const panel of Object.values(this.panels)) panel.dispose?.();
  }

  /** The panel border along the cut: a cream strip with ink edges. */
  #gutter() {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'cs-gutter');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    for (const name of ['cs-ink', 'cs-paper']) {
      const line = document.createElementNS(SVG, 'line');
      line.setAttribute('class', name);
      line.setAttribute('x1', String(this.line.top * 100));
      line.setAttribute('y1', '-1');
      line.setAttribute('x2', String(this.line.bottom * 100));
      line.setAttribute('y2', '101');
      svg.append(line);
    }
    return svg;
  }
}
