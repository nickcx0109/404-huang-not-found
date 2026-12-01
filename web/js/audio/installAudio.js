import { SoundBoard } from './SoundBoard.js';
import { WebAudioOutput } from './WebAudioOutput.js';
import { WeaponSounds } from './WeaponSounds.js';
import { TeammateWeaponSounds } from './TeammateWeaponSounds.js';
import { HitSounds } from './HitSounds.js';
import { PlayerSounds } from './PlayerSounds.js';
import { PickupSounds } from './PickupSounds.js';
import { ZombieSounds } from './ZombieSounds.js';
import { WorldSounds } from './WorldSounds.js';
import { Enemy } from '../enemies/Enemy.js';
import { Runner } from '../enemies/Runner.js';
import { Tank } from '../enemies/Tank.js';
import { Exploder } from '../enemies/Exploder.js';

const MANIFEST_URL = new URL('../../assets/sfx/manifest.json', import.meta.url).href;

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
 * The game stops while the mouse is not locked, so the sound pauses with it (TODO B14).
 *
 * Online, `teammatePosition(ownerId)` (where a teammate stands, or null) adds TeammateWeaponSounds so
 * teammates' shots are heard from where they are; single player leaves it out.
 */
export function installAudio({ events, player, enemies, playerId, teammatePosition = null, teammates = () => [], settings = null }) {
  const output = new WebAudioOutput({ manifestUrl: MANIFEST_URL, settings });
  const board = new SoundBoard(output, () => player)
    .cooldown('hurt', 0.25)
    .cooldown('hit', 0.04)
    .cooldown('kill', 0.05)
    .cooldown('zombie_death', 0.08)
    .cooldown('zombie_scream', 0.6)
    .cooldown('zombie_hiss', 0.6)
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
  board.install(new PickupSounds(events, playerId)
    .register(['rifle', 'shotgun', 'smg', 'revolver', 'sniper'], 'pickup_gun')
    .register(['katana', 'chainsaw'], 'pickup_melee'));
  board.install(new ZombieSounds(events, enemies)
    .register(Enemy, { groan: 'zombie_groan', death: 'zombie_death' })
    .register(Runner, { spawn: 'zombie_scream', groan: 'zombie_groan', death: 'zombie_death' })
    .register(Tank, { spawn: 'zombie_windup', groan: 'zombie_windup', death: 'zombie_death' })
    .register(Exploder, { spawn: 'zombie_hiss', groan: 'zombie_hiss', death: 'zombie_death' }));
  board.install(new WorldSounds(events));

  const unlock = () => output.unlock();
  const followLock = () => (player.locked ? output.resume() : output.pause());
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  document.addEventListener('pointerlockchange', followLock);
  followLock();
  return {
    board,
    resetTeammateLoops: () => teammateSounds?.resetLoops(),
    update: dt => board.update(dt),
    dispose: () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('pointerlockchange', followLock);
      board.dispose();
      output.dispose();
    },
  };
}
