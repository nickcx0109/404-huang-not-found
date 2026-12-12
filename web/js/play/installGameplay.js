import { createLocalSession, createWeaponCatalog } from '../game/createSession.js';
import { CarryOverStore } from '../level/CarryOverStore.js';
import { ObjectiveCarryStore } from '../level/ObjectiveCarryStore.js';
import { ObjectiveViews } from './ObjectiveViews.js';
import { HuangFigure } from './HuangFigure.js';
import { ObjectiveMarkers } from './ObjectiveMarkers.js';
import { standardObjectiveOutlines } from '../views/outline/standardOutlines.js';
import { PauseHud } from '../ui/hud/PauseHud.js';
import { SquadOrderWidget } from '../ui/hud/SquadOrderWidget.js';
import { LocalPauseMenu } from '../ui/hud/pause/LocalPauseMenu.js';
import { MenuHud } from '../ui/hud/MenuHud.js';
import { ContinueScreen } from '../ui/hud/ContinueScreen.js';
import { IntroGate } from '../ui/hud/logic/IntroGate.js';
import { QuietStart } from '../ui/hud/QuietStart.js';
import { ChapterIntermission } from './ChapterIntermission.js';import { ChapterCatalog } from '../level/ChapterCatalog.js';
import { ChapterOpenings } from '../level/ChapterOpenings.js';
import { ChapterTicket } from '../level/ChapterTicket.js';
import { StartShortcut } from '../level/StartShortcut.js';
import { ChapterLauncher } from '../level/ChapterLauncher.js';
import { forgetClearedBlocks } from '../level/installLevelFlow.js';
import { ChapterProgression } from '../level/ChapterProgression.js';
import { ModeSwitch } from '../game/modes/ModeSwitch.js';
import { PageUnloadLifecycle } from './PageUnloadLifecycle.js';
import { LocalMode } from './LocalMode.js';
import { RunStart, RetryStart, ChapterStart, RunStarts } from './RunStarts.js';
import { RunEntrance } from '../game/GameplayLifecycle.js';
import { SoloLobbyScreen } from '../ui/hud/SoloLobbyScreen.js';
import { LocalEnemyViews } from './LocalEnemyViews.js';
import { DamageInfo } from '../entities/DamageInfo.js';
import { EVENTS } from '../game/events.js';
import { CombatPlayer } from '../player/CombatPlayer.js';
import { PlayerCombat } from '../player/PlayerCombat.js';
import { MovementLock } from '../player/MovementLock.js';
import { StaminaCues } from '../player/StaminaCues.js';
import { Sniper } from '../weapons/Sniper.js';
import { AimState } from '../weapons/AimState.js';
import { ScopeView } from '../views/ScopeView.js';
import { Adrenaline } from '../weapons/Adrenaline.js';
import { Bandage } from '../weapons/Bandage.js';
import { AmmoCrateViews } from '../views/pickups/AmmoCrateViews.js';
import { EffectViews } from '../effects/EffectViews.js';
import { BloodSprayViews } from '../effects/BloodSprayViews.js';
import { HitShake } from '../player/HitShake.js';
import { ViewKicks } from '../player/ViewKicks.js';
import { DownedCamera } from '../player/DownedCamera.js';
import { DownedHolster } from '../views/weapons/DownedHolster.js';
import { WeaponPickupViews } from '../views/pickups/WeaponPickupViews.js';
import { SurvivalHud } from '../ui/hud/SurvivalHud.js';
import { FirstPersonWeapon } from '../views/weapons/FirstPersonWeapon.js';
import { ObjectiveBeacon } from '../views/objectives/ObjectiveBeacon.js';
import { installAudio } from '../audio/installAudio.js';
import { LocalSquad } from '../bots/LocalSquad.js';
import { TeammateCarryStore } from '../level/TeammateCarryStore.js';
import { RunStatsStore } from '../level/RunStatsStore.js';
import { GroundCarryStore } from '../level/GroundCarryStore.js';
import { LocalTeammateViews } from './LocalTeammateViews.js';
import { SquadOrderKey } from '../player/SquadOrderKey.js';
import { BoardingStand } from './BoardingStand.js';
import { TrailerGate } from '../cutscenes/logic/TrailerGate.js';

