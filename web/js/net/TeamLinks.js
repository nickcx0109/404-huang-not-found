import { TeamCode } from './TeamCode.js';

/** The page parameters an invite link keeps: the rest of the host's URL (debug, quality, ...) stays theirs. */
export const INVITE_KEPT_PARAMS = Object.freeze(['play', 'server']);

/** Builds the page links of a team: what a teammate opens to join, and where to go before creating a room. */
export class TeamLinks {
  /**
   * The link a teammate opens: same origin and path, only `play` and `server` kept, then `level`
   * (if given) and `join`. Null for a bad href or code.
   * @param {{href: string|null, code: string, level?: string|null}} options
   */
  static invite({ href, code, level = null }) {
    const url = TeamLinks.#parse(href);
    if (!url || !TeamCode.isValid(code)) return null;
    const params = new URLSearchParams();
    for (const key of INVITE_KEPT_PARAMS) {
      if (url.searchParams.has(key)) params.set(key, url.searchParams.get(key));
    }
    if (level) params.set('level', level);
    params.set('join', code);
    return url.origin + url.pathname + '?' + params.toString();
  }

  /**
   * The page to open before creating a room on `level`: every parameter kept, `level` set,
   * `join`, `from` and `spawn` dropped. Null for a bad href.
   */
  static openLevel(href, level) {
    const url = TeamLinks.#parse(href);
    if (!url) return null;
    url.searchParams.set('level', level);
    for (const key of ['join', 'from', 'spawn']) url.searchParams.delete(key);
    return url.toString();
  }

  /**
   * The page's own link once the player has left the team: `join` dropped, so a reload or a level exit taken later
   * (which keeps the page's parameters) does not join that team again. Null for a bad href.
   */
  static left(href) {
    const url = TeamLinks.#parse(href);
    if (!url) return null;
    url.searchParams.delete('join');
    return url.toString();
  }

  static #parse(href) {
    try {
      return new URL(href);
    } catch {
      return null;
    }
  }
}
