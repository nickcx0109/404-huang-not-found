import { loadCutscene } from './CutsceneLoader.js';
import { CutsceneOverlay } from './CutsceneOverlay.js';
import { CutscenePlayer } from './CutscenePlayer.js';
import { KeyClick } from './KeyClick.js';
import { ShotTypes } from './ShotTypes.js';
import { ImageShot } from './ImageShot.js';
import { SplitShot } from './SplitShot.js';
import { TitleShot } from './TitleShot.js';

/** The kinds of shots the game knows. A new kind of shot = one more `register` line here. */
export function createShotTypes() {
  return new ShotTypes()
    .register('image', ImageShot)
    .register('split', SplitShot)
    .register('title', TitleShot);
}

const STYLE_URL = new URL('../../css/cutscene.css', import.meta.url).href;
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap';

let playing = false;

/**
 * Plays the cutscene `id` (the file `web/assets/cutscenes/<id>.json`) on top of
 * the current page and resolves when it is over. It never rejects, so the game
 * can always carry on afterwards. The result says how it ended:
 *
 *   'ended'    played to the end
 *   'skipped'  the player pressed Esc or the skip button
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
 * @param {boolean} [options.freeze=false]  draw the moment `from` and stay there (screenshots; never resolves)
 * @param {() => void} [options.onReady]  called when the pictures are loaded (with `freeze`: once drawn)
 * @param {ShotTypes} [options.shotTypes]  to add shot kinds; default `createShotTypes()`
 * @param {KeyClick} [options.keyClick]  typing sound; default a new `KeyClick`
 * @param {(id: string) => Promise<object|null>} [options.loader]  how scripts are found; default `loadCutscene`
 * @param {object} [options.script]  an already loaded `loadCutscene(id)` result
 * @returns {Promise<'ended'|'skipped'|'missing'|'error'|'busy'>}
 */
export async function playCutscene(id, options = {}) {
  const {
    host = globalThis.document?.body,
    clickToStart = false,
    from = 0,
    freeze = false,
    onReady = null,
    shotTypes = createShotTypes(),
    keyClick = new KeyClick(),
    loader = loadCutscene,
    script = null,
  } = options;

  if (playing) return 'busy';
  playing = true;
  let overlay = null;
  let player = null;
  try {
    const loaded = script ?? await loader(id);
    if (!loaded) return 'missing';

    await ensureStyles();
    overlay = new CutsceneOverlay(host);
    player = new CutscenePlayer(overlay.stage, loaded.timeline, shotTypes, {
      assetUrl: file => new URL(file, loaded.scriptUrl).href,
      keyClick,
    });
    let skipped = false;
    overlay.onSkip = () => {
      skipped = true;
      overlay.cancelStart();
      player.skip();
    };

    await player.preload();
    if (skipped) return 'skipped';

    if (freeze) {
      const frozen = player.play({ from, freeze: true });
      onReady?.();
      return await frozen;
    }
    onReady?.();

    if (clickToStart) {
      await overlay.waitForStart(() => keyClick.unlock());
      if (skipped) return 'skipped';
    } else {
      keyClick.unlock();
    }
    overlay.showSkipButton();
    return await player.play({ from });
  } catch (error) {
    console.error(error);
    return 'error';
  } finally {
    player?.dispose();
    keyClick.close();
    overlay?.close();
    playing = false;
  }
}

/** Adds the cutscene stylesheet (and its caption font) to the page once. */
function ensureStyles() {
  const head = document.head;
  if (!head.querySelector('link[data-cutscene-font]')) {
    head.append(link(FONT_URL, 'data-cutscene-font'));
  }
  const existing = head.querySelector('link[data-cutscene-css]');
  if (existing) return existing.sheet ? Promise.resolve() : loaded(existing);
  const css = link(STYLE_URL, 'data-cutscene-css');
  const ready = loaded(css);
  head.append(css);
  return ready;
}

function link(href, marker) {
  const element = document.createElement('link');
  element.rel = 'stylesheet';
  element.href = href;
  element.setAttribute(marker, '');
  return element;
}

function loaded(element) {
  return new Promise(resolve => {
    element.addEventListener('load', resolve, { once: true });
    element.addEventListener('error', resolve, { once: true });
  });
}
