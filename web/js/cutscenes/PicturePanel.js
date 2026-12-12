import { CameraMove } from './logic/CameraMove.js';
import { pictureFailed } from './MediaLoader.js';

/**
 * A picture filling its box, slowly panned and zoomed by a CameraMove.
 * Shots are made of one or more of these.
 */
export class PicturePanel {
  /** @param {{ image: string, move?: object }} spec */
  constructor(spec, assetUrl) {
    if (typeof spec?.image !== 'string') throw new RangeError('A picture panel needs an image');
    this.src = assetUrl(spec.image);
    this.move = new CameraMove(spec.move);
    this.element = null;
    this.img = null;
  }

  get pictures() {
    return [this.src];
  }

  build() {
    this.element = document.createElement('div');
    this.element.className = 'cs-panel';
    this.img = document.createElement('img');
    if (pictureFailed(this.src)) this.img.hidden = true; // the preload gave up on it: do not ask a fourth time
    else this.img.src = this.src;
    this.img.alt = '';
    this.img.draggable = false;
    this.img.addEventListener('error', () => { this.img.hidden = true; }, { once: true }); // a broken picture shows nothing, not an error icon
    this.element.append(this.img);
    return this.element;
  }

  update(progress) {
    if (this.img) this.img.style.transform = this.move.transform(progress);
  }
}
