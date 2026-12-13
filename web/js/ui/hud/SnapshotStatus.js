import { PlayerStatus } from './PlayerStatus.js';
import { PinnedTeammates } from './logic/PinnedTeammates.js';
import { GRADE_LETTERS } from '../../game/stats/Grade.js';

/**
 * PlayerStatus filled from a NetworkedSession instead of a GameSession, so every HUD widget
 * works online unchanged. The local player's numbers come from the newest snapshot (and the
 * shots still on their way, so the counter drops the moment the trigger is pulled), teammates
 * and zombies from the interpolated one; where the player stands and looks comes from the
 * predicted controller, which is what the camera shows.
 */
export class SnapshotStatus extends PlayerStatus {
  /**
   * @param {{x: number, z: number, yaw: number}} controller  the local PlayerController
   * @param {{predictedAmmo(ammo: number|null): number|null, reloading: boolean, specOf(id: string): object}} weapons
   * @param {{x: number, z: number, r: number}|null} [target]  where the top line points when the snapshot
   *   names none: the snapshot's `focus` (a marker id) wins when present, so this is the fallback for older servers
   * @param {{markers?: {id: string, x: number, z: number, r: number}[]}|null} [level]  the level that `focus` ids are looked up in
   */
  constructor(controller, weapons, target = null, level = null) {
    super();
    this._fixedTarget = target;
    this.target = target;
    this._level = level;
    this._focusId = undefined;
    this._focusMarker = null;
    this.controller = controller;
    this.weapons = weapons;
    /**
     * The team: its code, the roster as plain records { id, name, you, host }, whether this player
     * may press start, the connection and the last error code.
     */
    this.teamCode = '';
    this.roster = [];
    // `hero` (PlayerStatus) is this player's pick; roster entries carry everyone's as `hero`.
    /** How long the server lets the team choose heroes at most, in seconds, or null. */
    this.pickSeconds = null;
    /** The room's level (room.level), or null before a room. */
    this.level = null;
    this.startLevel = null;
    /** How well the room's AI seats play (room.botSkill, G80); 'normal' when the server says none. */
    this.botSkill = 'normal';
    this.isHost = true;
    this.connection = 'open';
    this.notice = null;
    /** The level's corner-goal language key (set by OnlineMode from the level's own objective data), or null. */
    this.cornerGoalKey = null;
  }

  /** The level marker named by the snapshot's `focus` (cached), or the constructor's target when the snapshot has none. */
  _targetFor(latest) {
    if (!latest || latest.focus === undefined) return this._fixedTarget;
    if (latest.focus !== this._focusId) {
      this._focusId = latest.focus;
      this._focusMarker = latest.focus === null ? null : this._level?.markers?.find(m => m.id === latest.focus) ?? null;
    }
    return this._focusMarker;
  }

  /** @param {NetworkedSession} view */
  read(view, playerId = view.you) {
    const latest = view.latest;
    const me = view.playerById(playerId);
    const spec = me?.weapon ? this.weapons.specOf(me.weapon) : null;
    this.health = me ? me.health : 0;
    this.maxHealth = me?.maxHealth > 0 ? me.maxHealth : 100;
    this.down = Boolean(me?.downed);
    this.pinned = Boolean(me?.pinned);
    this.readStamina(this.controller);
    const ammo = me ? view.ammo : null;
    this.armed = Boolean(spec) && ammo !== null && spec.usesAmmo;
    this.ammo = this.armed ? this.weapons.predictedAmmo(ammo) : 0;
    this.magazine = this.armed ? me.magazine ?? spec.magazine : 0;
    // null reserve with a numeric count is the starter pistol's endless reserve.
    this.reserve = this.armed ? (view.reserve === null ? Infinity : view.reserve) : 0;
    this.reloading = Boolean(me?.reloading) || this.weapons.reloading;
    const offer = me && view.canAct ? me.offer ?? null : null;
    this.pickup = offer ? offer.name : null;
    this.pickupKey = offer ? offer.nameKey ?? null : null;
    this.pickupSwap = offer ? Boolean(offer.swap) : false;
    this.pickupFull = offer ? Boolean(offer.full) : false;
    this.pickupVerb = offer ? offer.verb ?? null : null;
    this.pickupNote = offer ? offer.note ?? null : null;
    this._copySlots(me);
    this.action = me?.action ? me.action.text : null;
    this.actionProgress = me?.action ? me.action.fraction : 0;
    this.actionKey = me?.action?.key ?? null;
    this.actionName = me?.action?.name ?? null;
    this.state = view.state;
    this.canRestart = view.canRestart;
    this.wave = view.wave;
    this.kills = view.kills;
    this.breakSeconds = latest?.breakSeconds ?? 0;
    /** Seconds until zombies may come at the start of an online run (snapshot `grace`), 0 otherwise. */
    this.graceSeconds = Number.isFinite(latest?.grace) && latest.grace > 0 ? latest.grace : 0;
    this.canMove = view.canMove;
    this.cornerGoal = view.canMove ? this.cornerGoalKey : null; // only in play, not over the rooms and screens
    this.goal = latest?.goal ?? 'SURVIVE THE WAVES';
    this.objective = latest?.objective ?? null;
    this.statusLine = latest?.line ?? null;
    this.target = this._targetFor(latest);
    this.tally = latest?.tally ?? null;
    this.gauge = latest?.gauge ?? null;
    this.access = latest?.access ?? null;
    this.finale = latest?.finale === true;
    this.carrying = typeof me?.carrying === 'string' ? me.carrying : null;
    this.x = this.controller.x;
    this.z = this.controller.z;
    this.yaw = this.controller.yaw;
    const enemies = view.sampled?.enemies ?? latest?.enemies ?? [];
    let count = 0;
    for (const enemy of enemies) {
      if (enemy.state === 'dead') continue;
      this._writeThreat(count++, enemy.id, enemy.x, enemy.z);
    }
    this.enemies = count;
    for (const other of view.sampled?.players ?? latest?.players ?? []) {
      if (other.id !== playerId) this._writeThreat(count++, other.id, other.x, other.z);
    }
    this.threats.length = count;
    this._copyMates(view, playerId);
    this._copyTeam(view, playerId);
    this._copyResults(view, playerId);
    return this;
  }

