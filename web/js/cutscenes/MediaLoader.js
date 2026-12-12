import { retryLoad } from './logic/LoadRetry.js';

/** Pictures whose every try failed in this showing, so a shot that mounts later does not ask for them again. */
const failedPictures = new Set();

export function pictureFailed(src) {
  return failedPictures.has(src);
}

/** A new showing starts without memory of what failed in the last one. */
export function forgetFailedPictures() {
  failedPictures.clear();
}

/**
 * Loads one picture, retrying when it fails or stalls.
 * Resolves the decoded image, or `null` when every try failed or `signal` aborted;
 * the shot then simply has no picture and the cutscene goes on.
 *
 * @param {string} src
 * @param {{ signal?: AbortSignal, retry?: object, createImage?: () => HTMLImageElement }} [options]
 * @returns {Promise<HTMLImageElement|null>}
 */
export async function loadPicture(src, { signal, retry, createImage = () => new Image() } = {}) {
  let loaded = null;
  const result = await retryLoad(async attempt => {
    const img = createImage();
    attempt.addEventListener('abort', () => { img.src = ''; }, { once: true });
    img.src = src;
    await img.decode();
    loaded = img;
  }, retry, signal);
  if (!result.ok && !result.aborted) failedPictures.add(src);
  if (!result.ok && !result.aborted) console.warn(`Cutscene picture skipped after ${result.attempts} tries: ${src}`);
  return result.ok ? loaded : null;
}

/**
 * Adds `<link rel="stylesheet" href>` to the page and waits until it has loaded, retrying a
 * failed or stalled one with a fresh `<link>`. Resolves true when the sheet is in, false when it
 * could not be loaded (the broken link is removed) or `signal` aborted.
 *
 * @param {string} href
 * @param {string} marker  attribute that marks the link, so a second call reuses a loaded one
 * @param {{ signal?: AbortSignal, retry?: object, document?: Document }} [options]
 */
export async function loadStylesheet(href, marker, { signal, retry, document: doc = globalThis.document } = {}) {
  const head = doc.head;
  const existing = head.querySelector(`link[${marker}]`);
  if (existing?.sheet) return true;
  existing?.remove();
  let current = null;
  const result = await retryLoad((attempt, n) => new Promise((resolve, reject) => {
    current?.remove();
    const link = doc.createElement('link');
    current = link;
    link.rel = 'stylesheet';
    link.href = href;
    link.setAttribute(marker, '');
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => reject(new Error(`try ${n}: could not load ${href}`)), { once: true });
    attempt.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    head.append(link);
  }), retry, signal);
  if (!result.ok) current?.remove();
  if (!result.ok && !result.aborted) console.warn(`Cutscene stylesheet failed after ${result.attempts} tries: ${href}`);
  return result.ok;
}