const trailerGate = new TrailerGate();

/**
 * Turns gameplay on (`?play=1`). The page plays in one GameMode at a time (app.modes): LocalMode,
 * the single-player run, unless a server is configured and the player creates or joins a team, in
 * which case OnlineHost switches to OnlineMode and back again when the team is left.
 * Without a server the online code is never loaded.
 */
export async function installGameplay(app) {
  const modes = new ModeSwitch();
  const unbindLanguage = app.i18n.bindSettings(app.settings);
  app.modes = modes;
  let host = null;
  if (app.options.server) {
    const { OnlineHost } = await import('./OnlineHost.js');
    host = new OnlineHost(app, modes);
  }
  // What the player brought from the previous level (installLevelFlow saved it); the first run only.
  let arrival = new CarryOverStore().take(app.level.name);
  // What the AI teammates brought from the previous level (G70b), by seat; also the first run only.
  let mateArrival = new TeammateCarryStore().take(app.level.name);
  // The run's stats from the floors and chapters before (G98); also the first run only.
  let tallyArrival = new RunStatsStore().take(app.level.name);
  // What the previous level's objective carried (the fuel run of chapter 3); also the first run only.
  let objectiveCarry = new ObjectiveCarryStore().take(app.level.name);
  // What lay on the ground of the floors already left (B45); also the first run only.
  let groundArrival = new GroundCarryStore().take(app.level.name);
  // Single player chooses a chapter in the menu. Another chapter is another page, so the choice
  // travels in a ticket: the page that holds it opens on 「點一下開始」 for that chapter.
  const catalog = ChapterCatalog.standard();
  const openings = new ChapterOpenings();
  const tickets = new ChapterTicket(ChapterTicket.tabStore());
  openings.probe(catalog.list());
  app.chapters = {
    catalog, openings, currentLevel: app.level.name, progression: new ChapterProgression(catalog),
    // The cutscene to the next chapter plays on this page when the player wins (ChapterAdvance).
    intermission: ChapterIntermission.inPage(openings),    // 「單人模式」 starts at chapter one; `?chapters=1` (or C five times on the main menu) offers the chapter select.
    selectable: new URLSearchParams(window.location.search).get('chapters') === '1',
    launcher: new ChapterLauncher({
      currentLevel: app.level.name, tickets, openings,
      navigate: url => { window.location.href = url; },
      forget: forgetClearedBlocks,
    }),
  };
  // A ticket comes from the menu or from winning the chapter before (which also carries the player's things): either way
  // the first run opens on the chapter's name and goal.
  // `?start=1` (testing, G100) does the same without the menu: straight to this level's chapter start screen.
  let chosen = StartShortcut.fromSearch(window.location.search).chapterFor(catalog, app.level.name, tickets.take(app.level.name));
  // The title sequence plays once, when the game is opened: not on a debug or automatic run, and
  // not on a page that continues a level, starts a chosen chapter or is about to join a team.
  app.intro = new IntroGate(IntroGate.tabStore(), {
    param: app.options.intro,
    quiet: app.options.debug || app.options.autoplay || Boolean(arrival) || Boolean(chosen) || Boolean(host?.startsOnline()),
  });
  // The floor the person walked in from (installLevelFlow puts them on that exit); the AI teammates join them there.
  const arrivedFrom = new URLSearchParams(window.location.search).get('from');
  // The opening and level changes can navigate to another document within the same run.
  const continuing = Boolean(chosen || arrival || arrivedFrom || host?.continuesOnline());
  if (trailerGate.take({ continuing, autoplay: app.options.autoplay })) {
    const { TrailerScreen } = await import('../cutscenes/TrailerScreen.js');
    await new TrailerScreen(document.body, app.i18n).play();
  }
  const playAlone = () => modes.use(() => {
    const mode = new LocalMode(app, runStarts(app, host, chosen, Boolean(arrival)), arrival, objectiveCarry, arrivedFrom, mateArrival,
      tallyArrival, groundArrival);
    tallyArrival = null;
    groundArrival = null;
    arrival = null;
    mateArrival = null;
    objectiveCarry = null;
    chosen = null;
    return mode;
  });
  host?.onReturn(playAlone);
  playAlone();
  host?.autoJoin();
  // Enter on the result screen restarts, unless the focus is on one of its buttons: that button
  // answers Enter itself (「回到主畫面」 must not restart as well).
  const onRestartKey = event => {
    if (event.defaultPrevented || event.target?.closest?.('button')) return;
    if (!event.repeat && event.code === 'Enter' && app.mode?.canRestart) {
      event.preventDefault();
      app.events.emit(EVENTS.RESTART_REQUESTED);
    }
  };
  window.addEventListener('keydown', onRestartKey);
  new PageUnloadLifecycle(window, () => {
    window.removeEventListener('keydown', onRestartKey);
    modes.unload();
    unbindLanguage();
    app.player.dispose();
    app.quality.dispose();
  });
  if (app.options.debug) installDebug(app, modes);
}

