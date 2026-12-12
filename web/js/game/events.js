/**
 * Weapon events carry { ownerId, weaponId, ammo, reserve, count? } from ammoSnapshot().
 * Counts describe state AFTER the action; ammo/reserve are null for weapons without rounds.
 * Stackable items additionally include count. Every snapshot is a fresh plain object.
 * WEAPON_FIRED adds hit (null on a miss); WEAPON_RELOADED marks completion.
 * WEAPON_CHANGED also reports equipped/absorbed stack state, including holstered stacks.
 * WEAPON_RELOAD_STARTED adds duration: real seconds at start, accounting for reload buffs
 * and their expiry. Later effects may alter completion time. Rejected reloads emit nothing.
 * ROUND_LOADED: a gun loaded one round at a time (revolver, shotgun) put one more in.
 * WEAPON_RELOADED may add interrupted: true when the trigger cut such a reload short.
 * WEAPON_REFILLED is per weapon, emitted only when refill(ctx) changes ammunition;
 * PLAYER_EXHAUSTED { ownerId }: the local player's sprint stamina ran dry (the gasp sound).
 * AMMO_REFILLED remains the per-crate notification { ownerId, crateId }.
 * FUEL_LIFTED { ownerId, barrelId }: a fuel barrel went into a player's hands. FUEL_DELIVERED adds
 * { delivered, required } (it is in the lift); FUEL_DESTROYED adds { usable, required } (it blew up);
 * FUEL_DROPPED adds { x, z } (its carrier went down, or set it down on purpose with E, and it lies there for anyone to lift).
 * KEYCARD_TAKEN { ownerId, keycardId }: a player took the team's chapter 3 key card. ELEVATOR_CALLED
 * { ownerId, target }: a player rode the elevator (target is the level it goes to). HUANG_RESCUED { x, z }: the
 * roof boss died and Huang came out there. ROCKET_LAUNCHED { ownerId }: a player launched the rocket with Huang.
 * Local only, like the fuel events.
 */
