// Entry for web/cutscene.html: a stand-alone page that plays one cutscene.
// (Inside the game, call playCutscene(id) from ./playCutscene.js instead.)
//
//   cutscene.html                     -> plays assets/cutscenes/opening.json
//   cutscene.html?name=opening        -> same, by name
//   cutscene.html?at=c1_08            -> start at a shot id (or ?at=12.5 seconds)
//   cutscene.html?at=c1_08&freeze=2   -> draw that shot 2 s in and stay there (screenshots)
//
// When the cutscene ends or is skipped, the page goes to the script's `next`.

import { loadCutscene } from './CutsceneLoader.js';
import { playCutscene } from './playCutscene.js';
import { playsWithoutClickGate } from './StartGate.js';
import { I18n } from '../i18n/I18n.js';
import { Settings } from '../core/Settings.js';

window.__ready = false;
window.__error = null;

// The page's own words (skip hint, click to play) follow the language chosen in the game's settings.
I18n.default.bindSettings(Settings.browser());

const params = new URLSearchParams(location.search);
const name = params.get('name') ?? 'opening';

try {
  const script = await loadCutscene(name);
  if (!script) throw new Error(`Cutscene "${name}" not found`);
  const { timeline } = script;

  const start = params.get('at') || '0';
  const at = Number.isFinite(Number(start)) ? null : start;
  const from = at === null ? Number(start) : 0;
  const freeze = params.get('freeze');

  const how = await playCutscene(name, {
    script,
    // The solo 「開始」 button's page plays at once (the player just clicked); every other address keeps the gate.
    clickToStart: freeze === null && !playsWithoutClickGate(location.href),
    at,
    from: freeze === null ? from : from + (Number(freeze) || 0),
    freeze: freeze !== null,
    onReady: () => { window.__ready = true; },
  });
  if (how === 'error') throw new Error(`Cutscene "${name}" could not be played (see the console)`);
  const next = nextAddress(params.get('next') ?? timeline.next);
  if (next) location.href = next;
} catch (error) {
  console.error(error);
  window.__error = error.message;
  const panel = document.getElementById('error');
  panel.textContent = error.message;
  panel.hidden = false;
}

/** Where to go after the cutscene: the page's `next` (from chapter select) or the script's; same site only. */
function nextAddress(target) {
  if (!target) return null;
  const url = new URL(target, location.href);
  return url.origin === location.origin ? url.href : null;
}