/**
 * How the single-player runs of this visit begin (G108, G111: no start screen and no start line, the level is on screen with its goal line in the
 * corner and the first key or click takes the mouse):
 *   first  the chosen chapter (menu choice, the chapter before won, or `?start=1`) or a level walked into with the
 *          player's things (the floors of chapter 3): the game itself; else the menu;
 *   menu   the main menu (with the team buttons when a server is configured);
 *   retry  「重新開始」: this level again, the mouse asked for at once; a level outside the story keeps its plain start screen.
 * @param {App} app  @param {OnlineHost|null} host  @param {{id: string, number: number}|null} chosen
 * @param {boolean} carried  the player brought what they had from the level before (a level change, not a menu choice)
 */
function runStarts(app, host, chosen, carried) {
  const i18n = app.i18n;
  const menu = new RunStart(host ? host.localRunOptions().lobbyScreen : null);
  const chapterHere = app.chapters?.catalog.ofLevel(app.level.name) ?? null;
  const first = chosen || carried ? new ChapterStart(doc => new QuietStart(doc)) : menu;
  return new RunStarts()
    .register(RunEntrance.FIRST, first)
    .register(RunEntrance.MENU, menu)
    .register(RunEntrance.RETRY, new RetryStart(doc => (chapterHere
      ? new QuietStart(doc) : new SoloLobbyScreen(doc, { i18n }))));
}

/**
 * Builds one single-player run.
 * @param {App} app
 * @param {{lobbyScreen?: (doc: Document) => LobbyScreen, carryOver?: CarryOverState|null,
 *   continueScreen?: (doc: Document) => ContinueScreen, objectiveCarry?: object|null}} [options]
 *   lobbyScreen: start screen supplied by OnlineHost to wire the multiplayer entry; carryOver: what the player brought from the previous level, put on the new player, with
 *   `continueScreen` (「點一下繼續」, or the chapter's own start screen after 「下一章」) instead of the start screen;
 *   objectiveCarry: what the previous level's objective carried, handed to this level's objective;
 *   teammateCarry: what the AI teammates carried (one CarryOverState or null per AI), put on the seated AIs;
 *   grounds: what lay on the ground of the floors already left (a GroundMemory, B45), put back if this is one of them;
 *   leadsOn: whether winning goes straight on to the next chapter's cutscene, with no result screen (G84)
 */
