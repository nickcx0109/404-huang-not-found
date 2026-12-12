/** States before the game begins: the main menu, the online team room, hero select, the moment before a start. */
const MENU_STATES = new Set([null, undefined, 'lobby', 'team-lobby', 'hero-select', 'starting']);
const RUNNING_STATES = new Set(['playing', 'wave-break']);

/**
 * How loud the music is in each situation, as a share of the track's own volume. The main menu is a
 * track of its own; everything else plays the level's track (the boss track once the final boss is up), turned down while the game is paused,
 * while you are down or dead, and on the result screens.
 */
export const MUSIC_LEVELS = Object.freeze({
  menu: 1,
  playing: 1,
  paused: 0.35,
  down: 0.45,
  gameOver: 0.35,
  victory: 0.6,
});

/**
 * Decides what the game music should do right now: which track and how loud. Pure: it reads a status
 * the page gathers (game state, mouse lock, whether the local player is down) and the playlist.
 */
export class MusicDirector {
  /**
   * @param {import('./MusicPlaylist.js').MusicPlaylist} playlist
   * @param {{level: string, menuInLobby?: boolean, levels?: typeof MUSIC_LEVELS}} options
   *   level: the level this page shows; menuInLobby: false when the start screen is not the main menu
   *   (arriving from the previous level), so the level's own track plays from the start
   */
  constructor(playlist, { level, menuInLobby = true, levels = MUSIC_LEVELS }) {
    this.playlist = playlist;
    this.level = level;
    this.menuInLobby = menuInLobby;
    this.levels = levels;
  }

  /**
   * @param {{state: string|null, locked: boolean, down?: boolean, cutscene?: boolean, boss?: boolean}} status
   *   boss: the final boss has come up; its track replaces the level's from then on (if the playlist has one)
   *   cutscene: a cutscene plays over the game (the next chapter's after a win, the boss, the ending); it brings
   *   its own music, so the game's fades out
   * @returns {{track: {src: string, volume: number}|null, level: number}}
   */
  decide({ state, locked, down = false, cutscene = false, boss = false }) {
    if (cutscene) return { track: null, level: 0 };
    if (MENU_STATES.has(state) && this.menuInLobby) return this.#play(this.playlist.menuTrack(), this.levels.menu);
    const track = (boss && this.playlist.bossTrack()) || this.playlist.levelTrack(this.level);
    return this.#play(track, this.#levelFor(state, locked, down));
  }

  #levelFor(state, locked, down) {
    if (state === 'game-over') return this.levels.gameOver;
    if (state === 'victory') return this.levels.victory;
    if (RUNNING_STATES.has(state) && !locked) return this.levels.paused;
    if (down) return this.levels.down;
    return this.levels.playing;
  }

  #play(track, level) {
    return { track, level: track ? level * track.volume : 0 };
  }
}
