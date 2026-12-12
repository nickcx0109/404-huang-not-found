import { Audience } from './Audience.js';
import { loadCutscene } from './CutsceneLoader.js';
import { CutsceneOverlay } from './CutsceneOverlay.js';
import { CutscenePlayer } from './CutscenePlayer.js';
import { KeyClick } from './KeyClick.js';
import { createShotTypes } from './createShotTypes.js';
import { loadStylesheet } from './MediaLoader.js';

export { createShotTypes };

const STYLE_URL = new URL('../../css/cutscene.css', import.meta.url).href;
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap';

let playing = false;

/**
 * Plays the cutscene `id` (the file `web/assets/cutscenes/<id>.json`) on top of
 * the current page and resolves when it is over. It never rejects, so the game
 * can always carry on afterwards. The result says how it ended:
 *
 *   'ended'    played to the end
 *   'skipped'  the player held Space until the skip bar was full
 *   'missing'  there is no cutscene with this id (nothing is shown)
 *   'error'    the script or a picture is broken (logged to the console)
 *   'busy'     another cutscene is already playing
 *
 *   const how = await playCutscene('opening');
 *   startChapter(1);
 *
 * @param {string} id
 * @param {object} [options]
 * @param {HTMLElement} [options.host=document.body]  element the overlay is added to
 * @param {boolean} [options.clickToStart=false]  show "click to play" first (for a page nobody has clicked yet)
 * @param {number} [options.from=0]  start this many seconds in
 * @param {string} [options.at]  take `from` relative to this shot after preloading
 * @param {boolean} [options.freeze=false]  draw the moment `from` and stay there (screenshots; never resolves)
 * @param {() => void} [options.onReady]  called when the pictures are loaded (with `freeze`: once drawn)
 * @param {import('./ShotTypes.js').ShotTypes} [options.shotTypes]  to add shot kinds
 * @param {KeyClick} [options.keyClick]  typing sound; default a new `KeyClick`
 * @param {(id: string) => Promise<object|null>} [options.loader]  how scripts are found; default `loadCutscene`
 * @param {object} [options.script]  an already loaded `loadCutscene(id)` result
 * @param {Audience} [options.audience]  who decides when it is over; default a viewer on their own
 * @param {object} [options.retry]  `{ attempts, timeoutMs, delayMs }` for loading media and the stylesheet
 * @returns {Promise<'ended'|'skipped'|'missing'|'error'|'busy'>}
 */
export async function playCutscene(id, options = {}) {
  const {
    host = globalThis.document?.body,
    clickToStart = false,
    from = 0,
    at = null,
    freeze = false,
    onReady = null,
    shotTypes = createShotTypes(),
    keyClick = new KeyClick(),
    loader = loadCutscene,
    script = null,
    audience = new Audience(),
    retry,
  } = options;

  if (playing) return 'busy';
  playing = true;
  let overlay = null;
  let player = null;
  let gesture = null;
  const leaving = new AbortController(); // the viewer left or skipped: stop every load still waiting
  const pageHide = () => leaving.abort();
  globalThis.window?.addEventListener('pagehide', pageHide);
  const audienceLeft = () => leaving.abort();
  audience.signal?.addEventListener('abort', audienceLeft, { once: true });
  try {
    const loaded = script ?? await loader(id, { shotTypes });
    if (!loaded) return 'missing';

    if (leaving.signal.aborted || audience.signal?.aborted) return 'skipped';
    if (!(await loadStylesheet(STYLE_URL, 'data-cutscene-css', { signal: leaving.signal, retry }))) {
      return leaving.signal.aborted ? 'skipped' : 'error';
    }
    if (!document.head.querySelector('link[data-cutscene-font]')) document.head.append(fontLink());
    overlay = new CutsceneOverlay(host);
    player = new CutscenePlayer(overlay.stage, loaded.timeline, shotTypes, {
      assetUrl: file => new URL(file, loaded.scriptUrl).href,
      keyClick,
      retry,
    });
    let skipped = false;
    const leave = () => {
      skipped = true;
      leaving.abort();
      overlay.cancelStart();
      player.skip();
    };
    leaving.signal.addEventListener('abort', () => { if (!skipped) leave(); }, { once: true });
    overlay.onSkip = () => audience.skipHeld(leave);
    if (audience.signal?.aborted) return 'skipped';
    audience.signal?.addEventListener('abort', leave, { once: true });
    audience.attach(overlay);
    overlay.onCaption = direction => player.navigateCaption(direction);

    // the hint is up while the media loads, so a stalled load can be left with the usual hold
    // (a team only votes); a frozen frame never shows it
    if (!freeze) overlay.showSkipHint();
    await player.preload();
    if (skipped) return 'skipped';
    const start = at === null ? from : loaded.timeline.startOf(at) + from;

    if (freeze) {
      const frozen = player.play({ from: start, freeze: true });
      onReady?.();
      return await frozen;
    }
    onReady?.();

    if (clickToStart) {
      overlay.hideSkipHint(); // a key that starts the cutscene must not also charge the skip
      await overlay.waitForStart(() => keyClick.unlock());
      if (skipped) return 'skipped';
    } else {
      keyClick.unlock();
    }
    overlay.showSkipHint();
    // sound the browser refused (no click yet) starts at the first click or key press
    const resume = () => player.resumeAudio();
    gesture = new AbortController();
    window.addEventListener('pointerdown', resume, { signal: gesture.signal });
    // capture phase: the overlay stops every key press there, before it reaches the page
    window.addEventListener('keydown', resume, { capture: true, signal: gesture.signal });
    const how = await player.play({ from: start });
    await audience.finished();
    return how;
  } catch (error) {
    console.error(error);
    return 'error';
  } finally {
    globalThis.window?.removeEventListener('pagehide', pageHide);
    audience.signal?.removeEventListener('abort', audienceLeft);
    leaving.abort();
    gesture?.abort();
    player?.dispose();
    keyClick.close();
    overlay?.close();
    playing = false;
  }
}

/** The caption font's stylesheet. The cutscene does not wait for it: text falls back to a system font. */
function fontLink() {
  const element = document.createElement('link');
  element.rel = 'stylesheet';
  element.href = FONT_URL;
  element.setAttribute('data-cutscene-font', '');
  return element;
}
