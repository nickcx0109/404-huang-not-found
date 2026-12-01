import { MenuScreen } from './MenuScreen.js';
import { MainMenuScreen } from './MainMenuScreen.js';
import { IntroTimeline } from './logic/IntroTimeline.js';
import { SignFlicker } from './logic/SignFlicker.js';
import { I18n } from '../../i18n/I18n.js';

const NOISE_WIDTH = 96;
const NOISE_HEIGHT = 54;
/** How bright the sign stays once the name is on screen. */
const SIGN_BEHIND_TITLE = 0.5;
/** How much static shows in each phase, 0..1. */
const NOISE_LEVEL = Object.freeze({ black: 0, noise: 1, sign: 0.4, title: 0.16 });

/**
 * The title sequence, shown once when the game is opened: black, static, the MVIDIA sign
 * flickering on, then 404 HUANG NOT FOUND. It ends by itself (IntroTimeline, under 10 s) or at
 * once on any key or click, and then calls `onDone`, which decides what comes next.
 *
 * The menu is not ticked while the mouse is free, so the screen keeps its own clock.
 */
export class IntroScreen extends MenuScreen {
  /**
   * @param {Document} doc
   * @param {() => void} onDone  called once, when the sequence ends or is skipped
   * @param {{i18n?: I18n, still?: boolean, timeline?: IntroTimeline, flicker?: SignFlicker, now?: () => number,
   *   schedule?: (callback: () => void) => unknown, cancel?: (handle: unknown) => void, random?: () => number}} [options]
   *   now: milliseconds; schedule/cancel: the next frame (requestAnimationFrame in the browser);
   *   still: the player asked for less motion, so nothing moves: no static, only the name
   */
  constructor(doc, onDone, {
    i18n = I18n.default,
    still = IntroScreen.prefersReducedMotion(),
    timeline = IntroTimeline.forMotion(still),
    flicker = new SignFlicker(),
    now = () => globalThis.performance.now(),
    schedule = IntroScreen.frames().schedule,
    cancel = IntroScreen.frames().cancel,
    random = Math.random,
  } = {}) {
    super(doc, i18n.t('menu.title'));
    this.i18n = i18n;
    this.timeline = timeline;
    this.still = Boolean(still);
    this.flicker = flicker;
    this._onDone = onDone;
    this._now = now;
    this._schedule = schedule;
    this._cancel = cancel;
    this._random = random;
    this.el.classList.add('hud-intro');
    this.noise = this.part('canvas', 'hud-intro__noise');
    this.noise.width = NOISE_WIDTH;
    this.noise.height = NOISE_HEIGHT;
    this.noise.setAttribute('aria-hidden', 'true');
    this.sign = this.part('div', 'hud-intro__sign');
    this.sign.setAttribute('aria-hidden', 'true');
    // The same two-part name as the main menu, so the cut to the menu keeps it in place.
    const { code, name } = MainMenuScreen.splitTitle(i18n.t('menu.title'));
    this.titleEl.textContent = '';
    this.part('span', 'hud-title-code', this.titleEl).textContent = code;
    this.part('span', 'hud-title-name', this.titleEl).textContent = name;
    this.el.appendChild(this.titleEl);
    this.skipHint = this.part('p', 'hud-intro__skip');
    this.skipHint.textContent = i18n.t('intro.skip');
    this._unsubscribe.push(i18n.onChange(() => { this.skipHint.textContent = this.i18n.t('intro.skip'); }));
    this.el.addEventListener?.('pointerdown', () => this.finish());
    this._frame = () => this.advance();
    this._handle = null;
    this._startedAt = null;
    this._running = false;
    this.finished = false;
    this.phase = null;
  }

  /** The browser's animation frames, or a 60 Hz timer where there are none. */
  static frames() {
    if (typeof globalThis.requestAnimationFrame === 'function') {
      return { schedule: callback => globalThis.requestAnimationFrame(callback), cancel: handle => globalThis.cancelAnimationFrame(handle) };
    }
    return { schedule: callback => globalThis.setTimeout(callback, 16), cancel: handle => globalThis.clearTimeout(handle) };
  }

  static prefersReducedMotion() {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  }

  /** Esc must not leave a half-played sequence behind, and no key hints fit under it. */
  get blocksBack() { return true; }
  get hidesHints() { return true; }

  enter() {
    super.enter();
    this.finished = false;
    this._running = true;
    this._startedAt = this._now();
    this.advance();
  }

  exit() {
    this._stop();
    super.exit();
  }

  /**
   * Any key ends the sequence; MenuHud asks every screen before it handles a key itself.
   * The answer says whether the key was used up: a browser shortcut (F5, F12, Ctrl+R, ...) still
   * ends the sequence but goes on to the browser.
   */
  onKey(event) {
    this.finish();
    return !IntroScreen.isBrowserShortcut(event);
  }

  static isBrowserShortcut(event) {
    return Boolean(event?.ctrlKey || event?.metaKey || event?.altKey) || /^F\d{1,2}$/.test(event?.key ?? '');
  }

  /** One step of the sequence: show where the timeline is, then wait for the next frame. */
  advance() {
    if (!this._running) return;
    const state = this.timeline.at((this._now() - this._startedAt) / 1000);
    this._show(state);
    if (state.done) return this.finish();
    this._handle = this._schedule(this._frame);
  }

  /** Ends the sequence now; later calls do nothing. */
  finish() {
    if (this.finished) return;
    this.finished = true;
    this._stop();
    this._onDone?.();
  }

  _show({ phase, progress }) {
    if (phase !== this.phase) {
      this.phase = phase;
      this.el.setAttribute('data-phase', phase);
    }
    const sign = phase === 'sign' ? this.flicker.levelAt(progress) : phase === 'title' ? SIGN_BEHIND_TITLE : 0;
    this.sign.style?.setProperty('--sign', sign.toFixed(2));
    const noise = this.still ? 0 : NOISE_LEVEL[phase] ?? 0;
    this.noise.style?.setProperty('--noise', noise.toFixed(2));
    if (noise > 0) this._drawNoise();
  }

  /** Fills the small canvas with grey static; CSS stretches it over the screen unsmoothed. */
  _drawNoise() {
    const context = this._context ??= this.noise.getContext?.('2d') ?? null;
    if (!context) return;
    const image = this._image ??= context.createImageData(NOISE_WIDTH, NOISE_HEIGHT);
    const data = image.data;
    for (let index = 0; index < data.length; index += 4) {
      const grey = Math.floor(this._random() * 256);
      data[index] = grey;
      data[index + 1] = grey;
      data[index + 2] = grey;
      data[index + 3] = 255;
    }
    context.putImageData(image, 0, 0);
  }

  _stop() {
    this._running = false;
    if (this._handle !== null) this._cancel(this._handle);
    this._handle = null;
  }

  dispose() {
    this._stop();
    this._onDone = null;
    super.dispose();
  }
}
