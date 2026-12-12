import { SoundBoard } from './SoundBoard.js';
import { WebAudioOutput } from './WebAudioOutput.js';
import { WeaponSounds } from './WeaponSounds.js';
import { TeammateWeaponSounds } from './TeammateWeaponSounds.js';
import { HitSounds } from './HitSounds.js';
import { PlayerSounds } from './PlayerSounds.js';
import { DownedHelpSounds } from './DownedHelpSounds.js';
import { PickupSounds } from './PickupSounds.js';
import { ZombieSounds } from './ZombieSounds.js';
import { withZombieVoices } from './zombieVoices.js';
import { WorldSounds } from './WorldSounds.js';
import { StoryBeatSounds } from './StoryBeatSounds.js';
import { STORY_BEAT_CUES } from './storyBeatCues.js';
import { PausePolicy } from './PausePolicy.js';
import { GameMusic } from './music/GameMusic.js';
import { BossSighting } from './music/logic/BossSighting.js';

const MANIFEST_URL = new URL('../../assets/sfx/manifest.json', import.meta.url).href;
const TRACKS_URL = new URL('../../assets/music/tracks.json', import.meta.url).href;
/** How often the music and the pause rule look at the game (they must run on menus too, where `update` does not). */
const TICK_MS = 100;

const MAGAZINE_RELOAD = { reloadStart: 'magazine_eject', reload: 'weapon_cock' };

/** What each weapon sounds like, for your own (WeaponSounds) and your teammates' (TeammateWeaponSounds). */
const WEAPON_CUES = [
  ['pistol', { fire: 'shot_pistol', casing: 'casing_9mm', ...MAGAZINE_RELOAD }],
  ['revolver', { fire: 'shot_revolver', round: 'round_revolver', reload: 'revolver_close' }],
  ['rifle', { fire: 'shot_rifle', casing: 'casing_rifle', ...MAGAZINE_RELOAD }],
  ['sniper', { fire: 'shot_revolver', casing: 'casing_rifle', ...MAGAZINE_RELOAD }],
  ['smg', { fire: 'shot_smg', casing: 'casing_9mm', ...MAGAZINE_RELOAD }],
  ['shotgun', { fire: 'shot_shotgun', round: 'shell_insert', reload: 'shotgun_pump' }],
  ['bat', { fire: 'swing', hit: 'bat_hit' }],
  ['katana', { fire: 'katana_swing', hit: 'katana_hit' }],
  ['chainsaw', { held: 'chainsaw_idle', working: 'chainsaw_cut' }],
];

const withWeaponCues = rule => {
  for (const [weaponId, cues] of WEAPON_CUES) rule.register(weaponId, cues);
  return rule;
};

/**
 * Sound for `play=1`. Returns a view-like object ({ update, dispose }) for App's gameViews list.
 * Which weapon and zombie makes which sound is all set here; the rules only listen to events.
 * The game stops while the mouse is not locked, so the sound pauses with it (TODO B14), but only
 * while the game runs: with `state` given, the menu and result screens keep sounding (PausePolicy).
 *
 * `music` ({ level, state, down?, cutscene?, menuInLobby? }) adds GameMusic: `state()` is the game state,
 * `down()` whether the local player is down or dead, `cutscene()` whether a cutscene plays over the game
 * (the music fades out under it). Once the final boss shows up among `enemies` (BossSighting), the
 * boss track from tracks.json replaces the level's. A timer, not `update`, drives it and the pause
 * rule, since single player stops calling `update` while the mouse is free.
 *
 * `pausePolicy` replaces the default PausePolicy (online passes NeverPausePolicy: Esc does not stop the game).
 *
 * `teammatePosition(ownerId)` (where a teammate stands, or null) adds TeammateWeaponSounds so teammates'
 * shots are heard from where they are: online, and in single player for the AI teammates (G70). Without it
 * (no teammates at all) nothing is added.
 */
export function installAudio({ events, player, enemies, playerId, teammatePosition = null, teammates = () => [], settings = null, music = null, pausePolicy = null }) {
  const output = new WebAudioOutput({ manifestUrl: MANIFEST_URL, settings });
  const pause = pausePolicy ?? new PausePolicy(music?.state ?? null);
  const gameMusic = music ? new GameMusic(output, { tracksUrl: TRACKS_URL, level: music.level, menuInLobby: music.menuInLobby }) : null;
  const bossSighting = new BossSighting(enemies);
  const board = new SoundBoard(output, () => player)
    .cooldown('hurt', 0.35)
    .cooldown('hit', 0.04)
    .cooldown('kill', 0.05)
    .cooldown('zombie_death', 0.08)
    .cooldown('zombie_scream', 0.6)
    .cooldown('zombie_hiss', 0.6)
    .cooldown('pouncer_laugh', 2.5)
    .cooldown('heal', 0.4)
    .cooldown('casing_9mm', 0.07)
    .cooldown('casing_rifle', 0.07);
  board.install(withWeaponCues(new WeaponSounds(events, playerId)));
  const teammateSounds = teammatePosition
    ? withWeaponCues(new TeammateWeaponSounds(events, playerId, teammatePosition, { teammates }))
    : null;
  if (teammateSounds) board.install(teammateSounds);
  board.install(new HitSounds(events, playerId));
  board.install(new PlayerSounds(events, playerId));
  board.install(new DownedHelpSounds(events, playerId));
  board.install(new PickupSounds(events, playerId)
    .register(['rifle', 'shotgun', 'smg', 'revolver', 'sniper'], 'pickup_gun')
    .register(['katana', 'chainsaw'], 'pickup_melee'));
  board.install(withZombieVoices(new ZombieSounds(events, enemies)));
  board.install(new WorldSounds(events));
  const beatSounds = new StoryBeatSounds(events);
  for (const [beat, cue] of STORY_BEAT_CUES) beatSounds.register(beat, cue);
  board.install(beatSounds);

  const unlock = () => output.unlock();
  const followLock = () => (pause.paused(player.locked) ? output.pause() : output.resume());
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('pointerlockchange', followLock);
  followLock();
  // A page the player already clicked (a restart) may make sound at once; a fresh page waits for a click.
  if (gameMusic && globalThis.navigator?.userActivation?.hasBeenActive) unlock();
  let last = performance.now();
  const tick = gameMusic ? setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    followLock();
    gameMusic.update(dt, { state: music.state(), locked: !pause.paused(player.locked), down: music.down?.() ?? false,
      cutscene: music.cutscene?.() ?? false, boss: bossSighting.look() });
  }, TICK_MS) : null;
  return {
    board,
    output,
    music: gameMusic,
    resetTeammateLoops: () => teammateSounds?.resetLoops(),
    update: dt => board.update(dt),
    dispose: () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('pointerlockchange', followLock);
      clearInterval(tick);
      gameMusic?.dispose();
      board.dispose();
      output.dispose();
    },
  };
}
