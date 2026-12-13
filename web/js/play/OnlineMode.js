import { LevelFlowMirror } from '../net/LevelFlowMirror.js';
import { GameMode } from '../game/modes/GameMode.js';
import { EVENTS } from '../game/events.js';
import { SnapshotBuffer } from '../net/SnapshotBuffer.js';
import { InputSender } from '../net/InputSender.js';
import { PoseReconciler } from '../net/PoseReconciler.js';
import { FireCadence } from '../net/FireCadence.js';
import { WeaponSpecs } from '../net/WeaponSpecs.js';
import { RemoteLoadout } from '../net/RemoteLoadout.js';
import { NetworkedSession } from '../net/NetworkedSession.js';
import { EntityStandIns } from '../net/EntityStandIns.js';
import { NetEventTranslator } from '../net/NetEventTranslator.js';
import { OnlineSwingHits } from '../net/OnlineSwingHits.js';
import { ActionForwarder } from '../net/ActionForwarder.js';
import { PickupMirror } from '../net/PickupMirror.js';
import { AmmoCrateMirror } from '../net/AmmoCrateMirror.js';
import { ObjectiveViews } from './ObjectiveViews.js';
import { HuangFigure } from './HuangFigure.js';
import { ObjectiveMarkers } from './ObjectiveMarkers.js';
import { standardObjectiveOutlines } from '../views/outline/standardOutlines.js';
import { EffectMirror } from '../net/EffectMirror.js';
import { createWeaponCatalog } from '../game/createSession.js';
import { AmmoCrateViews } from '../views/pickups/AmmoCrateViews.js';
import { WeaponPickupViews } from '../views/pickups/WeaponPickupViews.js';
import { VfxEffectViews } from '../effects/vfx/VfxEffectViews.js';
import { BloodSprayViews } from '../effects/BloodSprayViews.js';
import { ObjectiveBeacon } from '../views/objectives/ObjectiveBeacon.js';
import { BoardingStand } from './BoardingStand.js';
import { Objectives } from '../game/objectives/Objectives.js';
import { PlayerCombat } from '../player/PlayerCombat.js';
import { AimState } from '../weapons/AimState.js';
import { ScopeView } from '../views/ScopeView.js';
import { StaminaCues } from '../player/StaminaCues.js';
import { HitShake } from '../player/HitShake.js';
import { ViewKicks } from '../player/ViewKicks.js';
import { DownedCamera } from '../player/DownedCamera.js';
import { LyingLook } from '../player/LyingLook.js';
import { shownLook } from '../player/ShownLook.js';
import { DownedHolster } from '../views/weapons/DownedHolster.js';
import { SurvivalHud } from '../ui/hud/SurvivalHud.js';
import { SnapshotStatus } from '../ui/hud/SnapshotStatus.js';
import { StartCountdownWidget } from '../ui/hud/StartCountdownWidget.js';
import { OnlineCrosshair } from '../ui/hud/OnlineCrosshair.js';
import { TeamRoomScreen } from '../ui/hud/TeamRoomScreen.js';
import { ReadyRoomScreen } from '../ui/hud/ReadyRoomScreen.js';
import { HeroSelectScreen } from '../ui/hud/HeroSelectScreen.js';
import { OnlineEntry } from './OnlineEntry.js';
import { PauseHud } from '../ui/hud/PauseHud.js';
import { SquadOrderWidget } from '../ui/hud/SquadOrderWidget.js';
import { SquadOrderKey } from '../player/SquadOrderKey.js';
import { OnlinePauseMenu } from '../ui/hud/pause/OnlinePauseMenu.js';
import { ConnectionScreen } from '../ui/hud/ConnectionScreen.js';
import { FirstPersonWeapon } from '../views/weapons/FirstPersonWeapon.js';
import { installAudio } from '../audio/installAudio.js';
import { NeverPausePolicy } from '../audio/NeverPausePolicy.js';
import { RemoteEnemyViews } from './RemoteEnemyViews.js';
import { RemotePlayerViews } from './RemotePlayerViews.js';
import { RoomLevelNavigation } from './RoomLevelNavigation.js';
import { OnlineScreening } from './OnlineScreening.js';

