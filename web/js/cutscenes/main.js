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

window.__ready = false;
window.__error = null;

const params = new URLSearchParams(location.search);
const name = params.get('name') ?? 'opening';

try {
  const script = await loadCutscene(name);
  if (!script) throw new Error(`Cutscene "${name}" not found`);
  const { timeline } = script;

  const at = params.get('at');
  const from = at === null || at === '' ? 0 : Number.isFinite(Number(at)) ? Number(at) : timeline.startOf(at);
  const freeze = params.get('freeze');

  const how = await playCutscene(name, {
    script,
    clickToStart: freeze === null,
    from: freeze === null ? from : from + (Number(freeze) || 0),
    freeze: freeze !== null,
    onReady: () => { window.__ready = true; },
  });
  if (how === 'error') throw new Error(`Cutscene "${name}" could not be played (see the console)`);
  if (timeline.next) location.href = new URL(timeline.next, location.href).href;
} catch (error) {
  console.error(error);
  window.__error = error.message;
  const panel = document.getElementById('error');
  panel.textContent = error.message;
  panel.hidden = false;
}
