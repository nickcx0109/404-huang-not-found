/**
 * The quiet "hold Space to skip" corner of a cutscene, with a thin bar that
 * fills while the key is held. Calls `onFull` once when the bar is full.
 */
import { HoldCharge } from './logic/HoldCharge.js';

export class SkipHint {
  /**
   * @param {object} options
   * @param {string} options.text
   * @param {() => void} options.onFull
   * @param {HoldCharge} [options.charge]
   * @param {() => number} [options.now]  seconds
   * @param {(step: () => void) => number} [options.requestFrame]
   * @param {(id: number) => void} [options.cancelFrame]
   */
  constructor({
    text,
    onFull,
    charge = new HoldCharge(),
    now = () => performance.now() / 1000,
    requestFrame = step => requestAnimationFrame(step),
    cancelFrame = id => cancelAnimationFrame(id),
  }) {
    this.onFull = onFull;
    this.charge = charge;
    this.now = now;
    this.requestFrame = requestFrame;
    this.cancelFrame = cancelFrame;
    this.frame = null;

    this.element = document.createElement('div');
    this.element.className = 'cs-skip';
    this.element.hidden = true;
    this.note = document.createElement('span');
    this.note.className = 'cs-skip-note';
    this.label = document.createElement('span');
    this.label.textContent = text;
    const track = document.createElement('span');
    track.className = 'cs-skip-track';
    this.fill = document.createElement('span');
    this.fill.className = 'cs-skip-fill';
    track.append(this.fill);
    this.element.append(this.note, this.label, track);
  }

  /** Appears, and from now on the key can be held. */
  show() {
    this.element.hidden = false;
  }

  /** Disappears again, and a hold in progress is dropped. */
  hide() {
    this.release();
    this.element.hidden = true;
  }

  setText(text, note = '') {
    this.label.textContent = text;
    this.note.textContent = note;
  }

  press() {
    if (this.element.hidden || this.charge.holding) return;
    this.charge.press(this.now());
    this.element.className = 'cs-skip cs-charging';
    this.#step();
  }

  release() {
    this.charge.release();
    if (this.frame !== null) this.cancelFrame(this.frame);
    this.frame = null;
    this.element.className = 'cs-skip';
    this.#draw(0);
  }

  #step() {
    const progress = this.charge.progress(this.now());
    this.#draw(progress);
    if (progress < 1) {
      this.frame = this.requestFrame(() => this.#step());
      return;
    }
    this.frame = null;
    this.release();
    this.onFull();
  }

  #draw(progress) {
    this.fill.style.transform = `scaleX(${progress})`;
  }
}