/** Error codes after which the team room is back to waiting for start (NETWORK.md). */
const START_REFUSALS = new Set(['start-failed', 'not-host']);

/**
 * Online play: the server runs the GameSession; this page only predicts its own player's
 * movement and draws what the snapshots say.
 *
 * Every frame the PlayerController walks as in single player (the camera never waits for the
 * network); InputSender sends the pose 30 times a second and PoseReconciler moves the player
 * back when the server disagrees by more than 1 m. Clicks and keys still go through
 * PlayerCombat's *_REQUESTED events, which ActionForwarder turns into `action` messages (and
 * plays a gun's shot at once). Everyone else is drawn from SnapshotBuffer 100 ms in the past;
 * server events are republished on the page's bus by NetEventTranslator, so the sounds, HUD
 * widgets and effects of single player react unchanged. The HUD reads a SnapshotStatus.
 *
 * The result screen's 「重新開始」 (or Enter) asks the server to regroup: once it answers with the
 * room in state `regroup`, `onRegroup` hands the client to a fresh OnlineMode, which shows the
 * team room with everyone's 「準備」 button; the server starts the level over when all are ready.
 * 「回到主畫面」 leaves the team and `onLeave` puts the single-player menu back.
 *
 * No level shows a start screen: the first key or click (not Esc) takes the mouse (OnlineEntry, G121).
 */
