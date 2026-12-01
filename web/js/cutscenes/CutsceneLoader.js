import { CutsceneTimeline } from './logic/CutsceneTimeline.js';
import { createShotTypes } from './createShotTypes.js';

/** Folder that holds `<id>.json` scripts and their media. */
export const CUTSCENE_BASE = new URL('../../assets/cutscenes/', import.meta.url);

/**
 * Fetches and checks the cutscene script `id`.
 * Resolves `{ id, scriptUrl, timeline }`, or `null` when there is no such cutscene
 * (unknown id, 404, network failure), so callers can simply carry on without one.
 * A script that exists but is broken throws, so the mistake is not hidden.
 *
 * @param {string} id  lower-case letters, digits, `_` and `-` only
 * @param {{ fetchFn?: typeof fetch, base?: URL, shotTypes?: import('./ShotTypes.js').ShotTypes }} [options]
 */
export async function loadCutscene(id, { fetchFn = globalThis.fetch, base = CUTSCENE_BASE, shotTypes = createShotTypes() } = {}) {
  if (typeof id !== 'string' || !/^[a-z0-9_-]+$/.test(id)) return null;
  const scriptUrl = new URL(`${id}.json`, base);
  let response;
  try {
    response = await fetchFn(scriptUrl);
  } catch {
    return null;
  }
  if (!response?.ok) return null;
  const timeline = new CutsceneTimeline(await response.json(), (spec, fallback) => shotTypes.durationFor(spec, fallback));
  return { id, scriptUrl, timeline };
}
