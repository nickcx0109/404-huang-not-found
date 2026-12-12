const STYLE_URL = new URL('../../css/cutscene.css', import.meta.url).href;
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Share+Tech+Mono&display=swap';

let ready;

/** Adds the cutscene stylesheet (and its caption font) to the page once. */
export function ensureCutsceneStyles() {
  if (ready) return ready;
  const head = document.head;
  if (!head.querySelector('link[data-cutscene-font]')) {
    head.append(link(FONT_URL, 'data-cutscene-font'));
  }
  const existing = head.querySelector('link[data-cutscene-css]');
  if (existing?.sheet) return Promise.resolve();
  const css = existing ?? link(STYLE_URL, 'data-cutscene-css');
  ready = new Promise(resolve => {
    css.addEventListener('load', resolve, { once: true });
    css.addEventListener('error', resolve, { once: true });
  });
  if (!existing) head.append(css);
  return ready;
}

function link(href, marker) {
  const element = document.createElement('link');
  element.rel = 'stylesheet';
  element.href = href;
  element.setAttribute(marker, '');
  return element;
}
