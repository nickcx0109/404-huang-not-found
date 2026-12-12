import { Hud } from './Hud.js';

window.__ready = false;
window.__error = null;

try {
  // The prop sets are not loaded here: App imports the ones the level lists (PropSetCatalog).
  const { App } = await import('./App.js');
  await App.boot();
} catch (error) {
  console.error(error);
  window.__error = error.message;
  new Hud(document.body).showError(error.message, error.problems);
}
