/**
 * Which music file plays where, read from `web/assets/music/tracks.json`:
 *
 *   {
 *     "menu": "menu.ogg",                       the main menu (and the online team room)
 *     "levels": { "ch1": "forest.ogg", ... },   one file per level name
 *     "fallback": "city.ogg",                   levels not in the list (test, mood); optional
 *     "boss": "boss.ogg",                       once the final boss has come up, in place of the level's; optional
 *     "volume": { "menu.ogg": 0.7 },            per file, 0 to 1 (default 1); optional
 *     "gain": 1.74,                             all music at once, above 0 (default 1; over 1 is louder than the file); optional
 *     "fadeSeconds": 2                          length of a fade or cross-fade; optional
 *   }
 *
 * Swapping a song is one line: point the slot at another file. Paths are relative to tracks.json.
 * A track is `{ src, volume }`; `src` also names it, so two slots that share a file share the music.
 */
export class MusicPlaylist {
  constructor({ menu = null, levels = {}, fallback = null, boss = null, volume = {}, gain = 1, fadeSeconds = 2 } = {}) {
    this.menu = menu;
    this.levels = new Map(Object.entries(levels));
    this.fallback = fallback;
    this.boss = boss;
    this.volumes = new Map(Object.entries(volume));
    this.gain = gain;
    this.fadeSeconds = fadeSeconds;
  }

  /** Checks a parsed tracks.json and builds the playlist; throws a TypeError naming the bad entry. */
  static parse(json) {
    if (!json || typeof json !== 'object' || Array.isArray(json)) fail('tracks.json must be an object');
    const file = (value, where) => {
      if (value === undefined || value === null) return null;
      if (typeof value !== 'string' || !value.trim()) fail(where + ' must be a file name');
      return value;
    };
    const table = (value, where) => {
      if (value === undefined) return {};
      if (!value || typeof value !== 'object' || Array.isArray(value)) fail(where + ' must be an object');
      return value;
    };
    const levels = {};
    for (const [name, src] of Object.entries(table(json.levels, 'levels'))) levels[name] = file(src, 'levels.' + name);
    const volume = {};
    for (const [src, value] of Object.entries(table(json.volume, 'volume'))) {
      if (!Number.isFinite(value) || value < 0 || value > 1) fail('volume of ' + src + ' must be 0 to 1');
      volume[src] = value;
    }
    const gain = json.gain ?? 1;
    if (!Number.isFinite(gain) || gain <= 0) fail('gain must be above 0');
    const fadeSeconds = json.fadeSeconds ?? 2;
    if (!Number.isFinite(fadeSeconds) || fadeSeconds < 0) fail('fadeSeconds must be 0 or more');
    return new MusicPlaylist({ menu: file(json.menu, 'menu'), levels, fallback: file(json.fallback, 'fallback'),
      boss: file(json.boss, 'boss'), volume, gain, fadeSeconds });
  }

  /** Every file the playlist names, once each. */
  get files() {
    return [...new Set([this.menu, ...this.levels.values(), this.fallback, this.boss].filter(Boolean))];
  }

  menuTrack() {
    return this.#track(this.menu);
  }

  levelTrack(name) {
    return this.#track(this.levels.get(name) ?? this.fallback);
  }

  /** The boss fight's track, or null when tracks.json has none (the level's track keeps playing). */
  bossTrack() {
    return this.#track(this.boss);
  }

  #track(src) {
    return src ? { src, volume: (this.volumes.get(src) ?? 1) * this.gain } : null;
  }
}

function fail(message) {
  throw new TypeError('Music playlist: ' + message);
}
