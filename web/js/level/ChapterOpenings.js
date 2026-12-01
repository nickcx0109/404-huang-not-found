/**
 * Which chapters have an opening cutscene that can really be played right now.
 * A chapter names its script (chapters.js); this class asks the server once whether the cutscene
 * page and that script exist, so a chapter whose cutscene is not in the repository yet simply
 * starts without one.
 */
export class ChapterOpenings {
  #available = new Set();

  /**
   * @param {{fetch?: typeof fetch, base?: URL|string, page?: string, scripts?: string}} [options]
   *   base: the folder of index.html; page and scripts are relative to it
   */
  constructor({
    fetch = (...args) => globalThis.fetch(...args),
    base = new URL('../../', import.meta.url),
    page = 'cutscene.html',
    scripts = 'assets/cutscenes/',
  } = {}) {
    this.fetch = fetch;
    this.base = new URL(base);
    this.page = page;
    this.scripts = scripts;
    /** Resolves when probe() has an answer for every chapter it was given. */
    this.ready = Promise.resolve();
  }

  /** Checks every chapter that names an opening; safe to call again. Never rejects. */
  probe(chapters) {
    const named = chapters.filter(chapter => chapter.opening);
    this.ready = named.length === 0 ? Promise.resolve() : this.#exists(this.page).then(async hasPage => {
      if (!hasPage) return;
      await Promise.all(named.map(async chapter => {
        if (await this.#exists(this.scripts + chapter.opening + '.json')) this.#available.add(chapter.id);
      }));
    });
    return this.ready;
  }

  has(chapter) {
    return this.#available.has(chapter.id);
  }

  /**
   * The address that plays the chapter's opening, or null when there is nothing to play.
   * @param {string|null} [next]  where the cutscene page should go when it ends, relative to its own
   *   folder (`index.html?level=ch1&play=1&...`); passed on as `&next=` for the page to honour
   */
  urlFor(chapter, next = null) {
    if (!this.has(chapter)) return null;
    const url = new URL(this.page, this.base);
    url.searchParams.set('name', chapter.opening);
    if (next) url.searchParams.set('next', next);
    return url.href;
  }

  async #exists(path) {
    try {
      const response = await this.fetch(new URL(path, this.base).href, { method: 'GET', cache: 'no-store' });
      return Boolean(response?.ok);
    } catch {
      return false;
    }
  }
}