  /** The server's per-player result rows (snapshot `stats`), with names and heroes from the roster; empty until the run has ended. */
  _copyResults(view, playerId) {
    const rows = view.canRestart && Array.isArray(view.latest?.stats) ? view.latest.stats : [];
    this.results.length = 0;
    for (const row of rows) {
      this.results.push({ id: row.id, kills: row.kills, revives: row.revives, downs: row.downs, weapon: row.weapon ?? null,
        grade: GRADE_LETTERS.has(row.grade) ? row.grade : null, score: Number.isFinite(row.score) ? row.score : null,
        // Display numbers (ResultDetails): a number, or null when an older server did not send them.
        shots: SnapshotStatus._count(row.shots), hits: SnapshotStatus._count(row.hits), rescued: SnapshotStatus._count(row.rescued),
        friendlyDamage: Number.isFinite(row.friendlyDamage) && row.friendlyDamage >= 0 ? row.friendlyDamage : null,
        friendlyIncidents: SnapshotStatus._count(row.friendlyIncidents), friendlyHits: SnapshotStatus._count(row.friendlyHits),
        name: PlayerStatus.nameOf({ name: view.nameOf(row.id), id: row.id }), hero: view.heroOf?.(row.id) ?? null,
        you: row.id === playerId });
    }
  }

  /** A non-negative whole number off the wire, or null (missing or malformed). */
  static _count(value) {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }

  _copyTeam(view, playerId) {
    this.teamCode = view.room?.code ?? '';
    this.level = view.room?.level ?? null;
    this.startLevel = view.room?.startLevel ?? view.room?.level ?? null;
    this.botSkill = view.room?.botSkill ?? 'normal';
    const players = view.room?.players ?? [];
    const host = view.host;
    for (let index = 0; index < players.length; index++) {
      const record = this.roster[index] ?? (this.roster[index] = { id: null, name: '', you: false, host: false, hero: null });
      record.id = players[index].id;
      record.name = players[index].name;
      if (players[index].displayId) record.displayId = players[index].displayId;
      else delete record.displayId;
      record.you = players[index].id === playerId;
      record.host = players[index].id === host;
      record.hero = players[index].hero ?? null;
      if (players[index].want) record.want = players[index].want;
      else delete record.want;
      if (players[index].bot === true) record.bot = true;
      else delete record.bot;
      if (players[index].ready === true) record.ready = true;
      else delete record.ready;
    }
    this.hero = view.heroOf?.(playerId) ?? null;
    /** Has this player said ready to play again (the team regroups after a lost game)? */
    this.ready = view.isReady?.(playerId) ?? false;
    this.pickSeconds = view.room?.pickSeconds ?? null;
    this.isHost = host === null || host === playerId;
    this.roster.length = players.length;
    this.connection = view.connection;
    this.notice = view.notice;
  }

  _copySlots(me) {
    const slots = me?.slots ?? [];
    for (let index = 0; index < slots.length; index++) {
      const record = this.slots[index] ?? (this.slots[index] = { id: null, count: null, charge: null });
      record.id = slots[index]?.id ?? null;
      record.count = slots[index]?.count ?? null;
      record.charge = slots[index]?.charge ?? null;
    }
    this.slots.length = slots.length;
    this.selected = Number.isInteger(me?.slot) ? me.slot : -1;
  }

  _copyMates(view, playerId) {
    const players = view.latest?.players ?? [];
    let count = 0;
    for (const other of players) {
      if (other.id === playerId) continue;
      const mate = this.mates[count] ?? (this.mates[count] = { id: null, name: '', health: 0, maxHealth: 1, down: false, pinned: false, healing: false, hero: null, order: null });
      const name = PlayerStatus.nameOf({ name: view.nameOf(other.id), id: other.id });
      if (mate.id !== other.id || mate.name !== name) {
        mate.id = other.id;
        mate.name = name;
      }
      mate.health = other.health;
      mate.maxHealth = other.maxHealth > 0 ? other.maxHealth : 100;
      mate.down = Boolean(other.downed);
      mate.pinned = Boolean(other.pinned);
      mate.healing = Boolean(other.healing);
      mate.hero = view.heroOf?.(other.id) ?? null;
      // What the AI seats were told (G79), as single player's PlayerStatus copies it: SquadOrderWidget reads it.
      mate.order = typeof other.order === 'string' ? other.order : null;
      count++;
    }
    this.mates.length = count;
    PinnedTeammates.names(this.mates, this.pinnedMates);
  }
}