export function createGameplayRun(app, {
  lobbyScreen = null, carryOver = null, continueScreen = doc => new ContinueScreen(doc), objectiveCarry = null, teammateCarry = null, runTally = null,
  grounds = null, leadsOn = () => false,
} = {}) {
  if (document.pointerLockElement) document.exitPointerLock();
  app.player._releaseKeys();
  app.player.enabled = false;
  app.player.spawnAt(app.level.spawns.players[Math.min(app.options.spawn, app.level.spawns.players.length - 1)]);
  app.game = createLocalSession(app.level, {
    controller: app.player,
    collision: app.built.collision,
    events: app.events,
  });
  const ctx = app.game.context;
  const [player] = ctx.players;
  // The AI teammates (G70): seated now, while the session is still in the lobby; none when the setting is 0.
  const squad = new LocalSquad({
    session: app.game, humanSpawn: Math.min(app.options.spawn, app.level.spawns.players.length - 1),
    clock: () => performance.now(), hero: app.settings?.get('soloHero') ?? null,
    botOptions: { skill: app.settings?.get('aiSkill') ?? 'normal' },
  });
  squad.resize(app.settings?.get('aiTeammates') ?? 0);
  if (teammateCarry) {
    const weapons = createWeaponCatalog();
    squad.applyCarry(teammateCarry, id => weapons.create(id));
  }
  const unwatchSquad = app.settings?.onChange('aiTeammates', count => squad.resize(count)) ?? (() => {});
  const unwatchSkill = app.settings?.onChange('aiSkill', name => squad.setSkill(name)) ?? (() => {});
  // The hero chosen on the setup screen, which only shows in the lobby; later changes wait for the next run.
  const unwatchHero = app.settings?.onChange('soloHero', hero => { if (app.game?.state === 'lobby') squad.setHero(hero); }) ?? (() => {});
  // G tells the AI teammates to hold here or follow again, T picks who the next order is for, V sends them where the
  // crosshair points (G81); with none they do nothing.
  const orderKeys = SquadOrderKey.standard(window, app.player, ctx.events, player.id);
  app.squad = squad;
  if (objectiveCarry) app.game.objective.restoreCarry(objectiveCarry, app.game);
  // The result screens count the whole run (G98): go on from the floors and chapters before.
  if (runTally) app.game.continueStats(runTally);
  // A floor walked back to keeps what was taken from it (B45); before the ground views draw anything.
  grounds?.restore(app.game);
  if (carryOver) {
    const catalog = createWeaponCatalog();
    carryOver.applyTo(player, id => catalog.create(id));
    lobbyScreen = continueScreen;
  }
  const { weaponPickups, ammoCrates } = app.game.pickups;
  const pickupViews = new WeaponPickupViews(app.scene, weaponPickups, ctx.events);
  const viewKicks = new ViewKicks(new HitShake(ctx.events, player.id, { rng: ctx.rng }));
  const aim = new AimState({ events: ctx.events, ownerId: player.id, loadout: player.weapons,
    aimMode: () => app.settings?.get('aimMode'),
    canAct: () => app.game.canMove && player.damageable.alive && !player.downed && !player.pinned });
  const scopeView = new ScopeView({ scope: aim, camera: app.camera, doc: document, controller: app.player, weaponView: () => app.overlay });
  app.combat = new PlayerCombat(app.player, app.camera, ctx, player.id, viewKicks, scopeView);
  app.effectViews = EffectViews.standard(app.scene, ctx, ctx.events);
  app.crateViews = new AmmoCrateViews(app.scene, ammoCrates, () => ctx.time);
  const session = app.game;
  app.audio = installAudio({ events: ctx.events, player: app.player, enemies: () => ctx.enemies, playerId: player.id, settings: app.settings,
    teammatePosition: id => squad.poseOf(id), teammates: () => squad.poses(),
    music: { level: app.level.name, menuInLobby: !carryOver, state: () => session.state,
      down: () => player.downed || !player.damageable.alive, cutscene: () => Boolean(app.mode?.cutscenePlaying) } });
  const enemies = new LocalEnemyViews(app.scene, app.style, ctx);
  const blood = new BloodSprayViews(app.scene, ctx.events, { locate: id => ctx.players.find(candidate => candidate.id === id)?.position });
  app.gameViews = [enemies, blood, app.effectViews, app.crateViews, new MovementLock(app.player, app.game, player.id),
    new StaminaCues(app.player, ctx.events, player.id), new LocalTeammateViews(app.scene, ctx.events, player.id, squad), app.audio,
    // Down (or dead), the view lies on the floor looking up at the ceiling (G82).
    new DownedCamera(app.player, () => player.downed || !player.damageable.alive),
    // ... and the weapon in hand sinks out of view, coming back up after a revive (G89).
    new DownedHolster(() => app.overlay, () => player.downed || !player.damageable.alive)];
  // What the level's objective shows in the world (chapter 3: the fuel barrels), if anything.
  const objectiveView = ObjectiveViews.standard(standardObjectiveOutlines()).create(app.level, {
    root: app.built.root, objective: app.game.objective, localId: player.id, scene: app.scene, props: app.propFactory,
    huang: () => new HuangFigure(app.scene),
    locate: id => {
      const mate = ctx.players.find(candidate => candidate.id === id);
      return mate ? { x: mate.position.x, z: mate.position.z, yaw: mate.controller.yaw ?? 0 } : null;
    },
  });
  if (objectiveView) app.gameViews.push(objectiveView);
  // Chapter 3: a sign over the freight lift that shows through walls.
  const objectiveMarker = ObjectiveMarkers.standard().create(app.level, {
    scene: app.scene, objective: app.game.objective, localId: player.id, i18n: app.i18n,
    position: () => app.player,
  });
  if (objectiveMarker) app.gameViews.push(objectiveMarker);
  // Chapter 1's jeep: a pulsing blue edge like a weapon on the ground, and 「按 E 上車」 beside it.
  const beacon = ObjectiveBeacon.create(app.scene, {
    events: ctx.events, objective: session.objective, level: ctx.level, props: app.propFactory,
    // Not while E would revive a downed teammate instead (BoardingStand).
    locate: BoardingStand.local(session, player),
  });
  if (beacon) app.gameViews.push(beacon);
  // Built only when this run opens with the menu: taking the intro is a one-time thing.
  const menuOptions = () => ({
    settings: app.settings, qualityOverride: app.options.quality, i18n: app.i18n, profile: app.profile,
    intro: app.intro?.take() ?? false, chapters: app.chapters ?? null,
    soloSquad: app.settings ? { settings: app.settings } : null,
  });
  app.hud = SurvivalHud.standard(document.body, ctx.events, player.id, {
    i18n: app.i18n, leadsOn,
    lobby: lobbyScreen?.(document) ?? new MenuHud(document, null, menuOptions()),
    extra: [new PauseHud(document, app.settings, app.options.quality, { i18n: app.i18n, menu: new LocalPauseMenu() }),
      new SquadOrderWidget(document, { i18n: app.i18n })],
  });
  app.hud.onStartClick(() => app.player.requestLock());
  app.hud.updateGame(0, app.game, true);
  app.hud.setStartVisible(true);
  let disposed = false;
  // The weapon in the player's hands, drawn over the scene once its models are ready.
  const held = FirstPersonWeapon.create(app, ctx, player).then(weapon => {
    if (disposed) {
      weapon?.dispose();
      return null;
    }
    app.overlay = weapon;
    if (app.options.debug && weapon) window.__weaponView = weapon.debugHandle();
    return weapon;
  }).catch(err => {
    console.warn('[weapons] first-person weapon unavailable: ' + err.message);
    return null;
  });
  app.gameplayReady = held;
  const finish = () => {
    app.player.enabled = false;
    app.hud.setStartVisible(false);
    if (document.pointerLockElement) document.exitPointerLock();
    app.hud.updateGame(0, app.game, true);
  };
  const subscriptions = [ctx.events.on(EVENTS.GAME_OVER, finish), ctx.events.on(EVENTS.VICTORY, finish)];
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    for (const unsubscribe of subscriptions) unsubscribe();
    app.overlay?.dispose();
    app.overlay = null;
    if (app.options.debug) delete window.__weaponView;
    pickupViews.dispose();
    for (const view of app.gameViews) view.dispose();
    app.gameViews = [];
    app.combat.dispose();
    unwatchSquad();
    unwatchHero();
    unwatchSkill();
    for (const key of orderKeys) key.dispose();
    squad.dispose();
    app.squad = null;
    session.dispose();
    app.hud.dispose();
  };
  return { session, dispose, squad };
}