export const EVENTS = Object.freeze({
  START_REQUESTED: 'game.start-requested',
  RESTART_REQUESTED: 'game.restart-requested',
  /** The result screen's 「回到主畫面」: leave this run for the main menu (online: leave the team). */
  MENU_REQUESTED: 'game.menu-requested',
  /** The pause menu's 「重新開始」 (single player): the same level again at once, while the run is still going. */
  PAUSE_RESTART_REQUESTED: 'game.pause-restart-requested',
  /** The pause menu's 「回到主畫面」 (single player): drop the running run for the main menu. */
  PAUSE_MENU_REQUESTED: 'game.pause-menu-requested',
  /** The single-player pause menu's 「加入一位 AI 隊友」 (G74). */
  SQUAD_JOIN_REQUESTED: 'game.squad-join-requested',
  /** The single-player pause menu's 「請一位 AI 隊友離開」 (G74). */
  SQUAD_LEAVE_REQUESTED: 'game.squad-leave-requested',
  /** G in single player: { ownerId } asks the AI teammates to switch between following and holding here (G74b). */
  SQUAD_ORDER_REQUESTED: 'game.squad-order-requested',
  /** T in single player: { ownerId } asks for the next order to go to the next AI teammate (all → AI 1 → AI 2 → all) (G81). */
  SQUAD_ADDRESSEE_REQUESTED: 'game.squad-addressee-requested',
  /** V in single player: { ownerId } asks the AI teammates to go where the crosshair points, or pick up the weapon it is on (G81). */
  SQUAD_POINT_REQUESTED: 'game.squad-point-requested',
  FIRE_REQUESTED: 'player.fire-requested',
  /** { ownerId }: a downed player pressed their primary button to ask for help. */
  HELP_REQUESTED: 'player.help-requested',
  RELOAD_REQUESTED: 'player.reload-requested',
  SWITCH_REQUESTED: 'player.switch-requested',
  CYCLE_REQUESTED: 'player.cycle-requested',
  SECONDARY_REQUESTED: 'player.secondary-requested',
  SECONDARY_RELEASED: 'player.secondary-released',
  PICKUP_REQUESTED: 'player.pickup-requested',
  /** E during play: { ownerId } asks the level's objective to act (chapter 1: get in the car). */
  OBJECTIVE_REQUESTED: 'player.objective-requested',
  DAMAGE_REQUESTED: 'entity.damage-requested',
  ENTITY_DAMAGED: 'entity.damaged',
  ENTITY_DIED: 'entity.died',
  ENTITY_HEALED: 'entity.healed',
  /** { killerId, weaponId, enemyId }: a player's blow finished a zombie and the session counted it (G66); weaponId may be null. */
  KILL_RECORDED: 'game.kill-recorded',
  /** { ownerId }: a player fell to zero health and lies waiting for a teammate (G66). */
  PLAYER_DOWNED: 'player.downed',
  /** { ownerId, x, z }: a help shout accepted by the session authority. */
  PLAYER_SHOUTED_HELP: 'player.shouted-help',
  /** { ownerId, targetId }: ownerId held E long enough and stood targetId back up (G66). */
  PLAYER_REVIVED: 'player.revived',
  PLAYER_EXHAUSTED: 'player.exhausted',
  ITEM_THROWN: 'item.thrown',
  EXPLODED: 'effect.exploded',
  ENEMY_SPAWNED: 'enemy.spawned',
  /**
   * { type, x, y?, z, sourceId, enemy }: an enemy asks the session to bring another enemy into the field (the final
   * boss's summon), as DAMAGE_REQUESTED asks it to hurt. The session answers synchronously, only while playing, by
   * spawning it and writing it into `enemy` (left null when refused). Local only, on the host / in single player.
   */
  ENEMY_SPAWN_REQUESTED: 'enemy.spawn-requested',
  /** { id, phase }: the final boss entered a new phase (sent once, when phase 2 starts). */
  BOSS_PHASE_CHANGED: 'boss.phase-changed',
  /** { id }: the final boss came up on the roof (sent once, when a player first reaches the trigger, before its entrance). */
  BOSS_APPEARED: 'boss.appeared',
  ENEMY_FUSE_LIT: 'enemy.fuse-lit',
  /** { zoneId, index }: a stretch of the road (EncounterZones) was cleared of its fixed groups; sent once per zone. */
  ZONE_CLEARED: 'zone.cleared',
  WEAPON_FIRED: 'weapon.fired',
  WEAPON_RELOAD_STARTED: 'weapon.reload-started',
  WEAPON_REFILLED: 'weapon.refilled',
  WEAPON_RELOADED: 'weapon.reloaded',
  ROUND_LOADED: 'weapon.round-loaded',
  WEAPON_CHANGED: 'weapon.changed',
  WEAPON_PICKED_UP: 'weapon.picked-up',
  /** { ownerId, pickupId, weaponId }: a weapon was laid on the ground as a new pickup (G81: a dismissed AI's things). Local only. */
  WEAPON_DROPPED: 'weapon.dropped',
  AMMO_REFILLED: 'ammo.refilled',
  FUEL_LIFTED: 'fuel.lifted',
  FUEL_DELIVERED: 'fuel.delivered',
  FUEL_DESTROYED: 'fuel.destroyed',
  FUEL_DROPPED: 'fuel.dropped',
  KEYCARD_TAKEN: 'keycard.taken',
  ELEVATOR_CALLED: 'elevator.called',
  HUANG_RESCUED: 'huang.rescued',
  ROCKET_LAUNCHED: 'rocket.launched',
  STATE_CHANGED: 'game.state-changed',
  WAVE_STARTED: 'wave.started',
  WAVE_CLEARED: 'wave.cleared',
  GAME_OVER: 'game.over',
  VICTORY: 'game.victory',
  PROMPT_CHANGED: 'hud.prompt-changed',
  ANNOUNCED: 'hud.announced',
  /** { beat }: the HUD saw a story moment happen (G62: 'keycard', 'lift', 'bossPhase'); both modes, from PlayerStatus. Sounds listen to it. */
  STORY_BEAT: 'hud.story-beat',
});