export class OnlineMode extends GameMode {
  /**
   * @param {App} app
   * @param {{client: NetClient, room: object, onLeave: (notice?: string) => void,
   *   initialLook?: {yaw: number, pitch: number},
   *   keepMouse?: boolean,
   *   onRoom?: (room: object) => void, onRenamed?: (room: object, look: object|null) => void,
   *   onLevel?: (room: object) => void, onRegroup?: (room: object) => void}} options  `onRenamed`
   *   builds a new OnlineMode on the same client when the server gives this page another player id
   *   (a rejoin into a different slot); `onRegroup` does the same when the team regroups after a lost game;
   *   `keepMouse` is set by the rename hand-off: a locked mouse stays locked
   */
  constructor(app, { client, room, onLeave, initialLook = null, keepMouse = false, onRoom = null, onRenamed = null, onLevel = null, onRegroup = null }) {
    super();
    this.app = app;
    this.client = client;
    this.onLeave = onLeave;
    this.onRoom = onRoom;
    this.onRenamed = onRenamed;
    this.onLevel = onLevel;
    this.onRegroup = onRegroup;
    /** True once this page asked to regroup and waits for the server's room. */
    this.regrouping = false;
    this.flowMirror = app.flow ? new LevelFlowMirror(app.level, app.built.collision, app.built.root) : null;
    this.flowHeld = false;
    this.flowHeartbeat = 0;
    this.disposed = false;
    this.left = false;
    /** True once the client was passed on to a new OnlineMode: disposing must not leave the team. */
    this.handedOff = false;
    /** True when torn down by a page unload / reload: drop the socket without sending `leave`. */
    this._unloading = false;
    const id = room.you;
    this.playerId = id;
    const events = app.events;
    const now = () => performance.now() / 1000;
    this.now = now;
    this.view = new NetworkedSession({ you: id, room });
    /** The chapter's opening, while the room watches it. */
    this.screening = new OnlineScreening({ client, i18n: app.i18n });
    this.buffer = new SnapshotBuffer({ delay: 100 });
    this.reconciler = new PoseReconciler({ threshold: 1 });
    this.awaitingInitialAim = initialLook === null;
    this.cadence = new FireCadence();
    this.specs = WeaponSpecs.standard();
    this.loadout = new RemoteLoadout(this.specs);
    this.standIns = EntityStandIns.standard();
    this.inputs = new InputSender({ client, now: () => performance.now() });

    const player = app.player;
    const keptMouse = keepMouse && Boolean(document.pointerLockElement) && this.view.canMove;
    if (!keptMouse && document.pointerLockElement) document.exitPointerLock();
    player._releaseKeys();
    player.speedMultiplier = 1;
    const spawns = app.level.spawns.players;
    player.spawnAt(spawns[Math.min(NetworkedSession.slotOf(id), spawns.length - 1)]);
    if (initialLook) {
      player.setLook(initialLook.yaw, initialLook.pitch);
      player._syncCamera();
    }
    app.game = null;

    const mode = this;
    // The small part of a GameContext that PlayerCombat, WeaponTrigger and FirstPersonWeapon read.
    this.ctx = {
      events,
      aim: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: -1 } },
      players: [{ id, weapons: this.loadout, get downed() { return mode.view.local?.downed; } }],
      session: { disposed: false, revives: { hold: (ownerId, holding) => mode.forwarder?.revive(holding) } },
      get time() { return now(); },
    };

    /** What the server's events about our own weapon change in the prediction, by event name. */
    this._ownHandlers = new Map([
      [EVENTS.WEAPON_FIRED, (detail, time) => {
        if (this.specs.get(detail.weaponId).windupSeconds > 0) this.loadout.finishWindup(detail.weaponId);
        else this.cadence.confirm(time);
      }],
      [EVENTS.WEAPON_RELOAD_STARTED, (detail, time) => this.loadout.startReload(detail.weaponId, detail.duration, time)],
      [EVENTS.WEAPON_RELOADED, detail => this.loadout.finishReload(detail.weaponId)],
    ]);
    this.translator = new NetEventTranslator(events, this.standIns, id, {
      isPredicted: weaponId => this.specs.get(weaponId).predicted,
      onOwnEvent: (name, detail) => this._ownEvent(name, detail),
    });
    this.swingHits = new OnlineSwingHits(events, id);
    const aim = new AimState({ events, ownerId: id, loadout: this.loadout,
      canAct: () => this.view.canUseWeapon(this.loadout.current?.spec), aimMode: () => app.settings?.get('aimMode') });
    this.forwarder = new ActionForwarder({ events, client, ownerId: id, loadout: this.loadout, cadence: this.cadence,
      view: this.view, now, beforeAction: () => this._sendPose(true),
      onSwitch: () => { if (aim.aimedWeapon) aim.cancel(); } });
    const viewKicks = new ViewKicks(new HitShake(events, id));
    const scopeView = new ScopeView({ scope: aim, camera: app.camera, doc: document, controller: player, weaponView: () => app.overlay });
    this.combat = new PlayerCombat(player, app.camera, this.ctx, id, viewKicks, scopeView);
    app.combat = this.combat;

    // Views.
    const catalog = createWeaponCatalog();
    this.pickups = PickupMirror.fromLevel(app.level, catalog);
    this.pickupViews = new WeaponPickupViews(app.scene, this.pickups, events);
    this.crates = AmmoCrateMirror.fromLevel(app.level);
    this.crateViews = new AmmoCrateViews(app.scene, this.crates, now);
    this.effects = new EffectMirror();
    this.effectViews = VfxEffectViews.standard(app.scene, this.effects, events, app.renderer, app.camera);
    // Blood is drawn from the relayed entity.damaged, each browser on its own; shooters are found among the snapshot's players.
    this.bloodViews = new BloodSprayViews(app.scene, events, { locate: shooter => this.standIns.player(shooter).position });
    // What the level's objective shows in the world (chapter 3: the fuel barrels); the snapshots say what happened to it.
    this.objectiveView = ObjectiveViews.standard(standardObjectiveOutlines()).create(app.level, {
      root: app.built.root, objective: null, localId: id, scene: app.scene, props: app.propFactory,
      huang: () => new HuangFigure(app.scene),
      locate: playerId => this.view.sampled?.players.find(p => p.id === playerId) ?? null,
    });
    // Chapter 3: a sign over the freight lift that shows through walls, following the server's barrels.
    this.objectiveMarker = ObjectiveMarkers.standard().create(app.level, {
      scene: app.scene, objective: null, localId: id, i18n: app.i18n, position: () => app.player,
    });
    // The server's objective decides; this copy only knows where its beacon is and when to offer E.
    const standing = { position: { x: 0, z: 0 }, damageable: { alive: true }, downed: false };
    const guide = Objectives.standard().create(app.level.objective, app.level);
    this.beacon = ObjectiveBeacon.create(app.scene, {
      events, objective: guide, level: app.level, props: app.propFactory,
      locate: () => {
        // Not while the server offers a revive on E instead (BoardingStand).
        if (!this.view.canAct || BoardingStand.revivesFirst(this.view.local)) return null;
        standing.position.x = app.player.x;
        standing.position.z = app.player.z;
        return standing;
      },
    });
    this.enemyViews = new RemoteEnemyViews(app.scene, app.style, { events });
    this.playerViews = new RemotePlayerViews(app.scene, events, id, playerId => this.view.nameOf(playerId), { players: room.players });
    this.audio = installAudio({ events, player, enemies: () => this.standIns.living, playerId: id, settings: app.settings,
      pausePolicy: new NeverPausePolicy(), // online never pauses, so Esc must not silence it
      teammatePosition: ownerId => this.view.connection === 'open'
        && this.view.room?.players.some(p => p.id === ownerId && !p.away)
        ? this.view.sampled?.players.find(p => p.id === ownerId) ?? null : null,
      teammates: () => this.view.connection === 'open' ? this.view.sampled?.players ?? [] : [],
      music: { level: app.level.name, state: () => this.view.state, cutscene: () => this.screening.running,
        down: () => { const me = this.view.local; return Boolean(me && (me.downed || !me.alive)); } } });
    app.gameViews = [];
    this.staminaCues = new StaminaCues(player, events, id);
    // Down (or dead) as the server says, our own view lies on the floor looking up at the ceiling (G82).
    const downed = () => { const me = this.view.local; return Boolean(me && (me.downed || !me.alive)); };
    // Held to the ground by a Pouncer it lies the same way, but the mouse may turn all the way round to it.
    const lying = new LyingLook({ downed, pinned: () => Boolean(this.view.local?.pinned) });
    this.downedCamera = new DownedCamera(player, () => lying.lying, undefined, () => lying.range);
    // ... and the weapon in hand sinks out of view, coming back up after a revive (G89).
    this.downedHolster = new DownedHolster(() => app.overlay, downed);

    // HUD.
    const status = new SnapshotStatus(player, {
      predictedAmmo: ammo => this.cadence.predictedAmmo(ammo, now()),
      get reloading() { return Boolean(mode.loadout.current?.reloading); },
      specOf: weaponId => this.specs.get(weaponId),
    }, guide.hintTarget(app.level), app.level);
    status.cornerGoalKey = guide.cornerGoal;
    this.teamScreen = new TeamRoomScreen(document, { i18n: app.i18n });
    this.heroScreen = new HeroSelectScreen(document, { i18n: app.i18n });
    this.readyScreen = new ReadyRoomScreen(document, { i18n: app.i18n });
    this.connectionScreen = new ConnectionScreen(document, { i18n: app.i18n });
    this.hud = SurvivalHud.compose(new SurvivalHud(document.body, events, id, status, { i18n: app.i18n }), {
      lobby: this.teamScreen, crosshair: new OnlineCrosshair(document),
      extra: [this.heroScreen, this.readyScreen, new PauseHud(document, app.settings, app.options.quality, { i18n: app.i18n, menu: new OnlinePauseMenu() }), this.connectionScreen],
    });
    // The first seconds of a run bring no zombies (server StartGrace); this shows how many are left.
    this.hud.add(new StartCountdownWidget(document, { i18n: app.i18n }));
    // G tells the room's AI teammates to hold here or follow again (G79); the snapshots say what they were told.
    this.hud.add(new SquadOrderWidget(document, { i18n: app.i18n }));
    this.orderKey = new SquadOrderKey(window, player, events, id);
    app.hud = this.hud;
    this.hud.onStartClick(() => player.requestLock());
    // No start screen on any level: the first key or click takes the mouse (G121).
    this.entry = new OnlineEntry(window, { canEnter: () => this.view.canMove && this.view.connection === 'open', lock: () => player.requestLock() });
    // No pointerlockchange fires for a kept lock, so App never calls start(); marking the entry keeps the pause menu working.
    if (keptMouse) this.entry.enter();
    this.teamScreen.onStart(() => this.startGame());
    this.teamScreen.onLeave(() => this.leave());
    this.teamScreen.onAddBot(() => this.addBot());
    this.teamScreen.onRemoveBot(id => this.removeBot(id));
    this.teamScreen.onSkill(skill => this.setBotSkill(skill));
    this.teamScreen.onStartLevel(level => this.setStartLevel(level));
    this.heroScreen.onPick(hero => this.pickHero(hero));
    this.heroScreen.onUnpick(() => this.unpickHero());
    this.heroScreen.onWant(hero => this.client.hover(hero));
    this.heroScreen.onForce(() => this.startGame());
    this.heroScreen.onLeave(() => this.leave());
    this.readyScreen.onReady(ready => this.setReady(ready));
    this.readyScreen.onLeave(() => this.leave());
    this.connectionScreen.onLeave(() => this.leave());
    this.hud.updateGame(0, this.view);
    this.hud.setStartVisible(false);
    this._state = this.view.state;

    const held = FirstPersonWeapon.create(app, this.ctx, this.ctx.players[0]).then(weapon => {
      if (this.disposed) {
        weapon?.dispose();
        return null;
      }
      app.overlay = weapon;
      return weapon;
    }).catch(error => {
      console.warn('[weapons] first-person weapon unavailable: ' + error.message);
      return null;
    });
    app.gameplayReady = held;

    this._unsubscribe = [
      client.on('snapshot', snapshot => this._snapshot(snapshot)),
      client.on('event', message => this.translator.translate(message.name, message.detail)),
      client.on('room', message => this._room(message)),
      client.on('error', message => this._error(message.code)),
      client.on('state', state => this._connection(state)),
      events.on(EVENTS.RESTART_REQUESTED, () => this.regroup()),
      events.on(EVENTS.MENU_REQUESTED, () => this.leave()),
    ];
    if (app.options.debug) this._installDebug();
    // A page that comes back to a team in the middle of the opening watches it too.
    this.screening.sync(room);
  }

  get canMove() {
    return this.view.canMove;
  }

  get canRestart() {
    return this.view.canRestart;
  }

  /**
   * The team room's start button, shown to the host only (the server refuses anyone else); on
   * the hero select it begins the game without waiting for the undecided.
   * The mouse stays free: the team may have heroes to choose first, and once the game runs every
   * player gets the click that takes the mouse (_stateChanged).
   */
  startGame() {
    if (!this.view.isHost) return;
    this.view.notice = null;
    if (this.client.start()) this.view.starting = true;
  }

  /** The team room's 「新增 AI 隊友」, the host's only: the server answers everyone with the new roster. */
  addBot() {
    if (!this.view.isHost) return;
    this.view.notice = null;
    this.client.addBot();
  }

  /** 「移除」 on an AI seat of the team room, the host's only. */
  removeBot(id) {
    if (!this.view.isHost) return;
    this.view.notice = null;
    this.client.removeBot(id);
  }

  /** The team room's AI skill buttons, the host's only (G80): the server answers everyone with the new `room.botSkill`. */
  setBotSkill(skill) {
    if (!this.view.isHost) return;
    this.view.notice = null;
    this.client.setBotSkill(skill);
  }

  /** The room keeps the chosen start; its acknowledgement updates everyone's selector. */
  setStartLevel(level) {
    if (!this.view.isHost) return;
    this.view.notice = null;
    this.client.setStartLevel(level);
  }

  /** A hero card was pressed: ask the server, which answers everyone with the new roster. */
  pickHero(hero) {
    this.view.notice = null;
    this.client.pick(hero);
  }

  /** The player pressed their own hero again: give it back. */
  unpickHero() {
    this.view.notice = null;
    this.client.unpick();
  }

  /**
   * 「重新開始」 on the result screen: ask the server to bring the team back to its room. A
   * connection that is gone cannot regroup, so the page leaves the team instead.
   */
  regroup() {
    if (this.regrouping || this.left) return;
    if (!this.onRegroup || !this.client.regroup()) {
      this.leave();
      return;
    }
    this.regrouping = true;
  }

  /** The 「準備」 button: tell the server this player is ready to play again, or not any more. */
  setReady(ready) {
    this.view.notice = null;
    this.client.ready(ready);
  }

  /** Leaves the team and goes back to the single-player start screen. */
  leave(notice = null) {
    if (this.left) return;
    this.left = true;
    this.client.leave();
    this.onLeave?.(notice);
  }

  frame(dt, locked) {
    const app = this.app;
    const view = this.view;
    const sample = this.buffer.sample(this.buffer.renderTime(this.client.clock.now()));
    view.setSampled(sample);
    if (sample) {
      this.standIns.updateEnemies(sample.enemies);
      this.standIns.updatePlayers(sample.players);
    }
    app.player.rooted = view.rooted;
    app.player.speedMultiplier = view.speed;
    if (this.reconciler.placed && view.canMove && view.connection === 'open') this._sendPose(false);
    this.combat.update(dt);
    this.downedCamera.update(dt);
    this.downedHolster.update(dt);
    this.enemyViews.update(sample?.enemies, dt);
    this.playerViews.update(dt, sample?.players);
    this.crateViews.update(dt);
    this.objectiveView?.update(dt);
    this.objectiveMarker?.update(dt);
    this.effects.apply(sample?.effects);
    this.effectViews.update(dt);
    this.bloodViews.update(dt);
    this.beacon?.update(dt);
    this.audio.update(dt);
    this.hud.updateGame(dt, view);
    const state = view.state;
    if (state !== this._state) this._stateChanged(this._state, state);
  }

  levelFlowReady() {
    this.flowMirror ??= new LevelFlowMirror(this.app.level, this.app.built.collision, this.app.built.root);
  }

  /** E is a heartbeat; the server determines range, progress and the destination. */
  updateLevelFlow(dt, holding) {
    const next = Boolean(holding && this.view.canAct);
    this.flowHeartbeat += dt;
    if (next !== this.flowHeld || (next && this.flowHeartbeat >= 0.1)) {
      this._sendPose(true);
      this.client.action('interact', { holding: next });
      this.flowHeld = next;
      this.flowHeartbeat = 0;
    }
  }

  /** Online the level's exits and obstacles stay put: the server's game decides. */
  blocksLevelFlow() {
    return true;
  }

  /** App calls this each time the mouse gets locked: the player is in. */
  start() {
    this.entry.enter();
  }

  _stateChanged(before, state) {
    this._state = state;
    const app = this.app;
    if (this.view.canRestart) {
      // Game over or victory: free the mouse for the result screen, as in single player.
      app.player.enabled = false;
      if (document.pointerLockElement) document.exitPointerLock();
      this.hud.setStartVisible(false);
      return;
    }
    // The game began (maybe started by a teammate). Before the player's first key or click no panel is shown
    // (OnlineEntry takes the mouse); after it, a released mouse opens the pause menu. Never over a cutscene.
    this.hud.setStartVisible(state !== 'cutscene' && this.entry.entered && !app.player.locked);
  }

  /**
   * The prompt for the snapshot's `flow`: travelling at an open exit, clearing a block (with its line), or,
   * for a block the server says is locked (`note`), why it cannot be cleared yet.
   */
  static flowPrompt(flow) {
    const id = 'online-level-flow';
    if (typeof flow.note === 'string') return { id, key: flow.note, progress: null };
    return { id, key: flow.kind === 'exit' ? 'prompt.travel' : 'prompt.clearWay', progress: flow.progress };
  }

  _snapshot(snapshot) {
    if (snapshot.level && snapshot.level !== this.app.options.level) return;
    this.buffer.push(snapshot); // duplicates and very late ones are refused by the buffer itself
    if (!this.view.applySnapshot(snapshot)) return;
    this.flowMirror?.apply(snapshot.cleared);
    this.app.events.emit(EVENTS.PROMPT_CHANGED, snapshot.flow
      ? OnlineMode.flowPrompt(snapshot.flow)
      : { id: 'online-level-flow', text: null });
    const changed = this.pickups.apply(snapshot.pickups);
    for (const pickupId of changed) this.pickupViews.refresh(pickupId);
    this.crates.apply(snapshot.crates);
    this.objectiveView?.applySnapshot(snapshot);
    this.objectiveMarker?.applySnapshot(snapshot);
    const me = this.view.local;
    if (!me) return;
    const player = this.app.player;
    const offset = this.reconciler.reconcile(me, snapshot.ack, { x: player.x, y: player.y, z: player.z },
      this.client.inputSeq);
    if (offset) {
      player.x += offset.x;
      player.z += offset.z;
      player.velocityX = 0;
      player.velocityZ = 0;
      // Only a fresh mode waiting at its spawn takes the server's aim. A reconnect
      // resets positional placement, and the last acknowledged angles can lag behind.
      if (offset.first && this.awaitingInitialAim) {
        if (!player.locked) player.setLook(me.yaw, me.pitch);
        this.awaitingInitialAim = false;
      }
      player._syncCamera();
      this.inputs.reset();
    }
    if (this.loadout.apply(me, this.now())) this.cadence.reset();
  }

  _ownEvent(name, detail) {
    this.view.applyEvent(name, detail);
    this._ownHandlers.get(name)?.(detail, this.now());
  }

  _room(room) {
    this.onRoom?.(room);
    if (this.onLevel && RoomLevelNavigation.required(room, this.app.options.level)) {
      this.screening.stop();
      this.handedOff = true;
      this.onLevel(room);
      return;
    }
    if (this.regrouping && room.state === 'regroup') {
      // Our 「重新開始」 was heard: the team room with the ready buttons is a new mode.
      this.handedOff = true;
      this.onRegroup(room);
      return;
    }
    const renamed = this.view.applyRoom(room);
    this.screening.sync(room);
    if (!this.view.latest) this.playerViews.setRoster(room.players);
    if (this.view.connection === 'reconnecting') {
      // Back in the seat after a dropped connection: the server restarted our input acks and
      // kept the player where they stood, so let the next snapshot place us and send at once.
      this.audio.resetTeammateLoops();
      this.view.resumeConnection(this.buffer);
      this.reconciler.reset();
      this.inputs.reset();
    }
    if (renamed && this.onRenamed) {
      // Everything here was built for the old id (HUD, sounds, recoil, combat): hand the client,
      // still in the team, to a fresh mode instead of patching each part.
      this.handedOff = true;
      const { yaw, pitch } = this.app.player;
      this.onRenamed(room, this.awaitingInitialAim ? null : { yaw, pitch });
    }
  }

  _error(code) {
    if (this.regrouping) {
      // The server would not regroup (the game had not ended there): leave rather than wait.
      this.regrouping = false;
      this.leave(code);
      return;
    }
    if (this.view.connection === 'reconnecting') {
      // The automatic rejoin was refused (the room is gone or the game went on without us).
      this.view.connection = 'lost';
      this.view.notice = code;
      this.screening.stop();
      this.client.disconnect();
      return;
    }
    if (START_REFUSALS.has(code)) this.view.starting = false;
    this.view.notice = code;
  }

  _connection(state) {
    this.netState = { state, time: Math.round(performance.now()) };
    window.__lockLog?.note('netstate', { netEvent: state });
    if (this.left) return;
    if (state === 'reconnecting') {
      this.view.connection = 'reconnecting';
      this.forwarder.reviving = false;
    } else if (state === 'closed' && this.view.connection !== 'lost') {
      this.view.connection = 'lost';
      this.view.notice = this.view.notice ?? 'connection-lost';
      this.screening.stop();
    }
    // A dropped connection that is being re-opened keeps the mouse (input is held back meanwhile, see frame()):
    // freeing it would leave the player at a silent unlocked screen. Only a connection that is gone frees it.
    if (this.view.connection === 'lost' && document.pointerLockElement) document.exitPointerLock();
  }

  /** Sends the current pose: throttled every frame, or at once before an action. */
  _sendPose(force) {
    if (!this.reconciler.placed) return;
    const player = this.app.player;
    // Lying down, the crosshair is where the shown view looks, so the server aims the shot that way too.
    const look = shownLook(player);
    const pose = { x: player.x, y: player.y, z: player.z, yaw: look.yaw, pitch: look.pitch, sprint: player.sprinting };
    const sent = force ? this.client.sendInput(pose) : this.inputs.update(pose);
    if (sent) this.reconciler.record(this.client.inputSeq, pose);
  }

  _installDebug() {
    window.__netDebug = Object.freeze({
      state: () => ({
        state: this.view.state, you: this.playerId, code: this.view.room?.code ?? null,
        connection: this.view.connection, notice: this.view.notice,
        players: (this.view.latest?.players ?? []).map(p => ({ id: p.id, x: p.x, z: p.z, health: p.health, weapon: p.weapon, ammo: p.ammo })),
        enemies: this.view.sampled?.enemies.filter(e => e.state !== 'dead').length ?? 0,
        enemyViews: this.enemyViews.views.size,
        remotePlayers: [...this.playerViews.views.keys()],
        local: { x: this.app.player.x, z: this.app.player.z },
        hud: { health: this.hud.status.health, ammo: this.hud.status.ammo, wave: this.hud.status.wave,
          kills: this.hud.status.kills, mates: this.hud.status.mates.map(m => m.name) },
        inputsSent: this.client.inputSeq, actionsSent: this.client.actionSeq,
        lights: this.app.stats.lights,
      }),
      start: () => this.startGame(),
      addBot: () => this.addBot(),
      removeBot: id => this.removeBot(id),
      botSkill: skill => this.setBotSkill(skill),
      aimAt: (x, z, y = 1.2) => {
        const player = this.app.player;
        const dx = x - player.x;
        const dz = z - player.z;
        player.setLook(Math.atan2(-dx, -dz), Math.atan2(y - player.options.eyeHeight, Math.hypot(dx, dz)));
        player._syncCamera();
        this.combat.updateAim();
      },
      fire: () => this.app.events.emit(EVENTS.FIRE_REQUESTED, { ownerId: this.playerId }),
      leave: () => this.leave(),
    });
  }

  /** Page unload / reload: close the socket without `leave` so the server holds the seat. */
  unload() {
    if (this.disposed) return;
    this._unloading = true;
    this.dispose();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (!this.left && !this.handedOff) {
      this.left = true;
      if (this._unloading) this.client.disconnect();
      else this.client.leave();
    }
    this.ctx.session.disposed = true;
    this.screening.stop();
    for (const unsubscribe of this._unsubscribe) unsubscribe();
    this.flowMirror?.dispose();
    this.app.events.emit(EVENTS.PROMPT_CHANGED, { id: 'online-level-flow', text: null });
    this.combat.dispose();
    this.orderKey.dispose();
    this.entry.dispose();
    this.staminaCues.dispose();
    this.downedCamera.dispose();
    this.downedHolster.dispose();
    this.forwarder.dispose();
    this.swingHits.dispose();
    const app = this.app;
    app.overlay?.dispose();
    app.overlay = null;
    app.combat = null;
    app.player.rooted = false;
    app.player.speedMultiplier = 1;
    this.pickupViews.dispose();
    this.crateViews.dispose();
    this.objectiveView?.dispose();
    this.objectiveMarker?.dispose();
    this.effectViews.dispose();
    this.bloodViews.dispose();
    this.beacon?.dispose();
    this.enemyViews.dispose();
    this.playerViews.dispose();
    this.audio.dispose();
    this.hud.dispose();
    if (app.options.debug) delete window.__netDebug;
  }
}