function installDebug(app, modes) {
  const refresh = () => {
    app.hud.updateGame(0, app.game);
    app._render(0);
  };
  window.__gameDebug = Object.freeze({
    ready: () => app.gameplayReady,
    start: () => { app.game.start(); app.game.update(0); refresh(); },
    restart: () => { modes.current.restart(); refresh(); },
    spawnEnemy: (type, x, z) => {
      const enemy = app.game.spawnEnemy(type, { x, z });
      refresh();
      return enemy.id;
    },
    setTeammates: count => app.settings.set('aiTeammates', count),
    squad: () => ({ ids: app.squad?.ids ?? [], stats: app.squad?.stats ?? null,
      poses: app.squad?.poses().map(pose => ({ ...pose })) ?? [] }),
    spawnTeammate: () => {
      const ctx = app.game.context;
      const local = ctx.players[0];
      const mate = new CombatPlayer('debug-mate-' + ctx.players.length,
        { x: local.position.x + 1, z: local.position.z }, ctx.events);
      mate.name = 'DEBUG MATE';
      ctx.players.push(mate);
      refresh();
      return mate.id;
    },
    damagePlayer: (id, amount) => {
      const player = app.game.playerById(id);
      player.damageable.takeDamage(new DamageInfo({ amount, sourceId: 'debug', targetId: id }));
      refresh();
    },
    giveSniper: () => {
      app.game.context.players[0].weapons.equip(new Sniper());
      refresh();
    },
    switchWeapon: index => {
      app.events.emit(EVENTS.SWITCH_REQUESTED, { ownerId: app.game.context.players[0].id, index });
      refresh();
    },
    giveAdrenaline: () => {
      app.game.context.players[0].weapons.equip(new Adrenaline());
      refresh();
    },
    giveBandage: id => {
      app.game.playerById(id).weapons.add(new Bandage());
      refresh();
    },
    holdRevive: (holding, ownerId = app.game.context.players[0].id) => app.game.revives.hold(ownerId, holding),
    moveTeammate: (id, x, z) => {
      const mate = app.game.playerById(id);
      mate.controller.x = mate.position.x = x;
      mate.controller.z = mate.position.z = z;
    },
    kill: (id = app.game.context.players[0].id) => {
      const player = app.game.playerById(id);
      player.damageable.takeDamage(new DamageInfo({ amount: player.damageable.maxHealth,
        sourceId: 'debug', targetId: player.id }));
      app.game.update(0);
      refresh();
    },
    win: () => { const won = app.game.win(); refresh(); return won; },
    snapshot: () => {
      const ctx = app.game.context;
      return { state: app.game.state, wave: app.game.wave, kills: app.game.kills,
        players: ctx.players.map(player => ({ id: player.id, downed: player.downed, health: player.damageable.health })),
        speedMultiplier: app.player.speedMultiplier,
        reloadRate: ctx.players[0].effects.multiplier('reloadRate', ctx.time),
        reloadEndsAt: ctx.players[0].weapons.current?.reloadEndsAt,
        time: ctx.time, health: ctx.players[0].damageable.health,
        ammo: ctx.players[0].weapons.current.ammo,
        inventory: ctx.players[0].weapons.weapons.map(weapon => weapon?.id ?? null),
        objective: app.game.objective.status?.seconds ?? null,
        sceneChildren: app.scene.children.length,
        listeners: Array.from(ctx.events._listeners.values()).reduce((total, entries) => total + entries.size, 0),
        enemies: ctx.enemies.map(enemy => ({ id: enemy.id, type: enemy.type, health: enemy.damageable.health,
          x: enemy.position.x, z: enemy.position.z, pose: enemy.pose || null })),
        pinned: ctx.players[0].pinned };
    },
    aimAt: id => {
      const ctx = app.game.context;
      const enemy = ctx.enemies.find(candidate => candidate.id === id);
      if (!enemy) return false;
      const dx = enemy.position.x - app.player.x;
      const dz = enemy.position.z - app.player.z;
      const pitch = Math.atan2(enemy.position.y + enemy.headHeight + 0.2 - app.player.options.eyeHeight, Math.hypot(dx, dz));
      app.player.setLook(Math.atan2(-dx, -dz), pitch);
      app.player._syncCamera();
      app.combat.updateAim();
      return true;
    },
    fire: () => {
      app.combat.updateAim();
      const ctx = app.game.context;
      ctx.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: ctx.players[0].id });
    },
    reload: () => app.events.emit(EVENTS.RELOAD_REQUESTED, { ownerId: app.game.context.players[0].id }),
    advance: seconds => {
      if (!Number.isFinite(seconds) || seconds < 0 || seconds > 120) throw new RangeError('Debug advance is limited to 120 seconds');
      const steps = Math.ceil(seconds / 0.05);
      for (let index = 0; index < steps; index++) {
        app.combat.updateAim();
        app.game.update(Math.min(0.05, seconds - index * 0.05));
      }
      app.hud.updateGame(0, app.game, true);
      app._render(0);
    },
  });
}
